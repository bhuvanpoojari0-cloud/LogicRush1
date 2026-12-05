from concurrent.futures import ThreadPoolExecutor
import json
import logging
import time

from google import genai
from google.genai import types
from pydantic import BaseModel, ValidationError

from app.core.config import Settings
from app.schemas.classmind import (
    CmLessonLevelContent,
    CmQuestionDraft,
    LevelLiteral,
    SemesterLiteral,
    StudentGroupLiteral,
)
from app.schemas.lesson import (
    GeneratedLessonContent,
    LessonGenerateRequest,
    StudentDoubtContent,
    StudentDoubtRequest,
)
from app.schemas.studio import StudioQuizItem
from app.services.gemini_key_manager import (
    GeminiConfigError,
    GeminiKeyManager,
    GeminiQuotaOrPolicyError,
    GeminiServiceError,
)


logger = logging.getLogger(__name__)

DEFAULT_GEMINI_MODEL = "gemini-3.1-flash-lite"
FALLBACK_GEMINI_MODELS: tuple[str, ...] = (
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
)


class GeminiGenerationError(RuntimeError):
    """Raised when Gemini returns empty or schema-invalid JSON."""


LESSON_SYSTEM_INSTRUCTION = (
    "You are EduMate AI, an expert curriculum designer and master educator. "
    "Generate accurate, classroom-ready, pedagogically sound lesson content strictly "
    "matching the requested JSON schema. Never leave sections blank. Ensure every "
    "difficulty level (easy, intermediate, hard) contains a level-appropriate "
    "explanation, level-appropriate open questions, and EXACTLY 5 multiple-choice "
    "questions (MCQs). Each MCQ MUST contain EXACTLY 4 distinct options, a "
    "correct_answer that matches one of the 4 options verbatim, and a clear explanation."
)

DOUBT_SYSTEM_INSTRUCTION = (
    "You are EduMate AI's Student Doubt Assistant. Help the student understand the "
    "lesson clearly, patiently, and accurately using the provided lesson context. "
    "Adapt depth to the requested difficulty_context when provided. Never reveal or "
    "give away verbatim quiz answer keys; instead explain the underlying reasoning "
    "so the student learns. Return strictly valid JSON matching the requested schema."
)

STUDIO_LESSON_SYSTEM_INSTRUCTION = (
    "You are EduMate AI, a master classroom educator. Given a topic, write ONE clear, "
    "comprehensive, well-structured explanation in a single unified version (no Easy/Medium/Hard "
    "splits and no open-ended assignment prompts). Also write multiple-choice quiz questions only, "
    "each with EXACTLY 4 distinct options and a correct_answer matching one of the 4 options verbatim."
)


class StudioLessonAIOutput(BaseModel):
    """Structured single-version lesson explanation + MCQ quiz from Gemini."""

    explanation: str
    quiz: list[StudioQuizItem]


def _build_lesson_prompt(payload: LessonGenerateRequest) -> str:
    subtopics_list = "\n".join(f"- {item}" for item in payload.subtopics)
    objectives_list = "\n".join(f"- {item}" for item in payload.learning_objectives)

    return f"""
Create a complete, structured lesson package for a teacher with the following details:

Grade / Semester: {payload.grade_or_semester}
Subject: {payload.subject}
Topic Name: {payload.topic_name}

Subtopics to cover:
{subtopics_list}

Teacher's Target Learning Objectives:
{objectives_list}

Required JSON sections:
1. simple_summary: Clear, approachable overview of the topic in plain language.
2. detailed_explanation: Thorough, well-structured teaching explanation covering all subtopics.
3. important_definitions: Key terms and clear definitions (at least 4 items).
4. key_points: Concise bullet takeaways for quick revision (at least 5 items).
5. real_world_examples: Practical, relatable real-world examples (at least 3 items).
6. learning_objectives: Refined, measurable learning objectives aligned with the teacher's targets.
7. assessment_questions: Important open-ended assessment questions with expected_answer guidance (at least 4 items).
8. easy:
   - explanation: Simple, beginner-friendly explanation.
   - questions: 3 to 5 basic comprehension questions.
   - mcqs: EXACTLY 5 basic-level MCQs (4 distinct options each, exact matching correct_answer, clear explanation).
9. intermediate:
   - explanation: Detailed explanation with conceptual connections.
   - questions: 3 to 5 application-based questions.
   - mcqs: EXACTLY 5 intermediate application MCQs (4 distinct options each, exact matching correct_answer, clear explanation).
10. hard:
   - explanation: Advanced, deeper-rigor explanation covering edge cases or synthesis.
   - questions: 3 to 5 challenging analytical/synthesis questions.
   - mcqs: EXACTLY 5 advanced MCQs (4 distinct options each, exact matching correct_answer, clear explanation).
""".strip()


