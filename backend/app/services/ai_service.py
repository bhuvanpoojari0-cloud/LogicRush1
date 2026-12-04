from google.genai import types
from pydantic import BaseModel, ValidationError

from app.core.config import Settings
from app.schemas.lesson import (
    GeneratedLessonContent,
    LessonGenerateRequest,
    StudentDoubtContent,
    StudentDoubtRequest,
)
from app.services.gemini_key_manager import (
    GeminiConfigError,
    GeminiKeyManager,
    GeminiQuotaOrPolicyError,
    GeminiServiceError,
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


def _call_gemini_structured(
    *,
    settings: Settings,
    prompt: str,
    system_instruction: str,
    schema: type[BaseModel],
    temperature: float,
    key_manager: GeminiKeyManager | None = None,
):
    model_name = settings.GEMINI_MODEL.strip() or "gemini-2.5-flash"
    manager = key_manager or GeminiKeyManager(settings)

    response, _used_slot = manager.execute_with_fallback(
        lambda client: client.models.generate_content(
            model=model_name,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=temperature,
                response_mime_type="application/json",
                response_schema=schema,
            ),
        )
    )

    raw_text = getattr(response, "text", None)
    if not raw_text or not raw_text.strip():
        raise GeminiGenerationError(
            "Gemini returned an empty response instead of structured JSON."
        )

    cleaned_json = _strip_code_fences(raw_text)
    try:
        validated = schema.model_validate_json(cleaned_json)
    except ValidationError as exc:
        raise GeminiGenerationError(
            f"Generated AI output failed schema validation: {exc.errors()[0]['msg']}"
        ) from exc

    return validated, model_name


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


__all__ = [
    "GeminiConfigError",
    "GeminiGenerationError",
    "GeminiQuotaOrPolicyError",
    "GeminiServiceError",
    "answer_student_doubt_with_gemini",
    "generate_lesson_with_gemini",
]
