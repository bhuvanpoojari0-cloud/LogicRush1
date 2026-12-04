import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpenCheck,
  Check,
  GraduationCap,
  Sparkles,
} from "lucide-react";
import { Link } from "react-router-dom";
import { fadeUpVariant, staggerContainer } from "../ui/motion";

const STEPS = [
  {
    step: "01",
    title: "Choose Subject & Goals",
    description:
      "Enter grade level, lesson duration, and learning standards in a clean guided prompt.",
  },
  {
    step: "02",
    title: "Refine With AI Co-Pilot",
    description:
      "Preview lesson pacing, adjust differentiated tasks, and pair assignments with clear rubrics.",
  },
  {
    step: "03",
    title: "Share With Your Class",
    description:
      "Publish structured materials straight to the Student Portal with transparent expectations.",
  },
];

export function WorkflowSection() {
  return (
    <section className="bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-20">
        {/* 3-step Flow */}
        <div>
          <motion.div
            variants={fadeUpVariant}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.3 }}
            className="mx-auto max-w-2xl text-center space-y-3"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50/70 px-3.5 py-1 text-xs font-semibold text-violet-700">
              <Sparkles className="h-3.5 w-3.5" />
              <span>How EduMate AI Works</span>
            </div>
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              From Idea to Classroom-Ready in Three Steps
            </h2>
          </motion.div>

          <motion.div
            variants={staggerContainer}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3"
          >
            {STEPS.map((item) => (
              <motion.div
                key={item.step}
                variants={fadeUpVariant}
                className="relative rounded-2xl border border-slate-200/80 bg-gradient-to-b from-white to-slate-50/60 p-7 shadow-2xs"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 font-display text-sm font-bold text-white shadow-sm">
                  {item.step}
                </span>
                <h3 className="mt-5 font-display text-lg font-bold text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {item.description}
                </p>
              </motion.div>
            ))}
          </motion.div>
        </div>

        {/* Dedicated Portals Showcase */}
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          className="grid grid-cols-1 gap-8 lg:grid-cols-2"
        >
          {/* Teacher Card */}
          <motion.div
            variants={fadeUpVariant}
            whileHover={{ y: -4 }}
            className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-700 p-8 sm:p-10 text-white shadow-xl shadow-blue-900/15"
          >
            <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
            <div className="relative space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold text-blue-50 backdrop-blur">
                <BookOpenCheck className="h-3.5 w-3.5" />
                <span>For Educators</span>
              </div>

              <h3 className="font-display text-2xl sm:text-3xl font-bold">
                Teacher Portal
              </h3>
              <p className="text-sm sm:text-base text-blue-100 leading-relaxed">
                Craft complete lesson plans, generate differentiated quizzes,
                and organize grading rubrics from a calm, fast educator studio.
              </p>

              <ul className="space-y-2.5 text-sm text-blue-50">
                {[
                  "AI-assisted lesson pacing & objectives",
                  "Custom assignment & rubric templates",
                  "Classroom unit library & preview exports",
                ].map((point) => (
                  <li key={point} className="flex items-center gap-2.5">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/20">
                      <Check className="h-3 w-3" />
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-2">
                <Link
                  to="/login/teacher"
                  className="group inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-blue-700 shadow-md transition-all hover:bg-blue-50"
                >
                  <span>Go to Teacher Login</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>
          </motion.div>

          {/* Student Card */}
          <motion.div
            variants={fadeUpVariant}
            whileHover={{ y: -4 }}
            className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-600 via-purple-600 to-indigo-700 p-8 sm:p-10 text-white shadow-xl shadow-violet-900/15"
          >
            <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
            <div className="relative space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold text-violet-50 backdrop-blur">
                <GraduationCap className="h-3.5 w-3.5" />
                <span>For Learners</span>
              </div>

              <h3 className="font-display text-2xl sm:text-3xl font-bold">
                Student Portal
              </h3>
              <p className="text-sm sm:text-base text-violet-100 leading-relaxed">
                Access clear assignment instructions, interactive lesson
                summaries, and transparent rubric expectations in one place.
              </p>

              <ul className="space-y-2.5 text-sm text-violet-50">
                {[
                  "Clear task breakdowns & due-date views",
                  "Guided study notes matched to class lessons",
                  "Transparent rubric criteria before submission",
                ].map((point) => (
                  <li key={point} className="flex items-center gap-2.5">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/20">
                      <Check className="h-3 w-3" />
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-2">
                <Link
                  to="/login/student"
                  className="group inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-violet-700 shadow-md transition-all hover:bg-violet-50"
                >
                  <span>Go to Student Login</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
