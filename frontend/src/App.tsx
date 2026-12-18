import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import AssistantWidget from './assistant/AssistantWidget'
import ChangePassword from './auth/ChangePassword'
import GarmentOS from './GarmentOS'
import AcceptInvite from './pages/AcceptInvite'
import Login from './pages/Login'

/** Only signed-in users see the workspace; everyone else is sent to /login. */
function Protected() {
  const { user, loading } = useAuth()
  if (loading) return <div className="grid min-h-dvh place-items-center text-sm text-erp-muted">Loading…</div>
  if (!user) return <Navigate to="/login" replace />
  // Temporary password (new account, reset, or the first Director): must choose a new one before using the app.
  return user.mustChangePassword ? <ChangePassword forced /> : <><GarmentOS /><AssistantWidget /></>
}

// React Router matches paths case-insensitively, so /login and /Login both open the sign-in page.
export default function App() {
  return <BrowserRouter>
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/invitation" element={<AcceptInvite />} />
        <Route path="/accept-invite" element={<AcceptInvite />} />
        <Route path="/*" element={<Protected />} />
      </Routes>
    </AuthProvider>
  </BrowserRouter>
}
