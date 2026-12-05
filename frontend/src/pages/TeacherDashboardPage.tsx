import { useCallback, useEffect, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  RotateCw,
  Users,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  createCmSubject,
  listCmLessons,
  listCmSubjects,
  regenerateCmSubjectCode,
} from "../api/classmind";
import { FormattedExplanation } from "../components/lessons/FormattedExplanation";
import { useToast } from "../components/ui/ToastProvider";
import { useAuth } from "../context/AuthContext";
import {
  SEMESTER_OPTIONS,
  STUDENT_GROUP_OPTIONS,
  type CmLessonTeacher,
  type CmSubject,
  type LevelOption,
  type OptionLetter,
  type SemesterOption,
  type StudentGroupOption,
} from "../types/classmind";

const LEVEL_TABS: LevelOption[] = ["Beginner", "Intermediate", "Advanced"];
const OPTION_LETTERS: OptionLetter[] = ["A", "B", "C", "D"];

export function TeacherDashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [subjects, setSubjects] = useState<CmSubject[]>([]);
  const [lessons, setLessons] = useState<CmLessonTeacher[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Create Subject Form
  const [showCreateSubject, setShowCreateSubject] = useState(false);
  const [subjName, setSubjName] = useState("");
  const [studentGroup, setStudentGroup] =
    useState<StudentGroupOption>("Engineering");
  const [branch, setBranch] = useState("");
  const [semester, setSemester] = useState<SemesterOption>("Sem 1");
  const [isCreatingSubject, setIsCreatingSubject] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyCodeId, setBusyCodeId] = useState<string | null>(null);
  const [expandedSubjectId, setExpandedSubjectId] = useState<string | null>(
    null
  );
  const [expandedLessonId, setExpandedLessonId] = useState<string | null>(null);
  const [previewLevel, setPreviewLevel] = useState<LevelOption>("Beginner");

  const loadData = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [subjData, lessonData] = await Promise.all([
        listCmSubjects(signal),
        listCmLessons(undefined, signal),
      ]);
      setSubjects(subjData);
      setLessons(lessonData);
      if (subjData.length > 0) {
        setExpandedSubjectId((prev) => prev ?? subjData[0].id);
      }
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to load subjects and lessons."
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
    if (subjName.trim().length < 2) {
      showToast("Please enter a subject name.", "error");
      return;
    }
    setIsCreatingSubject(true);
    try {
      const created = await createCmSubject({
        name: subjName.trim(),
        student_group: studentGroup,
        engineering_branch:
          studentGroup === "Engineering" ? branch.trim() || null : null,
        semester: studentGroup === "Engineering" ? semester : null,
      });
      setSubjects((prev) => [created, ...prev]);
      setExpandedSubjectId(created.id);
      setSubjName("");
      setBranch("");
      setShowCreateSubject(false);
      showToast(
        `Created "${created.name}" with code ${created.join_code}`,
        "success"
      );
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : "Failed to create subject.",
        "error"
      );
    } finally {
      setIsCreatingSubject(false);
    }
  };

  const handleCopyCode = async (subj: CmSubject) => {
    try {
      await navigator.clipboard.writeText(subj.join_code);
      setCopiedId(subj.id);
      showToast(`Copied subject code ${subj.join_code}`, "success");
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      showToast("Copy failed. Please copy the code manually.", "error");
    }
  };

  const handleRegenerateCode = async (subj: CmSubject) => {
    setBusyCodeId(subj.id);
    try {
      const updated = await regenerateCmSubjectCode(subj.id);
      setSubjects((prev) =>
        prev.map((item) => (item.id === subj.id ? updated : item))
      );
      showToast(`New subject code: ${updated.join_code}`, "success");
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : "Could not regenerate code.",
        "error"
      );
    } finally {
      setBusyCodeId(null);
    }
  };

  return (
    <section className="py-8 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200/80 px-3 py-1 text-xs font-semibold text-indigo-700">
              <Layers className="h-3.5 w-3.5" />
              <span>My Lessons · Subject Workspace</span>
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
              Welcome, {user?.full_name || "Educator"}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Create subjects with 6-character join codes and publish 3-level
              lessons (Beginner, Intermediate, Advanced) inside each subject.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/teacher/assistant"
              className="inline-flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-sm font-semibold text-violet-700 hover:bg-violet-100 shadow-2xs"
            >
              <Bot className="h-4 w-4 text-violet-600" />
              <span>AI Teaching Assistant</span>
            </Link>
            <Link
              to="/teacher/analytics"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs"
            >
              <BarChart3 className="h-4 w-4 text-indigo-600" />
              <span>Student Performance</span>
            </Link>
            <button
              type="button"
              onClick={() => setShowCreateSubject((v) => !v)}
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>New Subject</span>
            </button>
            <Link
              to="/lessons/generate"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 hover:shadow-lg transition-all"
            >
              <Plus className="h-4 w-4" />
              <span>Create Lesson &amp; Quiz</span>
            </Link>
          </div>
        </div>

        {/* Create Subject Form */}
        {showCreateSubject && (
          <motion.form
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={handleCreateSubject}
            className="rounded-3xl border border-indigo-200 bg-white p-5 sm:p-6 shadow-md space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-slate-900">
              Create Subject
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                  Subject Name
                </label>
                <input
                  type="text"
                  value={subjName}
                  onChange={(e) => setSubjName(e.target.value)}
                  placeholder="e.g. Science / Data Structures"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                  Audience / Student Group
                </label>
                <select
                  value={studentGroup}
                  onChange={(e) =>
                    setStudentGroup(e.target.value as StudentGroupOption)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                >
                  {STUDENT_GROUP_OPTIONS.map((grp) => (
                    <option key={grp} value={grp}>
                      {grp}
                    </option>
                  ))}
                </select>
              </div>

              {studentGroup === "Engineering" && (
                <>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                      Semester
                    </label>
                    <select
                      value={semester}
                      onChange={(e) =>
                        setSemester(e.target.value as SemesterOption)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    >
                      {SEMESTER_OPTIONS.map((sem) => (
                        <option key={sem} value={sem}>
                          {sem}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                      Branch (Optional)
                    </label>
                    <input
                      type="text"
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      placeholder="e.g. CSE / ECE"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={isCreatingSubject}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
              >
                {isCreatingSubject ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Creating...</span>
                  </>
                ) : (
                  <span>Create Subject &amp; Code</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowCreateSubject(false)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </motion.form>
        )}

        {errorMessage && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-center justify-between gap-4 text-sm text-red-700">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Subjects & Lessons */}
        {isLoading ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 flex items-center justify-center gap-2.5">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            <span>Loading your subjects and lessons...</span>
          </div>
        ) : subjects.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Layers className="h-6 w-6" />
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Create your first Subject to begin
            </h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Each subject gets a unique 6-character join code that students use
              to access all lessons you publish inside it.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateSubject(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Create First Subject</span>
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {subjects.map((subj) => {
              const subjLessons = lessons.filter(
                (item) => item.subject_id === subj.id
              );
              const isExpanded = expandedSubjectId === subj.id;
              const isCopied = copiedId === subj.id;
              const isRegen = busyCodeId === subj.id;

              return (
                <div
                  key={subj.id}
                  className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-sm space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                          {subj.student_group}
                        </span>
                        {subj.semester && (
                          <span className="rounded-full bg-violet-50 border border-violet-200 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700">
                            {subj.semester}
                          </span>
                        )}
                        {subj.engineering_branch && (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                            {subj.engineering_branch}
                          </span>
                        )}
                      </div>
                      <h2 className="font-display text-xl font-bold text-slate-900">
                        {subj.name}
                      </h2>
                      <p className="text-xs text-slate-500 flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <BookOpen className="h-3.5 w-3.5" />
                          {subjLessons.length} lessons
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" />
                          {subj.students_joined_count} students joined
                        </span>
                      </p>
                    </div>

                    {/* 6-char Join Code + Actions */}
                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
                          Subject Code
                        </span>
                        <span className="font-mono text-base font-extrabold tracking-widest text-slate-900">
                          {subj.join_code}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleCopyCode(subj)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isRegen}
                        onClick={() => void handleRegenerateCode(subj)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                      >
                        <RotateCw
                          className={`h-3.5 w-3.5 ${isRegen ? "animate-spin" : ""}`}
                        />
                        <span>Regenerate</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/lessons/generate?subjectId=${encodeURIComponent(subj.id)}`
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Lesson</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSubjectId(isExpanded ? null : subj.id)
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                      >
                        <span>{isExpanded ? "Hide" : "View Lessons"}</span>
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-slate-100 pt-4 space-y-3">
                      {subjLessons.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No lessons published in this subject yet. Click{" "}
                          <span className="font-semibold">Add Lesson</span> to
                          generate one.
                        </p>
                      ) : (
                        subjLessons.map((les) => {
                          const lesOpen = expandedLessonId === les.id;
                          const activeLvlData = les.levels[previewLevel];
                          return (
                            <div
                              key={les.id}
                              className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                                    {les.topic_name}
                                  </h3>
                                  <p className="text-xs text-slate-500">
                                    {les.student_group}
                                    {les.semester ? ` · ${les.semester}` : ""} ·
                                    Beginner / Intermediate / Advanced (
                                    {les.levels.Beginner?.questions.length ?? 0}{" "}
                                    MCQs each)
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setExpandedLessonId(lesOpen ? null : les.id);
                                    setPreviewLevel("Beginner");
                                  }}
                                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                                >
                                  {lesOpen ? "Collapse" : "Preview 3 Levels"}
                                </button>
                              </div>

                              {lesOpen && activeLvlData && (
                                <div className="border-t border-slate-200 pt-3 space-y-4">
                                  <div className="flex flex-wrap gap-2">
                                    {LEVEL_TABS.map((lvl) => (
                                      <button
                                        key={lvl}
                                        type="button"
                                        onClick={() => setPreviewLevel(lvl)}
                                        className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                                          previewLevel === lvl
                                            ? "bg-indigo-600 text-white"
                                            : "bg-white border border-slate-200 text-slate-700"
                                        }`}
                                      >
                                        {lvl} (
                                        {les.levels[lvl]?.questions.length ?? 0}
                                        )
                                      </button>
                                    ))}
                                  </div>

                                  <div className="rounded-xl bg-white p-4 border border-slate-200">
                                    <FormattedExplanation
                                      text={activeLvlData.explanation}
                                    />
                                  </div>
                                  <div className="space-y-2.5">
                                    {activeLvlData.questions.map((q, qIdx) => (
                                      <div
                                        key={q.id}
                                        className="rounded-xl bg-white border border-slate-200 p-3.5 space-y-2"
                                      >
                                        <div className="text-xs sm:text-sm font-semibold text-slate-900">
                                          {qIdx + 1}. {q.question_text}
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                          {OPTION_LETTERS.map((letter) => {
                                            const isRight =
                                              q.correct_option === letter;
                                            return (
                                              <div
                                                key={letter}
                                                className={`rounded-lg border px-2.5 py-1.5 text-xs ${
                                                  isRight
                                                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold"
                                                    : "border-slate-200 text-slate-700"
                                                }`}
                                              >
                                                <span className="font-bold mr-1">
                                                  {letter}.
                                                </span>
                                                {q.options[letter]}
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
