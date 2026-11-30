// The top-level component of the app.
//
// Routing lives here now: unauthenticated screens are open to everyone, while
// /teacher and /student are wrapped in RequireAuth with the matching role.
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext.tsx'
import RequireAuth from './auth/RequireAuth.tsx'
import HomeRedirect from './pages/HomeRedirect.tsx'
import LoginPage from './pages/LoginPage.tsx'
import NotFoundPage from './pages/NotFoundPage.tsx'
import PlaceholderPage from './pages/PlaceholderPage.tsx'
import SignupPage from './pages/SignupPage.tsx'
import VerifyEmailPage from './pages/VerifyEmailPage.tsx'
import CreateExamPage from './pages/teacher/CreateExamPage.tsx'
import EditExamPage from './pages/teacher/EditExamPage.tsx'
import ExamDetailPage from './pages/teacher/ExamDetailPage.tsx'
import TeacherDashboardPage from './pages/teacher/TeacherDashboardPage.tsx'
import SessionReviewPage from './pages/teacher/SessionReviewPage.tsx'
import StudentDashboardPage from './pages/student/StudentDashboardPage.tsx'
import TakeExamPage from './pages/student/TakeExamPage.tsx'
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />

          <Route
            path="/teacher"
            element={
              <RequireAuth role="teacher">
                <TeacherDashboardPage />
              </RequireAuth>
            }
          />

          <Route
            path="/teacher/exams/new"
            element={
              <RequireAuth role="teacher">
                <CreateExamPage />
              </RequireAuth>
            }
          />

          <Route
            path="/teacher/exams/:examId"
            element={
              <RequireAuth role="teacher">
                <ExamDetailPage />
              </RequireAuth>
            }
          />

          <Route
            path="/teacher/exams/:examId/edit"
            element={
              <RequireAuth role="teacher">
                <EditExamPage />
              </RequireAuth>
            }
          />

          <Route
            path="/student"
            element={
              <RequireAuth role="student">
                <StudentDashboardPage />
              </RequireAuth>
            }
          />

          <Route
            path="/student/exams/:examId"
            element={
              <RequireAuth role="student">
                <TakeExamPage />
              </RequireAuth>
            }
          />

          <Route
            path="/unsupported"
            element={
              <PlaceholderPage
                title="Role not supported"
                subtitle="This account can't use the exam screens yet"
                message="Ask an administrator to check the role on your account, then sign in again."
              />
            }
          />

          <Route path="*" element={<NotFoundPage />} />

          <Route
            path="/teacher/exams/:examId/sessions"
            element={
              <RequireAuth role="teacher">
                <SessionReviewPage />
              </RequireAuth>
            }
          />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
