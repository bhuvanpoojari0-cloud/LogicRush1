import { useEffect } from "react";
import { MotionConfig } from "framer-motion";
import { SpeedInsights } from "@vercel/speed-insights/react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { MarketingLayout } from "./components/layout/MarketingLayout";
import { WorkspaceLayout } from "./components/layout/WorkspaceLayout";
import { ToastProvider } from "./components/ui/ToastProvider";
import { AuthProvider } from "./context/AuthContext";
import { AssistantPage } from "./pages/AssistantPage";
import { ConfigStatusPage } from "./pages/ConfigStatusPage";
import { LandingPage } from "./pages/LandingPage";
import { LessonGeneratorPage } from "./pages/LessonGeneratorPage";
import { LoginPortalPage } from "./pages/LoginPortalPage";
import { StudentDashboardPage } from "./pages/StudentDashboardPage";
import { StudentDetailAnalyticsPage } from "./pages/StudentDetailAnalyticsPage";
import { StudentJoinLessonPage } from "./pages/StudentJoinLessonPage";
import { StudentLoginPage } from "./pages/StudentLoginPage";
import { TeacherAnalyticsPage } from "./pages/TeacherAnalyticsPage";
import { TeacherAssessmentsPage } from "./pages/TeacherAssessmentsPage";
import { TeacherDashboardPage } from "./pages/TeacherDashboardPage";
import { TeacherLoginPage } from "./pages/TeacherLoginPage";

function ScrollHandler() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const id = hash.replace("#", "");
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: "smooth" });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pathname, hash]);

  return null;
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <ScrollHandler />
            <SpeedInsights />
            <Routes>
              {/* Public Landing & Portal Selection */}
              <Route element={<MarketingLayout />}>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPortalPage />} />
                <Route path="/config-status" element={<ConfigStatusPage />} />
              </Route>

              {/* Public Auth Pages */}
              <Route path="/login/teacher" element={<TeacherLoginPage />} />
              <Route path="/login/student" element={<StudentLoginPage />} />

              {/* Protected Teacher Workspace */}
              <Route
                element={
                  <ProtectedRoute requiredRole="teacher">
                    <WorkspaceLayout />
                  </ProtectedRoute>
                }
              >
                <Route
                  path="/teacher/dashboard"
                  element={<TeacherDashboardPage />}
                />
                <Route
                  path="/lessons/generate"
                  element={<LessonGeneratorPage />}
                />
                <Route
                  path="/teacher/assessments"
                  element={<TeacherAssessmentsPage />}
                />
                <Route
                  path="/teacher/analytics"
                  element={<TeacherAnalyticsPage />}
                />
                <Route
                  path="/teacher/analytics/students/:studentIdentifier"
                  element={<StudentDetailAnalyticsPage />}
                />
                <Route path="/teacher/assistant" element={<AssistantPage />} />
              </Route>

              {/* Protected Student Workspace */}
              <Route
                element={
                  <ProtectedRoute requiredRole="student">
                    <WorkspaceLayout />
                  </ProtectedRoute>
                }
              >
                <Route
                  path="/student/dashboard"
                  element={<StudentDashboardPage />}
                />
                <Route
                  path="/student/join"
                  element={<StudentJoinLessonPage />}
                />
                <Route path="/student/assistant" element={<AssistantPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </MotionConfig>
  );
}

export default App;
