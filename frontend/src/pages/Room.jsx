import { useEffect, useState, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getRoom, joinRoom } from '../api'
import ThemeToggle from '../components/ThemeToggle'
import Confetti from '../components/Confetti'

function useTimer(startedAt) {
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    if (!startedAt) return
    const start = new Date(startedAt).getTime()
    const tick = () => setElapsed(Math.floor((Date.now() - start) / 1000))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [startedAt])

  const mins = String(Math.floor(elapsed / 60)).padStart(2, '0')
  const secs = String(elapsed % 60).padStart(2, '0')
  return { display: `${mins}:${secs}`, elapsed }
}

function getRatingBand(rating) {
  const value = Number(rating) || 0
  if (!value) return { label: 'Unrated', tone: 'unrated', value: null }
  if (value < 1200) return { label: 'Newbie', tone: 'gray', value }
  if (value < 1400) return { label: 'Pupil', tone: 'green', value }
  if (value < 1600) return { label: 'Specialist', tone: 'cyan', value }
  if (value < 1900) return { label: 'Expert', tone: 'blue', value }
  if (value < 2100) return { label: 'Candidate Master', tone: 'violet', value }
  if (value < 2400) return { label: 'Master', tone: 'orange', value }
  if (value < 3000) return { label: 'Grandmaster', tone: 'red', value }
  return { label: 'Legendary Grandmaster', tone: 'legendary', value }
}

function PlayerRating({ rating }) {
  const band = getRatingBand(rating)
  const title = band.value ? `${band.label} rating ${band.value}` : 'No verified Codeforces rating'

  return (
    <div className={`player-rating ${band.tone}`} title={title}>
      <span>{band.label}</span>
      {band.value && <strong>{band.value}</strong>}
    </div>
  )
}

