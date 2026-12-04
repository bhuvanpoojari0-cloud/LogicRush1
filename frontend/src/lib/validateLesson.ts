import type {
  DifficultyKey,
  DifficultyLevelContent,
  GeneratedLessonContent,
  LessonGenerateResponse,
  MCQItem,
  StudentDifficultyLevelContent,
  StudentLessonContent,
  StudentMCQPrompt,
} from "../types/lesson";

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function assertRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Invalid lesson payload: ${label} must be an object.`);
  }
  return value as Record<string, unknown>;
}

function validateMcq(raw: unknown, level: string, index: number): MCQItem {
  const obj = assertRecord(raw, `${level}.mcqs[${index}]`);
  if (!isNonEmptyString(obj.question)) {
    throw new Error(`Invalid MCQ in ${level} #${index + 1}: missing question.`);
  }
  if (!Array.isArray(obj.options) || obj.options.length !== 4) {
    throw new Error(
      `Invalid MCQ in ${level} #${index + 1}: expected exactly 4 options.`
    );
  }
  const options = obj.options.map((opt, optIdx) => {
    if (!isNonEmptyString(opt)) {
      throw new Error(
        `Invalid MCQ in ${level} #${index + 1}: option ${optIdx + 1} is empty.`
      );
    }
    return opt.trim();
  });

  if (!isNonEmptyString(obj.correct_answer)) {
    throw new Error(
      `Invalid MCQ in ${level} #${index + 1}: missing correct_answer.`
    );
  }
  const correctAnswer = obj.correct_answer.trim();
  if (!options.includes(correctAnswer)) {
    throw new Error(
      `Invalid MCQ in ${level} #${index + 1}: correct_answer must match one of the 4 options.`
    );
  }
  if (!isNonEmptyString(obj.explanation)) {
    throw new Error(
      `Invalid MCQ in ${level} #${index + 1}: missing explanation.`
    );
  }

  return {
    question: obj.question.trim(),
    options,
    correct_answer: correctAnswer,
    explanation: obj.explanation.trim(),
  };
}

function validateDifficulty(
  raw: unknown,
  level: DifficultyKey
): DifficultyLevelContent {
  const obj = assertRecord(raw, level);
  if (!isNonEmptyString(obj.explanation)) {
    throw new Error(`Invalid ${level} section: missing explanation.`);
  }
  if (!Array.isArray(obj.questions) || obj.questions.length === 0) {
    throw new Error(`Invalid ${level} section: missing practice questions.`);
  }
  const questions = obj.questions.filter(isNonEmptyString).map((q) => q.trim());
  if (questions.length === 0) {
    throw new Error(`Invalid ${level} section: questions cannot be empty.`);
  }

  if (!Array.isArray(obj.mcqs) || obj.mcqs.length !== 5) {
    throw new Error(
      `Invalid ${level} section: expected exactly 5 MCQs, received ${
        Array.isArray(obj.mcqs) ? obj.mcqs.length : 0
      }.`
    );
  }

  return {
    explanation: obj.explanation.trim(),
    questions,
    mcqs: obj.mcqs.map((mcq, idx) => validateMcq(mcq, level, idx)),
  };
}

export function validateLessonContent(raw: unknown): GeneratedLessonContent {
  const obj = assertRecord(raw, "content");

  if (!isNonEmptyString(obj.simple_summary)) {
    throw new Error("Generated lesson is missing a simple summary.");
  }
  if (!isNonEmptyString(obj.detailed_explanation)) {
    throw new Error("Generated lesson is missing a detailed explanation.");
  }
  if (
    !Array.isArray(obj.important_definitions) ||
    obj.important_definitions.length === 0
  ) {
    throw new Error("Generated lesson is missing important definitions.");
  }
  if (!Array.isArray(obj.key_points) || obj.key_points.length === 0) {
    throw new Error("Generated lesson is missing key points.");
  }
  if (
    !Array.isArray(obj.real_world_examples) ||
    obj.real_world_examples.length === 0
  ) {
    throw new Error("Generated lesson is missing real-world examples.");
  }
  if (
    !Array.isArray(obj.learning_objectives) ||
    obj.learning_objectives.length === 0
  ) {
    throw new Error("Generated lesson is missing learning objectives.");
  }
  if (
    !Array.isArray(obj.assessment_questions) ||
    obj.assessment_questions.length === 0
  ) {
    throw new Error("Generated lesson is missing assessment questions.");
  }

  return {
    simple_summary: obj.simple_summary.trim(),
    detailed_explanation: obj.detailed_explanation.trim(),
    important_definitions: obj.important_definitions.map((item, idx) => {
      const rec = assertRecord(item, `important_definitions[${idx}]`);
      if (!isNonEmptyString(rec.term) || !isNonEmptyString(rec.definition)) {
        throw new Error(`Invalid definition at index ${idx}.`);
      }
      return { term: rec.term.trim(), definition: rec.definition.trim() };
    }),
    key_points: obj.key_points.filter(isNonEmptyString).map((p) => p.trim()),
    real_world_examples: obj.real_world_examples.map((item, idx) => {
      const rec = assertRecord(item, `real_world_examples[${idx}]`);
      if (!isNonEmptyString(rec.title) || !isNonEmptyString(rec.description)) {
        throw new Error(`Invalid real-world example at index ${idx}.`);
      }
      return { title: rec.title.trim(), description: rec.description.trim() };
    }),
    learning_objectives: obj.learning_objectives
      .filter(isNonEmptyString)
      .map((o) => o.trim()),
    assessment_questions: obj.assessment_questions.map((item, idx) => {
      const rec = assertRecord(item, `assessment_questions[${idx}]`);
      if (
        !isNonEmptyString(rec.question) ||
        !isNonEmptyString(rec.expected_answer)
      ) {
        throw new Error(`Invalid assessment question at index ${idx}.`);
      }
      return {
        question: rec.question.trim(),
        expected_answer: rec.expected_answer.trim(),
      };
    }),
    easy: validateDifficulty(obj.easy, "easy"),
    intermediate: validateDifficulty(obj.intermediate, "intermediate"),
    hard: validateDifficulty(obj.hard, "hard"),
  };
}

