import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { listCmSubjects, listStudentJoinedSubjects } from "../api/classmind";
import { EduMateChatbot } from "../components/chat/EduMateChatbot";
import { useAuth } from "../context/AuthContext";

export function AssistantPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const initialSubject = searchParams.get("subject") || "";
  const [subjectNames, setSubjectNames] = useState<string[]>([]);

  const isTeacher = user?.role === "teacher";
  const backPath = isTeacher ? "/teacher/dashboard" : "/student/dashboard";

  useEffect(() => {
    const controller = new AbortController();
    const loader = isTeacher
      ? listCmSubjects(controller.signal)
      : listStudentJoinedSubjects(controller.signal);

    loader
      .then((items) => {
        const unique = Array.from(
          new Set(items.map((item) => item.name).filter(Boolean))
        );
        setSubjectNames(unique);
      })
      .catch(() => {
        // Optional subject suggestions; ignore non-fatal errors
      });

    return () => controller.abort();
  }, [isTeacher]);

  return (
    <section className="py-5 sm:py-7 px-3 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-3">
        <div className="flex items-center justify-between">
          <Link
            to={backPath}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>
              {isTeacher ? "Back to Teacher Dashboard" : "Back to Student Dashboard"}
            </span>
          </Link>
        </div>

        <EduMateChatbot
          availableSubjects={subjectNames}
          initialSubject={initialSubject}
        />
      </div>
    </section>
  );
}
