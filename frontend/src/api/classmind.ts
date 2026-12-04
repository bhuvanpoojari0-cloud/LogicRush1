import { apiFetch, extractApiError } from "./client";
import type {
  CmAttemptResult,
  CmCheckAnswerResponse,
  CmGeneratedLessonDraft,
  CmLessonLevelContent,
  CmLessonTeacher,
  CmQuestionDraft,
  CmStudentJoinResponse,
  CmStudentLessonDetail,
  CmStudentSubjectDetail,
  CmSubject,
  CmTeacherPerformanceResponse,
  LevelOption,
  OptionLetter,
  SemesterOption,
  StudentGroupOption,
} from "../types/classmind";

export async function listCmSubjects(
  signal?: AbortSignal
): Promise<CmSubject[]> {
  const res = await apiFetch("/api/v1/cm/subjects", { method: "GET", signal });
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Unable to load subjects"));
  }
  return (await res.json()) as CmSubject[];
}

export async function createCmSubject(payload: {
  name: string;
  student_group: StudentGroupOption;
  engineering_branch?: string | null;
  semester?: SemesterOption | null;
}): Promise<CmSubject> {
  const res = await apiFetch("/api/v1/cm/subjects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Unable to create subject"));
  }
  return (await res.json()) as CmSubject;
}

export async function regenerateCmSubjectCode(
  subjectId: string
): Promise<CmSubject> {
  const res = await apiFetch(
    `/api/v1/cm/subjects/${encodeURIComponent(subjectId)}/regenerate-code`,
    { method: "POST" }
  );
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Unable to regenerate subject code")
    );
  }
  return (await res.json()) as CmSubject;
}

export async function generateCmLesson(
  payload: {
    student_group: StudentGroupOption;
    semester?: SemesterOption | null;
    subject_id: string;
    topic_name: string;
    question_count: number;
  },
  signal?: AbortSignal
): Promise<CmGeneratedLessonDraft> {
  const res = await apiFetch("/api/v1/cm/lessons/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Lesson generation failed"));
  }
  return (await res.json()) as CmGeneratedLessonDraft;
}

export async function regenerateCmExplanation(payload: {
  student_group: StudentGroupOption;
  semester?: SemesterOption | null;
  subject_name: string;
  topic_name: string;
  level: LevelOption;
}): Promise<{ level: LevelOption; explanation: string; model: string }> {
  const res = await apiFetch("/api/v1/cm/lessons/regenerate-explanation", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Unable to regenerate explanation")
    );
  }
  return (await res.json()) as {
    level: LevelOption;
    explanation: string;
    model: string;
  };
}

export async function regenerateCmQuestion(payload: {
  student_group: StudentGroupOption;
  semester?: SemesterOption | null;
  subject_name: string;
  topic_name: string;
  level: LevelOption;
  explanation: string;
  existing_questions: string[];
}): Promise<{ level: LevelOption; question: CmQuestionDraft; model: string }> {
  const res = await apiFetch("/api/v1/cm/lessons/regenerate-question", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Unable to regenerate question")
    );
  }
  return (await res.json()) as {
    level: LevelOption;
    question: CmQuestionDraft;
    model: string;
  };
}

export async function publishCmLesson(payload: {
  student_group: StudentGroupOption;
  semester?: SemesterOption | null;
  subject_id: string;
  topic_name: string;
  levels: Record<LevelOption, CmLessonLevelContent>;
}): Promise<CmLessonTeacher> {
  const res = await apiFetch("/api/v1/cm/lessons", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Unable to publish lesson"));
  }
  return (await res.json()) as CmLessonTeacher;
}

export async function listCmLessons(
  subjectId?: string,
  signal?: AbortSignal
): Promise<CmLessonTeacher[]> {
  const qs = subjectId ? `?subject_id=${encodeURIComponent(subjectId)}` : "";
  const res = await apiFetch(`/api/v1/cm/lessons${qs}`, {
    method: "GET",
    signal,
  });
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Unable to load lessons"));
  }
  return (await res.json()) as CmLessonTeacher[];
}

