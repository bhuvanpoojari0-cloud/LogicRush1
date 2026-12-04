import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Send,
} from "lucide-react";
import {
  listStudentAssignments,
  submitStudentAssignment,
} from "../../api/assessments";
import type { StudentAssignmentItem } from "../../types/assessment";
import { useToast } from "../ui/ToastProvider";

interface StudentAssignmentsPanelProps {
  lessonId?: number;
}

export function StudentAssignmentsPanel({
  lessonId,
}: StudentAssignmentsPanelProps) {
  const { showToast } = useToast();
  const [assignments, setAssignments] = useState<StudentAssignmentItem[]>([]);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [submittingId, setSubmittingId] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fetchAssignments = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const items = await listStudentAssignments(lessonId, signal);
        setAssignments(items);
        setDrafts((prev) => {
          const next = { ...prev };
          for (const item of items) {
            if (item.submission && next[item.id] === undefined) {
              next[item.id] = item.submission.submission_text;
            }
          }
          return next;
        });
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Could not load assignments."
        );
      } finally {
        setIsLoading(false);
      }
    },
    [lessonId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchAssignments(controller.signal);
    return () => controller.abort();
  }, [fetchAssignments]);

  const handleSubmit = async (assignmentId: number) => {
    const text = (drafts[assignmentId] ?? "").trim();
    if (!text) {
      setErrorMessage("Please write your assignment response before submitting.");
      return;
    }

    setSubmittingId(assignmentId);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const updated = await submitStudentAssignment(assignmentId, {
        submission_text: text,
      });
      setAssignments((prev) =>
        prev.map((item) =>
          item.id === assignmentId ? { ...item, submission: updated } : item
        )
      );
      setStatusMessage("Assignment response submitted.");
      showToast("Assignment response submitted.", "success");
    } catch (error: unknown) {
      const msg =
        error instanceof Error
          ? error.message
          : "Could not submit assignment.";
      setErrorMessage(msg);
      showToast(msg, "error");
    } finally {
      setSubmittingId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center">
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {errorMessage && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs sm:text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {statusMessage && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs sm:text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{statusMessage}</span>
        </div>
      )}

      {assignments.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white/80 p-8 text-center space-y-2">
          <ClipboardList className="mx-auto h-7 w-7 text-slate-400" />
          <p className="text-sm font-semibold text-slate-700">
            No Written Assignments Assigned Yet
          </p>
          <p className="text-xs text-slate-500">
            When your teacher creates a written assignment for your joined
            lessons, it will appear here with instructions, marks, and due date.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {assignments.map((item) => {
            const sub = item.submission;
            const isGraded = sub?.marks_awarded !== null && sub?.marks_awarded !== undefined;
            const isBusy = submittingId === item.id;

            return (
              <article
                key={item.id}
                className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-900/5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-indigo-700">
                      <span>{item.subject}</span>
                      <span>•</span>
                      <span>{item.lesson_topic}</span>
                    </div>
                    <h4 className="mt-1 font-display text-lg font-bold text-slate-900">
                      {item.title}
                    </h4>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                      Max Marks: {item.max_marks}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600">
                      <Calendar className="h-3.5 w-3.5" />
                      Due {new Date(item.due_at).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm text-slate-700 whitespace-pre-line">
                  {item.instructions}
                </div>

                {isGraded && sub && (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-1">
                    <div className="text-sm font-bold text-emerald-900">
                      Graded: {sub.marks_awarded} / {sub.max_marks} marks
                    </div>
                    {sub.feedback && (
                      <p className="text-xs sm:text-sm text-emerald-800">
                        Teacher feedback: {sub.feedback}
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Your Written Response
                  </label>
                  <textarea
                    rows={4}
                    disabled={isGraded || isBusy}
                    value={drafts[item.id] ?? ""}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [item.id]: e.target.value,
                      }))
                    }
                    placeholder="Write your assignment answer here..."
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/15 disabled:opacity-70"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">
                      {sub
                        ? `Last submitted ${new Date(
                            sub.submitted_at
                          ).toLocaleString()}`
                        : "Not submitted yet"}
                    </span>
                    {!isGraded && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSubmit(item.id)}
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:shadow-md disabled:opacity-60 cursor-pointer"
                      >
                        {isBusy ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Submitting...</span>
                          </>
                        ) : (
                          <>
                            <Send className="h-4 w-4" />
                            <span>
                              {sub ? "Update Submission" : "Submit Assignment"}
                            </span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
