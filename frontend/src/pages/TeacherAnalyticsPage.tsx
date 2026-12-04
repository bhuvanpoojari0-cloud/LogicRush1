import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Award,
  BarChart3,
  CheckSquare,
  Filter,
  Loader2,
  RefreshCw,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { getTeacherAnalytics } from "../api/analytics";
import {
  ClassOverviewRingChart,
  DifficultyPerformanceChart,
  formatMetric,
  LessonPerformanceChart,
  SubjectPerformanceChart,
} from "../components/analytics/AnalyticsCharts";
import { WeakTopicsPanel } from "../components/analytics/WeakTopicsPanel";
import type {
  AnalyticsFilters,
  TeacherAnalyticsResponse,
} from "../types/analytics";

const INITIAL_FILTERS: AnalyticsFilters = {
  subject: "",
  lessonId: "",
  studentIdentifier: "",
  dateFrom: "",
  dateTo: "",
};

export function TeacherAnalyticsPage() {
  const [filters, setFilters] = useState<AnalyticsFilters>(INITIAL_FILTERS);
  const [data, setData] = useState<TeacherAnalyticsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadAnalytics = useCallback(
    async (activeFilters: AnalyticsFilters, signal?: AbortSignal) => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const res = await getTeacherAnalytics(activeFilters, signal);
        setData(res);
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Could not load teacher analytics."
        );
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadAnalytics(filters, controller.signal);
    return () => controller.abort();
  }, [filters, loadAnalytics]);

  const kpis = data?.kpis;

  const kpiCards = [
    {
      label: "Total Enrolled Students",
      value: kpis ? String(kpis.total_enrolled_students) : "—",
      icon: Users,
      gradient: "from-blue-600 to-indigo-600",
    },
    {
      label: "Total Quiz Attempts",
      value: kpis ? String(kpis.total_quiz_attempts) : "—",
      icon: BarChart3,
      gradient: "from-indigo-600 to-violet-600",
    },
    {
      label: "Average Class Score",
      value: kpis ? formatMetric(kpis.average_class_score) : "—",
      icon: Award,
      gradient: "from-violet-600 to-purple-600",
    },
    {
      label: "Highest Score",
      value: kpis ? formatMetric(kpis.highest_score) : "—",
      icon: TrendingUp,
      gradient: "from-emerald-500 to-teal-600",
    },
    {
      label: "Lowest Score",
      value: kpis ? formatMetric(kpis.lowest_score) : "—",
      icon: TrendingDown,
      gradient: "from-amber-500 to-orange-600",
    },
    {
      label: "Assignment Completion",
      value: kpis ? formatMetric(kpis.assignment_completion_percentage) : "—",
      icon: CheckSquare,
      gradient: "from-sky-500 to-blue-600",
    },
  ];

  const hasActiveFilters = Object.values(filters).some(Boolean);

  return (
    <section className="relative bg-slate-50/70 py-10 sm:py-14 min-h-[calc(100vh-4.5rem)]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3.5 py-1 text-xs font-semibold text-indigo-700 shadow-2xs">
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Teacher Performance Analytics</span>
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
              Class &amp; Student Performance
            </h1>
            <p className="max-w-2xl text-sm sm:text-base text-slate-600">
              Real-time metrics computed directly from database enrollments,
              quiz attempts, assignment grades, and weak-topic detection.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadAnalytics(filters)}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw
              className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>

        {/* Filters */}
        <div className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <Filter className="h-3.5 w-3.5 text-indigo-600" />
              <span>Filter Analytics</span>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => setFilters(INITIAL_FILTERS)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Clear Filters</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label
                htmlFor="filter-subject"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                Subject
              </label>
              <select
                id="filter-subject"
                value={filters.subject}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    subject: e.target.value,
                    lessonId: "",
                  }))
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              >
                <option value="">All Subjects</option>
                {data?.filter_options.subjects.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-lesson"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                Lesson
              </label>
              <select
                id="filter-lesson"
                value={filters.lessonId}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, lessonId: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              >
                <option value="">All Lessons</option>
                {data?.filter_options.lessons
                  .filter(
                    (l) => !filters.subject || l.subject === filters.subject
                  )
                  .map((l) => (
                    <option key={l.id} value={String(l.id)}>
                      {l.topic_name} ({l.subject})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-student"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                Student
              </label>
              <select
                id="filter-student"
                value={filters.studentIdentifier}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    studentIdentifier: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              >
                <option value="">All Students</option>
                {data?.filter_options.students.map((st) => (
                  <option
                    key={st.student_identifier}
                    value={st.student_identifier}
                  >
                    {st.student_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-date-from"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                From Date
              </label>
              <input
                id="filter-date-from"
                type="date"
                value={filters.dateFrom}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, dateFrom: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="filter-date-to"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                To Date
              </label>
              <input
                id="filter-date-to"
                type="date"
                value={filters.dateTo}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, dateTo: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {isLoading && !data ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-14 text-center space-y-3">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-indigo-600" />
            <p className="text-sm text-slate-500">
              Aggregating database analytics...
            </p>
          </div>
        ) : data ? (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {kpiCards.map((card, idx) => {
                const Icon = card.icon;
                return (
                  <motion.div
                    key={card.label}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.04 }}
                    className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm space-y-3"
                  >
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${card.gradient} text-white shadow-sm`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500">
                        {card.label}
                      </div>
                      <div className="mt-1 font-display text-2xl font-extrabold text-slate-900">
                        {card.value}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <ClassOverviewRingChart
                averageScore={data.kpis.average_class_score}
                assignmentCompletion={
                  data.kpis.assignment_completion_percentage
                }
              />
              <DifficultyPerformanceChart data={data.difficulty_performance} />
              <SubjectPerformanceChart data={data.subject_performance} />
            </div>

            <LessonPerformanceChart data={data.lesson_performance} />

            {/* Weak-Topic Detection */}
            <WeakTopicsPanel topics={data.weak_topics} />

            {/* Student Performance Table */}
            <div className="rounded-3xl border border-slate-200/90 bg-white shadow-md shadow-slate-900/5 overflow-hidden">
              <div className="border-b border-slate-200/80 px-6 py-5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Individual Student Performance
                  </h3>
                  <p className="text-xs text-slate-500">
                    Click any student to open their detailed performance page
                  </p>
                </div>
                <span className="rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-xs font-semibold text-indigo-700">
                  {data.students.length} students
                </span>
              </div>

              {data.students.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  No student records match the current filters.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm">
                    <thead className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3.5">Student Name</th>
                        <th className="px-4 py-3.5">Joined Subjects</th>
                        <th className="px-4 py-3.5">Completed Lessons</th>
                        <th className="px-4 py-3.5">Easy Quiz</th>
                        <th className="px-4 py-3.5">Intermediate Quiz</th>
                        <th className="px-4 py-3.5">Hard Quiz</th>
                        <th className="px-4 py-3.5">Assignment Marks</th>
                        <th className="px-4 py-3.5">Overall</th>
                        <th className="px-5 py-3.5 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {data.students.map((student) => (
                        <tr
                          key={student.student_identifier}
                          className="transition-colors hover:bg-indigo-50/30"
                        >
                          <td className="px-5 py-4">
                            <Link
                              to={`/teacher/analytics/students/${encodeURIComponent(
                                student.student_identifier
                              )}`}
                              className="font-semibold text-slate-900 hover:text-indigo-700"
                            >
                              {student.student_name}
                            </Link>
                            <div className="text-[11px] text-slate-400">
                              {student.student_identifier}
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex flex-wrap gap-1">
                              {student.joined_subjects.length === 0 ? (
                                <span className="text-slate-400">—</span>
                              ) : (
                                student.joined_subjects.map((subj) => (
                                  <span
                                    key={subj}
                                    className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
                                  >
                                    {subj}
                                  </span>
                                ))
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-4 font-medium text-slate-700">
                            {student.completed_lessons_count} /{" "}
                            {student.joined_lessons_count}
                          </td>
                          <td className="px-4 py-4 font-medium text-emerald-700">
                            {formatMetric(student.easy_quiz_score)}
                          </td>
                          <td className="px-4 py-4 font-medium text-blue-700">
                            {formatMetric(student.intermediate_quiz_score)}
                          </td>
                          <td className="px-4 py-4 font-medium text-violet-700">
                            {formatMetric(student.hard_quiz_score)}
                          </td>
                          <td className="px-4 py-4 text-slate-700">
                            {student.assignment_marks_total > 0
                              ? `${student.assignment_marks_awarded}/${student.assignment_marks_total} (${student.assignment_score_percentage}%)`
                              : "—"}
                          </td>
                          <td className="px-4 py-4">
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-900">
                              {formatMetric(student.overall_performance)}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <Link
                              to={`/teacher/analytics/students/${encodeURIComponent(
                                student.student_identifier
                              )}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                            >
                              <span>View</span>
                              <ArrowRight className="h-3 w-3" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
