import { GraduationCap } from "lucide-react";
import { loginStudent, registerStudent } from "../api/auth";
import {
  RoleLoginLayout,
  type RoleLoginConfig,
} from "../components/auth/RoleLoginLayout";

const STUDENT_CONFIG: RoleLoginConfig = {
  role: "student",
  badge: "Student Portal",
  heading: "Your Clear Path to Every Lesson",
  subheading:
    "Sign in or register to join teacher lessons via access codes, study across Easy/Intermediate/Hard modes, take quizzes, and submit assignments.",
  extraRegisterLabel: "Roll Number / Student ID",
  extraRegisterPlaceholder: "e.g. STU-2026-042",
  switchPrompt: "Are you an educator?",
  switchLabel: "Switch to Teacher Login",
  switchTo: "/login/teacher",
  redirectAfterAuth: "/student/dashboard",
  gradientPanel: "from-violet-600 via-purple-600 to-indigo-800",
  gradientButton:
    "from-violet-600 via-purple-600 to-indigo-600 shadow-violet-500/25 hover:shadow-violet-500/35",
  accentRing: "focus:border-violet-500 focus:ring-violet-500/15",
  accentText: "text-violet-600 hover:text-purple-700",
  accentBadge: "bg-violet-50 text-violet-700 border border-violet-200/80",
  icon: <GraduationCap className="h-3.5 w-3.5" />,
  highlights: [
    {
      title: "Interactive Study Modes",
      subtitle:
        "Switch smoothly between Easy, Intermediate, and Hard explanations.",
    },
    {
      title: "Backend-Graded Quizzes & Feedback",
      subtitle:
        "Complete quizzes, review explanations, and track lesson mastery.",
    },
  ],
  onLogin: ({ email, password }) => loginStudent({ email, password }),
  onRegister: ({ full_name, email, password, extra }) =>
    registerStudent({ full_name, email, password, roll_number: extra }),
};

export function StudentLoginPage() {
  return <RoleLoginLayout config={STUDENT_CONFIG} />;
}
