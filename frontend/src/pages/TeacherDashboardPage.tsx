import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Check,
  ClipboardCheck,
  Copy,
  KeyRound,
  Layers,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Users,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  createTeacherSubject,
  formatAccessCode,
  getLessonStudents,
  listLessons,
  listTeacherSubjects,
  regenerateLessonCode,
  toggleLessonAccess,
} from "../api/lessons";
import { useToast } from "../components/ui/ToastProvider";
import { useAuth } from "../context/AuthContext";
import type {
  LessonSavedResponse,
  LessonStudentsResponse,
  SubjectResponse,
} from "../types/lesson";

export function TeacherDashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [lessons, setLessons] = useState<LessonSavedResponse[]>([]);
  const [subjects, setSubjects] = useState<SubjectResponse[]>([]);
  const [selectedSubjectFilter, setSelectedSubjectFilter] =
    useState<string>("ALL");

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [busyLessonId, setBusyLessonId] = useState<number | null>(null);

  // Quick Add Subject state
  const [showSubjectForm, setShowSubjectForm] = useState(false);
  const [subjName, setSubjName] = useState("");
  const [subjGrade, setSubjGrade] = useState("");
  const [isCreatingSubject, setIsCreatingSubject] = useState(false);

  const [studentsModal, setStudentsModal] = useState<{
    open: boolean;
    loading: boolean;
    error: string | null;
    data: LessonStudentsResponse | null;
  }>({ open: false, loading: false, error: null, data: null });

  const loadData = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [lessonItems, subjectItems] = await Promise.all([
        listLessons(signal),
        listTeacherSubjects(signal),
      ]);
      setLessons(lessonItems);
      setSubjects(subjectItems);
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to load teacher workspace data."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const handleCreateSubject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!subjName.trim() || !subjGrade.trim()) {
      showToast("Please enter both subject name and grade/semester.", "error");
      return;
    }
    setIsCreatingSubject(true);
    try {
      const created = await createTeacherSubject({
        name: subjName.trim(),
        grade_or_semester: subjGrade.trim(),
      });
      setSubjects((prev) => [...prev, created]);
      setSubjName("");
      setSubjGrade("");
      setShowSubjectForm(false);
      showToast(`Subject "${created.name}" created.`, "success");
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : "Could not create subject.",
        "error"
      );
    } finally {
      setIsCreatingSubject(false);
    }
  };

  const handleCopyCode = async (lessonId: number, code: string) => {
    try {
      const formatted = formatAccessCode(code);
      await navigator.clipboard.writeText(formatted);
      setCopiedId(lessonId);
      showToast(`Copied joining code ${formatted}`, "success");
      window.setTimeout(() => {
        setCopiedId((current) => (current === lessonId ? null : current));
      }, 2000);
    } catch {
      showToast("Clipboard copy failed. Copy the code manually.", "error");
    }
  };

  const handleRegenerateCode = async (lessonId: number) => {
    setBusyLessonId(lessonId);
    try {
      const updated = await regenerateLessonCode(lessonId);
      setLessons((prev) =>
        prev.map((item) =>
          item.id === lessonId
            ? {
                ...item,
                access_code: updated.access_code,
                is_access_enabled: updated.is_access_enabled,
                updated_at: updated.updated_at,
              }
            : item
        )
      );
      showToast(
        `New joining code: ${formatAccessCode(updated.access_code)}`,
        "success"
      );
    } catch (error: unknown) {
      showToast(
        error instanceof Error
          ? error.message
          : "Failed to regenerate access code.",
        "error"
      );
    } finally {
      setBusyLessonId(null);
    }
  };

  const handleToggleAccess = async (
    lessonId: number,
    nextEnabled: boolean
  ) => {
    setBusyLessonId(lessonId);
    try {
      const updated = await toggleLessonAccess(lessonId, nextEnabled);
      setLessons((prev) =>
        prev.map((item) =>
          item.id === lessonId
            ? {
                ...item,
                is_access_enabled: updated.is_access_enabled,
                updated_at: updated.updated_at,
              }
            : item
        )
      );
      showToast(
        nextEnabled ? "Student access enabled." : "Student access disabled.",
        "info"
      );
    } catch (error: unknown) {
      showToast(
        error instanceof Error
          ? error.message
          : "Failed to update access status.",
        "error"
      );
    } finally {
      setBusyLessonId(null);
    }
  };

  const handleOpenStudents = async (lessonId: number) => {
    setStudentsModal({ open: true, loading: true, error: null, data: null });
    try {
      const data = await getLessonStudents(lessonId);
      setStudentsModal({ open: true, loading: false, error: null, data });
    } catch (error: unknown) {
      setStudentsModal({
        open: true,
        loading: false,
        error:
          error instanceof Error
            ? error.message
            : "Could not load joined students.",
        data: null,
      });
    }
  };

  const filteredLessons = useMemo(() => {
    if (selectedSubjectFilter === "ALL") return lessons;
    return lessons.filter((l) => l.subject === selectedSubjectFilter);
  }, [lessons, selectedSubjectFilter]);

  return (
    <section className="py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white px-3.5 py-1 text-xs font-semibold text-blue-700 shadow-2xs">
              <KeyRound className="h-3.5 w-3.5" />
              <span>
                {user?.full_name}
                {user?.department ? ` • ${user.department}` : ""}
              </span>
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
              Subjects, Lessons &amp; Access Codes
            </h1>
            <p className="max-w-2xl text-sm sm:text-base text-slate-600">
              Manage your own subjects, saved lessons, unique joining codes, and
              enrolled students.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/teacher/analytics"
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-violet-700 hover:bg-violet-100 transition-colors"
            >
              <BarChart3 className="h-4 w-4" />
              <span>Analytics</span>
            </Link>
            <Link
              to="/teacher/assessments"
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors"
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>Quizzes &amp; Grading</span>
            </Link>
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>
            <Link
              to="/lessons/generate"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-md shadow-indigo-500/25 hover:shadow-lg transition-all"
            >
              <Plus className="h-4 w-4" />
              <span>New Lesson</span>
            </Link>
          </div>
        </div>

        {/* My Subjects Section */}
        <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-indigo-600" />
              <h2 className="font-display text-lg font-bold text-slate-900">
                My Subjects ({subjects.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowSubjectForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showSubjectForm ? "Close" : "Add Subject"}</span>
            </button>
          </div>

          <AnimatePresence>
            {showSubjectForm && (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                onSubmit={handleCreateSubject}
                className="overflow-hidden grid grid-cols-1 sm:grid-cols-12 gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4"
              >
                <input
                  type="text"
                  value={subjName}
                  onChange={(e) => setSubjName(e.target.value)}
                  placeholder="Subject name (e.g. Physics)"
                  className="sm:col-span-5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={subjGrade}
                  onChange={(e) => setSubjGrade(e.target.value)}
                  placeholder="Grade / Semester (e.g. Grade 10)"
                  className="sm:col-span-4 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isCreatingSubject}
                  className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                >
                  {isCreatingSubject ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  <span>Save Subject</span>
                </button>
              </motion.form>
            )}
          </AnimatePresence>

          {subjects.length === 0 ? (
            <p className="text-xs sm:text-sm text-slate-500">
              No subjects yet. Creating a lesson automatically organizes it
              under your subject, or click &quot;Add Subject&quot; above.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedSubjectFilter("ALL")}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  selectedSubjectFilter === "ALL"
                    ? "bg-gradient-to-r from-blue-600 to-violet-600 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                All ({lessons.length})
              </button>
              {subjects.map((subj) => {
                const active = selectedSubjectFilter === subj.name;
                return (
                  <button
                    key={subj.id}
                    type="button"
                    onClick={() => setSelectedSubjectFilter(subj.name)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? "bg-gradient-to-r from-blue-600 to-violet-600 text-white"
                        : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-200"
                    }`}
                  >
                    {subj.name} • {subj.grade_or_semester} ({subj.lessons_count})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <div className="font-semibold">Unable to Load Lessons</div>
              <p className="text-xs sm:text-sm text-rose-700 mt-0.5">
                {errorMessage}
              </p>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4"
              >
                <div className="h-5 w-1/3 rounded-md animate-shimmer" />
                <div className="h-7 w-2/3 rounded-md animate-shimmer" />
                <div className="h-16 rounded-2xl animate-shimmer" />
              </div>
            ))}
          </div>
        ) : filteredLessons.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white/85 p-12 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-50 to-violet-100 text-indigo-600">
              <BookOpen className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-slate-900">
                No Saved Lessons Yet
              </h2>
              <p className="mx-auto max-w-md text-sm text-slate-500">
                Generate a lesson with Gemini AI, review or edit its tabs, and
                save it to generate a unique joining code for your students.
              </p>
            </div>
            <Link
              to="/lessons/generate"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md"
            >
              <Plus className="h-4 w-4" />
              <span>Generate First Lesson</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {filteredLessons.map((lesson) => {
              const isBusy = busyLessonId === lesson.id;
              const isCopied = copiedId === lesson.id;

              return (
                <motion.article
                  key={lesson.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ y: -3 }}
                  className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-lg shadow-slate-900/5 flex flex-col justify-between gap-5 transition-shadow hover:shadow-xl"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700">
                        <span>{lesson.grade_or_semester}</span>
                        <span>•</span>
                        <span>{lesson.subject}</span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
                          lesson.is_access_enabled
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-slate-200 bg-slate-100 text-slate-600"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            lesson.is_access_enabled
                              ? "bg-emerald-500"
                              : "bg-slate-400"
                          }`}
                        />
                        {lesson.is_access_enabled
                          ? "Access Active"
                          : "Access Disabled"}
                      </span>
                    </div>

                    <div>
                      <h2 className="font-display text-xl font-bold text-slate-900">
                        {lesson.topic_name}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        {lesson.subtopics.join(" • ")}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-indigo-100 bg-gradient-to-r from-blue-50/80 via-indigo-50/50 to-violet-50/80 p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          Student Joining Code
                        </div>
                        <div className="mt-0.5 font-mono text-2xl font-bold tracking-widest text-slate-900">
                          {formatAccessCode(lesson.access_code)}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyCode(lesson.id, lesson.access_code)
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs font-semibold text-indigo-700 shadow-2xs transition-colors hover:bg-indigo-50 cursor-pointer"
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              <span className="text-emerald-700">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy Code</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleRegenerateCode(lesson.id)}
                          disabled={isBusy}
                          title="Generate a new joining code"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${
                              isBusy ? "animate-spin" : ""
                            }`}
                          />
                          <span>Regenerate</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      onClick={() =>
                        void handleToggleAccess(
                          lesson.id,
                          !lesson.is_access_enabled
                        )
                      }
                      disabled={isBusy}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer ${
                        lesson.is_access_enabled
                          ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                          : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>
                        {lesson.is_access_enabled
                          ? "Disable Access"
                          : "Enable Access"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleOpenStudents(lesson.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 cursor-pointer"
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>
                        View Joined Students ({lesson.joined_students_count})
                      </span>
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </div>

      {/* Joined Students Modal */}
      <AnimatePresence>
        {studentsModal.open && (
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
              className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Joined Students
                  </h3>
                  {studentsModal.data && (
                    <p className="text-xs text-slate-500 mt-0.5">
                      {studentsModal.data.topic_name} • Code{" "}
                      <span className="font-mono font-semibold text-indigo-700">
                        {formatAccessCode(studentsModal.data.access_code)}
                      </span>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setStudentsModal({
                      open: false,
                      loading: false,
                      error: null,
                      data: null,
                    })
                  }
                  aria-label="Close joined students dialog"
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {studentsModal.loading && (
                <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  <span>Loading enrolled students...</span>
                </div>
              )}

              {studentsModal.error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700">
                  {studentsModal.error}
                </div>
              )}

              {!studentsModal.loading &&
                studentsModal.data &&
                studentsModal.data.students.length === 0 && (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-sm text-slate-500">
                    No students have joined this lesson yet. Share the joining
                    code{" "}
                    <span className="font-mono font-semibold text-slate-800">
                      {formatAccessCode(studentsModal.data.access_code)}
                    </span>{" "}
                    with your class.
                  </div>
                )}

              {!studentsModal.loading &&
                studentsModal.data &&
                studentsModal.data.students.length > 0 && (
                  <ul className="max-h-80 overflow-y-auto divide-y divide-slate-100 rounded-2xl border border-slate-200">
                    {studentsModal.data.students.map((student) => (
                      <li
                        key={student.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                      >
                        <div>
                          <div className="font-semibold text-slate-900">
                            {student.student_name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {student.student_identifier}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xs font-semibold text-indigo-700">
                            {student.progress_percent}% complete
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {new Date(student.joined_at).toLocaleDateString()}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