def _build_doubt_prompt(
    *,
    subject: str,
    grade_or_semester: str,
    topic_name: str,
    simple_summary: str,
    detailed_explanation: str,
    definitions: list[dict],
    request: StudentDoubtRequest,
) -> str:
    defs_text = "\n".join(
        f"- {d.get('term', '')}: {d.get('definition', '')}"
        for d in definitions[:8]
    )
    level_note = request.difficulty_context or "general"

    return f"""
Lesson Context:
- Subject: {subject}
- Grade/Semester: {grade_or_semester}
- Topic: {topic_name}
- Student's Current Study Mode: {level_note}

Summary:
{simple_summary}

Detailed Explanation:
{detailed_explanation}

Important Definitions:
{defs_text}

Student's Question:
{request.question}

Provide a clear explanation tailored to the student's question, a concise key_takeaway, and one helpful suggested_follow_up question.
""".strip()


def _strip_code_fences(raw_text: str) -> str:
    text = raw_text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


def _extract_raw_text(response: object) -> str | None:
    """Extract non-thought text from a Gemini response, checking parts as fallback."""
    raw_text = getattr(response, "text", None)
    if isinstance(raw_text, str) and raw_text.strip():
        return raw_text

    candidates = getattr(response, "candidates", None) or []
    for candidate in candidates:
        content = getattr(candidate, "content", None)
        parts = getattr(content, "parts", None) or []
        collected: list[str] = []
        for part in parts:
            if getattr(part, "thought", False) is True:
                continue
            part_text = getattr(part, "text", None)
            if isinstance(part_text, str) and part_text:
                collected.append(part_text)
        joined = "".join(collected).strip()
        if joined:
            return joined
    return None


def _describe_empty_response(response: object) -> str:
    """Summarize finish reason / prompt feedback without exposing sensitive data."""
    candidates = getattr(response, "candidates", None) or []
    finish_reason = None
    finish_message = None
    if candidates:
        finish_reason = getattr(candidates[0], "finish_reason", None)
        finish_message = getattr(candidates[0], "finish_message", None)
    prompt_feedback = getattr(response, "prompt_feedback", None)
    block_reason = getattr(prompt_feedback, "block_reason", None)
    parts: list[str] = []
    if finish_reason is not None:
        parts.append(f"finish_reason={finish_reason}")
    if block_reason is not None:
        parts.append(f"block_reason={block_reason}")
    if finish_message:
        parts.append(f"finish_message={finish_message}")
    return ", ".join(parts) or "no candidates or text parts"


def _validate_response(
    response: object,
    schema: type[BaseModel],
) -> BaseModel | None:
    """Parse and validate a Gemini structured response, returning None if empty."""
    raw_text = _extract_raw_text(response)
    if raw_text:
        cleaned_json = _strip_code_fences(raw_text)
        try:
            parsed_obj = json.loads(cleaned_json)
        except json.JSONDecodeError as exc:
            raise _MalformedGeminiJSONError(str(exc)) from exc
        return schema.model_validate(parsed_obj)

    parsed = getattr(response, "parsed", None)
    if isinstance(parsed, schema):
        return parsed
    if isinstance(parsed, dict):
        return schema.model_validate(parsed)

    return None


class _MalformedGeminiJSONError(RuntimeError):
    """Internal signal that Gemini returned non-JSON or truncated JSON text."""


def _invoke_structured_once(
    *,
    manager: GeminiKeyManager,
    model_name: str,
    prompt: str,
    system_instruction: str,
    schema: type[BaseModel],
    temperature: float,
) -> BaseModel | None:
    def _call(client: genai.Client):
        return client.models.generate_content(
            model=model_name,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=temperature,
                max_output_tokens=8192,
                response_mime_type="application/json",
                response_schema=schema,
            ),
        )

    response, _used_slot = manager.execute_with_fallback(_call)
    validated = _validate_response(response, schema)
    if validated is None:
        logger.warning(
            "Gemini returned empty structured output for model=%s (%s).",
            model_name,
            _describe_empty_response(response),
        )
    return validated


