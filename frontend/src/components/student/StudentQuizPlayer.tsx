import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Flame,
  History,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  XCircle,
  Zap,
} from "lucide-react";
import {
  listStudentQuizAttempts,
  loadStudentQuiz,
  submitQuizAttempt,
} from "../../api/assessments";
import type {
  QuizAttemptResponse,
  StudentQuizLoadResponse,
} from "../../types/assessment";
import type { DifficultyKey } from "../../types/lesson";
import { useToast } from "../ui/ToastProvider";

interface StudentQuizPlayerProps {
  lessonId: number;
  selectedDifficulty?: DifficultyKey;
  onAttemptSubmitted?: () => void;
}

const DIFFICULTY_OPTIONS: {
  key: DifficultyKey;
  label: string;
  description: string;
  gradient: string;
  icon: typeof Sparkles;
}[] = [
  {
    key: "easy",
    label: "Easy Quiz",
    description: "Foundational concepts (5 MCQs)",
    gradient: "from-emerald-500 to-teal-600",
    icon: Sparkles,
  },
  {
    key: "intermediate",
    label: "Intermediate Quiz",
    description: "Application & reasoning (5 MCQs)",
    gradient: "from-blue-600 to-indigo-600",
    icon: Zap,
  },
  {
    key: "hard",
    label: "Hard Quiz",
    description: "Advanced synthesis (5 MCQs)",
    gradient: "from-violet-600 to-purple-600",
    icon: Flame,
  },
];

const OPTION_LETTERS = ["A", "B", "C", "D"];

