import { useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import type { AuthTokenResponse } from "../../types/auth";
import { BrandLogo } from "../ui/BrandLogo";
import { useToast } from "../ui/ToastProvider";

export interface PortalHighlight {
  title: string;
  subtitle: string;
}

export interface RoleLoginConfig {
  role: "teacher" | "student";
  badge: string;
  heading: string;
  subheading: string;
  extraRegisterLabel: string;
  extraRegisterPlaceholder: string;
  switchPrompt: string;
  switchLabel: string;
  switchTo: string;
  redirectAfterAuth: string;
  gradientPanel: string;
  gradientButton: string;
  accentRing: string;
  accentText: string;
  accentBadge: string;
  icon: ReactNode;
  highlights: PortalHighlight[];
  onLogin: (payload: { email: string; password: string }) => Promise<AuthTokenResponse>;
  onRegister: (payload: {
    full_name: string;
    email: string;
    password: string;
    extra?: string;
  }) => Promise<AuthTokenResponse>;
}

export function RoleLoginLayout({ config }: { config: RoleLoginConfig }) {
  const { setSession } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [extraValue, setExtraValue] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isLoading) return;
    setErrorMessage(null);

    if (!email.trim() || !password) {
      setErrorMessage("Please enter your email and password.");
      return;
    }
    if (mode === "register") {
      if (!fullName.trim()) {
        setErrorMessage("Please enter your full name.");
        return;
      }
      if (password.length < 8) {
        setErrorMessage("Password must be at least 8 characters.");
        return;
      }
    }

    setIsLoading(true);
    try {
      const response =
        mode === "login"
          ? await config.onLogin({ email: email.trim(), password })
          : await config.onRegister({
              full_name: fullName.trim(),
              email: email.trim(),
              password,
              extra: extraValue.trim() || undefined,
            });
      setSession(response);
      showToast(
        mode === "login"
          ? `Welcome back, ${response.user.full_name}!`
          : `Account created for ${response.user.full_name}.`,
        "success"
      );
      navigate(config.redirectAfterAuth, { replace: true });
    } catch (error: unknown) {
      const msg =
        error instanceof Error ? error.message : "Authentication failed.";
      setErrorMessage(msg);
      showToast(msg, "error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 grid grid-cols-1 lg:grid-cols-12">
      {/* Left Branded Portal Showcase */}
      <div
        className={`relative hidden lg:flex lg:col-span-5 flex-col justify-between overflow-hidden bg-gradient-to-br ${config.gradientPanel} p-10 xl:p-12 text-white`}
      >
        <div className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />

        <div className="relative space-y-8">
          <div className="flex items-center justify-between">
            <BrandLogo inverted />
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium text-white backdrop-blur transition-colors hover:bg-white/25"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Home</span>
            </Link>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="space-y-4 pt-4"
          >
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold backdrop-blur">
              {config.icon}
              <span>{config.badge}</span>
            </div>
            <h1 className="font-display text-3xl xl:text-4xl font-extrabold leading-tight">
              {config.heading}
            </h1>
            <p className="text-sm xl:text-base leading-relaxed text-white/85">
              {config.subheading}
            </p>
          </motion.div>

          <div className="space-y-3 pt-2">
            {config.highlights.map((item, idx) => (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.12 + idx * 0.08, duration: 0.35 }}
                className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md"
              >
                <div className="text-sm font-semibold text-white">
                  {item.title}
                </div>
                <p className="mt-0.5 text-xs text-white/80">{item.subtitle}</p>
              </motion.div>
            ))}
          </div>
        </div>

        <div className="relative text-xs text-white/75">
          Protected with bcrypt password hashing &amp; JWT role authorization.
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="lg:col-span-7 flex flex-col justify-center px-4 py-10 sm:px-8 lg:px-14">
        <div className="mx-auto w-full max-w-md space-y-6">
          <div className="flex items-center justify-between lg:hidden">
            <BrandLogo size="sm" />
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-2xs hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back Home</span>
            </Link>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-3xl border border-slate-200/90 bg-white p-7 sm:p-9 shadow-xl shadow-slate-900/5"
          >
            <div className="space-y-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${config.accentBadge}`}
              >
                {config.icon}
                <span>{config.badge}</span>
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 pt-1">
                {mode === "login"
                  ? `${config.role === "teacher" ? "Teacher" : "Student"} Sign In`
                  : `Create ${config.role === "teacher" ? "Teacher" : "Student"} Account`}
              </h2>
              <p className="text-sm text-slate-600">
                {mode === "login"
                  ? "Sign in with your registered email and password."
                  : "Register a new account stored in PostgreSQL."}
              </p>
            </div>

            {/* Sign In / Register Switch */}
            <div className="mt-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setErrorMessage(null);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer ${
                  mode === "login"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setErrorMessage(null);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer ${
                  mode === "register"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <AnimatePresence initial={false}>
                {mode === "register" && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="space-y-4 overflow-hidden"
                  >
                    <div>
                      <label
                        htmlFor={`${config.role}-fullname`}
                        className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                      >
                        Full Name
                      </label>
                      <div className="relative mt-1.5">
                        <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id={`${config.role}-fullname`}
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder={
                            config.role === "teacher"
                              ? "Prof. Ananya Sharma"
                              : "Aarav Mehta"
                          }
                          className={`w-full rounded-xl border border-slate-200 bg-slate-50/70 py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:bg-white focus:outline-none focus:ring-4 ${config.accentRing}`}
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor={`${config.role}-extra`}
                        className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                      >
                        {config.extraRegisterLabel}{" "}
                        <span className="font-normal text-slate-400">
                          (Optional)
                        </span>
                      </label>
                      <input
                        id={`${config.role}-extra`}
                        type="text"
                        value={extraValue}
                        onChange={(e) => setExtraValue(e.target.value)}
                        placeholder={config.extraRegisterPlaceholder}
                        className={`mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:bg-white focus:outline-none focus:ring-4 ${config.accentRing}`}
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div>
                <label
                  htmlFor={`${config.role}-email`}
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Email Address
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id={`${config.role}-email`}
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={
                      config.role === "teacher"
                        ? "teacher@school.edu"
                        : "student@school.edu"
                    }
                    className={`w-full rounded-xl border border-slate-200 bg-slate-50/70 py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:bg-white focus:outline-none focus:ring-4 ${config.accentRing}`}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor={`${config.role}-password`}
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id={`${config.role}-password`}
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === "register"
                        ? "Minimum 8 characters"
                        : "Enter your password"
                    }
                    className={`w-full rounded-xl border border-slate-200 bg-slate-50/70 py-3 pl-10 pr-11 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:bg-white focus:outline-none focus:ring-4 ${config.accentRing}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className={`group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r ${config.gradientButton} px-5 py-3.5 text-sm font-semibold text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl disabled:opacity-80 disabled:hover:translate-y-0 cursor-pointer`}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      {mode === "login"
                        ? "Signing In..."
                        : "Creating Account..."}
                    </span>
                  </>
                ) : (
                  <>
                    <span>
                      {mode === "login"
                        ? `Sign In as ${config.role === "teacher" ? "Teacher" : "Student"}`
                        : `Create ${config.role === "teacher" ? "Teacher" : "Student"} Account`}
                    </span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 border-t border-slate-100 pt-5 text-center text-xs text-slate-500">
              {config.switchPrompt}{" "}
              <Link
                to={config.switchTo}
                className={`font-semibold transition-colors ${config.accentText}`}
              >
                {config.switchLabel}
              </Link>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
