import { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { acceptFriendRequest, getFriends, getPendingRequests, sendFriendRequest } from '../api'

export default function Sidebar() {
  const [friends, setFriends] = useState([])
  const [pending, setPending] = useState([])
  const me = localStorage.getItem('username') || ''

  useEffect(() => {
    refresh()
    const id = setInterval(refresh, 20_000)
    return () => clearInterval(id)
  }, [])

  async function refresh() {
    try {
      const [f, p] = await Promise.all([getFriends(), getPendingRequests()])
      setFriends(f.friends || [])
      setPending(p.pending || [])
    } catch {
      setFriends([])
      setPending([])
    }
  }

  const incoming = pending.filter(p => p.direction === 'incoming')

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <span className="sidebar-brand-icon">⚔</span>
      </div>
      <IconColumn me={me} friends={friends} incoming={incoming} onRefresh={refresh} />
    </aside>
  )
}

function IconColumn({ me, friends, incoming, onRefresh }) {
  const [addOpen, setAddOpen] = useState(false)
  const [requestsOpen, setRequestsOpen] = useState(false)
  const navigate = useNavigate()
  const incomingCount = incoming.length
  const showRequests = requestsOpen && incomingCount > 0

  // online/battle first, then offline
  const sorted = [
    ...friends.filter(f => f.inBattle),
    ...friends.filter(f => f.online && !f.inBattle),
    ...friends.filter(f => !f.online && !f.inBattle),
  ]

  function status(f) {
    if (f.inBattle) return 'battle'
    if (f.online)   return 'online'
    return 'offline'
  }

  return (
    <div className="coll-view">
      {/* pending badge */}
      {incomingCount > 0 && (
        <button
          type="button"
          className={`coll-notif ${showRequests ? 'active' : ''}`}
          title={`${incomingCount} pending request${incomingCount > 1 ? 's' : ''}`}
          onClick={() => {
            setRequestsOpen(open => !open)
            setAddOpen(false)
          }}
        >
          <span>!</span>
          <span className="coll-notif-dot">{incomingCount}</span>
        </button>
      )}
      {showRequests && (
        <RequestsPopover
          requests={incoming}
          onRefresh={onRefresh}
          onProfile={username => navigate(`/profile/${username}`)}
        />
      )}

      {/* all friends + add button at the end */}
      <div className="coll-friends-list">
        {sorted.map(f => (
          <div key={f.username}
            className={`coll-friend ${status(f)}`}
            title={f.username}
            onClick={() => navigate(`/profile/${f.username}`)}
            style={{cursor:'pointer'}}>
            {f.username[0]?.toUpperCase()}
            <span className={`coll-pip ${status(f)}`} />
          </div>
        ))}
        <div className="coll-add-wrap">
          {addOpen && <AddPopover onRefresh={onRefresh} />}
          <button
            className={`coll-add-btn ${addOpen ? 'active' : ''}`}
            onClick={() => {
              setAddOpen(o => !o)
              setRequestsOpen(false)
            }}
            title="Add Friend"
          >
            {addOpen ? '✕' : '+'}
          </button>
        </div>
      </div>

      {/* bottom: just me */}
      <div className="coll-bottom">
        <div className="coll-divider" />
        <div className="coll-me" title={me} onClick={() => navigate(`/profile/${me}`)}
          style={{cursor:'pointer'}}>{me[0]?.toUpperCase()}</div>
      </div>
    </div>
  )
}

function RequestsPopover({ requests, onRefresh, onProfile }) {
  const [loadingUser, setLoadingUser] = useState('')
  const [status, setStatus] = useState(null)

  async function accept(username) {
    setLoadingUser(username)
    setStatus(null)
    try {
      await acceptFriendRequest(username)
      setStatus({ ok: true, msg: `Accepted ${username}` })
      await onRefresh()
    } catch (err) {
      setStatus({ ok: false, msg: err.message })
    } finally {
      setLoadingUser('')
    }
  }

  return (
    <div className="requests-popover">
      <div className="coll-popover-label">Friend requests</div>
      <div className="request-list">
        {requests.map(request => (
          <div className="request-item" key={request.username}>
            <button
              type="button"
              className="request-user"
              onClick={() => onProfile(request.username)}
              title={`Open ${request.username}'s profile`}
            >
              <span className="request-avatar">{request.username[0]?.toUpperCase()}</span>
              <span className="request-user-text">
                <strong>{request.username}</strong>
                {request.verified && request.cfHandle && <span>@{request.cfHandle}</span>}
              </span>
            </button>
            <button
              type="button"
              className="request-accept"
              onClick={() => accept(request.username)}
              disabled={loadingUser === request.username}
            >
              {loadingUser === request.username ? <span className="spinner" style={{ width: 12, height: 12 }} /> : 'Accept'}
            </button>
          </div>
        ))}
      </div>
      {status && (
        <div className={`coll-popover-status ${status.ok ? 'ok' : 'err'}`}>{status.msg}</div>
      )}
    </div>
  )
}

function AddPopover({ onRefresh }) {
  const [value, setValue]   = useState('')
  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(false)
  const ref = useRef(null)

  useEffect(() => { ref.current?.focus() }, [])

  async function send(e) {
    e.preventDefault()
    if (!value.trim()) return
    setLoading(true); setStatus(null)
    try {
      await sendFriendRequest(value.trim())
      setStatus({ ok: true, msg: `Sent to ${value.trim()}` })
      setValue('')
      onRefresh()
    } catch (err) {
      setStatus({ ok: false, msg: err.message })
    } finally { setLoading(false) }
  }

  return (
    <div className="coll-popover">
      <div className="coll-popover-label">Add friend</div>
      <form onSubmit={send} className="coll-popover-form">
        <input ref={ref} value={value}
          onChange={e => { setValue(e.target.value); setStatus(null) }}
          placeholder="Username…" autoComplete="off" />
        <button disabled={!value.trim() || loading}>
          {loading ? <span className="spinner" style={{width:12,height:12}} /> : '→'}
        </button>
      </form>
      {status && (
        <div className={`coll-popover-status ${status.ok ? 'ok' : 'err'}`}>{status.msg}</div>
      )}
    </div>
  )
}
