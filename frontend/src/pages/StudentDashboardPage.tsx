import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  BookMarked,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  RefreshCw,
} from "lucide-react";
import {
  getStudentDashboard,
  joinLessonByCode,
  updateStudentProgress,
} from "../api/lessons";
import { StudentAssignmentsPanel } from "../components/student/StudentAssignmentsPanel";
import { StudentLessonWorkspace } from "../components/student/StudentLessonWorkspace";
import { useToast } from "../components/ui/ToastProvider";
import { useAuth } from "../context/AuthContext";
import type {
  StudentDashboardResponse,
  StudentLessonItem,
  StudentProgressUpdateRequest,
} from "../types/lesson";

export function StudentDashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [dashboard, setDashboard] = useState<StudentDashboardResponse | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const [joinCode, setJoinCode] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [selectedSubject, setSelectedSubject] = useState<string>("ALL");
  const [activeLessonId, setActiveLessonId] = useState<number | null>(null);
  const [isUpdatingProgress, setIsUpdatingProgress] = useState(false);

  const fetchDashboard = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setDashboardError(null);
    try {
      const data = await getStudentDashboard(signal);
      setDashboard(data);
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setDashboardError(
        error instanceof Error
          ? error.message
          : "Could not load your student dashboard."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchDashboard(controller.signal);
    return () => controller.abort();
  }, [fetchDashboard]);

  const handleJoinCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setJoinError(null);

    if (!joinCode.trim()) {
      setJoinError("Please enter a lesson joining code.");
      return;
    }

    setIsJoining(true);
    try {
      const joined = await joinLessonByCode({
        access_code: joinCode.trim(),
      });
      setJoinCode("");
      showToast(`Joined "${joined.topic_name}" (${joined.subject}).`, "success");
      await fetchDashboard();
      setActiveLessonId(joined.lesson_id);
    } catch (error: unknown) {
      const msg =
        error instanceof Error
          ? error.message
          : "Could not join lesson with that code.";
      setJoinError(msg);
      showToast(msg, "error");
    } finally {
      setIsJoining(false);
    }
  };

  const handleUpdateProgress = async (
    lessonId: number,
    patch: StudentProgressUpdateRequest
  ) => {
    setIsUpdatingProgress(true);
    setDashboardError(null);
    try {
      const updated = await updateStudentProgress(lessonId, patch);
      setDashboard((prev) => {
        if (!prev) return prev;
        const nextLessons = prev.lessons.map((item) =>
          item.lesson_id === lessonId ? { ...item, progress: updated } : item
        );
        return {
          ...prev,
          completed_lessons: nextLessons.filter((l) => l.progress.is_completed)
            .length,
          lessons: nextLessons,
        };
      });
      showToast("Lesson progress updated.", "success");
    } catch (error: unknown) {
      const msg =
        error instanceof Error
          ? error.message
          : "Could not update completion progress.";
      setDashboardError(msg);
      showToast(msg, "error");
    } finally {
      setIsUpdatingProgress(false);
    }
  };

  const filteredLessons = useMemo(() => {
    if (!dashboard) return [];
    if (selectedSubject === "ALL") return dashboard.lessons;
    return dashboard.lessons.filter((l) => l.subject === selectedSubject);
  }, [dashboard, selectedSubject]);

  const activeLesson: StudentLessonItem | null = useMemo(() => {
    if (!dashboard || activeLessonId === null) return null;
    return dashboard.lessons.find((l) => l.lesson_id === activeLessonId) ?? null;
  }, [dashboard, activeLessonId]);

  const averageProgress = useMemo(() => {
    if (!dashboard || dashboard.lessons.length === 0) return 0;
    const sum = dashboard.lessons.reduce(
      (acc, item) => acc + item.progress.progress_percent,
      0
    );
    return Math.round(sum / dashboard.lessons.length);
  }, [dashboard]);

  const displayName = dashboard?.student_name || user?.full_name || "Student";
  const displayEmail = dashboard?.student_identifier || user?.email || "";

  return (
    <section className="py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        {/* Student Profile Banner */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 p-6 sm:p-8 text-white shadow-xl shadow-indigo-900/15"
        >
          <div className="pointer-events-none absolute -right-14 -top-14 h-56 w-56 rounded-full bg-white/10 blur-3xl" />

          <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 font-display text-xl font-bold text-white backdrop-blur">
                {displayName
                  .split(" ")
                  .map((w) => w[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-blue-50">
                  Student Profile{user?.roll_number ? ` • ${user.roll_number}` : ""}
                </span>
                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold">
                  {displayName}
                </h1>
                <p className="text-xs sm:text-sm text-blue-100">
                  {displayEmail}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-2xl bg-white/15 px-4 py-2.5 backdrop-blur">
                <div className="text-[11px] text-blue-100">My Subjects</div>
                <div className="font-display text-xl font-bold">
                  {dashboard?.subjects.length ?? 0}
                </div>
              </div>
              <div className="rounded-2xl bg-white/15 px-4 py-2.5 backdrop-blur">
                <div className="text-[11px] text-blue-100">My Lessons</div>
                <div className="font-display text-xl font-bold">
                  {dashboard?.total_lessons ?? 0}
                </div>
              </div>
              <div className="rounded-2xl bg-white/15 px-4 py-2.5 backdrop-blur">
                <div className="text-[11px] text-blue-100">Completion</div>
                <div className="font-display text-xl font-bold">
                  {averageProgress}%
                </div>
              </div>

              <button
                type="button"
                onClick={() => void fetchDashboard()}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2.5 text-xs font-semibold text-white backdrop-blur hover:bg-white/25 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
                />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </motion.div>

        {dashboardError && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <span>{dashboardError}</span>
          </div>
        )}

        {activeLesson ? (
          <StudentLessonWorkspace
            lesson={activeLesson}
            isUpdatingProgress={isUpdatingProgress}
            onUpdateProgress={handleUpdateProgress}
            onAttemptSubmitted={() => void fetchDashboard()}
            onBack={() => setActiveLessonId(null)}
          />
        ) : (
          <div className="space-y-8">
            {/* Join Lesson Using Access Code */}
            <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-900/5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700">
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Join a Teacher&apos;s Lesson</span>
                  </div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Enter Lesson Access Code
                  </h2>
                  <p className="text-xs text-slate-500">
                    Validated securely against active teacher-saved lessons.
                  </p>
                </div>

                <form
                  onSubmit={handleJoinCode}
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto"
                >
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="e.g. K7M9-P2WX"
                    disabled={isJoining}
                    className="sm:w-56 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 font-mono text-sm uppercase tracking-widest text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/15"
                  />
                  <button
                    type="submit"
                    disabled={isJoining}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-violet-500/20 hover:shadow-lg disabled:opacity-70 cursor-pointer"
                  >
                    {isJoining ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Validating...</span>
                      </>
                    ) : (
                      <>
                        <span>Join Lesson</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>
              </div>

              {joinError && (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{joinError}</span>
                </div>
              )}
            </div>

            {/* My Subjects */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Layers className="h-5 w-5 text-indigo-600" />
                <h2 className="font-display text-xl font-bold text-slate-900">
                  My Subjects
                </h2>
              </div>

              {!dashboard || dashboard.subjects.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-6 text-sm text-slate-500">
                  Subjects will appear here automatically once you join a
                  teacher&apos;s lesson using an access code.
                </div>
              ) : (
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedSubject("ALL")}
                    className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                      selectedSubject === "ALL"
                        ? "bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-sm"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    All Subjects ({dashboard.lessons.length})
                  </button>

                  {dashboard.subjects.map((subject) => {
                    const count = dashboard.lessons.filter(
                      (l) => l.subject === subject
                    ).length;
                    const active = selectedSubject === subject;
                    return (
                      <button
                        key={subject}
                        type="button"
                        onClick={() => setSelectedSubject(subject)}
                        className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                          active
                            ? "bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-sm"
                            : "border border-slate-200 bg-white text-slate-700 hover:border-indigo-200 hover:bg-indigo-50/40"
                        }`}
                      >
                        {subject} ({count})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* My Lessons */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <BookMarked className="h-5 w-5 text-violet-600" />
                <h2 className="font-display text-xl font-bold text-slate-900">
                  My Lessons
                </h2>
              </div>

              {isLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[0, 1, 2].map((idx) => (
                    <div
                      key={idx}
                      className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4"
                    >
                      <div className="h-4 w-1/3 rounded animate-shimmer" />
                      <div className="h-6 w-3/4 rounded animate-shimmer" />
                      <div className="h-12 rounded-xl animate-shimmer" />
                    </div>
                  ))}
                </div>
              ) : filteredLessons.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-slate-300 bg-white/85 p-12 text-center space-y-3">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
                    <BookOpen className="h-7 w-7" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    No Joined Lessons Yet
                  </h3>
                  <p className="mx-auto max-w-md text-sm text-slate-500">
                    Ask your teacher for a lesson joining code and enter it
                    above to unlock the lesson summary, explanations, and
                    Easy/Intermediate/Hard quizzes.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredLessons.map((lesson) => (
                    <motion.article
                      key={lesson.enrollment_id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      whileHover={{ y: -4 }}
                      className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-900/5 flex flex-col justify-between gap-5 transition-shadow hover:shadow-xl hover:shadow-indigo-950/5"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-indigo-50 border border-indigo-200/80 px-3 py-0.5 text-[11px] font-semibold text-indigo-700">
                            {lesson.subject}
                          </span>
                          <span className="text-xs font-medium text-slate-400">
                            {lesson.grade_or_semester}
                          </span>
                        </div>

                        <div>
                          <h3 className="font-display text-lg font-bold text-slate-900">
                            {lesson.topic_name}
                          </h3>
                          <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                            {lesson.subtopics.join(" • ")}
                          </p>
                        </div>

                        <div className="space-y-1.5 pt-1">
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="text-slate-500">Progress</span>
                            <span
                              className={
                                lesson.progress.is_completed
                                  ? "text-emerald-600"
                                  : "text-indigo-700"
                              }
                            >
                              {lesson.progress.is_completed && (
                                <CheckCircle2 className="inline h-3.5 w-3.5 mr-1" />
                              )}
                              {lesson.progress.progress_percent}%
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              style={{
                                width: `${lesson.progress.progress_percent}%`,
                              }}
                              className={`h-full rounded-full transition-all duration-300 ${
                                lesson.progress.is_completed
                                  ? "bg-emerald-500"
                                  : "bg-gradient-to-r from-blue-600 to-violet-600"
                              }`}
                            />
                          </div>
                        </div>
                      </div>

                      {lesson.is_access_enabled ? (
                        <button
                          type="button"
                          onClick={() => setActiveLessonId(lesson.lesson_id)}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm hover:shadow-md transition-all cursor-pointer"
                        >
                          <span>
                            {lesson.progress.progress_percent > 0
                              ? "Continue Lesson"
                              : "Start Lesson"}
                          </span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      ) : (
                        <div className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
                          <Lock className="h-3.5 w-3.5" />
                          <span>Access Paused by Teacher</span>
                        </div>
                      )}
                    </motion.article>
                  ))}
                </div>
              )}
            </div>

            {/* My Written Assignments */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-indigo-600" />
                <h2 className="font-display text-xl font-bold text-slate-900">
                  My Written Assignments
                </h2>
              </div>
              <StudentAssignmentsPanel />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
