import { Link } from "react-router-dom";
import { BrandLogo } from "../ui/BrandLogo";

export function Footer() {
  return (
    <footer className="border-t border-slate-200/80 bg-slate-50/70">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2 space-y-4">
            <BrandLogo />
            <p className="max-w-md text-sm leading-relaxed text-slate-600">
              EduMate AI is an AI-powered teaching workspace built to streamline
              lesson planning, differentiated quizzes, assignments, and
              classroom analytics for educators and students.
            </p>
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white px-3 py-1 text-xs font-medium text-indigo-700 shadow-2xs">
              <span className="h-2 w-2 rounded-full bg-gradient-to-r from-blue-500 to-violet-500" />
              FastAPI • PostgreSQL • Gemini AI
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
              Explore
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li>
                <a href="/#home" className="transition-colors hover:text-blue-600">
                  Home
                </a>
              </li>
              <li>
                <a
                  href="/#features"
                  className="transition-colors hover:text-blue-600"
                >
                  Features
                </a>
              </li>
              <li>
                <a href="/#about" className="transition-colors hover:text-blue-600">
                  About EduMate AI
                </a>
              </li>
              <li>
                <Link
                  to="/config-status"
                  className="transition-colors hover:text-indigo-600"
                >
                  Config Status
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
              Account Portals
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li>
                <Link
                  to="/login/teacher"
                  className="transition-colors hover:text-blue-600"
                >
                  Teacher Login
                </Link>
              </li>
              <li>
                <Link
                  to="/login/student"
                  className="transition-colors hover:text-violet-600"
                >
                  Student Login
                </Link>
              </li>
              <li>
                <Link
                  to="/login"
                  className="transition-colors hover:text-indigo-600"
                >
                  Portal Directory
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-slate-200/80 pt-6 text-xs text-slate-500">
          <p>&copy; {new Date().getFullYear()} EduMate AI. All rights reserved.</p>
          <p>Designed for modern educators &amp; learners.</p>
        </div>
      </div>
    </footer>
  );
}
