import { useState, type FormEvent, type KeyboardEvent } from "react";
import { Loader2, Plus, Sparkles, Trash2, X } from "lucide-react";
import type { LessonGenerateRequest } from "../../types/lesson";

interface LessonFormProps {
  isGenerating: boolean;
  onGenerate: (payload: LessonGenerateRequest) => void;
}

export function LessonForm({ isGenerating, onGenerate }: LessonFormProps) {
  const [gradeOrSemester, setGradeOrSemester] = useState("");
  const [subject, setSubject] = useState("");
  const [topicName, setTopicName] = useState("");
  const [subtopicDraft, setSubtopicDraft] = useState("");
  const [subtopics, setSubtopics] = useState<string[]>([]);
  const [objectives, setObjectives] = useState<string[]>([""]);
  const [validationError, setValidationError] = useState<string | null>(null);

  const addSubtopicsFromText = (raw: string) => {
    const parsed = raw
      .split(/[\n,]+/)
      .map((item) => item.trim())
      .filter(Boolean);
    if (parsed.length === 0) return;
    setSubtopics((prev) => {
      const existingLower = new Set(prev.map((s) => s.toLowerCase()));
      const uniqueNew = parsed.filter((s) => !existingLower.has(s.toLowerCase()));
      return [...prev, ...uniqueNew];
    });
    setSubtopicDraft("");
  };

  const handleSubtopicKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addSubtopicsFromText(subtopicDraft);
    }
  };

  const removeSubtopic = (index: number) => {
    setSubtopics((prev) => prev.filter((_, i) => i !== index));
  };

  const updateObjective = (index: number, value: string) => {
    setObjectives((prev) => prev.map((obj, i) => (i === index ? value : obj)));
  };

  const addObjective = () => {
    setObjectives((prev) => [...prev, ""]);
  };

  const removeObjective = (index: number) => {
    setObjectives((prev) =>
      prev.length > 1 ? prev.filter((_, i) => i !== index) : [""]
    );
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);

    const pendingSubtopics = subtopicDraft.trim()
      ? [
          ...subtopics,
          ...subtopicDraft
            .split(/[\n,]+/)
            .map((s) => s.trim())
            .filter(Boolean),
        ]
      : subtopics;

    const cleanedSubtopics = Array.from(new Set(pendingSubtopics));
    const cleanedObjectives = objectives
      .map((item) => item.trim())
      .filter(Boolean);

    if (!gradeOrSemester.trim()) {
      setValidationError("Please enter a grade or semester.");
      return;
    }
    if (!subject.trim()) {
      setValidationError("Please enter a subject.");
      return;
    }
    if (!topicName.trim()) {
      setValidationError("Please enter a topic name.");
      return;
    }
    if (cleanedSubtopics.length === 0) {
      setValidationError("Please add at least one subtopic.");
      return;
    }
    if (cleanedObjectives.length === 0) {
      setValidationError("Please enter at least one learning objective.");
      return;
    }

    if (subtopicDraft.trim()) {
      setSubtopics(cleanedSubtopics);
      setSubtopicDraft("");
    }

    onGenerate({
      grade_or_semester: gradeOrSemester.trim(),
      subject: subject.trim(),
      topic_name: topicName.trim(),
      subtopics: cleanedSubtopics,
      learning_objectives: cleanedObjectives,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-7 shadow-lg shadow-slate-900/5 space-y-5"
    >
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-semibold text-indigo-700">
          <Sparkles className="h-3 w-3" />
          <span>Gemini Lesson Builder</span>
        </span>
        <h2 className="font-display text-xl font-bold text-slate-900 pt-1">
          Lesson Parameters
        </h2>
        <p className="text-xs text-slate-500">
          Enter curriculum details to generate explanations, examples, and
          tiered MCQs.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
        <div>
          <label
            htmlFor="grade-or-semester"
            className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
          >
            Grade or Semester
          </label>
          <input
            id="grade-or-semester"
            type="text"
            value={gradeOrSemester}
            onChange={(e) => setGradeOrSemester(e.target.value)}
            placeholder="e.g. Grade 10 / Semester 2"
            disabled={isGenerating}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/15 disabled:opacity-60"
          />
        </div>

        <div>
          <label
            htmlFor="subject"
            className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
          >
            Subject
          </label>
          <input
            id="subject"
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. Physics"
            disabled={isGenerating}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/15 disabled:opacity-60"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="topic-name"
          className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
        >
          Topic Name
        </label>
        <input
          id="topic-name"
          type="text"
          value={topicName}
          onChange={(e) => setTopicName(e.target.value)}
          placeholder="e.g. Newton's Laws of Motion"
          disabled={isGenerating}
          className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/15 disabled:opacity-60"
        />
      </div>

      {/* Subtopics */}
      <div>
        <label
          htmlFor="subtopics-input"
          className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
        >
          Subtopics
        </label>
        <div className="mt-1.5 flex gap-2">
          <input
            id="subtopics-input"
            type="text"
            value={subtopicDraft}
            onChange={(e) => setSubtopicDraft(e.target.value)}
            onKeyDown={handleSubtopicKeyDown}
            placeholder="Type a subtopic and press Enter"
            disabled={isGenerating}
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/15 disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => addSubtopicsFromText(subtopicDraft)}
            disabled={isGenerating || !subtopicDraft.trim()}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        </div>
        {subtopics.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {subtopics.map((item, idx) => (
              <span
                key={`${item}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50/80 px-3 py-1 text-xs font-medium text-indigo-800"
              >
                <span>{item}</span>
                <button
                  type="button"
                  onClick={() => removeSubtopic(idx)}
                  disabled={isGenerating}
                  aria-label={`Remove subtopic ${item}`}
                  className="rounded-full p-0.5 text-indigo-500 hover:bg-indigo-100 hover:text-indigo-900 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Learning Objectives */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-700">
            Learning Objectives
          </span>
          <button
            type="button"
            onClick={addObjective}
            disabled={isGenerating}
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Objective</span>
          </button>
        </div>

        <div className="space-y-2">
          {objectives.map((objective, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                value={objective}
                onChange={(e) => updateObjective(idx, e.target.value)}
                placeholder={`Objective ${idx + 1} (e.g. Apply F = ma to real scenarios)`}
                disabled={isGenerating}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/15 disabled:opacity-60"
              />
              {objectives.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeObjective(idx)}
                  disabled={isGenerating}
                  aria-label={`Remove objective ${idx + 1}`}
                  className="rounded-xl border border-slate-200 p-2.5 text-slate-400 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {validationError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          {validationError}
        </div>
      )}

      <button
        type="submit"
        disabled={isGenerating}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-indigo-500/35 disabled:opacity-75 disabled:hover:translate-y-0 cursor-pointer"
      >
        {isGenerating ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Generating Lesson with Gemini...</span>
          </>
        ) : (
          <>
            <Sparkles className="h-4 w-4" />
            <span>Generate Lesson</span>
          </>
        )}
      </button>
    </form>
  );
}