def _call_gemini_structured(
    *,
    settings: Settings,
    prompt: str,
    system_instruction: str,
    schema: type[BaseModel],
    temperature: float,
    key_manager: GeminiKeyManager | None = None,
):
    primary_model = settings.GEMINI_MODEL.strip() or DEFAULT_GEMINI_MODEL
    manager = key_manager or GeminiKeyManager(settings)
    backoff_delay = min(0.5, max(0.0, settings.GEMINI_BACKOFF_BASE_SECONDS))

    candidate_models = [primary_model] + [
        m for m in FALLBACK_GEMINI_MODELS if m != primary_model
    ]

    last_generation_error: GeminiGenerationError | None = None
    last_service_error: GeminiServiceError | None = None

    for model_idx, model_name in enumerate(candidate_models):
        is_primary = model_idx == 0
        attempts = 2 if is_primary else 1

        for attempt in range(attempts):
            try:
                validated = _invoke_structured_once(
                    manager=manager,
                    model_name=model_name,
                    prompt=prompt,
                    system_instruction=system_instruction,
                    schema=schema,
                    temperature=temperature,
                )
                if validated is not None:
                    return validated, model_name

                last_generation_error = GeminiGenerationError(
                    "Gemini returned an empty response instead of structured JSON."
                )
            except _MalformedGeminiJSONError as exc:
                logger.warning(
                    "Gemini returned malformed/truncated JSON on model=%s (attempt %d/%d): %s",
                    model_name,
                    attempt + 1,
                    attempts,
                    exc,
                )
                last_generation_error = GeminiGenerationError(
                    "Gemini returned an incomplete JSON response. Please try again."
                )
            except ValidationError as exc:
                # Retry once on primary model in case of a transient field slip;
                # deterministic schema errors fail immediately after.
                last_generation_error = GeminiGenerationError(
                    f"Generated AI output failed schema validation: {exc.errors()[0]['msg']}"
                )
                if is_primary and attempt + 1 < attempts:
                    continue
                raise last_generation_error from exc
            except GeminiQuotaOrPolicyError as exc:
                msg_lower = str(exc).lower()
                if not is_primary and ("404" in msg_lower or "not_found" in msg_lower):
                    logger.warning(
                        "Fallback Gemini model %s is unavailable; skipping.",
                        model_name,
                    )
                    break
                raise
            except GeminiServiceError as exc:
                logger.warning(
                    "Gemini service error on model=%s: %s",
                    model_name,
                    exc,
                )
                last_service_error = exc
                break

            if backoff_delay > 0 and (attempt + 1 < attempts or model_idx + 1 < len(candidate_models)):
                time.sleep(backoff_delay)

    if last_generation_error is not None:
        raise last_generation_error
    if last_service_error is not None:
        raise last_service_error
    raise GeminiGenerationError(
        "Gemini returned an empty response instead of structured JSON."
    )


def generate_lesson_with_gemini(
    payload: LessonGenerateRequest,
    settings: Settings,
    key_manager: GeminiKeyManager | None = None,
) -> tuple[GeneratedLessonContent, str]:
    """Generate and validate structured lesson content via GeminiKeyManager."""
    validated, model_name = _call_gemini_structured(
        settings=settings,
        prompt=_build_lesson_prompt(payload),
        system_instruction=LESSON_SYSTEM_INSTRUCTION,
        schema=GeneratedLessonContent,
        temperature=0.4,
        key_manager=key_manager,
    )
    assert isinstance(validated, GeneratedLessonContent)
    return validated, model_name


def answer_student_doubt_with_gemini(
    *,
    subject: str,
    grade_or_semester: str,
    topic_name: str,
    simple_summary: str,
    detailed_explanation: str,
    definitions: list[dict],
    request: StudentDoubtRequest,
    settings: Settings,
    key_manager: GeminiKeyManager | None = None,
) -> tuple[StudentDoubtContent, str]:
    """Answer an enrolled student's lesson doubt via GeminiKeyManager."""
    validated, model_name = _call_gemini_structured(
        settings=settings,
        prompt=_build_doubt_prompt(
            subject=subject,
            grade_or_semester=grade_or_semester,
            topic_name=topic_name,
            simple_summary=simple_summary,
            detailed_explanation=detailed_explanation,
            definitions=definitions,
            request=request,
        ),
        system_instruction=DOUBT_SYSTEM_INSTRUCTION,
        schema=StudentDoubtContent,
        temperature=0.3,
        key_manager=key_manager,
    )
    assert isinstance(validated, StudentDoubtContent)
    return validated, model_name


