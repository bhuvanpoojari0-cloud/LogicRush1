import { useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  GraduationCap,
  KeyRound,
  Loader2,
} from "lucide-react";
import { Link } from "react-router-dom";
import { joinLessonByCode } from "../api/lessons";
import { StudentLessonViewer } from "../components/lessons/StudentLessonViewer";
import { useToast } from "../components/ui/ToastProvider";
import { useAuth } from "../context/AuthContext";
import type { StudentJoinedLessonResponse } from "../types/lesson";

export function StudentJoinLessonPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [accessCode, setAccessCode] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [joinedLesson, setJoinedLesson] =
    useState<StudentJoinedLessonResponse | null>(null);

  const handleJoin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!accessCode.trim()) {
      setErrorMessage("Please enter the lesson joining code.");
      return;
    }

    setIsJoining(true);
    try {
      const lesson = await joinLessonByCode({
        access_code: accessCode.trim(),
      });
      setJoinedLesson(lesson);
      showToast(`Joined "${lesson.topic_name}"!`, "success");
    } catch (error: unknown) {
      const msg =
        error instanceof Error
          ? error.message
          : "Unable to join lesson with that code.";
      setErrorMessage(msg);
      showToast(msg, "error");
    } finally {
      setIsJoining(false);
    }
  };

  return (
    <section className="py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        {!joinedLesson ? (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            className="mx-auto max-w-lg rounded-3xl border border-slate-200/90 bg-white p-7 sm:p-10 shadow-xl shadow-violet-950/5 space-y-6"
          >
            <div className="space-y-2 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-md shadow-violet-500/25">
                <GraduationCap className="h-6 w-6" />
              </div>
              <span className="inline-flex items-center rounded-full border border-violet-200 bg-violet-50 px-3 py-0.5 text-xs font-semibold text-violet-700">
                {user?.full_name}
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
                Join a Lesson
              </h1>
              <p className="text-sm text-slate-600">
                Enter the unique joining code shared by your teacher to unlock
                lesson notes and quizzes.
              </p>
            </div>

            <form onSubmit={handleJoin} className="space-y-4">
              <div>
                <label
                  htmlFor="join-code"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Lesson Joining Code
                </label>
                <div className="relative mt-1.5">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="join-code"
                    type="text"
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                    placeholder="e.g. K7M9-P2WX"
                    disabled={isJoining}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-3 pl-10 pr-4 font-mono text-sm uppercase tracking-widest text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/15"
                  />
                </div>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs sm:text-sm text-rose-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isJoining}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-500/25 transition-all hover:-translate-y-0.5 hover:shadow-xl disabled:opacity-75 disabled:hover:translate-y-0 cursor-pointer"
              >
                {isJoining ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Validating Code...</span>
                  </>
                ) : (
                  <>
                    <span>Join Lesson</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          </motion.div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-xs font-semibold text-emerald-700">
                <span>Joined as {user?.full_name}</span>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  to="/student/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:shadow-md"
                >
                  <span>Open Student Dashboard</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setJoinedLesson(null);
                    setAccessCode("");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Join Another Lesson</span>
                </button>
              </div>
            </div>

            <StudentLessonViewer lesson={joinedLesson} />
          </div>
        )}
      </div>
    </section>
  );
}
