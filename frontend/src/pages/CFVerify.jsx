import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { getCFChallenge, verifyCFHandle } from '../api'
import ThemeToggle from '../components/ThemeToggle'

export default function CFVerify() {
  const navigate  = useNavigate()
  const [challenge, setChallenge] = useState(null)
  const [cfHandle, setCFHandle]   = useState(localStorage.getItem('cfHandle') || '')
  const [error, setError]         = useState('')
  const [loading, setLoading]     = useState(false)
  const [loadingChallenge, setLoadingChallenge] = useState(true)

  useEffect(() => {
    getCFChallenge()
      .then(setChallenge)
      .catch(err => setError(err.message))
      .finally(() => setLoadingChallenge(false))
  }, [])

  async function handleVerify(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await verifyCFHandle(cfHandle.trim())
      navigate('/')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function handleSkip() {
    navigate('/')
  }

  return (
    <div className="verify-wrap">
      <div style={{ position: 'fixed', top: '1rem', right: '1.5rem', zIndex: 10 }}>
        <ThemeToggle />
      </div>
      <div className="grid-bg" />
      <div className="verify-card">
        <div style={{ marginBottom: '1.75rem' }}>
          <div className="step-indicators" style={{ justifyContent: 'flex-start', marginBottom: '1.25rem' }}>
            <div className="step-dot done" />
            <div className="step-dot active" />
          </div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text)', marginBottom: '0.4rem' }}>
            Verify Your Codeforces Handle
          </h1>
          <p className="text-muted">
            Prove you own your CF account by submitting a compile error. This lets us automatically detect when you win.
          </p>
        </div>

        {loadingChallenge ? (
          <div style={{ textAlign: 'center', padding: '2rem' }}>
            <span className="spinner spinner-lg" />
          </div>
        ) : (
          <>
            <div className="verify-steps">
              <div className="verify-step">
                <div className="step-num">1</div>
                <p>
                  Go to{' '}
                  <a href={challenge?.url || 'https://codeforces.com/problemset/problem/4/A'} target="_blank" rel="noreferrer">
                    <strong>Problem {challenge?.contestId}/{challenge?.index} — {challenge?.name}</strong>
                  </a>{' '}
                  on Codeforces.
                </p>
              </div>
              <div className="verify-step">
                <div className="step-num">2</div>
                <p>
                  Submit <strong>any code that gives a Compile Error</strong>. Copy this example:
                </p>
              </div>
            </div>

            <div className="code-snippet">
              {`int main() {\n    this will not compile;\n}`}
            </div>

            <div className="verify-steps">
              <div className="verify-step">
                <div className="step-num">3</div>
                <p>Enter your Codeforces handle below and click <strong>Verify</strong>. You have <strong>10 minutes</strong> after submitting.</p>
              </div>
            </div>

            <form onSubmit={handleVerify} style={{ marginTop: '1.5rem' }}>
              <div className="field">
                <label>Your Codeforces Handle</label>
                <input
                  value={cfHandle}
                  onChange={e => setCFHandle(e.target.value)}
                  placeholder="e.g. tourist"
                  required
                />
              </div>

              {error && <p className="error">{error}</p>}

              <button className="btn btn-green mt-2" disabled={loading}>
                {loading ? <><span className="spinner" /> Checking Codeforces...</> : 'Verify Handle ✓'}
              </button>
            </form>
          </>
        )}

        <hr className="divider" />
        <button className="btn btn-ghost" onClick={handleSkip}>
          Skip for now (winner detection won't work)
        </button>
      </div>
    </div>
  )
}
