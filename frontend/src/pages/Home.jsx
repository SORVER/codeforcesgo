import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogIn, LogOut, ShieldCheck, SlidersHorizontal, Swords, Trophy, Zap } from 'lucide-react'
import { createRoom, joinMatchmaking, logout } from '../api'
import ThemeToggle from '../components/ThemeToggle'

const TAGS = [
  '', 'dp', 'graphs', 'greedy', 'math', 'binary search',
  'trees', 'implementation', 'strings', 'number theory', 'brute force',
]

const RATING_BANDS = [
  { label: 'Any', min: '', max: '' },
  { label: 'Newbie', min: '800', max: '1199' },
  { label: 'Pupil', min: '1200', max: '1399' },
  { label: 'Specialist', min: '1400', max: '1599' },
  { label: 'Expert', min: '1600', max: '1899' },
  { label: 'Candidate Master', min: '1900', max: '2099' },
  { label: 'Master', min: '2100', max: '2399' },
  { label: 'Grandmaster', min: '2400', max: '3500' },
]

const RATINGS = [
  { label: 'Newbie', tone: 'gray', style: { top: '14%', left: '6%', '--speed': '18s', '--delay': '-3s' } },
  { label: 'Pupil', tone: 'green', style: { top: '28%', left: '72%', '--speed': '20s', '--delay': '-9s' } },
  { label: 'Specialist', tone: 'cyan', style: { top: '48%', left: '10%', '--speed': '22s', '--delay': '-6s' } },
  { label: 'Expert', tone: 'blue', style: { top: '18%', left: '45%', '--speed': '19s', '--delay': '-12s' } },
  { label: 'Candidate Master', tone: 'violet', style: { top: '67%', left: '64%', '--speed': '24s', '--delay': '-4s' } },
  { label: 'Master', tone: 'orange', style: { top: '78%', left: '18%', '--speed': '21s', '--delay': '-14s' } },
  { label: 'International Master', tone: 'orange', style: { top: '38%', left: '36%', '--speed': '25s', '--delay': '-8s' } },
  { label: 'Grandmaster', tone: 'red', style: { top: '58%', left: '80%', '--speed': '23s', '--delay': '-16s' } },
  { label: 'Legendary', tone: 'red', style: { top: '86%', left: '48%', '--speed': '27s', '--delay': '-11s' } },
]

