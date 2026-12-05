import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  BookOpenCheck,
  Bot,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Home,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { BrandLogo } from "../ui/BrandLogo";

interface NavEntry {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  matchPrefix?: boolean;
}

const TEACHER_NAV: NavEntry[] = [
  { to: "/teacher/dashboard", label: "My Lessons", icon: LayoutDashboard },
  { to: "/lessons/generate", label: "Create Lesson & Quiz", icon: Sparkles },
  {
    to: "/teacher/analytics",
    label: "Student Performance",
    icon: BarChart3,
    matchPrefix: true,
  },
  { to: "/teacher/assistant", label: "AI Teaching Assistant", icon: Bot },
  { to: "/config-status", label: "AI Config Status", icon: ShieldCheck },
];

const STUDENT_NAV: NavEntry[] = [
  { to: "/student/dashboard", label: "My Subjects", icon: LayoutDashboard },
  { to: "/student/join", label: "Join Subject Code", icon: KeyRound },
  { to: "/student/assistant", label: "AI Assistant", icon: Bot },
];

export function WorkspaceLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isTeacher = user?.role === "teacher";
  const navItems = isTeacher ? TEACHER_NAV : STUDENT_NAV;

  const isActive = (item: NavEntry) => {
    if (item.matchPrefix) {
      return location.pathname.startsWith(item.to);
    }
    return location.pathname === item.to;
  };

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  const renderNavList = (compact: boolean, onItemClick?: () => void) => (
    <nav aria-label="Workspace Navigation" className="space-y-1.5 px-3">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = isActive(item);
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onItemClick}
            title={compact ? item.label : undefined}
            className={`group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
              active
                ? "text-white"
                : "text-slate-600 hover:bg-slate-100/90 hover:text-slate-900"
            }`}
          >
            {active && (
              <motion.span
                layoutId="workspace-active-pill"
                transition={{ type: "spring", stiffness: 360, damping: 30 }}
                className={`absolute inset-0 rounded-xl shadow-md ${
                  isTeacher
                    ? "bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 shadow-indigo-500/20"
                    : "bg-gradient-to-r from-violet-600 to-indigo-600 shadow-violet-500/20"
                }`}
              />
            )}
            <Icon className="relative z-10 h-4 w-4 shrink-0" />
            {!compact && (
              <span className="relative z-10 truncate">{item.label}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Animated Sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 84 : 264 }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
        className="hidden lg:flex shrink-0 flex-col justify-between border-r border-slate-200/90 bg-white py-5 sticky top-0 h-screen z-30"
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between px-4">
            {!collapsed ? (
              <BrandLogo size="sm" />
            ) : (
              <Link
                to="/"
                aria-label="EduMate AI Home"
                className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white font-display font-bold text-sm shadow-md"
              >
                EM
              </Link>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          </div>

          {!collapsed && (
            <div className="px-4">
              <div
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
                  isTeacher
                    ? "bg-blue-50 text-blue-700 border border-blue-200/80"
                    : "bg-violet-50 text-violet-700 border border-violet-200/80"
                }`}
              >
                {isTeacher ? (
                  <BookOpenCheck className="h-3.5 w-3.5" />
                ) : (
                  <GraduationCap className="h-3.5 w-3.5" />
                )}
                <span>{isTeacher ? "Teacher Portal" : "Student Portal"}</span>
              </div>
            </div>
          )}

          {renderNavList(collapsed)}
        </div>

        {/* Bottom User Profile & Actions */}
        <div className="space-y-2 border-t border-slate-100 px-3 pt-4">
          {user && !collapsed && (
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3">
              <div className="truncate text-sm font-semibold text-slate-900">
                {user.full_name}
              </div>
              <div className="truncate text-xs text-slate-500">{user.email}</div>
            </div>
          )}

          <Link
            to="/"
            title={collapsed ? "Public Home" : undefined}
            className="flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <Home className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Landing Page</span>}
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            title={collapsed ? "Sign Out" : undefined}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </motion.aside>

      {/* Mobile / Tablet Top Header */}
      <header className="sticky top-0 z-40 flex lg:hidden items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 h-16 backdrop-blur-lg">
        <BrandLogo size="sm" />
        <div className="flex items-center gap-2">
          {user && (
            <span className="hidden sm:inline-flex rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              {user.full_name}
            </span>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open workspace navigation"
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex lg:hidden bg-slate-950/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          >
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-72 bg-white h-full flex flex-col justify-between p-4 shadow-2xl"
            >
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <BrandLogo size="sm" />
                  <button
                    type="button"
                    onClick={() => setMobileOpen(false)}
                    aria-label="Close navigation"
                    className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                {renderNavList(false, () => setMobileOpen(false))}
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-4">
                {user && (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                    <div className="text-sm font-semibold text-slate-900">
                      {user.full_name}
                    </div>
                    <div className="text-xs text-slate-500">{user.email}</div>
                  </div>
                )}
                <Link
                  to="/"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
                >
                  <Home className="h-4 w-4" />
                  <span>Landing Page</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Workspace Content */}
      <main className="flex-1 min-w-0">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
        >
          <Outlet />
        </motion.div>
      </main>
    </div>
  );
}