function validateStudentDifficulty(
  raw: unknown,
  level: DifficultyKey
): StudentDifficultyLevelContent {
  const obj = assertRecord(raw, level);
  if (!isNonEmptyString(obj.explanation)) {
    throw new Error(`Invalid ${level} section: missing explanation.`);
  }
  const questions = Array.isArray(obj.questions)
    ? obj.questions.filter(isNonEmptyString).map((q) => q.trim())
    : [];
  if (questions.length === 0) {
    throw new Error(`Invalid ${level} section: missing practice questions.`);
  }
  if (!Array.isArray(obj.mcqs) || obj.mcqs.length !== 5) {
    throw new Error(`Invalid ${level} section: expected 5 MCQs.`);
  }
  const mcqs: StudentMCQPrompt[] = obj.mcqs.map((rawMcq, idx) => {
    const mcq = assertRecord(rawMcq, `${level}.mcqs[${idx}]`);
    if (!isNonEmptyString(mcq.question)) {
      throw new Error(`Invalid MCQ in ${level} #${idx + 1}.`);
    }
    if (!Array.isArray(mcq.options) || mcq.options.length !== 4) {
      throw new Error(`Invalid MCQ options in ${level} #${idx + 1}.`);
    }
    return {
      question: mcq.question.trim(),
      options: mcq.options.map((o) => String(o).trim()),
    };
  });

  return {
    explanation: obj.explanation.trim(),
    questions,
    mcqs,
  };
}

export function validateStudentLessonContent(
  raw: unknown
): StudentLessonContent {
  const obj = assertRecord(raw, "content");
  if (
    !isNonEmptyString(obj.simple_summary) ||
    !isNonEmptyString(obj.detailed_explanation)
  ) {
    throw new Error("Lesson content is missing summary or explanation.");
  }

  return {
    simple_summary: obj.simple_summary.trim(),
    detailed_explanation: obj.detailed_explanation.trim(),
    important_definitions: Array.isArray(obj.important_definitions)
      ? obj.important_definitions.map((item, idx) => {
          const rec = assertRecord(item, `important_definitions[${idx}]`);
          return {
            term: String(rec.term ?? "").trim(),
            definition: String(rec.definition ?? "").trim(),
          };
        })
      : [],
    key_points: Array.isArray(obj.key_points)
      ? obj.key_points.filter(isNonEmptyString).map((p) => p.trim())
      : [],
    real_world_examples: Array.isArray(obj.real_world_examples)
      ? obj.real_world_examples.map((item, idx) => {
          const rec = assertRecord(item, `real_world_examples[${idx}]`);
          return {
            title: String(rec.title ?? "").trim(),
            description: String(rec.description ?? "").trim(),
          };
        })
      : [],
    learning_objectives: Array.isArray(obj.learning_objectives)
      ? obj.learning_objectives.filter(isNonEmptyString).map((o) => o.trim())
      : [],
    assessment_questions: Array.isArray(obj.assessment_questions)
      ? obj.assessment_questions.map((item, idx) => {
          const rec = assertRecord(item, `assessment_questions[${idx}]`);
          return {
            question: String(rec.question ?? "").trim(),
            expected_answer: String(rec.expected_answer ?? "").trim(),
          };
        })
      : [],
    easy: validateStudentDifficulty(obj.easy, "easy"),
    intermediate: validateStudentDifficulty(obj.intermediate, "intermediate"),
    hard: validateStudentDifficulty(obj.hard, "hard"),
  };
}

/**
 * Validates the structured lesson response from the backend before displaying it.
 */
export function validateGeneratedLessonResponse(
  raw: unknown
): LessonGenerateResponse {
  const obj = assertRecord(raw, "response");
  const metadata = assertRecord(obj.metadata, "metadata");

  if (
    !isNonEmptyString(metadata.grade_or_semester) ||
    !isNonEmptyString(metadata.subject) ||
    !isNonEmptyString(metadata.topic_name)
  ) {
    throw new Error("Invalid lesson metadata returned by server.");
  }

  const content = validateLessonContent(obj.content);

  return {
    metadata: {
      grade_or_semester: metadata.grade_or_semester.trim(),
      subject: metadata.subject.trim(),
      topic_name: metadata.topic_name.trim(),
      subtopics: Array.isArray(metadata.subtopics)
        ? metadata.subtopics.filter(isNonEmptyString).map((s) => s.trim())
        : [],
      learning_objectives: Array.isArray(metadata.learning_objectives)
        ? metadata.learning_objectives
            .filter(isNonEmptyString)
            .map((o) => o.trim())
        : [],
    },
    content,
    model: isNonEmptyString(obj.model) ? obj.model : "gemini",
    generated_at: isNonEmptyString(obj.generated_at)
      ? obj.generated_at
      : new Date().toISOString(),
  };
}
