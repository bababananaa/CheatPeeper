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
                <PlaceholderPage
                  title="Teacher home"
                  subtitle="Exam setup arrives with Part 1"
                  message="Your account has the teacher role. Exam management will appear here once the backend part is merged."
                />
              </RequireAuth>
            }
          />

          <Route
            path="/student"
            element={
              <RequireAuth role="student">
                <PlaceholderPage
                  title="Student home"
                  subtitle="Exams arrive with Part 2"
                  message="Your account has the student role. Assigned exams will appear here once the backend part is built."
                />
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
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
