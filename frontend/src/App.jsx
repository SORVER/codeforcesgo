import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Auth from './pages/Auth'
import Home from './pages/Home'
import Room from './pages/Room'
import CFVerify from './pages/CFVerify'
import EmailVerify from './pages/EmailVerify'
import Tutorial from './pages/Tutorial'
import Profile from './pages/Profile'
import Sidebar from './components/Sidebar'
import { usePing } from './usePing'

// Apply saved theme before first render to avoid flash
const savedTheme = localStorage.getItem('theme') || 'dark'
document.documentElement.setAttribute('data-theme', savedTheme)

function isLoggedIn() {
  return !!localStorage.getItem('token')
}

function AppShell({ children }) {
  usePing()
  return (
    <div className="app-layout">
      <Sidebar />
      <div className="with-sidebar">
        {children}
      </div>
    </div>
  )
}

function PrivateRoute({ children, allowUnverifiedEmail = false }) {
  if (!isLoggedIn()) return <Navigate to="/login" replace />
  if (!allowUnverifiedEmail && localStorage.getItem('emailVerified') !== 'true') {
    return <Navigate to="/verify-email" replace />
  }
  return <AppShell>{children}</AppShell>
}

function HomeRoute() {
  if (!isLoggedIn()) return <Home />
  if (localStorage.getItem('emailVerified') !== 'true') {
    return <Navigate to="/verify-email" replace />
  }
  return <AppShell><Home /></AppShell>
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login"   element={<Auth />} />
        <Route path="/tutorial" element={<Tutorial />} />
        <Route path="/verify-email" element={<PrivateRoute allowUnverifiedEmail><EmailVerify /></PrivateRoute>} />
        <Route path="/verify"  element={<PrivateRoute><CFVerify /></PrivateRoute>} />
        <Route path="/"        element={<HomeRoute />} />
        <Route path="/rooms/:roomId" element={<PrivateRoute><Room /></PrivateRoute>} />
        <Route path="/profile/:username" element={<PrivateRoute><Profile /></PrivateRoute>} />
        <Route path="*"        element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
