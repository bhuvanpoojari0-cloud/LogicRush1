import { useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Loader2,
  Sparkles,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { loginStudent, registerStudent } from "../api/auth";
import {
  selectStudentSubjectLevel,
  studentJoinSubjectByCode,
} from "../api/classmind";
import {
  RoleLoginLayout,
  type RoleLoginConfig,
} from "../components/auth/RoleLoginLayout";
import { BrandLogo } from "../components/ui/BrandLogo";
import { useToast } from "../components/ui/ToastProvider";
import { useAuth } from "../context/AuthContext";
import {
  LEARNING_LEVEL_INFO,
  type CmStudentJoinResponse,
  type LevelOption,
} from "../types/classmind";

const STUDENT_CONFIG: RoleLoginConfig = {
  role: "student",
  badge: "Student Portal",
  heading: "Your Clear Path to Every Lesson",
  subheading:
    "Sign in or join directly with your teacher's 6-character subject code to study topic explanations and take interactive quizzes.",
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
      title: "Choose Your Learning Level",
      subtitle:
        "Pick Beginner, Intermediate, or Advanced and switch levels anytime.",
    },
    {
      title: "Instant Question-by-Question Feedback",
      subtitle:
        "Read first, then answer one question at a time with full explanations.",
    },
  ],
  onLogin: ({ email, password }) => loginStudent({ email, password }),
  onRegister: ({ full_name, email, password, extra }) =>
    registerStudent({ full_name, email, password, roll_number: extra }),
};

