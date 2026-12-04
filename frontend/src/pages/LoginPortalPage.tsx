import { motion } from "framer-motion";
import { ArrowRight, BookOpenCheck, GraduationCap } from "lucide-react";
import { Link } from "react-router-dom";
import { cardHoverTransition, fadeUpVariant, staggerContainer } from "../components/ui/motion";

export function LoginPortalPage() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-slate-50 via-white to-slate-50 py-16 sm:py-24">
      <div className="pointer-events-none absolute inset-0 bg-grid-slate opacity-60" />

      <div className="relative mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <motion.div
          variants={fadeUpVariant}
          initial="hidden"
          animate="visible"
          className="text-center space-y-3"
        >
          <span className="inline-flex items-center rounded-full border border-indigo-200 bg-white px-3.5 py-1 text-xs font-semibold text-indigo-700 shadow-2xs">
            EduMate AI Portals
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
            Choose How You Sign In
          </h1>
          <p className="mx-auto max-w-xl text-sm sm:text-base text-slate-600">
            EduMate AI provides dedicated workspaces tailored to educators and
            students. Select your portal below to continue.
          </p>
        </motion.div>

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2"
        >
          {/* Teacher Portal Card */}
          <motion.div
            variants={fadeUpVariant}
            whileHover={{ y: -6 }}
            transition={cardHoverTransition}
            className="group relative flex flex-col justify-between rounded-3xl border border-blue-200/80 bg-white p-8 shadow-lg shadow-blue-950/5 transition-shadow hover:shadow-xl hover:shadow-blue-900/10"
          >
            <div>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25">
                <BookOpenCheck className="h-7 w-7" />
              </div>
              <h2 className="mt-6 font-display text-2xl font-bold text-slate-900">
                Teacher Login
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Create AI-assisted lesson plans, customize assignments, design
                grading rubrics, and organize classroom units.
              </p>
            </div>

            <Link
              to="/login/teacher"
              className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-blue-500/25 transition-all group-hover:shadow-lg"
            >
              <span>Continue to Teacher Portal</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </motion.div>

          {/* Student Portal Card */}
          <motion.div
            variants={fadeUpVariant}
            whileHover={{ y: -6 }}
            transition={cardHoverTransition}
            className="group relative flex flex-col justify-between rounded-3xl border border-violet-200/80 bg-white p-8 shadow-lg shadow-violet-950/5 transition-shadow hover:shadow-xl hover:shadow-violet-900/10"
          >
            <div>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-purple-600 text-white shadow-md shadow-violet-500/25">
                <GraduationCap className="h-7 w-7" />
              </div>
              <h2 className="mt-6 font-display text-2xl font-bold text-slate-900">
                Student Login
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                View upcoming assignments, explore guided lesson summaries, and
                check rubric criteria before submitting work.
              </p>
            </div>

            <Link
              to="/login/student"
              className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-violet-500/25 transition-all group-hover:shadow-lg"
            >
              <span>Continue to Student Portal</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
