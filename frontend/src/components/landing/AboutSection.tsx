import { motion } from "framer-motion";
import {
  ArrowRight,
  BrainCircuit,
  HeartHandshake,
  ShieldCheck,
} from "lucide-react";
import { Link } from "react-router-dom";
import { fadeUpVariant, staggerContainer } from "../ui/motion";

const PILLARS = [
  {
    icon: BrainCircuit,
    title: "Teacher-Led Intelligence",
    description:
      "AI drafts the heavy lifting—structure, pacing, and variations—while educators review, customize, and guide every lesson.",
  },
  {
    icon: HeartHandshake,
    title: "Built for Real Classrooms",
    description:
      "Separate experiences for teachers and students keep prep tools focused and student workspaces clutter-free.",
  },
  {
    icon: ShieldCheck,
    title: "Structured & Reliable Foundation",
    description:
      "Engineered on a clean FastAPI, PostgreSQL, and Gemini architecture designed to scale smoothly across schools.",
  },
];

export function AboutSection() {
  return (
    <section
      id="about"
      className="relative bg-slate-50/80 py-20 sm:py-24 border-t border-slate-200/70"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-16">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <motion.div
            variants={fadeUpVariant}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.3 }}
            className="lg:col-span-5 space-y-5"
          >
            <span className="inline-flex items-center rounded-full border border-indigo-200 bg-white px-3.5 py-1 text-xs font-semibold text-indigo-700 shadow-2xs">
              About EduMate AI
            </span>
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Giving Teachers Back Their{" "}
              <span className="bg-gradient-to-r from-blue-600 to-violet-600 bg-clip-text text-transparent">
                Most Valuable Resource: Time
              </span>
            </h2>
            <p className="text-base leading-relaxed text-slate-600">
              Great teaching happens in moments of connection—mentoring
              students, sparking curiosity, and adapting to each learner.
              EduMate AI is being built to take repetitive planning and
              formatting off educators&apos; plates without sacrificing craft.
            </p>
          </motion.div>

          <motion.div
            variants={staggerContainer}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            className="lg:col-span-7 grid grid-cols-1 gap-5 sm:grid-cols-3"
          >
            {PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <motion.div
                  key={pillar.title}
                  variants={fadeUpVariant}
                  whileHover={{ y: -4 }}
                  className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm transition-shadow hover:shadow-lg hover:shadow-indigo-950/5"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-50 to-violet-100 text-indigo-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold text-slate-900">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-600">
                    {pillar.description}
                  </p>
                </motion.div>
              );
            })}
          </motion.div>
        </div>

        {/* Bottom CTA Banner */}
        <motion.div
          variants={fadeUpVariant}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-6 py-12 sm:px-12 sm:py-14 text-center text-white shadow-2xl shadow-indigo-900/20"
        >
          <div className="pointer-events-none absolute -left-16 -bottom-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-violet-300/20 blur-3xl" />

          <div className="relative mx-auto max-w-2xl space-y-5">
            <h3 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              Preview the Teacher &amp; Student Experience
            </h3>
            <p className="text-sm sm:text-base text-blue-100">
              Explore the dedicated Teacher and Student login portals designed
              for EduMate AI.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2">
              <Link
                to="/login/teacher"
                className="group inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-indigo-700 shadow-lg transition-all hover:bg-blue-50"
              >
                <span>Teacher Login</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                to="/login/student"
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur transition-all hover:bg-white/20"
              >
                <span>Student Login</span>
              </Link>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
