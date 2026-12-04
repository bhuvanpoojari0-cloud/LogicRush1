import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Flame,
  HelpCircle,
  Layers,
  Lightbulb,
  Loader2,
  Sparkles,
  Target,
  Zap,
} from "lucide-react";
import { StudentAssignmentsPanel } from "./StudentAssignmentsPanel";
import { StudentDoubtAssistant } from "./StudentDoubtAssistant";
import { StudentQuizPlayer } from "./StudentQuizPlayer";
import type {
  DifficultyKey,
  LessonCompletionProgress,
  StudentLessonItem,
  StudentProgressUpdateRequest,
} from "../../types/lesson";

interface StudentLessonWorkspaceProps {
  lesson: StudentLessonItem;
  isUpdatingProgress: boolean;
  onUpdateProgress: (
    lessonId: number,
    patch: Omit<StudentProgressUpdateRequest, "student_identifier">
  ) => Promise<void>;
  onAttemptSubmitted: () => void;
  onBack: () => void;
}

const DIFFICULTY_CARDS: {
  key: DifficultyKey;
  title: string;
  subtitle: string;
  badge: string;
  activeClass: string;
  iconBg: string;
  progressKey: keyof Pick<
    LessonCompletionProgress,
    "easy_completed" | "intermediate_completed" | "hard_completed"
  >;
  icon: typeof Sparkles;
}[] = [
  {
    key: "easy",
    title: "Easy Mode",
    subtitle: "Simple explanations and foundational questions",
    badge: "Beginner Friendly",
    activeClass:
      "border-emerald-400 bg-gradient-to-br from-emerald-50 to-teal-50/70 ring-4 ring-emerald-500/15",
    iconBg: "from-emerald-500 to-teal-600",
    progressKey: "easy_completed",
    icon: Sparkles,
  },
  {
    key: "intermediate",
    title: "Intermediate Mode",
    subtitle: "Detailed explanations and application-based questions",
    badge: "Core Mastery",
    activeClass:
      "border-blue-400 bg-gradient-to-br from-blue-50 to-indigo-50/80 ring-4 ring-blue-500/15",
    iconBg: "from-blue-600 to-indigo-600",
    progressKey: "intermediate_completed",
    icon: Zap,
  },
  {
    key: "hard",
    title: "Hard Mode",
    subtitle: "Advanced explanations and challenging synthesis questions",
    badge: "Deep Challenge",
    activeClass:
      "border-violet-400 bg-gradient-to-br from-violet-50 to-purple-50/80 ring-4 ring-violet-500/15",
    iconBg: "from-violet-600 to-purple-600",
    progressKey: "hard_completed",
    icon: Flame,
  },
];

