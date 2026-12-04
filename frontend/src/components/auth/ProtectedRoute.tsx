import type { ReactNode } from "react";
import { Loader2, ShieldAlert } from "lucide-react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import type { UserRole } from "../../types/auth";

interface ProtectedRouteProps {
  requiredRole: UserRole;
  children: ReactNode;
}

export function ProtectedRoute({
  requiredRole,
  children,
}: ProtectedRouteProps) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          <span>Verifying session...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    const loginPath =
      requiredRole === "teacher" ? "/login/teacher" : "/login/student";
    return <Navigate to={loginPath} state={{ from: location.pathname }} replace />;
  }

  if (user.role !== requiredRole) {
    const homeDashboard =
      user.role === "teacher" ? "/teacher/dashboard" : "/student/dashboard";
    return (
      <section className="py-16 px-4">
        <div className="mx-auto max-w-md rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-lg space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Role Access Restricted
          </h2>
          <p className="text-sm text-slate-600">
            You are signed in as a{" "}
            <span className="font-semibold capitalize">{user.role}</span>. This
            route requires a{" "}
            <span className="font-semibold capitalize">{requiredRole}</span>{" "}
            account.
          </p>
          <Link
            to={homeDashboard}
            className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Go to Your Dashboard
          </Link>
        </div>
      </section>
    );
  }

  return <>{children}</>;
}