export async function getCmPerformance(
  filters: {
    subjectId?: string;
    lessonId?: string;
    level?: LevelOption | "";
  },
  signal?: AbortSignal
): Promise<CmTeacherPerformanceResponse> {
  const params = new URLSearchParams();
  if (filters.subjectId) params.set("subject_id", filters.subjectId);
  if (filters.lessonId) params.set("lesson_id", filters.lessonId);
  if (filters.level) params.set("level", filters.level);
  const qs = params.toString() ? `?${params.toString()}` : "";
  const res = await apiFetch(`/api/v1/cm/performance${qs}`, {
    method: "GET",
    signal,
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Unable to load student performance")
    );
  }
  return (await res.json()) as CmTeacherPerformanceResponse;
}

export async function studentJoinSubjectByCode(payload: {
  student_name: string;
  subject_code: string;
}): Promise<CmStudentJoinResponse> {
  const res = await apiFetch("/api/v1/cm/student/join-by-code", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Could not join subject with that code")
    );
  }
  return (await res.json()) as CmStudentJoinResponse;
}

export async function selectStudentSubjectLevel(
  subjectId: string,
  level: LevelOption
): Promise<CmSubject> {
  const res = await apiFetch(
    `/api/v1/cm/student/subjects/${encodeURIComponent(subjectId)}/level`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ level }),
    }
  );
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Unable to save selected level")
    );
  }
  return (await res.json()) as CmSubject;
}

export async function listStudentJoinedSubjects(
  signal?: AbortSignal
): Promise<CmSubject[]> {
  const res = await apiFetch("/api/v1/cm/student/subjects", {
    method: "GET",
    signal,
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Unable to load joined subjects")
    );
  }
  return (await res.json()) as CmSubject[];
}

export async function listStudentSubjectLessons(
  subjectId: string,
  signal?: AbortSignal
): Promise<CmStudentSubjectDetail> {
  const res = await apiFetch(
    `/api/v1/cm/student/subjects/${encodeURIComponent(subjectId)}/lessons`,
    { method: "GET", signal }
  );
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Unable to load lessons"));
  }
  return (await res.json()) as CmStudentSubjectDetail;
}

export async function getStudentLessonDetail(
  lessonId: string,
  level?: LevelOption,
  signal?: AbortSignal
): Promise<CmStudentLessonDetail> {
  const qs = level ? `?level=${encodeURIComponent(level)}` : "";
  const res = await apiFetch(
    `/api/v1/cm/student/lessons/${encodeURIComponent(lessonId)}${qs}`,
    { method: "GET", signal }
  );
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Unable to open lesson"));
  }
  return (await res.json()) as CmStudentLessonDetail;
}

export async function markCmLessonRead(
  lessonId: string,
  level?: LevelOption
): Promise<{ has_read: boolean; level: LevelOption }> {
  const qs = level ? `?level=${encodeURIComponent(level)}` : "";
  const res = await apiFetch(
    `/api/v1/cm/student/lessons/${encodeURIComponent(lessonId)}/mark-read${qs}`,
    { method: "POST" }
  );
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Unable to mark explanation as read")
    );
  }
  return (await res.json()) as { has_read: boolean; level: LevelOption };
}

export async function checkCmSingleAnswer(
  lessonId: string,
  payload: {
    level?: LevelOption;
    question_id: string;
    selected_option: OptionLetter;
  }
): Promise<CmCheckAnswerResponse> {
  const res = await apiFetch(
    `/api/v1/cm/student/lessons/${encodeURIComponent(lessonId)}/check-answer`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Unable to check answer"));
  }
  return (await res.json()) as CmCheckAnswerResponse;
}

export async function submitCmQuiz(
  lessonId: string,
  answers: { question_id: string; selected_option: OptionLetter }[],
  level?: LevelOption
): Promise<CmAttemptResult> {
  const res = await apiFetch(
    `/api/v1/cm/student/lessons/${encodeURIComponent(lessonId)}/submit`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ level, answers }),
    }
  );
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Unable to submit quiz"));
  }
  return (await res.json()) as CmAttemptResult;
}
