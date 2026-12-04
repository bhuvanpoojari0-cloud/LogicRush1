import { CheckCircle2, Plus, Trash2 } from "lucide-react";
import type { DifficultyKey, DifficultyLevelContent } from "../../types/lesson";

interface DifficultyTabEditorProps {
  level: DifficultyKey;
  data: DifficultyLevelContent;
  onChange: (updated: DifficultyLevelContent) => void;
}

const LEVEL_META: Record<
  DifficultyKey,
  {
    label: string;
    subtitle: string;
    badgeClass: string;
    questionHeading: string;
  }
> = {
  easy: {
    label: "Easy Level",
    subtitle: "Simple explanations, foundational concepts, and 5 basic MCQs",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    questionHeading: "Basic Comprehension Questions",
  },
  intermediate: {
    label: "Intermediate Level",
    subtitle: "Detailed explanations, conceptual links, and 5 application MCQs",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    questionHeading: "Application-Based Questions",
  },
  hard: {
    label: "Hard Level",
    subtitle: "Advanced synthesis, edge cases, and 5 challenging MCQs",
    badgeClass: "bg-violet-50 text-violet-700 border-violet-200",
    questionHeading: "Challenging Analytical Questions",
  },
};

export function DifficultyTabEditor({
  level,
  data,
  onChange,
}: DifficultyTabEditorProps) {
  const meta = LEVEL_META[level];

  const updateQuestion = (index: number, value: string) => {
    const next = data.questions.map((q, idx) => (idx === index ? value : q));
    onChange({ ...data, questions: next });
  };

  const updateMcqField = (
    mcqIndex: number,
    field: "question" | "explanation",
    value: string
  ) => {
    const next = data.mcqs.map((mcq, idx) =>
      idx === mcqIndex ? { ...mcq, [field]: value } : mcq
    );
    onChange({ ...data, mcqs: next });
  };

  const updateMcqOption = (
    mcqIndex: number,
    optionIndex: number,
    value: string
  ) => {
    const next = data.mcqs.map((mcq, idx) => {
      if (idx !== mcqIndex) return mcq;
      const oldOption = mcq.options[optionIndex];
      const updatedOptions = mcq.options.map((opt, optIdx) =>
        optIdx === optionIndex ? value : opt
      );
      const updatedCorrect =
        mcq.correct_answer === oldOption ? value : mcq.correct_answer;
      return {
        ...mcq,
        options: updatedOptions,
        correct_answer: updatedCorrect,
      };
    });
    onChange({ ...data, mcqs: next });
  };

  const setCorrectOption = (mcqIndex: number, optionText: string) => {
    const next = data.mcqs.map((mcq, idx) =>
      idx === mcqIndex ? { ...mcq, correct_answer: optionText } : mcq
    );
    onChange({ ...data, mcqs: next });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${meta.badgeClass}`}
          >
            {meta.label}
          </span>
          <p className="mt-1.5 text-xs text-slate-500">{meta.subtitle}</p>
        </div>
        <span className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
          {data.mcqs.length} MCQs
        </span>
      </div>

      {/* Level Explanation */}
      <section className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-5 space-y-2.5">
        <h3 className="font-display text-base font-bold text-slate-900">
          {meta.label} Explanation
        </h3>
        <textarea
          rows={5}
          value={data.explanation}
          onChange={(e) => onChange({ ...data, explanation: e.target.value })}
          className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/15"
        />
      </section>

      {/* Level Open Questions */}
      <section className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-slate-900">
            {meta.questionHeading}
          </h3>
          <button
            type="button"
            onClick={() =>
              onChange({ ...data, questions: [...data.questions, ""] })
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        </div>
        <div className="space-y-2">
          {data.questions.map((question, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                value={question}
                onChange={(e) => updateQuestion(idx, e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/15"
              />
              {data.questions.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...data,
                      questions: data.questions.filter((_, i) => i !== idx),
                    })
                  }
                  aria-label={`Remove question ${idx + 1}`}
                  className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-400 hover:border-rose-200 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 5 MCQs */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-slate-900">
            Multiple-Choice Questions ({data.mcqs.length})
          </h3>
          <span className="text-xs text-slate-500">
            Select the radio icon to mark the correct answer
          </span>
        </div>

        {data.mcqs.map((mcq, mcqIdx) => (
          <article
            key={mcqIdx}
            className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 font-display text-xs font-bold text-white">
                {mcqIdx + 1}
              </span>
              <input
                type="text"
                value={mcq.question}
                onChange={(e) =>
                  updateMcqField(mcqIdx, "question", e.target.value)
                }
                aria-label={`MCQ ${mcqIdx + 1} question`}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {mcq.options.map((option, optIdx) => {
                const isCorrect = mcq.correct_answer === option;
                return (
                  <div
                    key={optIdx}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 transition-colors ${
                      isCorrect
                        ? "border-emerald-300 bg-emerald-50/70"
                        : "border-slate-200 bg-slate-50/50"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setCorrectOption(mcqIdx, option)}
                      title="Mark as correct answer"
                      aria-label={`Mark option ${optIdx + 1} as correct answer`}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                        isCorrect
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-slate-300 bg-white hover:border-indigo-400"
                      }`}
                    >
                      {isCorrect && <CheckCircle2 className="h-3.5 w-3.5" />}
                    </button>
                    <input
                      type="text"
                      value={option}
                      onChange={(e) =>
                        updateMcqOption(mcqIdx, optIdx, e.target.value)
                      }
                      aria-label={`MCQ ${mcqIdx + 1} option ${optIdx + 1}`}
                      className="w-full bg-transparent text-xs sm:text-sm text-slate-800 focus:outline-none"
                    />
                  </div>
                );
              })}
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Answer Explanation
              </label>
              <textarea
                rows={2}
                value={mcq.explanation}
                onChange={(e) =>
                  updateMcqField(mcqIdx, "explanation", e.target.value)
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs sm:text-sm text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
