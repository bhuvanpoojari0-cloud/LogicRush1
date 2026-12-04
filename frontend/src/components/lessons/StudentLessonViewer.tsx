import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Lightbulb,
} from "lucide-react";
import { StudentQuizPlayer } from "../student/StudentQuizPlayer";
import type {
  DifficultyKey,
  LessonTabKey,
  StudentJoinedLessonResponse,
} from "../../types/lesson";

interface StudentLessonViewerProps {
  lesson: StudentJoinedLessonResponse;
}

const TABS: { key: LessonTabKey; label: string }[] = [
  { key: "summary", label: "Summary" },
  { key: "explanation", label: "Explanation" },
  { key: "easy", label: "Easy" },
  { key: "intermediate", label: "Intermediate" },
  { key: "hard", label: "Hard" },
];

export function StudentLessonViewer({ lesson }: StudentLessonViewerProps) {
  const [activeTab, setActiveTab] = useState<LessonTabKey>("summary");
  const [revealedQuestions, setRevealedQuestions] = useState<
    Record<number, boolean>
  >({});

  const { content } = lesson;

  const renderDifficulty = (level: DifficultyKey) => {
    const levelData = content[level];
    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5 space-y-2">
          <h3 className="font-display text-base font-bold text-slate-900 capitalize">
            {level} Level Explanation
          </h3>
          <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
            {levelData.explanation}
          </p>
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5 space-y-2.5">
          <h3 className="font-display text-base font-bold text-slate-900">
            Practice Questions
          </h3>
          <ul className="space-y-2">
            {levelData.questions.map((question, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800"
              >
                <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
                <span>{question}</span>
              </li>
            ))}
          </ul>
        </section>

        <StudentQuizPlayer
          lessonId={lesson.lesson_id}
          selectedDifficulty={level}
        />
      </div>
    );
  };

  return (
    <div className="rounded-3xl border border-slate-200/90 bg-white shadow-xl shadow-slate-900/5 overflow-hidden">
      <div className="border-b border-slate-200/80 bg-gradient-to-r from-violet-50/80 via-white to-blue-50/80 px-6 py-5">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-violet-700">
          <span>{lesson.grade_or_semester}</span>
          <span>•</span>
          <span>{lesson.subject}</span>
        </div>
        <h2 className="mt-1 font-display text-2xl font-extrabold text-slate-900">
          {lesson.topic_name}
        </h2>
      </div>

      <div
        role="tablist"
        aria-label="Lesson Study Sections"
        className="flex flex-wrap gap-1.5 border-b border-slate-200/80 px-6 pt-4 pb-3"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              role="tab"
              aria-selected={isActive}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`relative rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                isActive
                  ? "text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="student-lesson-active-tab"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  className="absolute inset-0 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 shadow-sm"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="p-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
          >
            {activeTab === "summary" && (
              <div className="space-y-6">
                <section className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5 space-y-2">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Simple Topic Summary
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
                    {content.simple_summary}
                  </p>
                </section>

                <section className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5 space-y-2.5">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Learning Objectives
                  </h3>
                  <ul className="space-y-2">
                    {content.learning_objectives.map((item, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 text-sm text-slate-700"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5 space-y-2.5">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Key Points
                  </h3>
                  <ul className="space-y-2">
                    {content.key_points.map((point, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-800"
                      >
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            )}

            {activeTab === "explanation" && (
              <div className="space-y-6">
                <section className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5 space-y-2">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Detailed Explanation
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
                    {content.detailed_explanation}
                  </p>
                </section>

                <section className="space-y-3">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Important Definitions
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {content.important_definitions.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1"
                      >
                        <div className="font-display text-sm font-bold text-indigo-700">
                          {item.term}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-600">
                          {item.definition}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="space-y-3">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Real-World Examples
                  </h3>
                  <div className="grid grid-cols-1 gap-3">
                    {content.real_world_examples.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-1"
                      >
                        <div className="text-sm font-semibold text-slate-900">
                          {item.title}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-600">
                          {item.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="space-y-3">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Important Assessment Questions
                  </h3>
                  <div className="space-y-2.5">
                    {content.assessment_questions.map((item, idx) => {
                      const open = Boolean(revealedQuestions[idx]);
                      return (
                        <div
                          key={idx}
                          className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-sm font-semibold text-slate-900">
                              {item.question}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedQuestions((prev) => ({
                                  ...prev,
                                  [idx]: !open,
                                }))
                              }
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-violet-700 hover:bg-violet-50 cursor-pointer"
                            >
                              <span>{open ? "Hide" : "Hint"}</span>
                              {open ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                          {open && (
                            <p className="rounded-xl bg-violet-50/70 px-3.5 py-2.5 text-xs sm:text-sm text-violet-900">
                              {item.expected_answer}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {(activeTab === "easy" ||
              activeTab === "intermediate" ||
              activeTab === "hard") &&
              renderDifficulty(activeTab)}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
