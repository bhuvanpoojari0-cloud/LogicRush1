import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { getStudentDetailAnalytics } from "../api/analytics";
import {
  DifficultyPerformanceChart,
  formatMetric,
} from "../components/analytics/AnalyticsCharts";
import { WeakTopicsPanel } from "../components/analytics/WeakTopicsPanel";
import type { StudentDetailAnalyticsResponse } from "../types/analytics";

export function StudentDetailAnalyticsPage() {
  const { studentIdentifier } = useParams<{ studentIdentifier: string }>();
  const decodedId = studentIdentifier
    ? decodeURIComponent(studentIdentifier)
    : "";

  const [detail, setDetail] = useState<StudentDetailAnalyticsResponse | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!decodedId) return;
    const controller = new AbortController();
    setIsLoading(true);
    setErrorMessage(null);

    getStudentDetailAnalytics(decodedId, {}, controller.signal)
      .then(setDetail)
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Could not load student detail analytics."
        );
      })
      .finally(() => setIsLoading(false));

    return () => controller.abort();
  }, [decodedId]);

  return (
    <section className="relative bg-slate-50/70 py-10 sm:py-14 min-h-[calc(100vh-4.5rem)]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        <div>
          <Link
            to="/teacher/analytics"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Analytics Dashboard</span>
          </Link>
        </div>

        {isLoading && (
          <div className="rounded-3xl border border-slate-200 bg-white p-14 text-center">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-indigo-600" />
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {!isLoading && detail && (
          <>
            {/* Student Header */}
            <div className="rounded-3xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 p-6 sm:p-8 text-white shadow-xl shadow-indigo-900/15 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div>
                <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-0.5 text-xs font-semibold text-blue-50">
                  Individual Student Analytics
                </span>
                <h1 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold">
                  {detail.student.student_name}
                </h1>
                <p className="text-xs sm:text-sm text-blue-100">
                  {detail.student.student_identifier}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-white/15 px-4 py-3 backdrop-blur">
                  <div className="text-[11px] text-blue-100">Overall</div>
                  <div className="font-display text-xl font-bold">
                    {formatMetric(detail.student.overall_performance)}
                  </div>
                </div>
                <div className="rounded-2xl bg-white/15 px-4 py-3 backdrop-blur">
                  <div className="text-[11px] text-blue-100">Completed</div>
                  <div className="font-display text-xl font-bold">
                    {detail.student.completed_lessons_count}/
                    {detail.student.joined_lessons_count}
                  </div>
                </div>
                <div className="rounded-2xl bg-white/15 px-4 py-3 backdrop-blur">
                  <div className="text-[11px] text-blue-100">Quiz Attempts</div>
                  <div className="font-display text-xl font-bold">
                    {detail.quiz_attempts.length}
                  </div>
                </div>
                <div className="rounded-2xl bg-white/15 px-4 py-3 backdrop-blur">
                  <div className="text-[11px] text-blue-100">Assignments</div>
                  <div className="font-display text-xl font-bold">
                    {detail.student.assignment_marks_total > 0
                      ? `${detail.student.assignment_marks_awarded}/${detail.student.assignment_marks_total}`
                      : "—"}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <DifficultyPerformanceChart data={detail.difficulty_performance} />

              {/* Lesson Progress */}
              <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-900/5 space-y-4">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-indigo-600" />
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Lesson Progress ({detail.lesson_progress.length})
                  </h3>
                </div>
                <div className="space-y-3">
                  {detail.lesson_progress.map((lp) => (
                    <div
                      key={lp.lesson_id}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-semibold text-indigo-700">
                            {lp.subject} • {lp.grade_or_semester}
                          </span>
                          <div className="font-semibold text-sm text-slate-900">
                            {lp.topic_name}
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {lp.is_completed && (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          )}
                          {lp.progress_percent}%
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                        <div
                          style={{ width: `${lp.progress_percent}%` }}
                          className="h-full rounded-full bg-gradient-to-r from-blue-600 to-violet-600"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <WeakTopicsPanel
              topics={detail.weak_topics}
              emptyMessage="No weak topics detected for this student yet."
            />

            {/* Quiz Attempts & Assignments */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-900/5 space-y-4">
                <div className="flex items-center gap-2">
                  <Award className="h-5 w-5 text-blue-600" />
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Quiz Attempt History ({detail.quiz_attempts.length})
                  </h3>
                </div>
                {detail.quiz_attempts.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No quiz attempts submitted yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {detail.quiz_attempts.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-xs sm:text-sm"
                      >
                        <div>
                          <div className="font-semibold text-slate-900">
                            {att.topic_name} ({att.subject})
                          </div>
                          <div className="text-xs capitalize text-slate-500">
                            {att.difficulty} •{" "}
                            {new Date(att.submitted_at).toLocaleString()}
                          </div>
                        </div>
                        <span className="rounded-xl bg-white border border-indigo-200 px-3 py-1 font-display font-bold text-indigo-700">
                          {att.score}/{att.total_questions} ({att.percentage}%)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-900/5 space-y-4">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="h-5 w-5 text-violet-600" />
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Written Assignments ({detail.assignments.length})
                  </h3>
                </div>
                {detail.assignments.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No assignments for this student&apos;s joined lessons yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {detail.assignments.map((a) => (
                      <div
                        key={a.assignment_id}
                        className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-1.5 text-xs sm:text-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-semibold text-slate-900">
                            {a.title}
                          </div>
                          <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                            {a.marks_awarded !== null
                              ? `${a.marks_awarded}/${a.max_marks}`
                              : a.submitted_at
                              ? "Pending Grade"
                              : "Not Submitted"}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500">
                          {a.subject} • {a.lesson_topic}
                        </div>
                        {a.feedback && (
                          <p className="text-xs text-indigo-800 bg-indigo-50/70 rounded-lg px-2.5 py-1.5">
                            Feedback: {a.feedback}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