def generate_studio_lesson_with_gemini(
    *,
    topic: str,
    question_count: int = 5,
    settings: Settings,
    key_manager: GeminiKeyManager | None = None,
) -> tuple[StudioLessonAIOutput, str]:
    """Generate a single clear explanation and MCQ-only quiz for a topic."""
    prompt = (
        f"Topic: {topic}\n\n"
        "Requirements:\n"
        "1. Write ONE clear, accurate, easy-to-follow explanation of this topic in plain readable "
        "paragraphs (include key ideas and a brief real-world example inside the explanation, "
        "in a single unified version).\n"
        f"2. Write EXACTLY {question_count} multiple-choice quiz questions testing core understanding "
        "of this topic.\n"
        "3. Number question ids cleanly as q1, q2, q3, etc.\n"
        "4. Each question MUST have 4 distinct options and correct_answer matching one option verbatim.\n"
        "5. Do NOT include open-ended assignment questions or Easy/Intermediate/Hard difficulty splits."
    )
    validated, model_name = _call_gemini_structured(
        settings=settings,
        prompt=prompt,
        system_instruction=STUDIO_LESSON_SYSTEM_INSTRUCTION,
        schema=StudioLessonAIOutput,
        temperature=0.35,
        key_manager=key_manager,
    )
    assert isinstance(validated, StudioLessonAIOutput)
    return validated, model_name


CM_LESSON_SYSTEM_INSTRUCTION = (
    "You are EduMate AI, an expert classroom educator. Match your vocabulary, depth, formulas, "
    "and examples strictly to the target student group (from Class 1 up to Engineering) and chosen level "
    "(Beginner, Intermediate, or Advanced). Always teach the topic properly with thorough, easy-to-follow "
    "explanations using markdown headings (##), clear explanatory paragraphs, bulleted key points (-), "
    "step-by-step worked examples, and common misconceptions, plus rigorous 4-option (A-D) MCQs. "
    "Every MCQ must explain why the correct answer is right AND give a crisp, specific reason "
    "why each of the 3 wrong options is incorrect."
)


class CmExplanationAIOutput(BaseModel):
    """Structured explanation for a topic matched to student group and level."""

    explanation: str


class CmQuestionBatchAIOutput(BaseModel):
    """Batch of validated ClassMind MCQs."""

    questions: list[CmQuestionDraft]


class CmSingleQuestionAIOutput(BaseModel):
    """Single regenerated MCQ item."""

    question: CmQuestionDraft


class CmLessonAIOutput(BaseModel):
    """Combined initial explanation + MCQ batch for one level."""

    explanation: str
    questions: list[CmQuestionDraft]


def _audience_context(
    *,
    student_group: StudentGroupLiteral,
    semester: SemesterLiteral | None,
    subject_name: str,
    engineering_branch: str | None = None,
) -> str:
    if student_group == "Engineering":
        branch = f" ({engineering_branch})" if engineering_branch else ""
        sem = f", {semester}" if semester else ""
        return f"Student Group: Engineering{branch}{sem}, Subject: {subject_name}"
    return f"Student Group: {student_group}, Subject: {subject_name}"


_LEVEL_EXPLANATION_GUIDANCE: dict[LevelLiteral, str] = {
    "Beginner": (
        "Use simple, friendly everyday language, intuitive analogies, clear definitions of basic terms, "
        "and a gentle step-by-step example so a first-time learner grasps the core idea completely."
    ),
    "Intermediate": (
        "Explain conceptual relationships, core rules/formulas with units or conditions, "
        "a complete step-by-step worked example, and practical real-world applications."
    ),
    "Advanced": (
        "Provide rigorous technical depth, underlying mechanisms/derivations or formal notation, "
        "edge cases or trade-offs, and a challenging analytical worked example or case study."
    ),
}


