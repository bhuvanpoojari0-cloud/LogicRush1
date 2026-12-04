import { motion } from "framer-motion";
import type {
  DifficultyPerformanceItem,
  LessonPerformanceItem,
  SubjectPerformanceItem,
} from "../../types/analytics";

const DIFFICULTY_COLORS = {
  easy: "from-emerald-500 to-teal-500",
  intermediate: "from-blue-600 to-indigo-600",
  hard: "from-violet-600 to-purple-600",
} as const;

export function formatMetric(value: number | null, suffix = "%"): string {
  return value === null ? "—" : `${value}${suffix}`;
}

export function ClassOverviewRingChart({
  averageScore,
  assignmentCompletion,
}: {
  averageScore: number | null;
  assignmentCompletion: number | null;
}) {
  const rings = [
    {
      label: "Class Quiz Average",
      value: averageScore,
      stroke: "#4f46e5",
      track: "#e0e7ff",
    },
    {
      label: "Assignment Completion",
      value: assignmentCompletion,
      stroke: "#7c3aed",
      track: "#ede9fe",
    },
  ];

  const radius = 38;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-900/5 space-y-5">
      <div>
        <h3 className="font-display text-lg font-bold text-slate-900">
          Overall Performance Gauges
        </h3>
        <p className="text-xs text-slate-500">
          Real-time completion and quiz score indicators
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {rings.map((ring) => {
          const pct = ring.value ?? 0;
          const offset = circumference - (pct / 100) * circumference;

          return (
            <div
              key={ring.label}
              className="flex flex-col items-center justify-center rounded-2xl border border-slate-100 bg-slate-50/60 p-5 text-center space-y-3"
            >
              <div className="relative h-28 w-28 flex items-center justify-center">
                <svg className="h-28 w-28 -rotate-90" viewBox="0 0 96 96">
                  <circle
                    cx="48"
                    cy="48"
                    r={radius}
                    fill="none"
                    stroke={ring.track}
                    strokeWidth="9"
                  />
                  <motion.circle
                    cx="48"
                    cy="48"
                    r={radius}
                    fill="none"
                    stroke={ring.stroke}
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    initial={{ strokeDashoffset: circumference }}
                    animate={{ strokeDashoffset: offset }}
                    transition={{ duration: 0.7, ease: "easeOut" }}
                  />
                </svg>
                <span className="absolute font-display text-lg font-extrabold text-slate-900">
                  {formatMetric(ring.value)}
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-700">
                {ring.label}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DifficultyPerformanceChart({
  data,
}: {
  data: DifficultyPerformanceItem[];
}) {
  const hasAttempts = data.some((d) => d.attempts_count > 0);

  return (
    <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-900/5 space-y-5">
      <div>
        <h3 className="font-display text-lg font-bold text-slate-900">
          Performance by Difficulty Level
        </h3>
        <p className="text-xs text-slate-500">
          Average quiz percentage across Easy, Intermediate, and Hard attempts
        </p>
      </div>

      {!hasAttempts ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-sm text-slate-500">
          No quiz attempts recorded for the current filters yet.
        </div>
      ) : (
        <div className="space-y-4">
          {data.map((item) => {
            const pct = item.average_score ?? 0;
            return (
              <div key={item.difficulty} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-semibold capitalize text-slate-800">
                    {item.difficulty}{" "}
                    <span className="font-normal text-slate-400">
                      ({item.attempts_count} attempts)
                    </span>
                  </span>
                  <span className="font-display font-bold text-slate-900">
                    {formatMetric(item.average_score)}
                  </span>
                </div>
                <div className="h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.5, ease: "easeOut" }}
                    className={`h-full rounded-full bg-gradient-to-r ${
                      DIFFICULTY_COLORS[item.difficulty]
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SubjectPerformanceChart({
  data,
}: {
  data: SubjectPerformanceItem[];
}) {
  return (
    <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-900/5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-bold text-slate-900">
            Subject-Wise Performance
          </h3>
          <p className="text-xs text-slate-500">
            Quiz average score and lesson completion rate per subject
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
            Quiz Avg
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-violet-500" />
            Completion
          </span>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-sm text-slate-500">
          No subject data matches the selected filters.
        </div>
      ) : (
        <div className="space-y-4">
          {data.map((item) => (
            <div
              key={item.subject}
              className="rounded-2xl border border-slate-100 bg-slate-50/60 p-3.5 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                <span className="font-semibold text-slate-900">
                  {item.subject}
                </span>
                <span className="text-xs text-slate-500">
                  {item.enrolled_students} students • {item.attempts_count}{" "}
                  attempts
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200/80">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${item.average_score ?? 0}%` }}
                      transition={{ duration: 0.45 }}
                      className="h-full rounded-full bg-gradient-to-r from-blue-500 to-blue-600"
                    />
                  </div>
                  <span className="w-12 text-right font-semibold text-blue-700">
                    {formatMetric(item.average_score)}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200/80">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${item.completion_percentage ?? 0}%` }}
                      transition={{ duration: 0.45 }}
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-purple-600"
                    />
                  </div>
                  <span className="w-12 text-right font-semibold text-violet-700">
                    {formatMetric(item.completion_percentage)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function LessonPerformanceChart({
  data,
}: {
  data: LessonPerformanceItem[];
}) {
  return (
    <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-md shadow-slate-900/5 space-y-5">
      <div>
        <h3 className="font-display text-lg font-bold text-slate-900">
          Lesson-Wise Performance
        </h3>
        <p className="text-xs text-slate-500">
          Quiz score average, lesson completion, and assignment completion per
          lesson
        </p>
      </div>

      {data.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-sm text-slate-500">
          No lessons match the selected filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.map((lesson) => (
            <div
              key={lesson.lesson_id}
              className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold text-indigo-700">
                    {lesson.subject}
                  </span>
                  <h4 className="font-display text-sm font-bold text-slate-900">
                    {lesson.topic_name}
                  </h4>
                </div>
                <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  {lesson.enrolled_students} enrolled
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div>
                  <div className="flex justify-between text-slate-600 mb-1">
                    <span>Quiz Average ({lesson.attempts_count} attempts)</span>
                    <span className="font-semibold text-blue-700">
                      {formatMetric(lesson.average_score)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${lesson.average_score ?? 0}%` }}
                      transition={{ duration: 0.45 }}
                      className="h-full rounded-full bg-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-slate-600 mb-1">
                    <span>Lesson Completion</span>
                    <span className="font-semibold text-indigo-700">
                      {formatMetric(lesson.completion_percentage)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${lesson.completion_percentage ?? 0}%` }}
                      transition={{ duration: 0.45 }}
                      className="h-full rounded-full bg-indigo-600"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-slate-600 mb-1">
                    <span>Assignment Completion</span>
                    <span className="font-semibold text-violet-700">
                      {formatMetric(lesson.assignment_completion_percentage)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{
                        width: `${lesson.assignment_completion_percentage ?? 0}%`,
                      }}
                      transition={{ duration: 0.45 }}
                      className="h-full rounded-full bg-violet-600"
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
