import { BookOpenCheck } from "lucide-react";
import { loginTeacher, registerTeacher } from "../api/auth";
import {
  RoleLoginLayout,
  type RoleLoginConfig,
} from "../components/auth/RoleLoginLayout";

const TEACHER_CONFIG: RoleLoginConfig = {
  role: "teacher",
  badge: "Teacher Portal",
  heading: "Welcome Back to Your Teaching Studio",
  subheading:
    "Sign in or register to generate Gemini AI lessons, manage unique access codes, grade assignments, and monitor class analytics.",
  extraRegisterLabel: "Department",
  extraRegisterPlaceholder: "e.g. Science & Physics",
  switchPrompt: "Are you a student?",
  switchLabel: "Switch to Student Login",
  switchTo: "/login/student",
  redirectAfterAuth: "/teacher/dashboard",
  gradientPanel: "from-blue-600 via-blue-700 to-indigo-800",
  gradientButton:
    "from-blue-600 via-indigo-600 to-violet-600 shadow-indigo-500/25 hover:shadow-indigo-500/35",
  accentRing: "focus:border-blue-500 focus:ring-blue-500/15",
  accentText: "text-blue-600 hover:text-indigo-700",
  accentBadge: "bg-blue-50 text-blue-700 border border-blue-200/80",
  icon: <BookOpenCheck className="h-3.5 w-3.5" />,
  highlights: [
    {
      title: "AI Lesson & Quiz Studio",
      subtitle:
        "Generate structured lessons and 15 difficulty-tiered MCQs with Gemini.",
    },
    {
      title: "Classroom Access & Analytics",
      subtitle:
        "Share unique joining codes, grade written work, and detect weak topics.",
    },
  ],
  onLogin: ({ email, password }) => loginTeacher({ email, password }),
  onRegister: ({ full_name, email, password, extra }) =>
    registerTeacher({ full_name, email, password, department: extra }),
};

export function TeacherLoginPage() {
  return <RoleLoginLayout config={TEACHER_CONFIG} />;
}