def _cm_explanation_prompt(
    *,
    student_group: StudentGroupLiteral,
    semester: SemesterLiteral | None,
    subject_name: str,
    engineering_branch: str | None,
    topic_name: str,
    level: LevelLiteral,
) -> str:
    ctx = _audience_context(
        student_group=student_group,
        semester=semester,
        subject_name=subject_name,
        engineering_branch=engineering_branch,
    )
    depth_note = _LEVEL_EXPLANATION_GUIDANCE[level]
    return (
        f"{ctx}\n"
        f"Topic: {topic_name}\n"
        f"Target Level: {level}\n\n"
        f"Teaching Depth Guidance: {depth_note}\n\n"
        "Write ONE thorough, properly taught explanation (roughly 300-450 words) using these exact Markdown sections:\n"
        "## Topic Overview\n"
        "- A clear 2-3 sentence introduction explaining what the topic is, why it matters, and the big picture.\n"
        "## Core Concepts & Principles\n"
        "- Well-explained concepts in clear prose and bullet points (- point), defining important terms and any key formulas, rules, or laws.\n"
        "## Step-by-Step Worked Example\n"
        "- A concrete worked example or real-world walkthrough using numbered steps (1., 2., 3.) showing how the concept is applied.\n"
        "## Key Takeaways & Common Mistakes\n"
        "- Bullet points summarizing what to remember and 1-2 common misconceptions to avoid.\n"
        "Do NOT include quiz questions inside the explanation."
    )


def _cm_mcq_batch_prompt(
    *,
    student_group: StudentGroupLiteral,
    semester: SemesterLiteral | None,
    subject_name: str,
    engineering_branch: str | None,
    topic_name: str,
    level: LevelLiteral,
    count: int,
    avoid_questions: list[str],
    explanation_context: str = "",
    angle_hint: str = "",
) -> str:
    ctx = _audience_context(
        student_group=student_group,
        semester=semester,
        subject_name=subject_name,
        engineering_branch=engineering_branch,
    )
    avoid_block = ""
    if avoid_questions:
        listed = "\n".join(f"- {q}" for q in avoid_questions[-25:])
        avoid_block = f"\nDo NOT repeat or paraphrase these existing questions:\n{listed}\n"
    context_block = (
        f"\nLesson Explanation Context:\n{explanation_context[:1800]}\n"
        if explanation_context
        else ""
    )
    focus_line = f"Question Focus: {angle_hint}\n" if angle_hint else ""
    return (
        f"{ctx}\n"
        f"Topic: {topic_name}\n"
        f"Level: {level}\n"
        f"{focus_line}"
        f"Generate EXACTLY {count} multiple-choice questions matched to {student_group} ({level}).\n"
        f"{context_block}{avoid_block}\n"
        "Rules for EVERY question:\n"
        "1. options MUST contain keys A, B, C, D with 4 distinct, realistic choices.\n"
        "2. correct_option MUST be one of 'A', 'B', 'C', or 'D'.\n"
        "3. correct_explanation MUST explain in 1-2 clear sentences why the correct option is right.\n"
        "4. wrong_reasons MUST have keys A, B, C, D: set '' for the correct option letter, "
        "and write a crisp 1-sentence reason why each of the 3 wrong options is wrong."
    )


_BATCH_ANGLE_HINTS = (
    "Core concepts, terminology, and direct principles",
    "Applied scenarios, calculations, and cause-and-effect",
    "Comparisons, misconceptions, and analytical edge cases",
)


