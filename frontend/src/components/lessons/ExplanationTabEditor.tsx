import { Plus, Trash2 } from "lucide-react";
import type { GeneratedLessonContent } from "../../types/lesson";

interface ExplanationTabEditorProps {
  content: GeneratedLessonContent;
  onChange: (updated: GeneratedLessonContent) => void;
}

export function ExplanationTabEditor({
  content,
  onChange,
}: ExplanationTabEditorProps) {
  const updateDefinition = (
    index: number,
    key: "term" | "definition",
    value: string
  ) => {
    const next = content.important_definitions.map((item, idx) =>
      idx === index ? { ...item, [key]: value } : item
    );
    onChange({ ...content, important_definitions: next });
  };

  const updateExample = (
    index: number,
    key: "title" | "description",
    value: string
  ) => {
    const next = content.real_world_examples.map((item, idx) =>
      idx === index ? { ...item, [key]: value } : item
    );
    onChange({ ...content, real_world_examples: next });
  };

  const updateAssessment = (
    index: number,
    key: "question" | "expected_answer",
    value: string
  ) => {
    const next = content.assessment_questions.map((item, idx) =>
      idx === index ? { ...item, [key]: value } : item
    );
    onChange({ ...content, assessment_questions: next });
  };

  return (
    <div className="space-y-6">
      {/* Detailed Topic Explanation */}
      <section className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-slate-900">
            Detailed Topic Explanation
          </h3>
          <span className="text-[11px] font-medium text-slate-400">
            Editable
          </span>
        </div>
        <textarea
          rows={7}
          value={content.detailed_explanation}
          onChange={(e) =>
            onChange({ ...content, detailed_explanation: e.target.value })
          }
          className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/15"
        />
      </section>

      {/* Important Definitions */}
      <section className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-slate-900">
            Important Definitions
          </h3>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...content,
                important_definitions: [
                  ...content.important_definitions,
                  { term: "", definition: "" },
                ],
              })
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Definition</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {content.important_definitions.map((item, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={item.term}
                  onChange={(e) => updateDefinition(idx, "term", e.target.value)}
                  placeholder="Term"
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
                {content.important_definitions.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...content,
                        important_definitions:
                          content.important_definitions.filter(
                            (_, i) => i !== idx
                          ),
                      })
                    }
                    aria-label={`Remove definition ${idx + 1}`}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                value={item.definition}
                onChange={(e) =>
                  updateDefinition(idx, "definition", e.target.value)
                }
                placeholder="Definition"
                className="w-full rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          ))}
        </div>
      </section>

      {/* Real-World Examples */}
      <section className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-slate-900">
            Real-World Examples
          </h3>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...content,
                real_world_examples: [
                  ...content.real_world_examples,
                  { title: "", description: "" },
                ],
              })
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Example</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {content.real_world_examples.map((item, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={item.title}
                  onChange={(e) => updateExample(idx, "title", e.target.value)}
                  placeholder="Example title"
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
                {content.real_world_examples.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...content,
                        real_world_examples: content.real_world_examples.filter(
                          (_, i) => i !== idx
                        ),
                      })
                    }
                    aria-label={`Remove example ${idx + 1}`}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                value={item.description}
                onChange={(e) =>
                  updateExample(idx, "description", e.target.value)
                }
                placeholder="Example explanation"
                className="w-full rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          ))}
        </div>
      </section>

      {/* Important Assessment Questions */}
      <section className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-slate-900">
            Important Assessment Questions
          </h3>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...content,
                assessment_questions: [
                  ...content.assessment_questions,
                  { question: "", expected_answer: "" },
                ],
              })
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Question</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {content.assessment_questions.map((item, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={item.question}
                  onChange={(e) =>
                    updateAssessment(idx, "question", e.target.value)
                  }
                  placeholder="Assessment question"
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
                {content.assessment_questions.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...content,
                        assessment_questions:
                          content.assessment_questions.filter(
                            (_, i) => i !== idx
                          ),
                      })
                    }
                    aria-label={`Remove assessment question ${idx + 1}`}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                value={item.expected_answer}
                onChange={(e) =>
                  updateAssessment(idx, "expected_answer", e.target.value)
                }
                placeholder="Expected answer guidance"
                className="w-full rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
