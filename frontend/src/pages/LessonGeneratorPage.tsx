import { useEffect, useRef, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Eye,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  createCmSubject,
  generateCmLesson,
  listCmSubjects,
  publishCmLesson,
  regenerateCmExplanation,
  regenerateCmQuestion,
} from "../api/classmind";
import { FormattedExplanation } from "../components/lessons/FormattedExplanation";
import { useToast } from "../components/ui/ToastProvider";
import {
  SEMESTER_OPTIONS,
  STUDENT_GROUP_OPTIONS,
  type CmLessonLevelContent,
  type CmQuestionDraft,
  type CmSubject,
  type LevelOption,
  type OptionLetter,
  type SemesterOption,
  type StudentGroupOption,
} from "../types/classmind";

const LEVEL_TABS: LevelOption[] = ["Beginner", "Intermediate", "Advanced"];
const OPTION_LETTERS: OptionLetter[] = ["A", "B", "C", "D"];

export function LessonGeneratorPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [subjects, setSubjects] = useState<CmSubject[]>([]);
  const [isLoadingSubjects, setIsLoadingSubjects] = useState(true);

  // Inline quick subject creation if teacher starts without a subject
  const [showQuickSubject, setShowQuickSubject] = useState(false);
  const [quickName, setQuickName] = useState("");
  const [quickBranch, setQuickBranch] = useState("");
  const [isCreatingSubject, setIsCreatingSubject] = useState(false);

  // Form fields (NO difficulty selection — generates all 3 levels automatically!)
  const [studentGroup, setStudentGroup] =
    useState<StudentGroupOption>("Engineering");
  const [semester, setSemester] = useState<SemesterOption>("Sem 1");
  const [subjectId, setSubjectId] = useState(
    () => searchParams.get("subjectId") || ""
  );
  const [topicName, setTopicName] = useState("");
  const [questionCount, setQuestionCount] = useState<number>(5);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isRegenExpl, setIsRegenExpl] = useState(false);
  const [regenQIndex, setRegenQIndex] = useState<number | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // 3-Level Draft State + Active Preview Tab
  const [activeTab, setActiveTab] = useState<LevelOption>("Beginner");
  const [draftLevels, setDraftLevels] = useState<Record<
    LevelOption,
    CmLessonLevelContent
  > | null>(null);
  const [isEditingExplanation, setIsEditingExplanation] = useState(false);
  const [modelUsed, setModelUsed] = useState<string | null>(null);
  const [publishedSuccess, setPublishedSuccess] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const selectedSubject = subjects.find((s) => s.id === subjectId) || null;
  const activeLevelDraft = draftLevels ? draftLevels[activeTab] : null;

  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingSubjects(true);
    listCmSubjects(controller.signal)
      .then((list) => {
        setSubjects(list);
        const paramId = searchParams.get("subjectId");
        const matched = list.find((s) => s.id === paramId) || list[0];
        if (matched) {
          setSubjectId(matched.id);
          setStudentGroup(matched.student_group);
          if (matched.semester) setSemester(matched.semester);
        } else {
          setShowQuickSubject(true);
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setErrorMessage(
          error instanceof Error ? error.message : "Could not load subjects."
        );
      })
      .finally(() => setIsLoadingSubjects(false));

    return () => controller.abort();
  }, [searchParams]);

  const handleQuickCreateSubject = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (quickName.trim().length < 2) {
      showToast("Enter a subject name.", "error");
      return;
    }
    setIsCreatingSubject(true);
    try {
      const created = await createCmSubject({
        name: quickName.trim(),
        student_group: studentGroup,
        engineering_branch:
          studentGroup === "Engineering" ? quickBranch.trim() || null : null,
        semester: studentGroup === "Engineering" ? semester : null,
      });
      setSubjects((prev) => [created, ...prev]);
      setSubjectId(created.id);
      setQuickName("");
      setQuickBranch("");
      setShowQuickSubject(false);
      showToast(
        `Created "${created.name}" (Code: ${created.join_code})`,
        "success"
      );
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Could not create subject.",
        "error"
      );
    } finally {
      setIsCreatingSubject(false);
    }
  };

  const handleGenerate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setPublishedSuccess(null);

    if (!subjectId) {
      setErrorMessage("Please select or create a Subject first.");
      setShowQuickSubject(true);
      return;
    }
    if (topicName.trim().length < 2) {
      setErrorMessage("Please enter a valid topic name.");
      return;
    }
    if (
      !Number.isInteger(questionCount) ||
      questionCount < 1 ||
      questionCount > 50
    ) {
      setErrorMessage("Number of MCQs per level must be between 1 and 50.");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsGenerating(true);
    try {
      const res = await generateCmLesson(
        {
          student_group: studentGroup,
          semester: studentGroup === "Engineering" ? semester : null,
          subject_id: subjectId,
          topic_name: topicName.trim(),
          question_count: questionCount,
        },
        controller.signal
      );
      setDraftLevels(res.levels);
      setActiveTab("Beginner");
      setModelUsed(res.model);
      setIsEditingExplanation(false);
      showToast(
        `Generated Beginner, Intermediate, and Advanced levels (${questionCount} MCQs each).`,
        "success"
      );
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      const msg =
        error instanceof Error ? error.message : "Lesson generation failed.";
      setErrorMessage(msg);
      showToast(msg, "error");
    } finally {
      setIsGenerating(false);
    }
  };

  const updateActiveLevel = (
    updater: (prev: CmLessonLevelContent) => CmLessonLevelContent
  ) => {
    setDraftLevels((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [activeTab]: updater(prev[activeTab]),
      };
    });
  };

  const handleRegenerateExplanation = async () => {
    if (!selectedSubject || isRegenExpl) return;
    setIsRegenExpl(true);
    try {
      const res = await regenerateCmExplanation({
        student_group: studentGroup,
        semester: studentGroup === "Engineering" ? semester : null,
        subject_name: selectedSubject.name,
        topic_name: topicName.trim(),
        level: activeTab,
      });
      updateActiveLevel((prev) => ({ ...prev, explanation: res.explanation }));
      setModelUsed(res.model);
      showToast(`${activeTab} explanation regenerated.`, "success");
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : "Regeneration failed.",
        "error"
      );
    } finally {
      setIsRegenExpl(false);
    }
  };

  const handleRegenerateQuestion = async (index: number) => {
    if (!selectedSubject || !activeLevelDraft || regenQIndex !== null) return;
    setRegenQIndex(index);
    try {
      const res = await regenerateCmQuestion({
        student_group: studentGroup,
        semester: studentGroup === "Engineering" ? semester : null,
        subject_name: selectedSubject.name,
        topic_name: topicName.trim(),
        level: activeTab,
        explanation: activeLevelDraft.explanation,
        existing_questions: activeLevelDraft.questions.map(
          (q) => q.question_text
        ),
      });
      updateActiveLevel((prev) => ({
        ...prev,
        questions: prev.questions.map((q, idx) =>
          idx === index ? res.question : q
        ),
      }));
      showToast(`Question ${index + 1} (${activeTab}) regenerated.`, "success");
    } catch (error: unknown) {
      showToast(
        error instanceof Error
          ? error.message
          : "Could not regenerate question.",
        "error"
      );
    } finally {
      setRegenQIndex(null);
    }
  };

  const handleDeleteQuestion = (index: number) => {
    if (!activeLevelDraft) return;
    if (activeLevelDraft.questions.length <= 1) {
      showToast("Each level must keep at least 1 quiz question.", "error");
      return;
    }
    updateActiveLevel((prev) => ({
      ...prev,
      questions: prev.questions.filter((_, idx) => idx !== index),
    }));
  };

  const handleUpdateQuestionField = (
    index: number,
    patch: Partial<CmQuestionDraft>
  ) => {
    updateActiveLevel((prev) => ({
      ...prev,
      questions: prev.questions.map((q, idx) =>
        idx === index ? { ...q, ...patch } : q
      ),
    }));
  };

  const handlePublish = async () => {
    if (!selectedSubject || !draftLevels || isPublishing) return;
    setErrorMessage(null);
    setIsPublishing(true);
    try {
      const published = await publishCmLesson({
        student_group: studentGroup,
        semester: studentGroup === "Engineering" ? semester : null,
        subject_id: selectedSubject.id,
        topic_name: topicName.trim(),
        levels: draftLevels,
      });
      setPublishedSuccess(
        `Published "${published.topic_name}" (all 3 levels) inside ${selectedSubject.name} (Subject Code: ${selectedSubject.join_code}).`
      );
      showToast(`Published all 3 levels to ${selectedSubject.name}!`, "success");
    } catch (error: unknown) {
      const msg =
        error instanceof Error ? error.message : "Failed to publish lesson.";
      setErrorMessage(msg);
      showToast(msg, "error");
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <section className="py-8 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200/80 px-3 py-1 text-xs font-semibold text-indigo-700">
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI 3-Level Lesson &amp; Quiz Builder</span>
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
              Create Lesson &amp; Quiz
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Automatically generates <strong>Beginner</strong>,{" "}
              <strong>Intermediate</strong>, and <strong>Advanced</strong>{" "}
              versions tailored to your student group, with 1–50 MCQs per level.
            </p>
          </div>

          <Link
            to="/teacher/dashboard"
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs"
          >
            Back to My Lessons
          </Link>
        </div>

        {/* Inline Subject Prompt if none created or clicked New Subject */}
        {showQuickSubject && (
          <form
            onSubmit={handleQuickCreateSubject}
            className="rounded-3xl border border-amber-200 bg-amber-50/70 p-5 sm:p-6 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="font-display text-base font-bold text-amber-950">
                Enter or Select a Subject First
              </h2>
              <p className="text-xs text-amber-800">
                Create a subject below for <strong>{studentGroup}</strong>
                {studentGroup === "Engineering" ? ` (${semester})` : ""}. It will
                automatically receive a unique 6-character join code.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
                placeholder="Subject name (e.g. Physics)"
                className="rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
              />
              {studentGroup === "Engineering" && (
                <input
                  type="text"
                  value={quickBranch}
                  onChange={(e) => setQuickBranch(e.target.value)}
                  placeholder="Branch (optional, e.g. CSE)"
                  className="rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
                />
              )}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={isCreatingSubject}
                  className="flex-1 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 cursor-pointer disabled:opacity-60"
                >
                  {isCreatingSubject ? "Creating..." : "Create Subject"}
                </button>
                {subjects.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowQuickSubject(false)}
                    className="rounded-xl border border-amber-300 bg-white px-3 py-2.5 text-xs font-semibold text-amber-900 cursor-pointer"
                  >
                    Close
                  </button>
                )}
              </div>
            </div>
          </form>
        )}

        {/* Lesson + Quiz Form (NO difficulty dropdown) */}
        <form
          onSubmit={handleGenerate}
          className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-7 shadow-lg shadow-slate-900/5 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700 mb-1.5">
                Student Group
              </label>
              <select
                value={studentGroup}
                onChange={(e) =>
                  setStudentGroup(e.target.value as StudentGroupOption)
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              >
                {STUDENT_GROUP_OPTIONS.map((grp) => (
                  <option key={grp} value={grp}>
                    {grp}
                  </option>
                ))}
              </select>
            </div>

            {studentGroup === "Engineering" && (
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700 mb-1.5">
                  Semester (Engineering)
                </label>
                <select
                  value={semester}
                  onChange={(e) =>
                    setSemester(e.target.value as SemesterOption)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                >
                  {SEMESTER_OPTIONS.map((sem) => (
                    <option key={sem} value={sem}>
                      {sem}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div
              className={
                studentGroup === "Engineering" ? "" : "sm:col-span-1 lg:col-span-2"
              }
            >
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Subject
                </label>
                <button
                  type="button"
                  onClick={() => setShowQuickSubject(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>New Subject</span>
                </button>
              </div>
              <select
                value={subjectId}
                disabled={isLoadingSubjects}
                onChange={(e) => {
                  const id = e.target.value;
                  setSubjectId(id);
                  const found = subjects.find((s) => s.id === id);
                  if (found) {
                    setStudentGroup(found.student_group);
                    if (found.semester) setSemester(found.semester);
                  }
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              >
                <option value="">
                  {isLoadingSubjects
                    ? "Loading subjects..."
                    : "Select a subject..."}
                </option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.student_group} · {s.join_code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
            <div className="sm:col-span-8">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700 mb-1.5">
                Topic Name
              </label>
              <input
                type="text"
                value={topicName}
                onChange={(e) => setTopicName(e.target.value)}
                placeholder="e.g. Photosynthesis / Binary Search Trees / Thermodynamics"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700 mb-1.5">
                MCQs per Level (1–50)
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isGenerating}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-6 py-3.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 hover:shadow-lg transition-all cursor-pointer disabled:opacity-60"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  Generating Beginner, Intermediate &amp; Advanced (
                  {questionCount} MCQs each)...
                </span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Generate Lesson &amp; Quiz</span>
              </>
            )}
          </button>

          {errorMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}
        </form>

        {/* Published Banner */}
        {publishedSuccess && (
          <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-emerald-800">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>{publishedSuccess}</span>
            </div>
            <button
              type="button"
              onClick={() => navigate("/teacher/dashboard")}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              View in My Lessons
            </button>
          </div>
        )}

        {/* 3-Level Tabbed Preview + Edit + Publish */}
        {draftLevels && activeLevelDraft && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {/* Tabs + Publish Header */}
            <div className="rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="grid grid-cols-3 gap-2">
                {LEVEL_TABS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      setActiveTab(lvl);
                      setIsEditingExplanation(false);
                    }}
                    className={`rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                      activeTab === lvl
                        ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                    }`}
                  >
                    {lvl} ({draftLevels[lvl].questions.length})
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isPublishing}
                onClick={handlePublish}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-6 py-3 text-sm font-semibold text-white shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-60"
              >
                {isPublishing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Publishing All 3 Levels...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    <span>Publish All 3 Levels</span>
                  </>
                )}
              </button>
            </div>

            {/* Explanation Card for Active Level */}
            <div className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-7 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-indigo-600" />
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    {activeTab} Explanation ({studentGroup})
                  </h2>
                  {modelUsed && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                      {modelUsed}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingExplanation((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {isEditingExplanation ? (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span>Formatted View</span>
                      </>
                    ) : (
                      <>
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit Text</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isRegenExpl}
                    onClick={handleRegenerateExplanation}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${isRegenExpl ? "animate-spin" : ""}`}
                    />
                    <span>Regenerate Explanation</span>
                  </button>
                </div>
              </div>

              {isEditingExplanation ? (
                <textarea
                  rows={12}
                  value={activeLevelDraft.explanation}
                  onChange={(e) =>
                    updateActiveLevel((prev) => ({
                      ...prev,
                      explanation: e.target.value,
                    }))
                  }
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              ) : (
                <div className="rounded-2xl bg-slate-50/60 p-4 sm:p-5 border border-slate-100">
                  <FormattedExplanation text={activeLevelDraft.explanation} />
                </div>
              )}
            </div>

            {/* MCQs Review for Active Level */}
            <div className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-7 shadow-sm space-y-5">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {activeTab} MCQs ({activeLevelDraft.questions.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Edit, delete, or regenerate any question in the{" "}
                  <strong>{activeTab}</strong> tab before publishing.
                </p>
              </div>

              <div className="space-y-4">
                {activeLevelDraft.questions.map((q, qIdx) => (
                  <div
                    key={`${activeTab}-${q.id}-${qIdx}`}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                        {activeTab} · Question {qIdx + 1}
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={regenQIndex !== null}
                          onClick={() => void handleRegenerateQuestion(qIdx)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${
                              regenQIndex === qIdx ? "animate-spin" : ""
                            }`}
                          />
                          <span>Regenerate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(qIdx)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={q.question_text}
                      onChange={(e) =>
                        handleUpdateQuestionField(qIdx, {
                          question_text: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {OPTION_LETTERS.map((letter) => {
                        const isCorrect = q.correct_option === letter;
                        return (
                          <div
                            key={letter}
                            className={`rounded-xl border p-3 space-y-1.5 ${
                              isCorrect
                                ? "border-emerald-300 bg-emerald-50/90"
                                : "border-slate-200 bg-white"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="radio"
                                name={`ans-${activeTab}-${qIdx}`}
                                checked={isCorrect}
                                onChange={() =>
                                  handleUpdateQuestionField(qIdx, {
                                    correct_option: letter,
                                    wrong_reasons: {
                                      ...q.wrong_reasons,
                                      [letter]: "",
                                    },
                                  })
                                }
                                className="h-4 w-4 accent-emerald-600 cursor-pointer shrink-0"
                              />
                              <span className="text-xs font-bold text-slate-500">
                                {letter}.
                              </span>
                              <input
                                type="text"
                                value={q.options[letter]}
                                onChange={(e) =>
                                  handleUpdateQuestionField(qIdx, {
                                    options: {
                                      ...q.options,
                                      [letter]: e.target.value,
                                    },
                                  })
                                }
                                className="w-full bg-transparent text-xs sm:text-sm font-medium text-slate-900 focus:outline-none"
                              />
                              {isCorrect && (
                                <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                              )}
                            </div>

                            {!isCorrect && (
                              <input
                                type="text"
                                value={q.wrong_reasons[letter] || ""}
                                placeholder={`Why ${letter} is wrong...`}
                                onChange={(e) =>
                                  handleUpdateQuestionField(qIdx, {
                                    wrong_reasons: {
                                      ...q.wrong_reasons,
                                      [letter]: e.target.value,
                                    },
                                  })
                                }
                                className="w-full rounded-lg bg-slate-50 border border-slate-200/70 px-2.5 py-1 text-[11px] text-slate-600 focus:outline-none"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                        Why Correct Option ({q.correct_option}) is Right
                      </label>
                      <input
                        type="text"
                        value={q.correct_explanation}
                        onChange={(e) =>
                          handleUpdateQuestionField(qIdx, {
                            correct_explanation: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-emerald-200 bg-emerald-50/40 px-3 py-2 text-xs text-slate-800 focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </section>
  );
}