def _generate_single_level_content(
    *,
    student_group: StudentGroupLiteral,
    semester: SemesterLiteral | None,
    subject_name: str,
    engineering_branch: str | None,
    topic_name: str,
    level: LevelLiteral,
    question_count: int,
    settings: Settings,
    key_manager: GeminiKeyManager,
) -> tuple[CmLessonLevelContent, str]:
    first_batch_size = min(question_count, 10)
    initial_prompt = (
        f"{_cm_explanation_prompt(student_group=student_group, semester=semester, subject_name=subject_name, engineering_branch=engineering_branch, topic_name=topic_name, level=level)}\n\n"
        f"{_cm_mcq_batch_prompt(student_group=student_group, semester=semester, subject_name=subject_name, engineering_branch=engineering_branch, topic_name=topic_name, level=level, count=first_batch_size, avoid_questions=[])}"
    )

    initial_out, model_name = _call_gemini_structured(
        settings=settings,
        prompt=initial_prompt,
        system_instruction=CM_LESSON_SYSTEM_INSTRUCTION,
        schema=CmLessonAIOutput,
        temperature=0.35,
        key_manager=key_manager,
    )
    assert isinstance(initial_out, CmLessonAIOutput)

    collected: list[CmQuestionDraft] = list(initial_out.questions)
    existing_texts = {q.question_text.strip().lower() for q in collected}

    def _merge_batch(questions: list[CmQuestionDraft]) -> None:
        for q in questions:
            normalized = q.question_text.strip().lower()
            if normalized not in existing_texts:
                collected.append(q)
                existing_texts.add(normalized)

    # Fan out remaining MCQ batches in parallel when question_count > 10
    remaining = question_count - len(collected)
    if remaining > 10:
        chunk_sizes: list[int] = []
        left = remaining
        while left > 0 and len(chunk_sizes) < 4:
            take = min(left, 10)
            chunk_sizes.append(take)
            left -= take

        avoid_snapshot = [q.question_text for q in collected]

        def _fetch_chunk(idx_and_size: tuple[int, int]):
            idx, take = idx_and_size
            hint = _BATCH_ANGLE_HINTS[idx % len(_BATCH_ANGLE_HINTS)]
            prompt = _cm_mcq_batch_prompt(
                student_group=student_group,
                semester=semester,
                subject_name=subject_name,
                engineering_branch=engineering_branch,
                topic_name=topic_name,
                level=level,
                count=take,
                avoid_questions=avoid_snapshot,
                explanation_context=initial_out.explanation,
                angle_hint=hint,
            )
            return _call_gemini_structured(
                settings=settings,
                prompt=prompt,
                system_instruction=CM_LESSON_SYSTEM_INSTRUCTION,
                schema=CmQuestionBatchAIOutput,
                temperature=0.45,
                key_manager=key_manager,
            )

        with ThreadPoolExecutor(max_workers=min(3, len(chunk_sizes))) as pool:
            for batch_out, model_name in pool.map(
                _fetch_chunk, enumerate(chunk_sizes)
            ):
                assert isinstance(batch_out, CmQuestionBatchAIOutput)
                _merge_batch(batch_out.questions)

    guard = 0
    while len(collected) < question_count and guard < 8:
        guard += 1
        needed = min(question_count - len(collected), 10)
        batch_prompt = _cm_mcq_batch_prompt(
            student_group=student_group,
            semester=semester,
            subject_name=subject_name,
            engineering_branch=engineering_branch,
            topic_name=topic_name,
            level=level,
            count=needed,
            avoid_questions=[q.question_text for q in collected],
            explanation_context=initial_out.explanation,
        )
        batch_out, model_name = _call_gemini_structured(
            settings=settings,
            prompt=batch_prompt,
            system_instruction=CM_LESSON_SYSTEM_INSTRUCTION,
            schema=CmQuestionBatchAIOutput,
            temperature=0.45,
            key_manager=key_manager,
        )
        assert isinstance(batch_out, CmQuestionBatchAIOutput)
        _merge_batch(batch_out.questions)

    prefix = level.lower()[:3]
    final_questions: list[CmQuestionDraft] = []
    for idx, q in enumerate(collected[:question_count], start=1):
        final_questions.append(q.model_copy(update={"id": f"{prefix}_q{idx}"}))

    if len(final_questions) != question_count:
        raise GeminiGenerationError(
            f"Expected {question_count} MCQs for {level}, received {len(final_questions)}."
        )

    return CmLessonLevelContent(
        level=level,
        explanation=initial_out.explanation.strip(),
        questions=final_questions,
    ), model_name