export function StudentLoginPage() {
  const { setSession } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [authTab, setAuthTab] = useState<"code" | "email">("code");
  const [studentName, setStudentName] = useState("");
  const [subjectCode, setSubjectCode] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [pendingJoin, setPendingJoin] = useState<CmStudentJoinResponse | null>(
    null
  );
  const [chosenLevel, setChosenLevel] = useState<LevelOption>("Beginner");
  const [isSavingLevel, setIsSavingLevel] = useState(false);

  if (authTab === "email") {
    return (
      <div>
        <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setAuthTab("code")}
            className="text-xs font-semibold text-violet-700 hover:text-violet-900 cursor-pointer"
          >
            ← Back to Quick Join with Name &amp; Subject Code
          </button>
        </div>
        <RoleLoginLayout config={STUDENT_CONFIG} />
      </div>
    );
  }

  const handleCodeJoin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);

    if (studentName.trim().length < 2) {
      setErrorMsg("Please enter your full name.");
      return;
    }
    const cleanedCode = subjectCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    if (cleanedCode.length !== 6) {
      setErrorMsg("Please enter a valid 6-character subject code.");
      return;
    }

    setIsJoining(true);
    try {
      const joined = await studentJoinSubjectByCode({
        student_name: studentName.trim(),
        subject_code: cleanedCode,
      });
      setSession({
        access_token: joined.student_token,
        token_type: "bearer",
        user: {
          id: joined.student_id,
          role: "student",
          full_name: joined.student_name,
          email: `${joined.student_id}@student.edumate.local`,
        },
      });
      if (joined.subject.selected_level) {
        setChosenLevel(joined.subject.selected_level);
      }
      setPendingJoin(joined);
      showToast(
        `Joined ${joined.subject.name}! Now choose your level.`,
        "success"
      );
    } catch (error: unknown) {
      const msg =
        error instanceof Error
          ? error.message
          : "Invalid subject code. Please check with your teacher.";
      setErrorMsg(msg);
      showToast(msg, "error");
    } finally {
      setIsJoining(false);
    }
  };

  const handleConfirmLevel = async () => {
    if (!pendingJoin || isSavingLevel) return;
    setIsSavingLevel(true);
    try {
      await selectStudentSubjectLevel(pendingJoin.subject.id, chosenLevel);
      showToast(`Level set to ${chosenLevel}.`, "success");
      navigate(
        `/student/dashboard?subjectId=${encodeURIComponent(pendingJoin.subject.id)}`,
        { replace: true }
      );
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : "Could not save level.",
        "error"
      );
    } finally {
      setIsSavingLevel(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 grid grid-cols-1 lg:grid-cols-12">
      <div className="relative hidden lg:flex lg:col-span-5 flex-col justify-between overflow-hidden bg-gradient-to-br from-violet-600 via-purple-600 to-indigo-800 p-10 xl:p-12 text-white">
        <div className="relative space-y-8">
          <div className="flex items-center justify-between">
            <BrandLogo inverted />
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Home</span>
            </Link>
          </div>
          <div className="space-y-4 pt-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <GraduationCap className="h-3.5 w-3.5" />
              <span>Student Portal</span>
            </span>
            <h1 className="font-display text-3xl font-extrabold leading-tight">
              Enter Your Subject Code to Start Learning
            </h1>
            <p className="text-sm text-white/85">
              Type your name and your teacher&apos;s 6-character subject code,
              then choose Beginner, Intermediate, or Advanced to start.
            </p>
          </div>
        </div>
        <div className="text-xs text-white/75">
          All joined subjects and chosen levels stay remembered on your
          dashboard.
        </div>
      </div>

      <div className="lg:col-span-7 flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xl shadow-slate-900/5 space-y-6">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 border border-violet-200 px-3 py-1 text-xs font-semibold text-violet-700">
              <KeyRound className="h-3.5 w-3.5" />
              <span>
                {pendingJoin ? "Step 2: Choose Level" : "Student Code Login"}
              </span>
            </span>
            <Link
              to="/"
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Home
            </Link>
          </div>

          {!pendingJoin ? (
            <>
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900">
                  Join Subject with Code
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Enter your name and the 6-character code from your teacher.
                </p>
              </div>

              <form onSubmit={handleCodeJoin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700 mb-1.5">
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 focus:border-violet-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700 mb-1.5">
                    6-Character Subject Code
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={subjectCode}
                    onChange={(e) =>
                      setSubjectCode(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")
                      )
                    }
                    placeholder="ABC123"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-lg font-bold tracking-[0.22em] uppercase text-slate-900 focus:border-violet-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/15"
                  />
                </div>

                {errorMsg && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-700">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isJoining}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-md shadow-violet-500/25 hover:shadow-lg transition-all cursor-pointer disabled:opacity-60"
                >
                  {isJoining ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Verifying Code...</span>
                    </>
                  ) : (
                    <>
                      <span>Continue</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="border-t border-slate-100 pt-4 flex flex-col gap-2 text-center text-xs text-slate-500">
                <button
                  type="button"
                  onClick={() => setAuthTab("email")}
                  className="font-semibold text-violet-600 hover:text-violet-800 cursor-pointer"
                >
                  Or sign in with Student Email &amp; Password
                </button>
                <div>
                  Are you an educator?{" "}
                  <Link
                    to="/login/teacher"
                    className="font-semibold text-indigo-600 hover:text-indigo-800"
                  >
                    Switch to Teacher Login
                  </Link>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-5">
              <div>
                <div className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Joined {pendingJoin.subject.name}</span>
                </div>
                <h2 className="font-display text-2xl font-bold text-slate-900 mt-1">
                  Choose Your Level
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Pick a starting level. You can switch levels anytime from the
                  subject page.
                </p>
              </div>

              <div className="space-y-2.5">
                {LEARNING_LEVEL_INFO.map((item) => {
                  const selected = chosenLevel === item.level;
                  return (
                    <button
                      key={item.level}
                      type="button"
                      onClick={() => setChosenLevel(item.level)}
                      className={`w-full text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                        selected
                          ? "border-violet-500 bg-violet-50/90 ring-2 ring-violet-500/20"
                          : "border-slate-200 bg-white hover:border-violet-300"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-base font-bold text-slate-900 flex items-center gap-1.5">
                          <Sparkles className="h-4 w-4 text-violet-600" />
                          <span>{item.level}</span>
                        </span>
                        {selected && (
                          <CheckCircle2 className="h-4 w-4 text-violet-600" />
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        {item.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={isSavingLevel}
                onClick={handleConfirmLevel}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-md hover:shadow-lg cursor-pointer disabled:opacity-60"
              >
                {isSavingLevel ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <span>Start Learning ({chosenLevel})</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
