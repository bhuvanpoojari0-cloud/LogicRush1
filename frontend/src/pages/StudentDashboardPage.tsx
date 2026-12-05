import { useCallback, useEffect, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Bot,
  CheckCircle2,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import {
  checkCmSingleAnswer,
  getStudentLessonDetail,
  listStudentJoinedSubjects,
  listStudentSubjectLessons,
  markCmLessonRead,
  selectStudentSubjectLevel,
  studentJoinSubjectByCode,
  submitCmQuiz,
} from "../api/classmind";
import { FormattedExplanation } from "../components/lessons/FormattedExplanation";
import { useToast } from "../components/ui/ToastProvider";
import { useAuth } from "../context/AuthContext";
import {
  LEARNING_LEVEL_INFO,
  type AbilityLevel,
  type CmAttemptResult,
  type CmCheckAnswerResponse,
  type CmStudentLessonDetail,
  type CmStudentSubjectDetail,
  type CmSubject,
  type LevelOption,
  type OptionLetter,
} from "../types/classmind";

type LearningStep = "subjects" | "lessons" | "explanation" | "quiz" | "summary";

const OPTION_LETTERS: OptionLetter[] = ["A", "B", "C", "D"];

function abilityClasses(level: AbilityLevel) {
  switch (level) {
    case "Strong":
      return "bg-emerald-100 text-emerald-800 border-emerald-300";
    case "Average":
      return "bg-amber-100 text-amber-800 border-amber-300";
    default:
      return "bg-rose-100 text-rose-800 border-rose-300";
  }
}

export function StudentDashboardPage() {
  const { user, setSession } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [step, setStep] = useState<LearningStep>("subjects");
  const [subjects, setSubjects] = useState<CmSubject[]>([]);
  const [isLoadingSubjects, setIsLoadingSubjects] = useState(true);

  // Join another subject by code + inline level prompt if newly joined
  const [joinCode, setJoinCode] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [levelPromptSubject, setLevelPromptSubject] =
    useState<CmSubject | null>(null);
  const [pendingLevel, setPendingLevel] = useState<LevelOption>("Beginner");
  const [isUpdatingLevel, setIsUpdatingLevel] = useState(false);

  // Step 2: Lessons inside selected subject
  const [subjectDetail, setSubjectDetail] =
    useState<CmStudentSubjectDetail | null>(null);
  const [isLoadingLessons, setIsLoadingLessons] = useState(false);

  // Step 3 & 4: Active Lesson (Explanation -> Quiz -> Summary)
  const [lessonDetail, setLessonDetail] =
    useState<CmStudentLessonDetail | null>(null);
  const [isLoadingLesson, setIsLoadingLesson] = useState(false);
  const [isMarkingRead, setIsMarkingRead] = useState(false);

  // Quiz state (one question at a time)
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<OptionLetter | null>(
    null
  );
  const [isChecking, setIsChecking] = useState(false);
  const [feedback, setFeedback] = useState<CmCheckAnswerResponse | null>(null);
  const [confirmedAnswers, setConfirmedAnswers] = useState<
    Record<string, OptionLetter>
  >({});
  const [isSubmittingQuiz, setIsSubmittingQuiz] = useState(false);
  const [quizResult, setQuizResult] = useState<CmAttemptResult | null>(null);

  const loadSubjects = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoadingSubjects(true);
      try {
        const list = await listStudentJoinedSubjects(signal);
        setSubjects(list);
        return list;
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return [];
        }
        showToast(
          error instanceof Error
            ? error.message
            : "Could not load joined subjects.",
          "error"
        );
        return [];
      } finally {
        setIsLoadingSubjects(false);
      }
    },
    [showToast]
  );

  const openSubject = useCallback(
    async (subjectId: string) => {
      setIsLoadingLessons(true);
      try {
        const detail = await listStudentSubjectLessons(subjectId);
        if (!detail.subject.selected_level) {
          setLevelPromptSubject(detail.subject);
          setPendingLevel("Beginner");
          return;
        }
        setSubjectDetail(detail);
        setStep("lessons");
      } catch (error: unknown) {
        showToast(
          error instanceof Error ? error.message : "Could not open subject.",
          "error"
        );
      } finally {
        setIsLoadingLessons(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadSubjects(controller.signal).then((list) => {
      const paramSubjectId = searchParams.get("subjectId");
      if (paramSubjectId && list.some((s) => s.id === paramSubjectId)) {
        void openSubject(paramSubjectId);
      }
    });
    return () => controller.abort();
  }, [loadSubjects, openSubject, searchParams]);

  const handleJoinCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setJoinError(null);
    const cleaned = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (cleaned.length !== 6) {
      setJoinError("Please enter a 6-character subject code.");
      return;
    }

    setIsJoining(true);
    try {
      const joined = await studentJoinSubjectByCode({
        student_name: user?.full_name || "Student",
        subject_code: cleaned,
      });
      if (joined.student_token && !user) {
        setSession({
          access_token: joined.student_token,
          token_type: "bearer",
          user: {
            id: joined.student_id,
            role: "student",
            full_name: joined.student_name,
            email: `${joined.student_id}@student.edumate.local`,
          },
        });
      }
      setJoinCode("");
      showToast(`Joined "${joined.subject.name}"!`, "success");
      await loadSubjects();
      if (joined.subject.selected_level) {
        await openSubject(joined.subject.id);
      } else {
        setLevelPromptSubject(joined.subject);
        setPendingLevel("Beginner");
      }
    } catch (error: unknown) {
      const msg =
        error instanceof Error
          ? error.message
          : "Invalid subject code. Please try again.";
      setJoinError(msg);
      showToast(msg, "error");
    } finally {
      setIsJoining(false);
    }
  };

  const handleSaveLevel = async (subjId: string, level: LevelOption) => {
    setIsUpdatingLevel(true);
    try {
      await selectStudentSubjectLevel(subjId, level);
      setLevelPromptSubject(null);
      showToast(`Level switched to ${level}.`, "success");
      await loadSubjects();
      await openSubject(subjId);
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : "Could not save level.",
        "error"
      );
    } finally {
      setIsUpdatingLevel(false);
    }
  };

  const openLesson = async (lessonId: string, overrideLevel?: LevelOption) => {
    setIsLoadingLesson(true);
    try {
      const targetLevel = overrideLevel || subjectDetail?.selected_level;
      const detail = await getStudentLessonDetail(lessonId, targetLevel);
      setLessonDetail(detail);
      setQuestionIndex(0);
      setSelectedOption(null);
      setFeedback(null);
      setConfirmedAnswers({});
      setQuizResult(null);
      setStep("explanation");
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : "Could not load lesson.",
        "error"
      );
    } finally {
      setIsLoadingLesson(false);
    }
  };

  const handleStartQuizAfterReading = async () => {
    if (!lessonDetail) return;
    setIsMarkingRead(true);
    try {
      if (!lessonDetail.has_read) {
        await markCmLessonRead(lessonDetail.id, lessonDetail.level);
        setLessonDetail({ ...lessonDetail, has_read: true });
      }
      setQuestionIndex(0);
      setSelectedOption(null);
      setFeedback(null);
      setConfirmedAnswers({});
      setQuizResult(null);
      setStep("quiz");
      if (subjectDetail) {
        void listStudentSubjectLessons(subjectDetail.subject.id)
          .then(setSubjectDetail)
          .catch(() => {});
      }
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : "Unable to start quiz.",
        "error"
      );
    } finally {
      setIsMarkingRead(false);
    }
  };

  const currentQuestion =
    lessonDetail && lessonDetail.questions[questionIndex]
      ? lessonDetail.questions[questionIndex]
      : null;

  const handleConfirmAnswer = async () => {
    if (!lessonDetail || !currentQuestion || !selectedOption || isChecking) {
      return;
    }
    setIsChecking(true);
    try {
      const res = await checkCmSingleAnswer(lessonDetail.id, {
        level: lessonDetail.level,
        question_id: currentQuestion.id,
        selected_option: selectedOption,
      });
      setFeedback(res);
      setConfirmedAnswers((prev) => ({
        ...prev,
        [currentQuestion.id]: selectedOption,
      }));
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : "Unable to confirm answer.",
        "error"
      );
    } finally {
      setIsChecking(false);
    }
  };

  const handleNextOrFinish = async () => {
    if (!lessonDetail) return;
    if (questionIndex + 1 < lessonDetail.questions.length) {
      setQuestionIndex((i) => i + 1);
      setSelectedOption(null);
      setFeedback(null);
      return;
    }

    setIsSubmittingQuiz(true);
    try {
      const payload = lessonDetail.questions.map((q) => ({
        question_id: q.id,
        selected_option: confirmedAnswers[q.id],
      }));
      const result = await submitCmQuiz(
        lessonDetail.id,
        payload,
        lessonDetail.level
      );
      setQuizResult(result);
      setStep("summary");
      showToast(
        `Quiz complete! Score: ${result.score}/${result.total_questions} (${result.percentage}%)`,
        "success"
      );
      if (subjectDetail) {
        void listStudentSubjectLessons(subjectDetail.subject.id)
          .then(setSubjectDetail)
          .catch(() => {});
      }
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : "Unable to save score.",
        "error"
      );
    } finally {
      setIsSubmittingQuiz(false);
    }
  };

  const handleRetakeQuiz = () => {
    setQuestionIndex(0);
    setSelectedOption(null);
    setFeedback(null);
    setConfirmedAnswers({});
    setQuizResult(null);
    setStep("quiz");
  };

  const handleTryAnotherLevel = async (nextLevel: LevelOption) => {
    if (!lessonDetail) return;
    if (subjectDetail) {
      await selectStudentSubjectLevel(subjectDetail.subject.id, nextLevel).catch(
        () => {}
      );
    }
    await openLesson(lessonDetail.id, nextLevel);
  };

  const nextTopicLesson = (() => {
    if (!subjectDetail || !lessonDetail) return null;
    const idx = subjectDetail.lessons.findIndex(
      (l) => l.id === lessonDetail.id
    );
    if (idx === -1 || idx + 1 >= subjectDetail.lessons.length) return null;
    return subjectDetail.lessons[idx + 1];
  })();

  return (
    <section className="py-8 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 border border-violet-200/80 px-3 py-1 text-xs font-semibold text-violet-700">
              <Layers className="h-3.5 w-3.5" />
              <span>Student Learning Flow</span>
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
              Welcome, {user?.full_name || "Student"}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to={
                subjectDetail
                  ? `/student/assistant?subject=${encodeURIComponent(subjectDetail.subject.name)}`
                  : "/student/assistant"
              }
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-md shadow-indigo-500/20 hover:shadow-lg transition-all"
            >
              <Bot className="h-4 w-4" />
              <span>AI Assistant</span>
            </Link>

            {step !== "subjects" && (
              <button
                type="button"
                onClick={() =>
                  setStep(step === "lessons" ? "subjects" : "lessons")
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>
                  {step === "lessons" ? "All Joined Subjects" : "Back to Lessons"}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Step Progress Strip */}
        <div className="grid grid-cols-4 gap-2 text-center text-[11px] sm:text-xs font-semibold">
          {[
            { key: "subjects", label: "1. Subjects" },
            { key: "lessons", label: "2. Lessons" },
            { key: "explanation", label: "3. Explanation" },
            { key: "quiz", label: "4. Quiz" },
          ].map((item) => {
            const active =
              step === item.key || (step === "summary" && item.key === "quiz");
            return (
              <div
                key={item.key}
                className={`rounded-xl border py-2 px-2 ${
                  active
                    ? "border-violet-400 bg-violet-600 text-white shadow-2xs"
                    : "border-slate-200 bg-white text-slate-500"
                }`}
              >
                {item.label}
              </div>
            );
          })}
        </div>

        {/* Level Selection Modal Card (shown right after joining a new code) */}
        {levelPromptSubject && (
          <div className="rounded-3xl border border-violet-300 bg-white p-6 shadow-xl space-y-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wide text-violet-700">
                Choose Learning Level for {levelPromptSubject.name}
              </span>
              <h2 className="font-display text-xl font-bold text-slate-900 mt-1">
                Select Beginner, Intermediate, or Advanced
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {LEARNING_LEVEL_INFO.map((item) => {
                const selected = pendingLevel === item.level;
                return (
                  <button
                    key={item.level}
                    type="button"
                    onClick={() => setPendingLevel(item.level)}
                    className={`text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                      selected
                        ? "border-violet-500 bg-violet-50 ring-2 ring-violet-500/20"
                        : "border-slate-200 hover:border-violet-300"
                    }`}
                  >
                    <div className="font-display text-sm font-bold text-slate-900 flex items-center justify-between">
                      <span>{item.level}</span>
                      {selected && (
                        <CheckCircle2 className="h-4 w-4 text-violet-600" />
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={isUpdatingLevel}
              onClick={() =>
                void handleSaveLevel(levelPromptSubject.id, pendingLevel)
              }
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              {isUpdatingLevel ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span>Continue with {pendingLevel}</span>
              )}
            </button>
          </div>
        )}

        {/* STEP 1: Subjects + Join by 6-char Code */}
        {step === "subjects" && !levelPromptSubject && (
          <div className="space-y-6">
            <form
              onSubmit={handleJoinCode}
              className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-sm space-y-3"
            >
              <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-violet-600" />
                <span>Join a Subject with 6-Character Code</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) =>
                    setJoinCode(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")
                    )
                  }
                  placeholder="ENTER CODE (E.G. ABC123)"
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-base font-bold tracking-[0.2em] uppercase text-slate-900 focus:border-violet-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isJoining}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-3 text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
                >
                  {isJoining ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <span>Join Subject</span>
                  )}
                </button>
              </div>
              {joinError && (
                <div className="flex items-center gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{joinError}</span>
                </div>
              )}
            </form>

            {isLoadingSubjects || isLoadingLessons ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="h-5 w-5 animate-spin text-violet-600" />
                <span>Loading your subjects...</span>
              </div>
            ) : subjects.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  No joined subjects yet
                </h2>
                <p className="text-sm text-slate-500">
                  Enter your teacher&apos;s 6-character subject code above to
                  unlock lessons and quizzes.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {subjects.map((subj) => (
                  <button
                    key={subj.id}
                    type="button"
                    onClick={() => void openSubject(subj.id)}
                    className="text-left rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-sm hover:border-violet-300 hover:shadow-md transition-all cursor-pointer space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-violet-50 border border-violet-200 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700">
                        {subj.student_group}
                        {subj.semester ? ` · ${subj.semester}` : ""}
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-400">
                        {subj.join_code}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      {subj.name}
                    </h3>
                    <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                      <span>
                        {subj.lessons_count} lessons ·{" "}
                        <strong className="text-violet-700">
                          {subj.selected_level || "Choose level"}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-violet-700">
                        Open <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STEP 2: Lessons inside Selected Subject + Level Switcher */}
        {step === "lessons" && subjectDetail && (
          <div className="space-y-4">
            <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-violet-600">
                    {subjectDetail.subject.student_group}
                    {subjectDetail.subject.semester
                      ? ` · ${subjectDetail.subject.semester}`
                      : ""}
                  </div>
                  <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
                    {subjectDetail.subject.name}
                  </h2>
                </div>

                {/* Change Level Anytime from Subject Page */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-500 mr-1 flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5 text-violet-600" />
                    Level:
                  </span>
                  {LEARNING_LEVEL_INFO.map((item) => {
                    const active =
                      subjectDetail.selected_level === item.level;
                    return (
                      <button
                        key={item.level}
                        type="button"
                        disabled={isUpdatingLevel}
                        onClick={() =>
                          void handleSaveLevel(
                            subjectDetail.subject.id,
                            item.level
                          )
                        }
                        title={item.description}
                        className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? "bg-violet-600 text-white shadow-2xs"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {item.level}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {isLoadingLesson ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="h-5 w-5 animate-spin text-violet-600" />
                <span>Opening lesson...</span>
              </div>
            ) : subjectDetail.lessons.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                Your teacher hasn&apos;t published any lessons in this subject
                yet.
              </div>
            ) : (
              <div className="space-y-3">
                {subjectDetail.lessons.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void openLesson(item.id)}
                    className="w-full text-left rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs hover:border-violet-300 hover:shadow-md transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-400">
                        Topic {idx + 1} · {item.active_level} Level ·{" "}
                        {item.question_count} MCQs
                      </div>
                      <h3 className="font-display text-base sm:text-lg font-bold text-slate-900">
                        {item.topic_name}
                      </h3>
                    </div>

                    <div className="flex items-center gap-3 self-start sm:self-center">
                      {item.status === "Quiz done" ? (
                        <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
                          Quiz done · {item.latest_score}/{item.latest_total} (
                          {item.latest_percentage}%)
                        </span>
                      ) : item.status === "Read" ? (
                        <span className="rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-xs font-semibold text-indigo-700">
                          Read
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600">
                          Not started
                        </span>
                      )}
                      <ArrowRight className="h-4 w-4 text-violet-600" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STEP 3: Explanation First (Quiz Locked Until Read) */}
        {step === "explanation" && lessonDetail && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-5"
          >
            <div className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-7 shadow-sm space-y-4">
              <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wide text-violet-600">
                    {lessonDetail.subject_name} · {lessonDetail.level} Level
                  </span>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                    {lessonDetail.topic_name}
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Step 3: Read Explanation</span>
                </span>
              </div>

              <FormattedExplanation text={lessonDetail.explanation} />
            </div>

            <div className="rounded-3xl border border-violet-200 bg-gradient-to-r from-violet-50 to-indigo-50 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                {!lessonDetail.has_read ? (
                  <Lock className="h-5 w-5 text-violet-600 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {lessonDetail.has_read
                      ? `${lessonDetail.level} Quiz Unlocked`
                      : "Quiz Locked Until You Finish Reading"}
                  </div>
                  <p className="text-xs text-slate-600">
                    {lessonDetail.questions.length} multiple-choice questions
                    matched to {lessonDetail.level}.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isMarkingRead}
                onClick={handleStartQuizAfterReading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-md hover:shadow-lg cursor-pointer disabled:opacity-60"
              >
                {isMarkingRead ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <span>I&apos;ve finished reading, start quiz</span>
                )}
              </button>
            </div>
          </motion.div>
        )}

        {/* STEP 4: One-Question-at-a-Time Quiz */}
        {step === "quiz" && lessonDetail && currentQuestion && (
          <motion.div
            key={`${lessonDetail.level}-${currentQuestion.id}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-7 shadow-md space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-violet-700">
                {lessonDetail.level} · Question {questionIndex + 1} of{" "}
                {lessonDetail.questions.length}
              </span>
              <span className="text-xs text-slate-500">
                {lessonDetail.topic_name}
              </span>
            </div>

            <h3 className="font-display text-base sm:text-lg font-bold text-slate-900">
              {currentQuestion.question_text}
            </h3>

            <div className="space-y-2.5">
              {OPTION_LETTERS.map((letter) => {
                const isSelected = selectedOption === letter;
                let style =
                  "border-slate-200 bg-white text-slate-800 hover:border-violet-300";

                if (feedback) {
                  if (letter === feedback.correct_option) {
                    style =
                      "border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold";
                  } else if (isSelected && !feedback.is_correct) {
                    style = "border-rose-400 bg-rose-50 text-rose-800";
                  }
                } else if (isSelected) {
                  style =
                    "border-violet-500 bg-violet-50 text-violet-900 font-semibold";
                }

                return (
                  <button
                    key={letter}
                    type="button"
                    disabled={Boolean(feedback)}
                    onClick={() => setSelectedOption(letter)}
                    className={`w-full text-left rounded-2xl border p-3.5 sm:p-4 text-sm transition-colors flex items-start gap-3 ${style} ${
                      feedback ? "cursor-default" : "cursor-pointer"
                    }`}
                  >
                    <span className="font-bold shrink-0">{letter}.</span>
                    <span>{currentQuestion.options[letter]}</span>
                  </button>
                );
              })}
            </div>

            {feedback && (
              <div
                className={`rounded-2xl border p-4 space-y-2 text-xs sm:text-sm ${
                  feedback.is_correct
                    ? "border-emerald-200 bg-emerald-50/80 text-emerald-900"
                    : "border-rose-200 bg-rose-50/80 text-rose-950"
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  {feedback.is_correct ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>Correct!</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4 text-rose-600" />
                      <span>
                        Incorrect — Correct Answer is {feedback.correct_option}:{" "}
                        {feedback.correct_answer_text}
                      </span>
                    </>
                  )}
                </div>

                {!feedback.is_correct && feedback.wrong_reason && (
                  <p className="text-rose-800">
                    <strong>Why your choice is wrong:</strong>{" "}
                    {feedback.wrong_reason}
                  </p>
                )}

                <p className="text-slate-800">
                  <strong>Why {feedback.correct_option} is right:</strong>{" "}
                  {feedback.correct_explanation}
                </p>
              </div>
            )}

            <div className="flex justify-end pt-2">
              {!feedback ? (
                <button
                  type="button"
                  disabled={!selectedOption || isChecking}
                  onClick={handleConfirmAnswer}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-3 text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  {isChecking ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <span>Confirm Answer</span>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSubmittingQuiz}
                  onClick={handleNextOrFinish}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
                >
                  {isSubmittingQuiz ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : questionIndex + 1 < lessonDetail.questions.length ? (
                    <>
                      <span>Next Question</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  ) : (
                    <span>Finish &amp; View Score</span>
                  )}
                </button>
              )}
            </div>
          </motion.div>
        )}

        {/* Quiz End Summary + Re-read / Retake / Try Another Level / Next Topic */}
        {step === "summary" && quizResult && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            <div className="rounded-3xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-violet-50 to-white p-6 sm:p-7 shadow-md space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-3 py-0.5 text-xs font-bold ${abilityClasses(
                        quizResult.ability_level
                      )}`}
                    >
                      Ability Result: {quizResult.ability_level}
                    </span>
                    <span className="rounded-full bg-indigo-100 px-3 py-0.5 text-xs font-bold text-indigo-800">
                      {quizResult.level} Level
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-extrabold text-slate-900">
                    Score: {quizResult.score} / {quizResult.total_questions} (
                    {quizResult.percentage}%)
                  </h2>
                  <p className="text-xs text-slate-600">
                    Saved for {quizResult.student_name} ·{" "}
                    {quizResult.lesson_topic}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStep("explanation")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Re-read explanation</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRetakeQuiz}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-xs font-semibold text-violet-700 hover:bg-violet-100 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Retake quiz</span>
                  </button>
                  {nextTopicLesson && (
                    <button
                      type="button"
                      onClick={() => void openLesson(nextTopicLesson.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      <span>Next Topic</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Try Another Level */}
              <div className="border-t border-indigo-200/60 pt-3 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-600">
                  Try another level:
                </span>
                {LEARNING_LEVEL_INFO.filter(
                  (i) => i.level !== quizResult.level
                ).map((item) => (
                  <button
                    key={item.level}
                    type="button"
                    onClick={() => void handleTryAnotherLevel(item.level)}
                    className="rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                  >
                    Try {item.level}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
                <Award className="h-5 w-5 text-violet-600" />
                <span>Per-Question Review</span>
              </div>

              <div className="space-y-3">
                {quizResult.answers.map((ans, idx) => (
                  <div
                    key={ans.question_id}
                    className={`rounded-2xl border p-4 space-y-2 text-xs sm:text-sm ${
                      ans.is_correct
                        ? "border-emerald-200 bg-emerald-50/50"
                        : "border-rose-200 bg-rose-50/50"
                    }`}
                  >
                    <div className="font-semibold text-slate-900">
                      {idx + 1}. {ans.question_text}
                    </div>
                    <div className="text-xs text-slate-700">
                      Your answer:{" "}
                      <strong
                        className={
                          ans.is_correct ? "text-emerald-700" : "text-rose-700"
                        }
                      >
                        {ans.selected_option}. {ans.options[ans.selected_option]}
                      </strong>{" "}
                      {!ans.is_correct && (
                        <>
                          · Correct:{" "}
                          <strong className="text-emerald-700">
                            {ans.correct_option}. {ans.options[ans.correct_option]}
                          </strong>
                        </>
                      )}
                    </div>
                    {!ans.is_correct && ans.wrong_reason && (
                      <p className="text-xs text-rose-800">
                        Why wrong: {ans.wrong_reason}
                      </p>
                    )}
                    <p className="text-xs text-slate-700">
                      Explanation: {ans.correct_explanation}
                    </p>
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
