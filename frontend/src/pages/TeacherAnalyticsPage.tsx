import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Award,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Filter,
  Loader2,
  RefreshCw,
  Users,
} from "lucide-react";
import { getCmPerformance } from "../api/classmind";
import type {
  AbilityLevel,
  CmStudentPerformanceRow,
  CmTeacherPerformanceResponse,
  LevelOption,
} from "../types/classmind";

const LEVELS: LevelOption[] = ["Beginner", "Intermediate", "Advanced"];

function abilityBadge(level: AbilityLevel) {
  switch (level) {
    case "Strong":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "Average":
      return "bg-amber-50 text-amber-700 border-amber-200";
    default:
      return "bg-rose-50 text-rose-700 border-rose-200";
  }
}

export function TeacherAnalyticsPage() {
  const [subjectId, setSubjectId] = useState("");
  const [lessonId, setLessonId] = useState("");
  const [levelFilter, setLevelFilter] = useState<LevelOption | "">("");
  const [data, setData] = useState<CmTeacherPerformanceResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedAttempt, setSelectedAttempt] =
    useState<CmStudentPerformanceRow | null>(null);

  const loadData = useCallback(
    async (
      subj: string,
      les: string,
      lvl: LevelOption | "",
      signal?: AbortSignal
    ) => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const res = await getCmPerformance(
          {
            subjectId: subj || undefined,
            lessonId: les || undefined,
            level: lvl || undefined,
          },
          signal
        );
        setData(res);
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Could not load student performance."
        );
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(subjectId, lessonId, levelFilter, controller.signal);
    return () => controller.abort();
  }, [subjectId, lessonId, levelFilter, loadData]);

  const filteredLessons = (data?.lessons ?? []).filter(
    (l) => !subjectId || l.subject_id === subjectId
  );

  return (
    <section className="py-8 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200/80 px-3 py-1 text-xs font-semibold text-indigo-700">
              <Users className="h-3.5 w-3.5" />
              <span>Student Performance</span>
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-2">
              Student Performance
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Filter by subject, lesson, and level, compare average scores per
              level, and tap any student to see wrong questions.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadData(subjectId, lessonId, levelFilter)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs self-start cursor-pointer"
          >
            <RefreshCw className="h-4 w-4 text-indigo-600" />
            <span>Refresh</span>
          </button>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Average Score
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 mt-1">
                {data ? `${data.overall_average}%` : "—"}
              </div>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Award className="h-5 w-5" />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Quiz Attempts
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 mt-1">
                {data ? data.total_attempts : "—"}
              </div>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Lessons Tracked
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 mt-1">
                {data ? data.lesson_analytics.length : "—"}
              </div>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-violet-50 text-violet-600 flex items-center justify-center">
              <BookOpen className="h-5 w-5" />
            </div>
          </div>
        </div>

        {/* Filter Bar: Subject + Lesson + Level */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-3 flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Filter className="h-4 w-4 text-indigo-600" />
            <span>Filters</span>
          </div>

          <div className="sm:col-span-3">
            <select
              aria-label="Filter by subject"
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setLessonId("");
                setSelectedAttempt(null);
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            >
              <option value="">All Subjects</option>
              {(data?.subjects ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.student_group})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              aria-label="Filter by lesson"
              value={lessonId}
              onChange={(e) => {
                setLessonId(e.target.value);
                setSelectedAttempt(null);
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            >
              <option value="">All Lessons</option>
              {filteredLessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.topic_name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              aria-label="Filter by level"
              value={levelFilter}
              onChange={(e) => {
                setLevelFilter(e.target.value as LevelOption | "");
                setSelectedAttempt(null);
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            >
              <option value="">All Levels</option>
              {LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>
        </div>

        {errorMessage && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-center gap-2.5 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Per-Lesson Analytics with Average Score Per Level */}
        {!isLoading && data && data.lesson_analytics.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Per-Lesson Analytics (Average Score per Level)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.lesson_analytics.map((item) => (
                <div
                  key={item.lesson_id}
                  className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
                        {item.subject_name}
                      </div>
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {item.lesson_topic}
                      </h3>
                    </div>
                    <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                      Overall: {item.average_score}%
                    </span>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-slate-600">
                    <span>
                      Students joined:{" "}
                      <strong className="text-slate-900">
                        {item.students_joined}
                      </strong>
                    </span>
                    <span>
                      Attempts:{" "}
                      <strong className="text-slate-900">
                        {item.attempts_count}
                      </strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    {LEVELS.map((lvl) => {
                      const val = item.average_score_by_level[lvl];
                      return (
                        <div
                          key={lvl}
                          className="rounded-xl bg-slate-50 border border-slate-200/70 px-2 py-2"
                        >
                          <div className="text-[10px] font-semibold uppercase text-slate-500">
                            {lvl}
                          </div>
                          <div className="text-xs font-bold text-slate-900 mt-0.5">
                            {val === null || val === undefined ? "—" : `${val}%`}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {item.most_missed_questions.length > 0 ? (
                    <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-rose-700">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>Most-Missed Questions</span>
                      </div>
                      {item.most_missed_questions.slice(0, 3).map((mq) => (
                        <div
                          key={mq.question_id}
                          className="rounded-xl bg-rose-50/60 border border-rose-100 px-3 py-2 text-xs text-slate-700 flex items-center justify-between gap-2"
                        >
                          <span className="line-clamp-1">
                            {mq.level ? `[${mq.level}] ` : ""}
                            {mq.question_text}
                          </span>
                          <span className="shrink-0 font-semibold text-rose-700">
                            {mq.wrong_count}/{mq.total_attempts} missed (
                            {mq.miss_rate}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 border-t border-slate-100 pt-2">
                      No missed questions recorded yet for this lesson.
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Student Scores Table */}
        <div className="rounded-3xl border border-slate-200/90 bg-white shadow-sm overflow-hidden">
          {isLoading ? (
            <div className="p-12 text-center text-sm text-slate-500 flex items-center justify-center gap-2.5">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
              <span>Loading student performance...</span>
            </div>
          ) : !data || data.rows.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <h2 className="font-display text-base font-bold text-slate-900">
                No student quiz attempts yet
              </h2>
              <p className="text-sm text-slate-500">
                Once students join a subject code and finish a quiz, their
                level, scores, and wrong-question details appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50/90 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Student Name</th>
                    <th className="px-5 py-3.5">Subject &amp; Lesson</th>
                    <th className="px-5 py-3.5">Level</th>
                    <th className="px-5 py-3.5">Score</th>
                    <th className="px-5 py-3.5">Percentage</th>
                    <th className="px-5 py-3.5">Ability</th>
                    <th className="px-5 py-3.5">Attempts</th>
                    <th className="px-5 py-3.5">Date</th>
                    <th className="px-5 py-3.5">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {data.rows.map((row) => {
                    const isSelected =
                      selectedAttempt?.attempt_id === row.attempt_id;
                    return (
                      <tr
                        key={row.attempt_id}
                        onClick={() =>
                          setSelectedAttempt(isSelected ? null : row)
                        }
                        className={`cursor-pointer transition-colors ${
                          isSelected ? "bg-indigo-50/60" : "hover:bg-slate-50/80"
                        }`}
                      >
                        <td className="px-5 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                          {row.student_name}
                        </td>
                        <td className="px-5 py-3.5 text-slate-700">
                          <div className="font-medium">{row.lesson_topic}</div>
                          <div className="text-xs text-slate-400">
                            {row.subject_name}
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                            {row.level}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                          {row.score} / {row.total_questions}
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-slate-900">
                          {row.percentage}%
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${abilityBadge(
                              row.ability_level
                            )}`}
                          >
                            {row.ability_level}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-slate-700">
                          {row.attempts_for_lesson}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                          {new Date(row.submitted_at).toLocaleString()}
                        </td>
                        <td className="px-5 py-3.5 text-xs font-semibold text-indigo-600 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            {isSelected ? (
                              <>
                                <span>Hide</span>
                                <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                <span>
                                  {row.wrong_questions.length} wrong
                                </span>
                                <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Selected Student Wrong-Questions Drilldown */}
        {selectedAttempt && (
          <div className="rounded-3xl border border-indigo-200 bg-white p-5 sm:p-6 shadow-md space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {selectedAttempt.student_name} — Wrong Questions (
                  {selectedAttempt.wrong_questions.length})
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedAttempt.subject_name} ·{" "}
                  {selectedAttempt.lesson_topic} ({selectedAttempt.level}) ·
                  Score {selectedAttempt.score}/
                  {selectedAttempt.total_questions} (
                  {selectedAttempt.percentage}%)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAttempt(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>

            {selectedAttempt.wrong_questions.length === 0 ? (
              <p className="text-sm font-medium text-emerald-700">
                {selectedAttempt.student_name} answered every question correctly!
              </p>
            ) : (
              <div className="space-y-3">
                {selectedAttempt.wrong_questions.map((wq, idx) => (
                  <div
                    key={wq.question_id}
                    className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 space-y-2"
                  >
                    <div className="text-sm font-semibold text-slate-900">
                      {idx + 1}. {wq.question_text}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-rose-700">
                        <span className="font-bold">Student chose: </span>
                        {wq.selected_option}. {wq.options[wq.selected_option]}
                        {wq.wrong_reason && (
                          <div className="mt-1 text-slate-600">
                            Why wrong: {wq.wrong_reason}
                          </div>
                        )}
                      </div>
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-emerald-800">
                        <span className="font-bold">Correct answer: </span>
                        {wq.correct_option}. {wq.options[wq.correct_option]}
                        <div className="mt-1 text-slate-700">
                          Why right: {wq.correct_explanation}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
