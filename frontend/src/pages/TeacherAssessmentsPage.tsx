import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Award,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  HelpCircle,
  Loader2,
  Plus,
  RefreshCw,
  Users,
  X,
} from "lucide-react";
import {
  createAssignment,
  gradeSubmission,
  listAssignmentSubmissions,
  listTeacherAssignments,
  listTeacherQuizAttempts,
  listTeacherQuizzes,
} from "../api/assessments";
import { listLessons } from "../api/lessons";
import { useToast } from "../components/ui/ToastProvider";
import type {
  AssignmentResponse,
  AssignmentSubmissionResponse,
  QuizAttemptResponse,
  TeacherQuizSummary,
} from "../types/assessment";
import type { DifficultyKey, LessonSavedResponse } from "../types/lesson";

type AssessmentTab = "quizzes" | "assignments";

export function TeacherAssessmentsPage() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<AssessmentTab>("quizzes");
  const [lessons, setLessons] = useState<LessonSavedResponse[]>([]);
  const [quizzes, setQuizzes] = useState<TeacherQuizSummary[]>([]);
  const [assignments, setAssignments] = useState<AssignmentResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Quiz viewer state
  const [quizDifficultyMap, setQuizDifficultyMap] = useState<
    Record<number, DifficultyKey>
  >({});
  const [attemptsModal, setAttemptsModal] = useState<{
    open: boolean;
    loading: boolean;
    topic: string;
    attempts: QuizAttemptResponse[];
    error: string | null;
  }>({ open: false, loading: false, topic: "", attempts: [], error: null });

  // Create assignment form state
  const [lessonId, setLessonId] = useState<number>(0);
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [maxMarks, setMaxMarks] = useState("25");
  const [dueAt, setDueAt] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);

  // Submissions grading modal state
  const [gradingModal, setGradingModal] = useState<{
    open: boolean;
    loading: boolean;
    assignment: AssignmentResponse | null;
    submissions: AssignmentSubmissionResponse[];
    error: string | null;
  }>({
    open: false,
    loading: false,
    assignment: null,
    submissions: [],
    error: null,
  });
  const [markInputs, setMarkInputs] = useState<Record<number, string>>({});
  const [feedbackInputs, setFeedbackInputs] = useState<Record<number, string>>(
    {}
  );
  const [savingGradeId, setSavingGradeId] = useState<number | null>(null);

  const loadAll = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [lessonList, quizList, assignmentList] = await Promise.all([
        listLessons(signal),
        listTeacherQuizzes(signal),
        listTeacherAssignments(signal),
      ]);
      setLessons(lessonList);
      setQuizzes(quizList);
      setAssignments(assignmentList);
      if (lessonList.length > 0) {
        setLessonId((prev) => (prev > 0 ? prev : lessonList[0].id));
      }
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Could not load quizzes and assignments."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadAll(controller.signal);
    return () => controller.abort();
  }, [loadAll]);

  const handleViewAttempts = async (lessonIdTarget: number, topic: string) => {
    setAttemptsModal({
      open: true,
      loading: true,
      topic,
      attempts: [],
      error: null,
    });
    try {
      const data = await listTeacherQuizAttempts({ lessonId: lessonIdTarget });
      setAttemptsModal({
        open: true,
        loading: false,
        topic,
        attempts: data,
        error: null,
      });
    } catch (error: unknown) {
      setAttemptsModal({
        open: true,
        loading: false,
        topic,
        attempts: [],
        error:
          error instanceof Error
            ? error.message
            : "Could not load quiz attempts.",
      });
    }
  };

  const handleCreateAssignment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setCreateSuccess(null);

    const parsedMarks = Number(maxMarks);
    if (!lessonId) {
      setErrorMessage("Please select a saved lesson first.");
      return;
    }
    if (!title.trim() || !instructions.trim() || !dueAt) {
      setErrorMessage(
        "Please fill in the title, instructions, marks, and deadline."
      );
      return;
    }
    if (!Number.isInteger(parsedMarks) || parsedMarks <= 0) {
      setErrorMessage("Marks must be a positive whole number.");
      return;
    }

    setIsCreating(true);
    try {
      const created = await createAssignment({
        lesson_id: lessonId,
        title: title.trim(),
        instructions: instructions.trim(),
        max_marks: parsedMarks,
        due_at: new Date(dueAt).toISOString(),
      });
      setAssignments((prev) => [created, ...prev]);
      setTitle("");
      setInstructions("");
      setCreateSuccess(`Assignment "${created.title}" created.`);
      showToast(`Assignment "${created.title}" created.`, "success");
    } catch (error: unknown) {
      const msg =
        error instanceof Error
          ? error.message
          : "Could not create assignment.";
      setErrorMessage(msg);
      showToast(msg, "error");
    } finally {
      setIsCreating(false);
    }
  };

  const handleOpenGrading = async (assignment: AssignmentResponse) => {
    setGradingModal({
      open: true,
      loading: true,
      assignment,
      submissions: [],
      error: null,
    });
    try {
      const subs = await listAssignmentSubmissions(assignment.id);
      const nextMarks: Record<number, string> = {};
      const nextFeedback: Record<number, string> = {};
      for (const s of subs) {
        nextMarks[s.id] =
          s.marks_awarded !== null ? String(s.marks_awarded) : "";
        nextFeedback[s.id] = s.feedback ?? "";
      }
      setMarkInputs(nextMarks);
      setFeedbackInputs(nextFeedback);
      setGradingModal({
        open: true,
        loading: false,
        assignment,
        submissions: subs,
        error: null,
      });
    } catch (error: unknown) {
      setGradingModal({
        open: true,
        loading: false,
        assignment,
        submissions: [],
        error:
          error instanceof Error
            ? error.message
            : "Could not load submissions.",
      });
    }
  };

  const handleSaveGrade = async (submission: AssignmentSubmissionResponse) => {
    const rawMark = markInputs[submission.id] ?? "";
    const parsedMark = Number(rawMark);
    if (
      rawMark.trim() === "" ||
      !Number.isInteger(parsedMark) ||
      parsedMark < 0 ||
      parsedMark > submission.max_marks
    ) {
      setGradingModal((prev) => ({
        ...prev,
        error: `Marks must be an integer between 0 and ${submission.max_marks}.`,
      }));
      return;
    }

    setSavingGradeId(submission.id);
    setGradingModal((prev) => ({ ...prev, error: null }));
    try {
      const updated = await gradeSubmission(submission.id, {
        marks_awarded: parsedMark,
        feedback: (feedbackInputs[submission.id] ?? "").trim() || null,
      });
      setGradingModal((prev) => ({
        ...prev,
        submissions: prev.submissions.map((item) =>
          item.id === submission.id ? updated : item
        ),
      }));
      showToast(`Saved grade (${updated.marks_awarded}/${updated.max_marks})`, "success");
      await loadAll();
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Could not save grade.";
      setGradingModal((prev) => ({
        ...prev,
        error: msg,
      }));
      showToast(msg, "error");
    } finally {
      setSavingGradeId(null);
    }
  };

  return (
    <section className="relative bg-slate-50/70 py-10 sm:py-14 min-h-[calc(100vh-4.5rem)]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3.5 py-1 text-xs font-semibold text-indigo-700 shadow-2xs">
              <ClipboardCheck className="h-3.5 w-3.5" />
              <span>Teacher Assessments</span>
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
              Quizzes, Assignments &amp; Grading
            </h1>
            <p className="max-w-2xl text-sm sm:text-base text-slate-600">
              Review all AI-generated lesson quizzes, inspect student quiz
              attempts, create written assignments, and grade submissions.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw
              className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>

        {/* Main Tabs */}
        <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveTab("quizzes")}
            className={`rounded-xl px-5 py-2.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === "quizzes"
                ? "bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Generated Quizzes ({quizzes.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("assignments")}
            className={`rounded-xl px-5 py-2.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === "assignments"
                ? "bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Assignments &amp; Grading ({assignments.length})
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs sm:text-sm text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {isLoading ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-indigo-600" />
          </div>
        ) : activeTab === "quizzes" ? (
          quizzes.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white/85 p-12 text-center space-y-2">
              <HelpCircle className="mx-auto h-8 w-8 text-slate-400" />
              <h2 className="font-display text-lg font-bold text-slate-900">
                No Generated Quizzes Found
              </h2>
              <p className="text-sm text-slate-500">
                Save a generated lesson first to inspect its Easy, Intermediate,
                and Hard quizzes here.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {quizzes.map((quiz) => {
                const selectedLevel =
                  quizDifficultyMap[quiz.lesson_id] ?? "easy";
                const levelData = quiz[selectedLevel];

                return (
                  <article
                    key={quiz.lesson_id}
                    className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-lg shadow-slate-900/5 space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700">
                          <span>{quiz.grade_or_semester}</span>
                          <span>•</span>
                          <span>{quiz.subject}</span>
                        </div>
                        <h2 className="mt-1 font-display text-xl font-bold text-slate-900">
                          {quiz.topic_name}
                        </h2>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex rounded-xl bg-slate-100 p-1">
                          {(["easy", "intermediate", "hard"] as DifficultyKey[]).map(
                            (lvl) => (
                              <button
                                key={lvl}
                                type="button"
                                onClick={() =>
                                  setQuizDifficultyMap((prev) => ({
                                    ...prev,
                                    [quiz.lesson_id]: lvl,
                                  }))
                                }
                                className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize transition-all cursor-pointer ${
                                  selectedLevel === lvl
                                    ? "bg-white text-indigo-700 shadow-2xs"
                                    : "text-slate-600 hover:text-slate-900"
                                }`}
                              >
                                {lvl}
                              </button>
                            )
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            void handleViewAttempts(
                              quiz.lesson_id,
                              quiz.topic_name
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                        >
                          <Users className="h-3.5 w-3.5" />
                          <span>Student Attempts ({quiz.attempts_count})</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {levelData.mcqs.map((mcq, idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-2.5"
                        >
                          <div className="text-sm font-semibold text-slate-900">
                            {idx + 1}. {mcq.question}
                          </div>
                          <ul className="space-y-1 text-xs">
                            {mcq.options.map((opt) => (
                              <li
                                key={opt}
                                className={`rounded-lg px-2.5 py-1.5 ${
                                  opt === mcq.correct_answer
                                    ? "bg-emerald-100/80 font-semibold text-emerald-900"
                                    : "bg-white text-slate-600"
                                }`}
                              >
                                {opt}
                              </li>
                            ))}
                          </ul>
                          <p className="text-[11px] text-slate-500">
                            <span className="font-semibold text-slate-700">
                              Explanation:{" "}
                            </span>
                            {mcq.explanation}
                          </p>
                        </div>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Create Assignment Form */}
            <form
              onSubmit={handleCreateAssignment}
              className="lg:col-span-5 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-lg shadow-slate-900/5 space-y-4"
            >
              <div className="space-y-1">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Create Assignment
                </h2>
                <p className="text-xs text-slate-500">
                  Attach a written assignment with marks and deadline to a
                  saved lesson.
                </p>
              </div>

              <div>
                <label
                  htmlFor="assign-lesson"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Lesson
                </label>
                <select
                  id="assign-lesson"
                  value={lessonId}
                  onChange={(e) => setLessonId(Number(e.target.value))}
                  disabled={lessons.length === 0 || isCreating}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                >
                  {lessons.length === 0 ? (
                    <option value={0}>No saved lessons available</option>
                  ) : (
                    lessons.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.subject} — {l.topic_name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="assign-title"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Assignment Title
                </label>
                <input
                  id="assign-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Force & Motion Case Study"
                  disabled={isCreating}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="assign-instructions"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Assignment Instructions
                </label>
                <textarea
                  id="assign-instructions"
                  rows={4}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Provide clear expectations and prompt details..."
                  disabled={isCreating}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="assign-marks"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Total Marks
                  </label>
                  <input
                    id="assign-marks"
                    type="number"
                    min={1}
                    max={1000}
                    value={maxMarks}
                    onChange={(e) => setMaxMarks(e.target.value)}
                    disabled={isCreating}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="assign-due"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                  >
                    Deadline
                  </label>
                  <input
                    id="assign-due"
                    type="datetime-local"
                    value={dueAt}
                    onChange={(e) => setDueAt(e.target.value)}
                    disabled={isCreating}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {createSuccess && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{createSuccess}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isCreating || lessons.length === 0}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 hover:shadow-lg disabled:opacity-60 cursor-pointer"
              >
                {isCreating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Creating...</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>Create Assignment</span>
                  </>
                )}
              </button>
            </form>

            {/* Assignments List */}
            <div className="lg:col-span-7 space-y-4">
              {assignments.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-slate-300 bg-white/85 p-12 text-center space-y-2">
                  <FileText className="mx-auto h-8 w-8 text-slate-400" />
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    No Assignments Created Yet
                  </h3>
                  <p className="text-sm text-slate-500">
                    Use the form on the left to create your first written
                    assignment.
                  </p>
                </div>
              ) : (
                assignments.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-900/5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700">
                          <span>{item.subject}</span>
                          <span>•</span>
                          <span>{item.lesson_topic}</span>
                        </div>
                        <h3 className="mt-1 font-display text-lg font-bold text-slate-900">
                          {item.title}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                          {item.max_marks} Marks
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600">
                          <Calendar className="h-3.5 w-3.5" />
                          Due {new Date(item.due_at).toLocaleString()}
                        </span>
                      </div>
                    </div>

                    <p className="text-sm text-slate-600 whitespace-pre-line">
                      {item.instructions}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                      <span className="text-xs font-medium text-slate-500">
                        {item.submissions_count} submissions •{" "}
                        {item.graded_count} graded
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleOpenGrading(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:shadow-md cursor-pointer"
                      >
                        <Award className="h-3.5 w-3.5" />
                        <span>View Submissions &amp; Grade</span>
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Quiz Attempts Modal */}
      <AnimatePresence>
        {attemptsModal.open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-xs p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="w-full max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Student Quiz Attempts
                  </h3>
                  <p className="text-xs text-slate-500">{attemptsModal.topic}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setAttemptsModal({
                      open: false,
                      loading: false,
                      topic: "",
                      attempts: [],
                      error: null,
                    })
                  }
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {attemptsModal.loading && (
                <div className="py-8 text-center">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin text-indigo-600" />
                </div>
              )}

              {attemptsModal.error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  {attemptsModal.error}
                </div>
              )}

              {!attemptsModal.loading &&
                !attemptsModal.error &&
                attemptsModal.attempts.length === 0 && (
                  <p className="py-8 text-center text-sm text-slate-500">
                    No student quiz attempts recorded for this lesson yet.
                  </p>
                )}

              {!attemptsModal.loading && attemptsModal.attempts.length > 0 && (
                <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 rounded-2xl border border-slate-200">
                  {attemptsModal.attempts.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">
                          {a.student_name}{" "}
                          <span className="text-xs font-normal text-slate-500">
                            ({a.student_identifier})
                          </span>
                        </div>
                        <div className="text-xs capitalize text-slate-500">
                          {a.difficulty} quiz •{" "}
                          {new Date(a.submitted_at).toLocaleString()}
                        </div>
                      </div>
                      <span className="rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-1 font-display text-sm font-bold text-indigo-700">
                        {a.score}/{a.total_questions} ({a.percentage}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Assignment Submissions & Grading Modal */}
      <AnimatePresence>
        {gradingModal.open && gradingModal.assignment && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-xs p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Submissions: {gradingModal.assignment.title}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Max Marks: {gradingModal.assignment.max_marks}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setGradingModal({
                      open: false,
                      loading: false,
                      assignment: null,
                      submissions: [],
                      error: null,
                    })
                  }
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {gradingModal.error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  {gradingModal.error}
                </div>
              )}

              {gradingModal.loading ? (
                <div className="py-10 text-center">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin text-indigo-600" />
                </div>
              ) : gradingModal.submissions.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  No students have submitted this assignment yet.
                </p>
              ) : (
                <div className="overflow-y-auto space-y-4 pr-1">
                  {gradingModal.submissions.map((sub) => (
                    <div
                      key={sub.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-sm text-slate-900">
                            {sub.student_name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {sub.student_identifier} • Submitted{" "}
                            {new Date(sub.submitted_at).toLocaleString()}
                          </div>
                        </div>
                        {sub.marks_awarded !== null && (
                          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                            Graded: {sub.marks_awarded}/{sub.max_marks}
                          </span>
                        )}
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slate-800 whitespace-pre-line">
                        {sub.submission_text}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            Marks (0–{sub.max_marks})
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={sub.max_marks}
                            value={markInputs[sub.id] ?? ""}
                            onChange={(e) =>
                              setMarkInputs((prev) => ({
                                ...prev,
                                [sub.id]: e.target.value,
                              }))
                            }
                            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-6">
                          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            Feedback
                          </label>
                          <input
                            type="text"
                            value={feedbackInputs[sub.id] ?? ""}
                            onChange={(e) =>
                              setFeedbackInputs((prev) => ({
                                ...prev,
                                [sub.id]: e.target.value,
                              }))
                            }
                            placeholder="Optional feedback..."
                            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <button
                            type="button"
                            disabled={savingGradeId === sub.id}
                            onClick={() => void handleSaveGrade(sub)}
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:shadow-md disabled:opacity-60 cursor-pointer"
                          >
                            {savingGradeId === sub.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            <span>Save Grade</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
