import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, LogOut, MailCheck, RefreshCw, ShieldCheck } from 'lucide-react'
import { logout, resendEmailVerification, verifyEmail } from '../api'
import ThemeToggle from '../components/ThemeToggle'

function nextVerificationPath() {
  return localStorage.getItem('cfHandleVerified') === 'true' ? '/' : '/verify'
}

export default function EmailVerify() {
  const navigate = useNavigate()
  const email = localStorage.getItem('email') || ''
  const [code, setCode] = useState('')
  const [devCode, setDevCode] = useState(localStorage.getItem('emailVerificationCode') || '')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)

  useEffect(() => {
    if (localStorage.getItem('emailVerified') === 'true') {
      navigate(nextVerificationPath(), { replace: true })
    }
  }, [navigate])

  async function handleVerify(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    if (code.length !== 6) {
      setError('Enter the 6-digit verification code.')
      return
    }

    setLoading(true)
    try {
      await verifyEmail(code)
      navigate(nextVerificationPath())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleResend() {
    setError('')
    setMessage('')
    setResending(true)
    try {
      const data = await resendEmailVerification()
      if (data.devEmailVerificationCode) {
        setDevCode(data.devEmailVerificationCode)
      }
      setMessage('A new verification code is ready.')
    } catch (err) {
      setError(err.message)
    } finally {
      setResending(false)
    }
  }

  function handleLogout() {
    logout()
    navigate('/login')
  }

  return (
    <div className="verify-wrap">
      <div className="auth-theme">
        <ThemeToggle />
      </div>
      <div className="grid-bg" />
      <div className="verify-card email-verify-card">
        <div className="email-verify-icon">
          <MailCheck size={28} />
        </div>

        <div className="email-verify-header">
          <p className="auth-eyebrow">Email verification</p>
          <h1>Check your email</h1>
          <p className="text-muted">
            Enter the 6-digit code for <strong>{email || 'your account email'}</strong> to finish signup.
          </p>
        </div>

        {devCode && (
          <div className="dev-code-box">
            <div>
              <span>Local verification code</span>
              <strong>{devCode}</strong>
            </div>
            <ShieldCheck size={20} />
          </div>
        )}

        <form onSubmit={handleVerify}>
          <div className="field">
            <label htmlFor="email-code">Verification code</label>
            <input
              id="email-code"
              className="email-code-input"
              value={code}
              onChange={e => {
                setCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                setError('')
                setMessage('')
              }}
              placeholder="000000"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
            />
          </div>

          {error && <p className="error auth-error" role="alert">{error}</p>}
          {message && <p className="success auth-success">{message}</p>}

          <button className="btn btn-primary auth-submit" disabled={loading || code.length !== 6}>
            {loading ? <><span className="spinner" /> Verifying</> : <>Verify email <ArrowRight size={18} /></>}
          </button>
        </form>

        <div className="email-verify-actions">
          <button className="btn btn-secondary btn-sm" onClick={handleResend} disabled={resending}>
            {resending ? <span className="spinner" /> : <RefreshCw size={16} />}
            Resend
          </button>
          <button className="btn btn-ghost btn-sm" onClick={handleLogout}>
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </div>
    </div>
  )
}