export default function Home() {
  const isLoggedIn       = !!localStorage.getItem('token')
  const username         = isLoggedIn ? localStorage.getItem('username') || 'player' : 'guest'
  const cfHandle         = localStorage.getItem('cfHandle') || ''
  const cfHandleVerified = localStorage.getItem('cfHandleVerified') === 'true'
  const navigate         = useNavigate()

  const [mode, setMode]         = useState('quick')  // 'duel' | 'quick'
  const [filters, setFilters]   = useState({ minRating: '', maxRating: '', tag: '' })
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')
  const [waiting, setWaiting]   = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const selectedRatingBand = RATING_BANDS.find(
    band => band.min === filters.minRating && band.max === filters.maxRating,
  )

  function handleLogout() { logout(); navigate('/login') }
  function requireLogin() { navigate('/login') }

  function switchMode(m) { setMode(m); setError(''); setWaiting(false) }

  function applyRatingBand(band) {
    setFilters(f => ({ ...f, minRating: band.min, maxRating: band.max }))
  }

  async function handleGo(e) {
    e.preventDefault()
    if (!isLoggedIn) {
      requireLogin()
      return
    }
    setError(''); setLoading(true)
    const f = {
      minRating: Number(filters.minRating) || 0,
      maxRating: Number(filters.maxRating) || 0,
      tag: filters.tag,
    }
    try {
      if (mode === 'duel') {
        const data = await createRoom(f)
        navigate(`/rooms/${data.roomId}`)
      } else {
        const data = await joinMatchmaking(f)
        if (data.status === 'matched') navigate(`/rooms/${data.roomId}`)
        else setWaiting(true)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function checkAgain() {
    if (!isLoggedIn) {
      requireLogin()
      return
    }
    setError(''); setLoading(true)
    try {
      const data = await joinMatchmaking({
        minRating: Number(filters.minRating) || 0,
        maxRating: Number(filters.maxRating) || 0,
        tag: filters.tag,
      })
      if (data.status === 'matched') navigate(`/rooms/${data.roomId}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={`home-wrap ${!isLoggedIn ? 'guest-home' : ''}`}>
      {!isLoggedIn && (
        <div className="rating-swim-layer" aria-hidden="true">
          {RATINGS.map(rating => (
            <span
              key={rating.label}
              className={`rating-swimmer ${rating.tone}`}
              style={rating.style}
            >
              {rating.label}
            </span>
          ))}
        </div>
      )}
      {!isLoggedIn && (
        <div className="tourist-rate-badge" aria-hidden="true">
          <span className="tourist-rate-handle">tourist</span>
          <span className="tourist-rate-score">3900+</span>
          <span className="tourist-rate-title">Legendary Grandmaster</span>
        </div>
      )}

      <nav className="navbar">
        <span className="logo">CodeforcesGO</span>
        <div className="user">
          {isLoggedIn && cfHandleVerified && cfHandle && <span className="cf-badge"><ShieldCheck size={13} /> {cfHandle}</span>}
          {isLoggedIn && !cfHandleVerified && (
            <a href="/verify" style={{ fontSize: '0.78rem', color: 'var(--accent)' }}>Verify CF handle →</a>
          )}
          <span>{username}</span>
          <ThemeToggle />
          {isLoggedIn ? (
            <button className="btn btn-secondary btn-sm" onClick={handleLogout}>
              <LogOut size={15} />
              Logout
            </button>
          ) : (
            <button className="btn btn-primary btn-sm" onClick={requireLogin}>
              <LogIn size={15} />
              Login
            </button>
          )}
        </div>
      </nav>

      <div className="home-content">
        <div className="home-hero">
          <h1>Can you solve it<br /><span className="grad">faster than anyone?</span></h1>
          <p>Race your opponent on the same Codeforces problem.<br />First accepted submission wins.</p>
        </div>

        {/* ── Main play card ── */}
        <div className="play-card">

          {/* Mode toggle */}
          <div className="mode-toggle">
            <button
              className={`mode-toggle-btn ${mode === 'quick' ? 'active' : ''}`}
              onClick={() => switchMode('quick')}
            >
              <Zap size={16} />
              Quick Match
            </button>
            <button
              className={`mode-toggle-btn ${mode === 'duel' ? 'active' : ''}`}
              onClick={() => switchMode('duel')}
            >
              <Swords size={16} />
              Duel
            </button>
          </div>

          <p className="mode-desc">
            {mode === 'duel'
              ? 'Create a private room and share the link with a friend.'
              : 'Join the queue and get matched with a random opponent.'}
          </p>

          {waiting ? (
            <div className="waiting-screen">
              <div className="pulse-ring"><span className="spinner spinner-lg" /></div>
              <h3>Searching for an opponent…</h3>
              <p>You're in the queue.</p>
              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button className="btn btn-orange btn-sm" style={{ width: 'auto' }}
                  onClick={checkAgain} disabled={loading}>
                  {loading ? <><span className="spinner" /> Checking…</> : '↻ Check Again'}
                </button>
                <button className="btn btn-ghost btn-sm" style={{ width: 'auto' }}
                  onClick={() => setWaiting(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleGo}>
              {error && <p className="error" style={{ textAlign: 'center' }}>{error}</p>}

              <div className="rating-band-picker" aria-label="Problem rating bands">
                <span className="rating-band-title">Problem rating</span>
                <div className="rating-band-row">
                  {RATING_BANDS.map(band => (
                    <button
                      key={band.label}
                      type="button"
                      className={`rating-band ${selectedRatingBand?.label === band.label ? 'active' : ''}`}
                      onClick={() => applyRatingBand(band)}
                    >
                      {band.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* GO button — center stage */}
              <div className="go-btn-wrap">
                <button type="submit" className={`go-btn ${mode}`} disabled={loading}>
                  {loading
                    ? <span className="spinner" style={{ width: 26, height: 26, borderWidth: 3 }} />
                    : 'GO'}
                </button>
              </div>

              {/* Collapsible filters */}
              <button type="button" className="filters-toggle"
                onClick={() => setShowFilters(v => !v)}>
                <SlidersHorizontal size={15} />
                {showFilters ? 'Hide filters' : 'Filters'}
                {(filters.minRating || filters.maxRating || filters.tag) && (
                  <span className="filters-active-dot" />
                )}
              </button>

              {showFilters && (
                <div className="play-filters">
                  <div className="field">
                    <label>Min Rating</label>
                    <input type="number" placeholder="800"
                      value={filters.minRating}
                      onChange={e => setFilters(f => ({ ...f, minRating: e.target.value }))} />
                  </div>
                  <div className="field">
                    <label>Max Rating</label>
                    <input type="number" placeholder="3500"
                      value={filters.maxRating}
                      onChange={e => setFilters(f => ({ ...f, maxRating: e.target.value }))} />
                  </div>
                  <div className="field">
                    <label>Topic</label>
                    <select value={filters.tag}
                      onChange={e => setFilters(f => ({ ...f, tag: e.target.value }))}>
                      {TAGS.map(t => <option key={t} value={t}>{t || '— any —'}</option>)}
                    </select>
                  </div>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Squads teaser */}
        <div className="squads-teaser">
          <Trophy className="squads-teaser-icon" size={18} />
          <span><strong>Squads</strong> — Team vs team battles. Coming soon.</span>
        </div>

        {/* CLI teaser */}
        <div className="cli-teaser">
          <div className="cli-teaser-header">
            <span className="cli-teaser-badge">Coming Soon</span>
            <h3 className="cli-teaser-title">CodeforcesGO CLI</h3>
            <p className="cli-teaser-sub">Challenge friends and jump into matches straight from your terminal.</p>
          </div>
          <div className="cli-window">
            <div className="cli-window-bar">
              <span className="mac-dot red" />
              <span className="mac-dot yellow" />
              <span className="mac-dot green" />
              <span className="cli-window-title">bash</span>
            </div>
            <div className="cli-body">
              <CliLine prompt="$" cmd="codeforcesgo quick --tag dp --max-rating 1600" delay={0} />
              <CliLine output="⚡ Searching for opponent..." delay={600} />
              <CliLine output="✓ Matched with tourist_jr  [rating 1540]" color="green" delay={1100} />
              <CliLine output="🔗 Problem: 1234B — Construct the String" delay={1500} />
              <CliLine prompt="$" cmd="codeforcesgo duel --invite alice" delay={2100} />
              <CliLine output="🥊 Room ready → https://codeforcesgo.io/rooms/x9k2" color="blue" delay={2700} />
              <CliLine prompt="$" cmd="" delay={3100} blink />
            </div>
          </div>
        </div>

        {/* Footer / creator */}
        <footer className="home-footer">
          <p>Built by <strong>Abdelsalam Mostafa</strong></p>
          <div className="home-footer-links">
            <a href="https://www.linkedin.com/in/abdelsalam-mostafa/" target="_blank" rel="noopener noreferrer" className="home-footer-link">
              <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
                <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
              </svg>
              LinkedIn
            </a>
            <a href="https://github.com/SORVER" target="_blank" rel="noopener noreferrer" className="home-footer-link">
              <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
                <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>
              </svg>
              GitHub
            </a>
          </div>
        </footer>
      </div>
    </div>
  )
}

function CliLine({ prompt, cmd, output, color, delay = 0, blink = false }) {
  const [visible, setVisible] = useState(delay === 0)
  useEffect(() => {
    if (delay === 0) return
    const t = setTimeout(() => setVisible(true), delay)
    return () => clearTimeout(t)
  }, [delay])

  if (!visible) return null

  if (output) {
    return (
      <div className={`cli-line cli-output ${color || ''}`}>
        {output}
      </div>
    )
  }
  return (
    <div className="cli-line">
      <span className="cli-prompt">{prompt}</span>
      <span className="cli-cmd">{cmd}</span>
      {blink && <span className="cli-cursor" />}
    </div>
  )
}
