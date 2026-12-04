import { AlertTriangle, BookOpenCheck, CheckCircle2 } from "lucide-react";
import type { WeakTopicItem } from "../../types/analytics";

interface WeakTopicsPanelProps {
  topics: WeakTopicItem[];
  emptyMessage?: string;
}

export function WeakTopicsPanel({
  topics,
  emptyMessage = "No weak topics detected from quiz answers yet (topics below 75% accuracy appear here).",
}: WeakTopicsPanelProps) {
  return (
    <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-900/5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-bold text-slate-900">
            Weak-Topic Detection
          </h3>
          <p className="text-xs text-slate-500">
            Topics flagged directly from actual student quiz answers and missed
            questions
          </p>
        </div>
        <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">
          {topics.length} flagged
        </span>
      </div>

      {topics.length === 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-sm text-slate-600">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <span>{emptyMessage}</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {topics.map((topic) => {
            const needsExplanation =
              topic.recommendation === "Needs More Explanation";
            return (
              <article
                key={topic.lesson_id}
                className={`rounded-2xl border p-5 space-y-3.5 ${
                  needsExplanation
                    ? "border-rose-200 bg-rose-50/40"
                    : "border-amber-200 bg-amber-50/40"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-indigo-700">
                      {topic.subject}
                    </div>
                    <h4 className="font-display text-base font-bold text-slate-900">
                      {topic.topic_name}
                    </h4>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                      needsExplanation
                        ? "bg-rose-100 text-rose-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {needsExplanation ? (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    ) : (
                      <BookOpenCheck className="h-3.5 w-3.5" />
                    )}
                    <span>{topic.recommendation}</span>
                  </span>
                </div>

                <div className="flex flex-wrap gap-3 text-xs text-slate-700">
                  <span>
                    Accuracy:{" "}
                    <strong className="text-slate-900">
                      {topic.accuracy_percentage}%
                    </strong>
                  </span>
                  <span>•</span>
                  <span>
                    Missed:{" "}
                    <strong>
                      {topic.incorrect_answers}/{topic.total_questions_answered}
                    </strong>
                  </span>
                  {topic.weakest_difficulty && (
                    <>
                      <span>•</span>
                      <span className="capitalize">
                        Weakest level:{" "}
                        <strong>{topic.weakest_difficulty}</strong>
                      </span>
                    </>
                  )}
                </div>

                {topic.most_missed_questions.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Most Missed Questions
                    </div>
                    <ul className="space-y-1.5">
                      {topic.most_missed_questions.map((mq, idx) => (
                        <li
                          key={idx}
                          className="flex items-start justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs text-slate-700"
                        >
                          <span>
                            <span className="font-semibold capitalize text-indigo-700">
                              [{mq.difficulty}]{" "}
                            </span>
                            {mq.question}
                          </span>
                          <span className="shrink-0 font-semibold text-rose-700">
                            {mq.incorrect_count}/{mq.total_count} missed
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