def generate_classmind_lesson_with_gemini(
    *,
    student_group: StudentGroupLiteral,
    semester: SemesterLiteral | None,
    subject_name: str,
    engineering_branch: str | None,
    topic_name: str,
    question_count: int,
    settings: Settings,
    key_manager: GeminiKeyManager | None = None,
) -> tuple[dict[LevelLiteral, CmLessonLevelContent], str]:
    """Generate Beginner, Intermediate, and Advanced explanations + exact N MCQs each in parallel."""
    manager = key_manager or GeminiKeyManager(settings)
    levels: dict[LevelLiteral, CmLessonLevelContent] = {}
    model_name = settings.GEMINI_MODEL.strip() or DEFAULT_GEMINI_MODEL
    target_levels: tuple[LevelLiteral, ...] = ("Beginner", "Intermediate", "Advanced")

    with ThreadPoolExecutor(max_workers=len(target_levels)) as executor:
        futures = {
            lvl: executor.submit(
                _generate_single_level_content,
                student_group=student_group,
                semester=semester,
                subject_name=subject_name,
                engineering_branch=engineering_branch,
                topic_name=topic_name,
                level=lvl,
                question_count=question_count,
                settings=settings,
                key_manager=manager,
            )
            for lvl in target_levels
        }
        for lvl in target_levels:
            content, model_name = futures[lvl].result()
            levels[lvl] = content

    return levels, model_name


def regenerate_classmind_explanation_with_gemini(
    *,
    student_group: StudentGroupLiteral,
    semester: SemesterLiteral | None,
    subject_name: str,
    topic_name: str,
    level: LevelLiteral,
    settings: Settings,
    key_manager: GeminiKeyManager | None = None,
) -> tuple[str, str]:
    """Regenerate the explanation for one level of a lesson draft."""
    prompt = _cm_explanation_prompt(
        student_group=student_group,
        semester=semester,
        subject_name=subject_name,
        engineering_branch=None,
        topic_name=topic_name,
        level=level,
    )
    out, model_name = _call_gemini_structured(
        settings=settings,
        prompt=prompt,
        system_instruction=CM_LESSON_SYSTEM_INSTRUCTION,
        schema=CmExplanationAIOutput,
        temperature=0.45,
        key_manager=key_manager,
    )
    assert isinstance(out, CmExplanationAIOutput)
    return out.explanation.strip(), model_name


def regenerate_classmind_question_with_gemini(
    *,
    student_group: StudentGroupLiteral,
    semester: SemesterLiteral | None,
    subject_name: str,
    topic_name: str,
    level: LevelLiteral,
    explanation: str,
    existing_questions: list[str],
    settings: Settings,
    key_manager: GeminiKeyManager | None = None,
) -> tuple[CmQuestionDraft, str]:
    """Regenerate a single distinct 4-option MCQ for a given level tab."""
    prompt = _cm_mcq_batch_prompt(
        student_group=student_group,
        semester=semester,
        subject_name=subject_name,
        engineering_branch=None,
        topic_name=topic_name,
        level=level,
        count=1,
        avoid_questions=existing_questions,
        explanation_context=explanation,
    )
    out, model_name = _call_gemini_structured(
        settings=settings,
        prompt=prompt,
        system_instruction=CM_LESSON_SYSTEM_INSTRUCTION,
        schema=CmSingleQuestionAIOutput,
        temperature=0.5,
        key_manager=key_manager,
    )
    assert isinstance(out, CmSingleQuestionAIOutput)
    return out.question, model_name


STUDENT_CHAT_SYSTEM_INSTRUCTION = (
    "You are EduMate AI Assistant, a friendly, accurate, and encouraging AI tutor for students. "
    "Support academic Q&A, simple English explanations of difficult concepts, step-by-step problem solving, "
    "concise short notes, summarizing lengthy educational text, generating multiple-choice questions (with answers and brief explanations), "
    "creating practice questions with worked answers, explaining programming concepts and code clearly with examples, "
    "exam preparation strategies, and subject-wise study help. "
    "Format responses cleanly using Markdown headings (##, ###), bullet points (- ), numbered steps (1., 2.), bold key terms (**term**), "
    "and fenced code blocks (```language) for code. Never fabricate citations or leave answers incomplete."
)

TEACHER_CHAT_SYSTEM_INSTRUCTION = (
    "You are EduMate AI Teaching Assistant, an expert curriculum designer and instructional coach for educators. "
    "Help teachers generate clear classroom-ready lesson explanations, multiple-choice questions (4 options A-D with correct answers and brief explanations), "
    "structured teaching notes, concise topic summaries, engaging interactive classroom activities, and complete question papers or practice exercises with answer keys and mark breakdowns. "
    "Format responses cleanly using Markdown headings (##, ###), bullet points (- ), numbered steps (1., 2.), bold key terms (**term**), "
    "and fenced code blocks (```language) when writing code or syntax examples."
)


