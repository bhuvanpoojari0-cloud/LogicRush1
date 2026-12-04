import { Plus, Trash2 } from "lucide-react";
import type { GeneratedLessonContent } from "../../types/lesson";

interface SummaryTabEditorProps {
  content: GeneratedLessonContent;
  onChange: (updated: GeneratedLessonContent) => void;
}

export function SummaryTabEditor({ content, onChange }: SummaryTabEditorProps) {
  const updateListField = (
    field: "learning_objectives" | "key_points",
    index: number,
    value: string
  ) => {
    const next = content[field].map((item, idx) => (idx === index ? value : item));
    onChange({ ...content, [field]: next });
  };

  const addListItem = (field: "learning_objectives" | "key_points") => {
    onChange({ ...content, [field]: [...content[field], ""] });
  };

  const removeListItem = (
    field: "learning_objectives" | "key_points",
    index: number
  ) => {
    if (content[field].length <= 1) return;
    onChange({
      ...content,
      [field]: content[field].filter((_, idx) => idx !== index),
    });
  };

  return (
    <div className="space-y-6">
      {/* Simple Topic Summary */}
      <section className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-slate-900">
            Simple Topic Summary
          </h3>
          <span className="text-[11px] font-medium text-slate-400">
            Editable
          </span>
        </div>
        <textarea
          rows={4}
          value={content.simple_summary}
          onChange={(e) =>
            onChange({ ...content, simple_summary: e.target.value })
          }
          className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/15"
        />
      </section>

      {/* Learning Objectives */}
      <section className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-slate-900">
            Learning Objectives
          </h3>
          <button
            type="button"
            onClick={() => addListItem("learning_objectives")}
            className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        </div>
        <div className="space-y-2">
          {content.learning_objectives.map((objective, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                value={objective}
                onChange={(e) =>
                  updateListField("learning_objectives", idx, e.target.value)
                }
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/15"
              />
              {content.learning_objectives.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeListItem("learning_objectives", idx)}
                  aria-label={`Delete learning objective ${idx + 1}`}
                  className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-400 hover:border-rose-200 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Key Points */}
      <section className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-slate-900">
            Key Points
          </h3>
          <button
            type="button"
            onClick={() => addListItem("key_points")}
            className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        </div>
        <div className="space-y-2">
          {content.key_points.map((point, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                value={point}
                onChange={(e) =>
                  updateListField("key_points", idx, e.target.value)
                }
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/15"
              />
              {content.key_points.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeListItem("key_points", idx)}
                  aria-label={`Delete key point ${idx + 1}`}
                  className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-400 hover:border-rose-200 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
