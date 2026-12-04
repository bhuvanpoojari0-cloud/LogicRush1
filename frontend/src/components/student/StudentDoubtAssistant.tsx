import { useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
} from "lucide-react";
import { askStudentDoubt } from "../../api/lessons";
import type { DifficultyKey, StudentDoubtResponse } from "../../types/lesson";
import { useToast } from "../ui/ToastProvider";

interface StudentDoubtAssistantProps {
  lessonId: number;
  difficultyContext: DifficultyKey;
}

export function StudentDoubtAssistant({
  lessonId,
  difficultyContext,
}: StudentDoubtAssistantProps) {
  const { showToast } = useToast();
  const [question, setQuestion] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [history, setHistory] = useState<StudentDoubtResponse[]>([]);

  const submitQuestion = async (promptText: string) => {
    const cleaned = promptText.trim();
    if (cleaned.length < 3 || isAsking) return;

    setIsAsking(true);
    setErrorMessage(null);
    try {
      const reply = await askStudentDoubt(lessonId, {
        question: cleaned,
        difficulty_context: difficultyContext,
      });
      setHistory((prev) => [reply, ...prev]);
      setQuestion("");
    } catch (error: unknown) {
      const msg =
        error instanceof Error
          ? error.message
          : "Could not reach the AI Doubt Assistant.";
      setErrorMessage(msg);
      showToast(msg, "error");
    } finally {
      setIsAsking(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (question.trim().length < 3) {
      setErrorMessage("Please enter a question of at least 3 characters.");
      return;
    }
    void submitQuestion(question);
  };

  return (
    <section className="rounded-3xl border border-indigo-200/80 bg-white p-6 sm:p-8 shadow-md shadow-indigo-950/5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              AI Student Doubt Assistant
            </h3>
            <p className="text-xs text-slate-500">
              Ask conceptual questions grounded in this lesson (adapted to{" "}
              <span className="font-semibold capitalize text-indigo-700">
                {difficultyContext}
              </span>{" "}
              mode)
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={isAsking}
          placeholder="Ask a doubt about this lesson (e.g. Why does inertia depend on mass?)"
          className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/15 disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={isAsking}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 hover:shadow-lg disabled:opacity-70 cursor-pointer"
        >
          {isAsking ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Thinking...</span>
            </>
          ) : (
            <>
              <Send className="h-4 w-4" />
              <span>Ask Doubt</span>
            </>
          )}
        </button>
      </form>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs sm:text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {history.length > 0 && (
        <div className="space-y-3 pt-1">
          {history.map((item, idx) => (
            <motion.article
              key={`${item.answered_at}-${idx}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-2xl border border-slate-200/90 bg-slate-50/60 p-5 space-y-3"
            >
              <div className="text-xs font-semibold text-indigo-700">
                Q: {item.question}
              </div>
              <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                {item.answer}
              </p>
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 px-3.5 py-2 text-xs text-indigo-900">
                <span className="font-semibold">Key Takeaway: </span>
                {item.key_takeaway}
              </div>
              <button
                type="button"
                onClick={() => void submitQuestion(item.suggested_follow_up)}
                disabled={isAsking}
                className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-50 cursor-pointer"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                <span>Follow-up: {item.suggested_follow_up}</span>
              </button>
            </motion.article>
          ))}
        </div>
      )}
    </section>
  );
}