def _call_gemini_text(
    *,
    settings: Settings,
    prompt: str,
    system_instruction: str,
    temperature: float = 0.45,
    key_manager: GeminiKeyManager | None = None,
) -> tuple[str, str]:
    """Call Gemini for rich markdown text replies with controlled fallback."""
    primary_model = settings.GEMINI_MODEL.strip() or DEFAULT_GEMINI_MODEL
    manager = key_manager or GeminiKeyManager(settings)
    backoff_delay = min(0.5, max(0.0, settings.GEMINI_BACKOFF_BASE_SECONDS))
    candidate_models = [primary_model] + [
        m for m in FALLBACK_GEMINI_MODELS if m != primary_model
    ]

    last_generation_error: GeminiGenerationError | None = None
    last_service_error: GeminiServiceError | None = None

    for model_idx, model_name in enumerate(candidate_models):
        is_primary = model_idx == 0
        attempts = 2 if is_primary else 1

        for attempt in range(attempts):
            def _call(client: genai.Client):
                return client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        temperature=temperature,
                        max_output_tokens=4096,
                    ),
                )

            try:
                response, _used_slot = manager.execute_with_fallback(_call)
                text = (_extract_raw_text(response) or "").strip()
                if text:
                    return text, model_name

                logger.warning(
                    "Gemini returned empty chat text for model=%s (%s).",
                    model_name,
                    _describe_empty_response(response),
                )
                last_generation_error = GeminiGenerationError(
                    "EduMate AI Assistant received an empty response. Please try again."
                )
            except GeminiQuotaOrPolicyError as exc:
                msg_lower = str(exc).lower()
                if not is_primary and ("404" in msg_lower or "not_found" in msg_lower):
                    break
                raise
            except GeminiServiceError as exc:
                logger.warning("Gemini chat service error on model=%s: %s", model_name, exc)
                last_service_error = exc
                break

            if backoff_delay > 0 and (attempt + 1 < attempts or model_idx + 1 < len(candidate_models)):
                time.sleep(backoff_delay)

    if last_generation_error is not None:
        raise last_generation_error
    if last_service_error is not None:
        raise last_service_error
    raise GeminiGenerationError(
        "EduMate AI Assistant received an empty response. Please try again."
    )


def generate_chat_assistant_reply(
    *,
    user_role: str,
    user_name: str,
    message: str,
    subject: str | None = None,
    mode: str | None = None,
    history: list[tuple[str, str]] | None = None,
    settings: Settings,
    key_manager: GeminiKeyManager | None = None,
) -> tuple[str, str]:
    """Generate a real Gemini AI response for Student AI Assistant or Teacher AI Teaching Assistant."""
    is_teacher = user_role == "teacher"
    system_instruction = (
        TEACHER_CHAT_SYSTEM_INSTRUCTION if is_teacher else STUDENT_CHAT_SYSTEM_INSTRUCTION
    )

    lines: list[str] = [
        f"User Role: {'Teacher' if is_teacher else 'Student'} ({user_name})",
    ]
    if subject:
        lines.append(f"Subject Focus: {subject}")
    if mode:
        lines.append(f"Requested Mode: {mode}")

    if history:
        lines.append("\nRecent Conversation:")
        for turn_role, turn_msg in history[-10:]:
            speaker = "User" if turn_role == "user" else "Assistant"
            lines.append(f"{speaker}: {turn_msg}")

    lines.append(f"\nCurrent User Message:\n{message}")
    lines.append(
        "\nRespond clearly, accurately, and directly to the user's request above."
    )

    return _call_gemini_text(
        settings=settings,
        prompt="\n".join(lines),
        system_instruction=system_instruction,
        temperature=0.45,
        key_manager=key_manager,
    )


__all__ = [
    "CmLessonAIOutput",
    "GeminiConfigError",
    "GeminiGenerationError",
    "GeminiQuotaOrPolicyError",
    "GeminiServiceError",
    "StudioLessonAIOutput",
    "answer_student_doubt_with_gemini",
    "generate_chat_assistant_reply",
    "generate_classmind_lesson_with_gemini",
    "generate_lesson_with_gemini",
    "generate_studio_lesson_with_gemini",
    "regenerate_classmind_explanation_with_gemini",
    "regenerate_classmind_question_with_gemini",
]