export function StudentQuizPlayer({
  lessonId,
  selectedDifficulty = "easy",
  onAttemptSubmitted,
}: StudentQuizPlayerProps) {
  const { showToast } = useToast();
  const [difficulty, setDifficulty] =
    useState<DifficultyKey>(selectedDifficulty);
  const [quizData, setQuizData] = useState<StudentQuizLoadResponse | null>(
    null
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [isLoadingQuiz, setIsLoadingQuiz] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<QuizAttemptResponse | null>(null);
  const [pastAttempts, setPastAttempts] = useState<QuizAttemptResponse[]>([]);

  useEffect(() => {
    setDifficulty(selectedDifficulty);
  }, [selectedDifficulty]);

  const fetchQuizAndAttempts = useCallback(
    async (level: DifficultyKey, signal?: AbortSignal) => {
      setIsLoadingQuiz(true);
      setErrorMessage(null);
      setResult(null);
      setAnswers({});
      setCurrentIndex(0);

      try {
        const [quiz, history] = await Promise.all([
          loadStudentQuiz(lessonId, level, signal),
          listStudentQuizAttempts(lessonId, signal),
        ]);
        setQuizData(quiz);
        setPastAttempts(history);
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Could not load quiz questions."
        );
      } finally {
        setIsLoadingQuiz(false);
      }
    },
    [lessonId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchQuizAndAttempts(difficulty, controller.signal);
    return () => controller.abort();
  }, [difficulty, fetchQuizAndAttempts]);

  const handleSelectOption = (questionIndex: number, optionText: string) => {
    setAnswers((prev) => ({ ...prev, [questionIndex]: optionText }));
  };

  const handleSubmit = async () => {
    if (!quizData || isSubmitting) return;
    setErrorMessage(null);

    const answeredList = quizData.questions
      .map((q) => ({
        question_index: q.question_index,
        selected_answer: answers[q.question_index] ?? "",
      }))
      .filter((item) => item.selected_answer.length > 0);

    if (answeredList.length < quizData.total_questions) {
      const firstUnanswered = quizData.questions.find(
        (q) => !answers[q.question_index]
      );
      if (firstUnanswered) {
        setCurrentIndex(firstUnanswered.question_index);
      }
      setErrorMessage(
        `Please answer all ${quizData.total_questions} questions before submitting (${answeredList.length}/${quizData.total_questions} answered).`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const graded = await submitQuizAttempt({
        lesson_id: lessonId,
        difficulty,
        answers: answeredList,
      });
      setResult(graded);
      setPastAttempts((prev) => [graded, ...prev]);
      showToast(
        `Quiz graded: ${graded.score}/${graded.total_questions} (${graded.percentage}%)`,
        "success"
      );
      onAttemptSubmitted?.();
    } catch (error: unknown) {
      const msg =
        error instanceof Error ? error.message : "Failed to submit quiz.";
      setErrorMessage(msg);
      showToast(msg, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentQuestion = quizData?.questions[currentIndex] ?? null;
  const answeredCount = quizData
    ? quizData.questions.filter((q) => Boolean(answers[q.question_index])).length
    : 0;

  return (
    <div className="space-y-6">
      {/* Difficulty Selector Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {DIFFICULTY_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const active = difficulty === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => setDifficulty(opt.key)}
              className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                active
                  ? "border-indigo-400 bg-gradient-to-br from-blue-50 to-violet-50 ring-4 ring-indigo-500/15 shadow-sm"
                  : "border-slate-200 bg-white hover:border-indigo-200"
              }`}
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${opt.gradient} text-white shadow-sm`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <div className="font-display text-sm font-bold text-slate-900">
                  {opt.label}
                </div>
                <div className="text-[11px] text-slate-500">
                  {opt.description}
                </div>
              </div>
            </button>
          );
        })}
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

      {isLoadingQuiz && (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center space-y-3">
          <Loader2 className="mx-auto h-7 w-7 animate-spin text-indigo-600" />
          <p className="text-sm font-medium text-slate-600">
            Loading {difficulty} quiz questions...
          </p>
        </div>
      )}

      {/* Active Quiz Runner (1 Question at a Time) */}
      {!isLoadingQuiz && quizData && !result && currentQuestion && (
        <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xl shadow-slate-900/5 space-y-6">
          {/* Top Progress + Question Navigation */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <span className="inline-flex items-center rounded-full bg-indigo-50 border border-indigo-200/80 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-700">
                {difficulty} quiz
              </span>
              <h4 className="mt-1.5 font-display text-lg font-bold text-slate-900">
                Question {currentIndex + 1} of {quizData.total_questions}
              </h4>
            </div>

            {/* Question Navigation Pills */}
            <div
              aria-label="Question Navigation"
              className="flex flex-wrap items-center gap-2"
            >
              {quizData.questions.map((q) => {
                const isCurrent = q.question_index === currentIndex;
                const isAnswered = Boolean(answers[q.question_index]);
                return (
                  <button
                    key={q.question_index}
                    type="button"
                    onClick={() => setCurrentIndex(q.question_index)}
                    aria-label={`Jump to question ${q.question_index + 1}`}
                    className={`h-9 w-9 rounded-xl font-display text-xs font-bold transition-all cursor-pointer ${
                      isCurrent
                        ? "bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-md scale-105"
                        : isAnswered
                        ? "border border-emerald-300 bg-emerald-50 text-emerald-700"
                        : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {q.question_index + 1}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Progress bar */}
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <motion.div
              animate={{
                width: `${(answeredCount / quizData.total_questions) * 100}%`,
              }}
              transition={{ duration: 0.3 }}
              className="h-full rounded-full bg-gradient-to-r from-blue-600 to-violet-600"
            />
          </div>

          {/* Single Question Card */}
          <AnimatePresence mode="wait">
            <motion.div
              key={currentQuestion.question_index}
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.2 }}
              className="space-y-5"
            >
              <h5 className="font-display text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
                {currentQuestion.question}
              </h5>

              <div className="grid grid-cols-1 gap-3">
                {currentQuestion.options.map((option, optIdx) => {
                  const isSelected =
                    answers[currentQuestion.question_index] === option;
                  return (
                    <motion.button
                      key={`${currentQuestion.question_index}-${optIdx}`}
                      type="button"
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.99 }}
                      onClick={() =>
                        handleSelectOption(currentQuestion.question_index, option)
                      }
                      className={`flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                        isSelected
                          ? "border-indigo-500 bg-gradient-to-r from-blue-50 to-violet-50 ring-4 ring-indigo-500/15 shadow-sm"
                          : "border-slate-200 bg-slate-50/60 hover:border-indigo-200 hover:bg-white"
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-display text-xs font-bold ${
                          isSelected
                            ? "bg-gradient-to-r from-blue-600 to-violet-600 text-white"
                            : "bg-white border border-slate-200 text-slate-700"
                        }`}
                      >
                        {OPTION_LETTERS[optIdx]}
                      </span>
                      <span className="text-sm sm:text-base font-medium text-slate-800">
                        {option}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Footer Controls: Previous, Next, Submit */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
            <button
              type="button"
              onClick={() => setCurrentIndex((idx) => Math.max(0, idx - 1))}
              disabled={currentIndex === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Previous</span>
            </button>

            <div className="flex items-center gap-2.5">
              {currentIndex < quizData.questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((idx) =>
                      Math.min(quizData.questions.length - 1, idx + 1)
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                >
                  <span>Next</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => void handleSubmit()}
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-md shadow-indigo-500/25 hover:shadow-lg disabled:opacity-70 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Grading...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    <span>Submit Quiz</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Graded Result View */}
      {result && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          {/* Score Card */}
          <div className="rounded-3xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 p-6 sm:p-8 text-white shadow-xl shadow-indigo-900/15 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
                <Award className="h-8 w-8 text-white" />
              </div>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-blue-100">
                  {result.difficulty} Quiz Completed
                </div>
                <h4 className="font-display text-2xl sm:text-3xl font-extrabold">
                  Score: {result.score} / {result.total_questions} (
                  {result.percentage}%)
                </h4>
                <p className="text-xs text-blue-100 mt-0.5">
                  Graded and saved by backend • Attempt #{result.id}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void fetchQuizAndAttempts(difficulty)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-indigo-700 shadow-md hover:bg-blue-50 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Retake Quiz</span>
            </button>
          </div>

          {/* Per-Question Correct/Incorrect & Explanations */}
          <div className="space-y-4">
            {result.results.map((item) => (
              <article
                key={item.question_index}
                className={`rounded-2xl border p-5 space-y-3 ${
                  item.is_correct
                    ? "border-emerald-200 bg-emerald-50/40"
                    : "border-rose-200 bg-rose-50/40"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 font-display text-xs font-bold text-slate-800">
                      {item.question_index + 1}
                    </span>
                    <h5 className="font-semibold text-sm sm:text-base text-slate-900">
                      {item.question}
                    </h5>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      item.is_correct
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {item.is_correct ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Correct</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Incorrect</span>
                      </>
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm">
                  <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                    <span className="text-slate-500">Your answer: </span>
                    <span
                      className={`font-semibold ${
                        item.is_correct ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {item.selected_answer ?? "Not answered"}
                    </span>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5">
                    <span className="text-slate-500">Correct answer: </span>
                    <span className="font-semibold text-emerald-700">
                      {item.correct_answer}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-xs sm:text-sm text-slate-700">
                  <span className="font-semibold text-indigo-700">
                    Explanation:{" "}
                  </span>
                  {item.explanation}
                </div>
              </article>
            ))}
          </div>
        </motion.div>
      )}

      {/* Past Saved Attempts */}
      {pastAttempts.length > 0 && (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <History className="h-4 w-4 text-indigo-600" />
            <span>Saved Quiz Attempts ({pastAttempts.length})</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {pastAttempts.slice(0, 6).map((attempt) => (
              <button
                key={attempt.id}
                type="button"
                onClick={() => setResult(attempt)}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left text-xs hover:border-indigo-200 hover:bg-indigo-50/40 cursor-pointer"
              >
                <div>
                  <div className="font-semibold capitalize text-slate-900">
                    {attempt.difficulty} Quiz
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {new Date(attempt.submitted_at).toLocaleString()}
                  </div>
                </div>
                <span className="rounded-lg bg-white border border-indigo-200 px-2.5 py-1 font-display font-bold text-indigo-700">
                  {attempt.score}/{attempt.total_questions}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
