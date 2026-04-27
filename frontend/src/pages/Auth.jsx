import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Swords,
  Target,
  Timer,
  Trophy,
  User,
  Zap,
} from 'lucide-react'
import { register, login } from '../api'
import ThemeToggle from '../components/ThemeToggle'

export default function Auth() {
  const [mode, setMode]                         = useState('login')   // 'login' | 'register'
  const [username, setUsername]                 = useState('')
  const [email, setEmail]                       = useState('')
  const [password, setPassword]                 = useState('')
  const [confirmPassword, setConfirmPassword]   = useState('')
  const [showPassword, setShowPassword]         = useState(false)
  const [error, setError]                       = useState('')
  const [loading, setLoading]                   = useState(false)
  const navigate = useNavigate()
  const isRegister = mode === 'register'
  const emailReady = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const usernameReady = username.trim().length >= 3
  const passwordReady = password.length >= 6
  const passwordsMatch = password.length > 0 && password === confirmPassword
  const canSubmit = Boolean(username.trim() && password && (!isRegister || (emailReady && usernameReady && passwordReady && passwordsMatch)))

  function switchMode(m) {
    setMode(m)
    setError('')
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    const cleanUsername = username.trim()
    const cleanEmail = email.trim()

    if (!cleanUsername || !password) return
    if (isRegister && !emailReady) {
      setError('Enter a valid email address.')
      return
    }
    if (isRegister && !usernameReady) {
      setError('Username needs at least 3 characters.')
      return
    }
    if (isRegister && !passwordReady) {
      setError('Password needs at least 6 characters.')
      return
    }
    if (isRegister && !passwordsMatch) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)
    try {
      if (isRegister) {
        const registration = await register(cleanUsername, cleanEmail, password)
        if (registration.devEmailVerificationCode) {
          localStorage.setItem('emailVerificationCode', registration.devEmailVerificationCode)
        }
        await login(cleanUsername, password)
        navigate('/verify-email')
      } else {
        const data = await login(cleanUsername, password)
        if (!data.emailVerified) {
          navigate('/verify-email')
        } else if (!data.cfHandleVerified) {
          navigate('/verify')
        } else {
          navigate('/')
        }
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-theme">
        <ThemeToggle />
      </div>
      <div className="grid-bg" />

      <main className="auth-stage">
        <section className="auth-card" aria-labelledby="auth-title">
          <div className="auth-logo">
            <div className="auth-logo-icon">
              <Swords size={24} strokeWidth={2.4} />
            </div>
            <div>
              <p className="auth-eyebrow">{isRegister ? 'Join the arena' : 'Welcome back'}</p>
              <h1 id="auth-title">CodeforcesGO</h1>
            </div>
          </div>

          <div className="auth-mode-toggle" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              className={`auth-mode-btn ${!isRegister ? 'active' : ''}`}
              onClick={() => switchMode('login')}
              aria-selected={!isRegister}
            >
              Sign in
            </button>
            <button
              type="button"
              className={`auth-mode-btn ${isRegister ? 'active' : ''}`}
              onClick={() => switchMode('register')}
              aria-selected={isRegister}
            >
              Sign up
            </button>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            {isRegister && (
              <div className="field auth-field">
                <label htmlFor="auth-email">Email</label>
                <div className="input-wrap">
                  <Mail className="input-icon" size={18} />
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={e => {
                      setEmail(e.target.value)
                      setError('')
                    }}
                    placeholder="you@example.com"
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                  />
                </div>
              </div>
            )}

            <div className="field auth-field">
              <label htmlFor="auth-username">Username</label>
              <div className="input-wrap">
                <User className="input-icon" size={18} />
                <input
                  id="auth-username"
                  value={username}
                  onChange={e => {
                    setUsername(e.target.value)
                    setError('')
                  }}
                  placeholder="tourist"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  minLength={isRegister ? 3 : undefined}
                  required
                />
              </div>
            </div>

            <div className="field auth-field">
              <label htmlFor="auth-password">Password</label>
              <div className="input-wrap">
                <Lock className="input-icon" size={18} />
                <input
                  id="auth-password"
                  className="has-toggle"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => {
                    setPassword(e.target.value)
                    setError('')
                  }}
                  placeholder="Enter password"
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  minLength={isRegister ? 6 : undefined}
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {isRegister && (
              <div className="field auth-field">
                <label htmlFor="auth-confirm-password">Confirm password</label>
                <div className="input-wrap">
                  <ShieldCheck className="input-icon" size={18} />
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={e => {
                      setConfirmPassword(e.target.value)
                      setError('')
                    }}
                    placeholder="Repeat password"
                    autoComplete="new-password"
                    required
                  />
                </div>
              </div>
            )}

            {isRegister && (
              <div className="auth-checklist" aria-label="Signup requirements">
                <div className={`auth-check ${emailReady ? 'ok' : ''}`}>
                  <CheckCircle2 size={16} />
                  <span>Valid email address</span>
                </div>
                <div className={`auth-check ${usernameReady ? 'ok' : ''}`}>
                  <CheckCircle2 size={16} />
                  <span>3+ character username</span>
                </div>
                <div className={`auth-check ${passwordReady ? 'ok' : ''}`}>
                  <CheckCircle2 size={16} />
                  <span>6+ character password</span>
                </div>
                <div className={`auth-check ${passwordsMatch ? 'ok' : ''}`}>
                  <CheckCircle2 size={16} />
                  <span>Passwords match</span>
                </div>
              </div>
            )}

            {error && <p className="error auth-error" role="alert">{error}</p>}

            <button className="btn btn-primary auth-submit" disabled={loading || !canSubmit}>
              {loading
                ? <><span className="spinner" /> {isRegister ? 'Creating account' : 'Signing in'}</>
                : <>{isRegister ? 'Create account' : 'Sign in'} <ArrowRight size={18} /></>}
            </button>
          </form>

          <p className="auth-switch">
            {isRegister ? 'Already have an account?' : "Don't have an account?"}
            <button type="button" onClick={() => switchMode(isRegister ? 'login' : 'register')}>
              {isRegister ? 'Sign in' : 'Sign up'}
            </button>
          </p>
        </section>

        <aside className="auth-showcase" aria-hidden="true">
          <div className="auth-showcase-copy">
            <div className="showcase-badge"><Zap size={15} /> Live duel</div>
          </div>

          <div className="auth-preview">
            <div className="preview-topbar">
              <span className="preview-live-dot" />
              <span>Round 1840</span>
              <span className="preview-topbar-muted">12:48</span>
            </div>

            <div className="duel-row">
              <div className="duel-player blue">
                <span>YOU</span>
                <strong>1287</strong>
              </div>
              <div className="duel-vs">VS</div>
              <div className="duel-player orange">
                <span>RIVAL</span>
                <strong>1311</strong>
              </div>
            </div>

            <div className="problem-strip">
              <div className="problem-icon"><Code2 size={18} /></div>
              <div>
                <span>Problem C</span>
                <strong>Binary String Reconstruction</strong>
              </div>
            </div>

            <div className="preview-metrics">
              <div className="preview-metric">
                <Timer size={17} />
                <span>15 min</span>
              </div>
              <div className="preview-metric">
                <Target size={17} />
                <span>1400</span>
              </div>
              <div className="preview-metric">
                <Trophy size={17} />
                <span>+32</span>
              </div>
            </div>
          </div>
        </aside>
      </main>
    </div>
  )
}