export default function Room() {
  const { roomId } = useParams()
  const navigate   = useNavigate()
  const username   = localStorage.getItem('username') || ''

  const [room, setRoom]       = useState(null)
  const [error, setError]     = useState('')
  const [joining, setJoining] = useState(false)
  const [copied, setCopied]   = useState(false)
  const pollRef               = useRef(null)

  const { display: timerDisplay, elapsed: timerElapsed } = useTimer(room?.startedAt)
  const timerClass = timerElapsed > 600 ? 'blazing' : timerElapsed > 300 ? 'urgent' : ''

  const fetchRoom = useCallback(async () => {
    try {
      const data = await getRoom(roomId)
      setRoom(data)
      return data
    } catch (err) {
      setError(err.message)
      return null
    }
  }, [roomId])

  // Polling logic
  useEffect(() => {
    let cancelled = false

    async function loadInitialRoom() {
      try {
        const data = await getRoom(roomId)
        if (cancelled) return
        setRoom(data)

        // If battle hasn't started, poll every 3s for opponent joining.
        // If battle started with no winner, poll every 8s for winner detection.
        if (!data.problem) {
          pollRef.current = setInterval(() => {
            fetchRoom().then(d => {
              if (d?.problem && pollRef.current) {
                clearInterval(pollRef.current)
                pollRef.current = setInterval(fetchRoom, 8000)
              }
            })
          }, 3000)
        } else if (!data.winner) {
          pollRef.current = setInterval(fetchRoom, 8000)
        }
      } catch (err) {
        if (!cancelled) setError(err.message)
      }
    }

    loadInitialRoom()
    return () => {
      cancelled = true
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [fetchRoom, roomId])

  // Stop polling when winner found
  useEffect(() => {
    if (room?.winner && pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }, [room?.winner])

  async function handleJoin() {
    setJoining(true)
    setError('')
    try {
      const data = await joinRoom(roomId)
      setRoom(prev => ({ ...prev, ...data }))
      // Start polling for winner after joining
      if (pollRef.current) clearInterval(pollRef.current)
      pollRef.current = setInterval(fetchRoom, 8000)
    } catch (err) {
      setError(err.message)
    } finally {
      setJoining(false)
    }
  }

  function copyInviteLink() {
    navigator.clipboard.writeText(window.location.href)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function problemURL(p) {
    return `https://codeforces.com/problemset/problem/${p.contestId}/${p.index}`
  }

  if (error && !room) {
    return (
      <div className="page">
        <div className="card center">
          <p style={{ fontSize: '2rem', marginBottom: '1rem' }}>⚠️</p>
          <p className="error">{error}</p>
          <button className="btn btn-secondary mt-2" style={{ width: 'auto', margin: '1rem auto 0' }} onClick={() => navigate('/')}>
            ← Back to Home
          </button>
        </div>
      </div>
    )
  }

  if (!room) {
    return (
      <div className="page center">
        <span className="spinner spinner-lg" />
      </div>
    )
  }

  const hasStarted    = !!room.problem
  const waitForGuest  = !room.guestID
  const canJoin       = !room.guestID && !hasStarted
  const myUsername    = username
  const isOwner       = room.ownerUsername === myUsername
  const winnerIs      = room.winner
  const iWon          = winnerIs === myUsername

  const ownerDisplay = room.ownerUsername || room.ownerID?.slice(0, 8) || '?'
  const guestDisplay = room.guestUsername || (room.guestID ? room.guestID.slice(0, 8) : null)

  return (
    <>
      {/* Navbar */}
      <nav className="navbar">
        <span className="logo">CodeforcesGO</span>
        <div className="user">
          <span>{username}</span>
          <ThemeToggle />
          <button className="btn btn-secondary btn-sm" onClick={() => navigate('/')}>← Home</button>
        </div>
      </nav>

      {/* Confetti + Winner overlay */}
      {winnerIs && iWon && <Confetti />}
      {winnerIs && (
        <div className="winner-overlay">
          <div className="winner-box">
            <div className="winner-trophy">{iWon ? '🏆' : '😔'}</div>
            <h2>{iWon ? 'You Won!' : 'You Lost'}</h2>
            <div className="winner-name">{winnerIs}</div>
            <p>solved it first — well played!</p>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
              <button className="btn btn-primary" style={{ width: 'auto' }} onClick={() => navigate('/')}>
                Play Again
              </button>
              {room.problem && (
                <a href={problemURL(room.problem)} target="_blank" rel="noreferrer">
                  <button className="btn btn-secondary" style={{ width: 'auto' }}>View Problem ↗</button>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {hasStarted && !winnerIs && <div className="room-live-glow" />}

      <div className="room-wrap">
        {/* Header */}
        <div className="room-header">
          <div>
            <h1>
              Battle Room{' '}
              <span style={{ fontSize: '0.8em', fontWeight: 400, color: 'var(--muted)' }}>#{roomId.slice(0, 8)}</span>
            </h1>
          </div>
          <span className={`badge ${hasStarted ? 'green' : 'yellow'}`}>
            {hasStarted ? (winnerIs ? '🏁 Finished' : '⚔️ In Progress') : '⏳ Waiting...'}
          </span>
        </div>

        <div className="battle-arena">
          {/* Players */}
          <div className="players-row">
            <div className={`player-card blue-player ${winnerIs === ownerDisplay ? 'winner-card' : ''}`}>
              <div className="avatar">{ownerDisplay[0]?.toUpperCase() || '?'}</div>
              <h3>{ownerDisplay}</h3>
              <PlayerRating rating={room.ownerRating} />
              <div className="player-role">Host</div>
              {winnerIs === ownerDisplay && <div style={{ marginTop: '0.5rem' }}><span className="badge green">🏆 Winner</span></div>}
            </div>

            <div className="vs-divider">VS</div>

            <div className={`player-card orange-player ${guestDisplay && winnerIs === guestDisplay ? 'winner-card' : ''}`}>
              {guestDisplay ? (
                <>
                  <div className="avatar">{guestDisplay[0]?.toUpperCase() || '?'}</div>
                  <h3>{guestDisplay}</h3>
                  <PlayerRating rating={room.guestRating} />
                  <div className="player-role">Challenger</div>
                  {winnerIs === guestDisplay && <div style={{ marginTop: '0.5rem' }}><span className="badge green">🏆 Winner</span></div>}
                </>
              ) : (
                <>
                  <div className="avatar" style={{ opacity: 0.4 }}>?</div>
                  <h3 style={{ color: 'var(--muted)' }}>Waiting...</h3>
                  <div className="player-role">Challenger</div>
                </>
              )}
            </div>
          </div>

          {/* Invite box */}
          {waitForGuest && isOwner && (
            <div className="invite-box">
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginBottom: '4px' }}>Share this link</div>
                <code>{window.location.href}</code>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={copyInviteLink} style={{ whiteSpace: 'nowrap' }}>
                {copied ? '✓ Copied' : 'Copy Link'}
              </button>
            </div>
          )}

          {/* Join button */}
          {canJoin && !isOwner && (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, padding: '1.5rem', marginBottom: '1.25rem', textAlign: 'center' }}>
              <p style={{ color: 'var(--muted2)', marginBottom: '1rem' }}>
                You've been invited to this room. Join to start the battle!
              </p>
              <button className="btn btn-primary" style={{ maxWidth: 260, margin: '0 auto' }} onClick={handleJoin} disabled={joining}>
                {joining ? <><span className="spinner" /> Joining...</> : '⚔️ Join & Start Battle →'}
              </button>
            </div>
          )}

          {/* Owner waiting */}
          {waitForGuest && isOwner && (
            <div className="waiting-screen" style={{ padding: '1.5rem 1rem' }}>
              <div className="pulse-ring">
                <span className="spinner spinner-lg" />
              </div>
              <h3>Waiting for your opponent...</h3>
              <p>Share the link above. The battle starts when they join.</p>
            </div>
          )}

          {/* Timer */}
          {hasStarted && !winnerIs && (
            <div className={`timer-box ${timerClass}`}>
              <div>
                <div className="timer-label">Time Elapsed</div>
                <div className={`timer-value ${timerClass}`}>{timerDisplay}</div>
              </div>
              <span className={`badge ${timerClass === 'blazing' ? 'red' : timerClass === 'urgent' ? 'orange' : 'orange'}`}>
                {timerClass === 'blazing' ? '🔥 Blazing' : timerClass === 'urgent' ? '⚡ Heating Up' : '⚔️ Battle Live'}
              </span>
            </div>
          )}

          {/* Problem card */}
          {hasStarted && room.problem && (
            <div className="problem-card">
              <div className="problem-card-header">
                <h2>{room.problem.name}</h2>
                <span className="badge blue">Rating {room.problem.rating}</span>
              </div>
              <div className="problem-tags">
                {room.problem.tags?.map(tag => (
                  <span key={tag} className="badge">{tag}</span>
                ))}
              </div>
              <hr className="divider" style={{ margin: '1rem 0' }} />
              <div className="action-row">
                <a href={problemURL(room.problem)} target="_blank" rel="noreferrer" style={{ flex: 1, minWidth: 140 }}>
                  <button className="btn btn-primary" style={{ width: '100%' }}>
                    Open on Codeforces ↗
                  </button>
                </a>
                <button className="btn btn-secondary" onClick={fetchRoom}>
                  ↻ Refresh
                </button>
              </div>
            </div>
          )}

          {error && <p className="error mt-2">{error}</p>}
        </div>
      </div>
    </>
  )
}
