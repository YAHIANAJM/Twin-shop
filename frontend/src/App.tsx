import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import AssistantWidget from './assistant/AssistantWidget'
import ChangePassword from './auth/ChangePassword'
import GarmentOS from './GarmentOS'
import AcceptInvite from './pages/AcceptInvite'
import Login from './pages/Login'
import { LangContext } from './i18n/LangContext'
import { applyLang, getLang, type Lang } from './i18n/translate'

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
  // Changing the language re-renders the whole app (the dictionary is applied when each element is created).
  const [, setTick] = useState(0)
  const setLang = (l: Lang) => { applyLang(l); setTick((n) => n + 1) }
  return <LangContext.Provider value={{ lang: getLang(), setLang }}><BrowserRouter>
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/invitation" element={<AcceptInvite />} />
        <Route path="/accept-invite" element={<AcceptInvite />} />
        <Route path="/*" element={<Protected />} />
      </Routes>
    </AuthProvider>
  </BrowserRouter></LangContext.Provider>
}
