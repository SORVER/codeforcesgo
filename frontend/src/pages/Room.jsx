import { useEffect, useState, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Check, Clipboard, Clock3, ExternalLink, Home, Link2, RefreshCcw, Swords, UserPlus } from 'lucide-react'
import { getRoom, joinRoom, sendFriendRequest } from '../api'
import ThemeToggle from '../components/ThemeToggle'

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

  if (!band.value) {
    return <div className="player-rating-line muted" title={title}>No verified CF rating</div>
  }

  return (
    <div className="player-rating-line" title={title}>
      <span>CF</span>
      <strong>{band.value}</strong>
      <span className="rating-rank">{band.label}</span>
    </div>
  )
}

function PlayerCFHandle({ handle }) {
  if (!handle) return <div className="player-cf-line muted">No CF handle</div>

  return (
    <a
      className="player-cf-line"
      href={`https://codeforces.com/profile/${encodeURIComponent(handle)}`}
      target="_blank"
      rel="noreferrer"
      title={`Open ${handle} on Codeforces`}
    >
      @{handle}
    </a>
  )
}

export default function Room() {
  const { roomId } = useParams()
  const navigate   = useNavigate()
  const username   = localStorage.getItem('username') || ''
  const localCFHandle = localStorage.getItem('cfHandle') || ''

  const [room, setRoom]       = useState(null)
  const [error, setError]     = useState('')
  const [joining, setJoining] = useState(false)
  const [copied, setCopied]   = useState(false)
  const [friendLoading, setFriendLoading] = useState(false)
  const [friendDone, setFriendDone]       = useState(false)
  const [friendLabel, setFriendLabel]     = useState('Add friend')
  const [friendNotice, setFriendNotice]   = useState('')
  const pollRef               = useRef(null)

  const { display: timerDisplay, elapsed: timerElapsed } = useTimer(room?.startedAt)
  const timerClass = timerElapsed > 600 ? 'blazing' : timerElapsed > 300 ? 'urgent' : ''
  const opponentUsername = room
    ? (room.ownerUsername === username ? room.guestUsername : room.ownerUsername)
    : ''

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

  useEffect(() => {
    setFriendLoading(false)
    setFriendDone(false)
    setFriendLabel('Add friend')
    setFriendNotice('')
  }, [opponentUsername])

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

  async function handleAddOpponentFriend() {
    if (!opponentUsername || opponentUsername === username || friendLoading || friendDone) return
    setFriendLoading(true)
    setFriendNotice('')

    try {
      await sendFriendRequest(opponentUsername)
      setFriendDone(true)
      setFriendLabel('Request sent')
    } catch (err) {
      const message = err.message || 'Could not send friend request'
      if (/already friends/i.test(message)) {
        setFriendDone(true)
        setFriendLabel('Already friends')
      } else if (/pending/i.test(message)) {
        setFriendDone(true)
        setFriendLabel('Request pending')
      } else {
        setFriendNotice(message)
      }
    } finally {
      setFriendLoading(false)
    }
  }

  if (error && !room) {
    return (
      <div className="page">
        <div className="card center">
          <p style={{ fontSize: '2rem', marginBottom: '1rem' }}>!</p>
          <p className="error">{error}</p>
          <button className="btn btn-secondary mt-2" style={{ width: 'auto', margin: '1rem auto 0' }} onClick={() => navigate('/')}>
            Back to home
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
  const ownerCFHandle = room.ownerCFHandle || (room.ownerUsername === myUsername ? localCFHandle : '')
  const guestCFHandle = room.guestCFHandle || (room.guestUsername === myUsername ? localCFHandle : '')
  const roomShortId = roomId.slice(0, 8)
  const statusLabel = hasStarted ? (winnerIs ? 'Finished' : 'Live') : 'Waiting'
  const statusTone = hasStarted ? (winnerIs ? 'green' : 'orange') : 'yellow'
  const canAddOpponent = Boolean(opponentUsername && opponentUsername !== myUsername)
  const ownerIsOpponent = canAddOpponent && room.ownerUsername === opponentUsername
  const guestIsOpponent = canAddOpponent && room.guestUsername === opponentUsername
  const opponentFriendAction = (
    <div className="opponent-action">
      <button
        type="button"
        className="opponent-friend-btn"
        onClick={handleAddOpponentFriend}
        disabled={friendLoading || friendDone}
      >
        <UserPlus size={14} />
        {friendLoading ? 'Sending' : friendLabel}
      </button>
      {friendNotice && <span className="friend-notice">{friendNotice}</span>}
    </div>
  )

  return (
    <>
      <nav className="navbar">
        <span className="logo">Codeforces<span className="logo-go">GO</span></span>
        <div className="user">
          <span>{username}</span>
          <ThemeToggle />
          <button className="btn btn-secondary btn-sm" onClick={() => navigate('/')}>
            <Home size={15} />
            Home
          </button>
        </div>
      </nav>

      {winnerIs && (
        <div className="winner-overlay">
          <div className="winner-box">
            <div className={`winner-trophy ${iWon ? 'win' : 'loss'}`}>{iWon ? 'WIN' : 'LOSS'}</div>
            <h2>{iWon ? 'You won' : 'You lost'}</h2>
            <div className="winner-name">{winnerIs}</div>
            <p>Solved first. Good game.</p>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
              <button className="btn btn-primary" style={{ width: 'auto' }} onClick={() => navigate('/')}>
                <Swords size={17} />
                Play again
              </button>
              {room.problem && (
                <a href={problemURL(room.problem)} target="_blank" rel="noreferrer">
                  <button className="btn btn-secondary" style={{ width: 'auto' }}>
                    <ExternalLink size={17} />
                    View problem
                  </button>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {hasStarted && !winnerIs && <div className="room-live-glow" />}

      <div className={`room-wrap room-state-${statusLabel.toLowerCase()}`}>
        <div className="room-header">
          <div className="room-title-group">
            <span className="room-kicker">Codeforces battle</span>
            <h1>
              Room <span>#{roomShortId}</span>
            </h1>
          </div>
          <div className="room-status-group">
            {hasStarted && !winnerIs && (
              <div className={`room-clock-pill ${timerClass}`}>
                <Clock3 size={15} />
                <span>{timerDisplay}</span>
              </div>
            )}
            <span className={`badge ${statusTone} room-state-badge`}>
              <span className="status-dot" />
              {statusLabel}
            </span>
          </div>
        </div>

        <div className="battle-arena">
          <div className="players-row">
            <div className={`player-card blue-player ${winnerIs === ownerDisplay ? 'winner-card' : ''}`}>
              <div className="player-card-top">
                <span className="player-role">Host</span>
                <div className="player-card-actions">
                  {winnerIs === ownerDisplay && <span className="badge green">Winner</span>}
                  {ownerIsOpponent && opponentFriendAction}
                </div>
              </div>
              <div className="player-main">
                <div className="avatar">{ownerDisplay[0]?.toUpperCase() || '?'}</div>
                <div>
                  <h3>{ownerDisplay}</h3>
                  <PlayerCFHandle handle={ownerCFHandle} />
                  <PlayerRating rating={room.ownerRating} />
                </div>
              </div>
            </div>

            <div className="vs-divider"><span>vs</span></div>

            <div className={`player-card orange-player ${guestDisplay && winnerIs === guestDisplay ? 'winner-card' : ''}`}>
              {guestDisplay ? (
                <>
                  <div className="player-card-top">
                    <span className="player-role">Challenger</span>
                    <div className="player-card-actions">
                      {winnerIs === guestDisplay && <span className="badge green">Winner</span>}
                      {guestIsOpponent && opponentFriendAction}
                    </div>
                  </div>
                  <div className="player-main">
                    <div className="avatar">{guestDisplay[0]?.toUpperCase() || '?'}</div>
                    <div>
                      <h3>{guestDisplay}</h3>
                      <PlayerCFHandle handle={guestCFHandle} />
                      <PlayerRating rating={room.guestRating} />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="player-card-top">
                    <span className="player-role">Challenger</span>
                    <span className="badge yellow">Open slot</span>
                  </div>
                  <div className="player-main">
                    <div className="avatar empty">?</div>
                    <div>
                      <h3 className="muted-player">Waiting...</h3>
                      <div className="player-cf-line muted">No CF handle</div>
                      <div className="player-rating-line muted">No player yet</div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {waitForGuest && isOwner && (
            <div className="invite-box">
              <div className="invite-link">
                <Link2 size={18} />
                <div>
                  <span>Invite link</span>
                  <code>{window.location.href}</code>
                </div>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={copyInviteLink} style={{ whiteSpace: 'nowrap' }}>
                {copied ? <Check size={15} /> : <Clipboard size={15} />}
                {copied ? 'Copied' : 'Copy link'}
              </button>
            </div>
          )}

          {canJoin && !isOwner && (
            <div className="join-panel">
              <div className="join-panel-icon"><UserPlus size={22} /></div>
              <h3>Join {ownerDisplay}'s room</h3>
              <p>You'll get the same Codeforces problem as soon as the match starts.</p>
              <button className="btn btn-primary" style={{ maxWidth: 260, margin: '0 auto' }} onClick={handleJoin} disabled={joining}>
                {joining ? <><span className="spinner" /> Joining...</> : <><Swords size={17} /> Join battle</>}
              </button>
            </div>
          )}

          {waitForGuest && isOwner && (
            <div className="waiting-screen room-waiting">
              <h3>Opponent slot is open</h3>
              <p>Share the invite link. The problem appears when the second player joins.</p>
            </div>
          )}

          {hasStarted && room.problem && (
            <div className="problem-card">
              <div className="problem-meta-row">
                <span>{room.problem.contestId}{room.problem.index}</span>
              </div>
              <div className="problem-card-header">
                <h2>{room.problem.name}</h2>
              </div>
              <div className="problem-details">
                <span>Difficulty {room.problem.rating || 'unrated'}</span>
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
                    <ExternalLink size={17} />
                    Open on Codeforces
                  </button>
                </a>
                <button className="btn btn-secondary" onClick={fetchRoom}>
                  <RefreshCcw size={17} />
                  Refresh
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
