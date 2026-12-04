import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpenCheck,
  GraduationCap,
  Sparkles,
} from "lucide-react";
import { Link } from "react-router-dom";

export function HeroSection() {
  return (
    <section
      id="home"
      className="relative overflow-hidden bg-white pt-14 pb-20 sm:pt-20 sm:pb-28 lg:pt-24"
    >
      {/* Ambient radial blurs + grid */}
      <div className="pointer-events-none absolute inset-0 bg-grid-slate [mask-image:radial-gradient(ellipse_at_top,black_45%,transparent_80%)]" />
      <motion.div
        aria-hidden="true"
        animate={{ scale: [1, 1.07, 1], opacity: [0.45, 0.65, 0.45] }}
        transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -top-28 left-1/4 h-96 w-96 -translate-x-1/2 rounded-full bg-blue-400/20 blur-3xl"
      />
      <motion.div
        aria-hidden="true"
        animate={{ scale: [1, 1.09, 1], opacity: [0.4, 0.6, 0.4] }}
        transition={{
          duration: 11,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 1,
        }}
        className="pointer-events-none absolute top-12 right-1/6 h-[26rem] w-[26rem] rounded-full bg-violet-400/20 blur-3xl"
      />

      <div className="relative mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-7 text-center"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.1, duration: 0.4 }}
            className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-gradient-to-r from-blue-50 to-violet-50 px-4 py-1.5 text-xs font-semibold text-indigo-700 shadow-2xs"
          >
            <Sparkles className="h-3.5 w-3.5 text-violet-600" />
            <span>AI-Powered Teacher &amp; Student Platform</span>
          </motion.div>

          <h1 className="font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.1]">
            Plan Smarter Lessons.{" "}
            <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 bg-clip-text text-transparent">
              Empower Every Classroom.
            </span>
          </h1>

          <p className="mx-auto max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            EduMate AI combines Gemini-assisted lesson creation, unique
            classroom access codes, backend-graded tiered quizzes, written
            assignments, and real-time weak-topic analytics in one workspace.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-1">
            <Link
              to="/login/teacher"
              className="group inline-flex w-full sm:w-auto items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-indigo-500/35"
            >
              <BookOpenCheck className="h-4 w-4" />
              <span>Teacher Portal</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>

            <Link
              to="/login/student"
              className="group inline-flex w-full sm:w-auto items-center justify-center gap-2.5 rounded-xl border border-violet-200 bg-white px-6 py-3.5 text-sm font-semibold text-violet-700 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-300 hover:bg-violet-50/70 hover:shadow-md"
            >
              <GraduationCap className="h-4 w-4 text-violet-600" />
              <span>Student Portal</span>
            </Link>

            <a
              href="#features"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:text-blue-600"
            >
              <span>Explore Features</span>
            </a>
          </div>

          <div className="grid grid-cols-3 gap-4 border-t border-slate-200/80 pt-6 max-w-lg mx-auto">
            <div>
              <div className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                3 Tiers
              </div>
              <div className="text-xs text-slate-500">
                Easy, Mid &amp; Hard
              </div>
            </div>
            <div>
              <div className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                15 MCQs
              </div>
              <div className="text-xs text-slate-500">
                Per generated lesson
              </div>
            </div>
            <div>
              <div className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                JWT + RBAC
              </div>
              <div className="text-xs text-slate-500">
                Role-isolated portals
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
