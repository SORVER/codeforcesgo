import { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { getFriends, getPendingRequests, sendFriendRequest } from '../api'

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
    } catch {}
  }

  const incoming = pending.filter(p => p.direction === 'incoming')

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <span className="sidebar-brand-icon">⚔</span>
      </div>
      <IconColumn me={me} friends={friends} incomingCount={incoming.length} onRefresh={refresh} />
    </aside>
  )
}

function IconColumn({ me, friends, incomingCount, onRefresh }) {
  const [addOpen, setAddOpen] = useState(false)
  const navigate = useNavigate()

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
        <div className="coll-notif" title={`${incomingCount} pending request${incomingCount > 1 ? 's' : ''}`}>
          <span>!</span>
          <span className="coll-notif-dot">{incomingCount}</span>
        </div>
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
            onClick={() => setAddOpen(o => !o)}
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

function AddPopover({ onClose, onRefresh }) {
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