export function StudentLessonWorkspace({
  lesson,
  isUpdatingProgress,
  onUpdateProgress,
  onAttemptSubmitted,
  onBack,
}: StudentLessonWorkspaceProps) {
  const [activeMode, setActiveMode] = useState<DifficultyKey>("easy");
  const [revealedHints, setRevealedHints] = useState<Record<number, boolean>>(
    {}
  );

  if (!lesson.content || !lesson.is_access_enabled) {
    return (
      <div className="rounded-3xl border border-amber-200 bg-amber-50 p-8 text-center space-y-4">
        <h2 className="font-display text-xl font-bold text-amber-900">
          Access Paused by Teacher
        </h2>
        <p className="text-sm text-amber-800 max-w-md mx-auto">
          Your teacher has temporarily disabled access to{" "}
          <span className="font-semibold">{lesson.topic_name}</span>. Please
          check back once access is re-enabled.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-xl bg-white border border-amber-300 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to My Lessons</span>
        </button>
      </div>
    );
  }

  const { content, progress } = lesson;
  const activeLevelData = content[activeMode];
  const activeModeMeta = DIFFICULTY_CARDS.find((c) => c.key === activeMode)!;
  const isActiveModeDone = progress[activeModeMeta.progressKey];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-8"
    >
      {/* Top Breadcrumb + Lesson Progress Header */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xl shadow-slate-900/5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to My Lessons</span>
          </button>

          <button
            type="button"
            disabled={isUpdatingProgress}
            onClick={() =>
              void onUpdateProgress(lesson.lesson_id, {
                mark_all_completed: !progress.is_completed,
              })
            }
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer disabled:opacity-60 ${
              progress.is_completed
                ? "bg-emerald-600 text-white shadow-sm hover:bg-emerald-700"
                : "bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-md shadow-indigo-500/20 hover:shadow-lg"
            }`}
          >
            {isUpdatingProgress ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            <span>
              {progress.is_completed
                ? "Lesson Completed"
                : "Mark Lesson Complete"}
            </span>
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-indigo-700">
            <span className="rounded-full bg-indigo-50 border border-indigo-200/80 px-3 py-0.5">
              {lesson.subject}
            </span>
            <span>•</span>
            <span>{lesson.grade_or_semester}</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            {lesson.topic_name}
          </h2>
          {lesson.subtopics.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {lesson.subtopics.map((subtopic) => (
                <span
                  key={subtopic}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600"
                >
                  {subtopic}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Completion Progress Bar */}
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-600">Lesson Completion Progress</span>
            <span className="text-indigo-700">{progress.progress_percent}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
            <motion.div
              initial={false}
              animate={{ width: `${progress.progress_percent}%` }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="h-full rounded-full bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600"
            />
          </div>
        </div>
      </div>

      {/* Lesson Summary & Learning Objectives */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-900/5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white">
                <BookOpen className="h-4 w-4" />
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900">
                Lesson Summary
              </h3>
            </div>
            <button
              type="button"
              disabled={isUpdatingProgress}
              onClick={() =>
                void onUpdateProgress(lesson.lesson_id, {
                  summary_completed: !progress.summary_completed,
                })
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                progress.summary_completed
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>
                {progress.summary_completed ? "Summary Done" : "Mark Read"}
              </span>
            </button>
          </div>
          <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
            {content.simple_summary}
          </p>
        </section>

        <section className="lg:col-span-5 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-900/5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-purple-600 text-white">
              <Target className="h-4 w-4" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              Learning Objectives
            </h3>
          </div>
          <ul className="space-y-2.5">
            {content.learning_objectives.map((obj, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs sm:text-sm text-slate-700"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
                <span>{obj}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Important Definitions & Key Points */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-900/5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <Layers className="h-4 w-4" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              Important Definitions
            </h3>
          </div>
          <div className="space-y-2.5">
            {content.important_definitions.map((item, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-indigo-100 bg-gradient-to-r from-blue-50/50 to-indigo-50/40 p-4 space-y-1"
              >
                <div className="font-display text-sm font-bold text-indigo-800">
                  {item.term}
                </div>
                <p className="text-xs sm:text-sm text-slate-700">
                  {item.definition}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-900/5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
              <Lightbulb className="h-4 w-4" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              Key Points
            </h3>
          </div>
          <ul className="space-y-2.5">
            {content.key_points.map((point, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-xs sm:text-sm text-slate-800"
              >
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-gradient-to-r from-blue-600 to-violet-600" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Detailed Lesson Explanation & Examples */}
      <section className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-md shadow-slate-900/5 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-bold text-slate-900">
              Detailed Lesson Explanation
            </h3>
            <p className="text-xs text-slate-500">
              In-depth concepts, real-world examples, and checkpoint prompts
            </p>
          </div>
          <button
            type="button"
            disabled={isUpdatingProgress}
            onClick={() =>
              void onUpdateProgress(lesson.lesson_id, {
                explanation_completed: !progress.explanation_completed,
              })
            }
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              progress.explanation_completed
                ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700"
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              {progress.explanation_completed
                ? "Explanation Done"
                : "Mark Explanation Read"}
            </span>
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5 text-sm leading-relaxed text-slate-700 whitespace-pre-line">
          {content.detailed_explanation}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          <div className="space-y-3">
            <h4 className="font-display text-sm font-bold uppercase tracking-wider text-slate-500">
              Real-World Examples
            </h4>
            {content.real_world_examples.map((ex, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1"
              >
                <div className="text-sm font-semibold text-slate-900">
                  {ex.title}
                </div>
                <p className="text-xs sm:text-sm text-slate-600">
                  {ex.description}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            <h4 className="font-display text-sm font-bold uppercase tracking-wider text-slate-500">
              Important Assessment Questions
            </h4>
            {content.assessment_questions.map((item, idx) => {
              const open = Boolean(revealedHints[idx]);
              return (
                <div
                  key={idx}
                  className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs sm:text-sm font-semibold text-slate-900">
                      {item.question}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedHints((prev) => ({
                          ...prev,
                          [idx]: !open,
                        }))
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                    >
                      <span>{open ? "Hide" : "Hint"}</span>
                      {open ? (
                        <ChevronUp className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                  {open && (
                    <p className="rounded-xl bg-indigo-50/70 px-3 py-2 text-xs text-indigo-900">
                      {item.expected_answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Three Difficulty-Level Selection Cards + Interactive Mode View */}
      <section className="space-y-5">
        <div className="space-y-1">
          <h3 className="font-display text-2xl font-extrabold text-slate-900">
            Interactive Learning Modes
          </h3>
          <p className="text-sm text-slate-600">
            Choose a difficulty level below to study tailored explanations and
            practice questions.
          </p>
        </div>

        {/* 3 Selection Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {DIFFICULTY_CARDS.map((card) => {
            const Icon = card.icon;
            const isSelected = activeMode === card.key;
            const isDone = progress[card.progressKey];
            const levelMcqCount = content[card.key].mcqs.length;

            return (
              <motion.button
                key={card.key}
                type="button"
                whileHover={{ y: -4 }}
                whileTap={{ scale: 0.99 }}
                onClick={() => setActiveMode(card.key)}
                className={`text-left rounded-2xl border p-5 transition-all cursor-pointer shadow-sm ${
                  isSelected
                    ? card.activeClass
                    : "border-slate-200 bg-white hover:border-indigo-200 hover:shadow-md"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${card.iconBg} text-white shadow-sm`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      isDone
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {isDone ? "Completed" : `${levelMcqCount} MCQs`}
                  </span>
                </div>

                <div className="mt-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {card.badge}
                  </div>
                  <div className="mt-0.5 font-display text-lg font-bold text-slate-900">
                    {card.title}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{card.subtitle}</p>
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Active Difficulty Mode Content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeMode}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xl shadow-slate-900/5 space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h4 className="font-display text-xl font-bold text-slate-900">
                  {activeModeMeta.title}
                </h4>
                <p className="text-xs text-slate-500">
                  {activeModeMeta.subtitle}
                </p>
              </div>
              <button
                type="button"
                disabled={isUpdatingProgress}
                onClick={() =>
                  void onUpdateProgress(lesson.lesson_id, {
                    [activeModeMeta.progressKey]: !isActiveModeDone,
                  })
                }
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  isActiveModeDone
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                    : "border-indigo-200 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {isActiveModeDone
                    ? `${activeModeMeta.title} Completed`
                    : `Mark ${activeModeMeta.title} Complete`}
                </span>
              </button>
            </div>

            {/* Level Explanation */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5 space-y-2">
              <h5 className="font-display text-sm font-bold uppercase tracking-wider text-slate-500">
                Explanation
              </h5>
              <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                {activeLevelData.explanation}
              </p>
            </div>

            {/* Level Questions */}
            <div className="space-y-2.5">
              <h5 className="font-display text-sm font-bold uppercase tracking-wider text-slate-500">
                Practice Questions
              </h5>
              <div className="grid grid-cols-1 gap-2">
                {activeLevelData.questions.map((question, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm text-slate-800"
                  >
                    <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                    <span>{question}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Practice Quiz (One Question at a Time, Graded on Backend) */}
            <div className="space-y-4 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <h5 className="font-display text-base font-bold text-slate-900">
                  Interactive {activeModeMeta.title} Quiz
                </h5>
                <span className="text-xs text-slate-500">
                  Answers are graded securely on the backend after submission
                </span>
              </div>

              <StudentQuizPlayer
                lessonId={lesson.lesson_id}
                selectedDifficulty={activeMode}
                onAttemptSubmitted={onAttemptSubmitted}
              />
            </div>
          </motion.div>
        </AnimatePresence>
      </section>

      {/* Student AI Doubt Assistant */}
      <StudentDoubtAssistant
        lessonId={lesson.lesson_id}
        difficultyContext={activeMode}
      />

      {/* Lesson Written Assignments */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-indigo-600" />
          <h3 className="font-display text-2xl font-extrabold text-slate-900">
            Written Assignments
          </h3>
        </div>
        <StudentAssignmentsPanel lessonId={lesson.lesson_id} />
      </section>
    </motion.div>
  );
}
