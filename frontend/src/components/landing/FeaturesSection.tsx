import { motion } from "framer-motion";
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FileSpreadsheet,
  Sliders,
  Users,
  Wand2,
} from "lucide-react";
import { cardHoverTransition, fadeUpVariant, staggerContainer } from "../ui/motion";

const FEATURES = [
  {
    title: "AI Lesson Plan Builder",
    description:
      "Turn a topic, grade level, and duration into structured lesson outlines with hooks, guided practice, and exit tickets.",
    icon: Wand2,
    gradient: "from-blue-600 to-indigo-600",
    tag: "Lesson Studio",
  },
  {
    title: "Smart Assignment Creator",
    description:
      "Generate multi-format assignments, discussion prompts, and scaffolded problem sets aligned to classroom goals.",
    icon: ClipboardCheck,
    gradient: "from-indigo-600 to-violet-600",
    tag: "Assessments",
  },
  {
    title: "Instant Rubric Designer",
    description:
      "Build clear, point-weighted grading rubrics so students understand expectations before they submit work.",
    icon: FileSpreadsheet,
    gradient: "from-violet-600 to-purple-600",
    tag: "Grading Clarity",
  },
  {
    title: "Differentiated Learning Tiers",
    description:
      "Adapt reading levels and practice complexity across foundational, standard, and extension tracks in one workflow.",
    icon: Sliders,
    gradient: "from-sky-500 to-blue-600",
    tag: "Accessibility",
  },
  {
    title: "Dedicated Student Workspace",
    description:
      "Give learners a distraction-free portal to view upcoming tasks, study guides, and structured rubric feedback.",
    icon: Users,
    gradient: "from-violet-500 to-indigo-600",
    tag: "Student Portal",
  },
  {
    title: "Curriculum & Pacing Insights",
    description:
      "Organize units across semesters and track lesson coverage cleanly from one centralized educator dashboard.",
    icon: BarChart3,
    gradient: "from-blue-600 to-violet-600",
    tag: "Organization",
  },
];

export function FeaturesSection() {
  return (
    <section
      id="features"
      className="relative bg-slate-50/80 py-20 sm:py-24 border-y border-slate-200/70"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Heading */}
        <motion.div
          variants={fadeUpVariant}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          className="mx-auto max-w-2xl text-center space-y-4"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white px-3.5 py-1 text-xs font-semibold text-blue-700 shadow-2xs">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Platform Capabilities</span>
          </div>
          <h2 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Everything Educators Need,{" "}
            <span className="bg-gradient-to-r from-blue-600 to-violet-600 bg-clip-text text-transparent">
              Built Into One Flow
            </span>
          </h2>
          <p className="text-base text-slate-600 sm:text-lg">
            Designed to reduce repetitive prep work while keeping teachers in
            complete control of classroom pedagogy.
          </p>
        </motion.div>

        {/* Cards Grid */}
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.15 }}
          className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
        >
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <motion.article
                key={feature.title}
                variants={fadeUpVariant}
                whileHover={{ y: -6 }}
                transition={cardHoverTransition}
                className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-7 shadow-sm transition-shadow duration-300 hover:border-indigo-200 hover:shadow-xl hover:shadow-indigo-950/5"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${feature.gradient} text-white shadow-md shadow-indigo-500/20 transition-transform duration-300 group-hover:scale-105`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-600 transition-colors group-hover:bg-indigo-50 group-hover:text-indigo-700">
                      {feature.tag}
                    </span>
                  </div>

                  <h3 className="mt-6 font-display text-lg font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                    {feature.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                    {feature.description}
                  </p>
                </div>

                <div className="mt-6 h-1 w-12 rounded-full bg-gradient-to-r from-blue-500/40 to-violet-500/40 transition-all duration-300 group-hover:w-24 group-hover:from-blue-600 group-hover:to-violet-600" />
              </motion.article>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
