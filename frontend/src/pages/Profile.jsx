import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getProfile, updateProfile } from '../api'
import ThemeToggle from '../components/ThemeToggle'

export default function Profile() {
  const { username } = useParams()
  const navigate = useNavigate()
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState('')
  const [editOpen, setEditOpen] = useState(false)

  useEffect(() => {
    setLoading(true)
    setError('')
    getProfile(username)
      .then(setProfile)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [username])

  if (loading) return <div className="profile-loading"><span className="spinner spinner-lg" /></div>
  if (error)   return <div className="profile-loading" style={{color:'var(--danger)'}}>{error}</div>
  if (!profile) return null

  const wins   = profile.battles.filter(b => b.won).length
  const losses = profile.battles.filter(b => !b.won).length

  return (
    <div className="profile-wrap">
      <nav className="navbar">
        <button className="btn btn-ghost btn-sm" style={{width:'auto'}} onClick={() => navigate(-1)}>← Back</button>
        <ThemeToggle />
      </nav>

      <div className="profile-content">
        {/* ── Header card ── */}
        <div className="profile-header-card">
          <Avatar url={profile.avatarURL} name={profile.username} size={88} />
          <div className="profile-header-info">
            <div className="profile-username">{profile.username}</div>
            {profile.cfHandle && (
              <div className="profile-cf">
                {profile.cfVerified && <span className="cf-tick">✓</span>}
                {profile.cfHandle}
              </div>
            )}
            {profile.bio && <div className="profile-bio">{profile.bio}</div>}
            <div className="profile-stats">
              <div className="profile-stat">
                <span className="profile-stat-val">{wins}</span>
                <span className="profile-stat-label">Wins</span>
              </div>
              <div className="profile-stat">
                <span className="profile-stat-val">{losses}</span>
                <span className="profile-stat-label">Losses</span>
              </div>
              <div className="profile-stat">
                <span className="profile-stat-val">{wins + losses}</span>
                <span className="profile-stat-label">Battles</span>
              </div>
              {wins + losses > 0 && (
                <div className="profile-stat">
                  <span className="profile-stat-val">{Math.round(wins / (wins + losses) * 100)}%</span>
                  <span className="profile-stat-label">Win rate</span>
                </div>
              )}
            </div>
          </div>
          {profile.isOwn && (
            <button className="btn btn-secondary btn-sm profile-edit-btn"
              onClick={() => setEditOpen(true)}>
              Edit Profile
            </button>
          )}
        </div>

        {/* ── Battle history ── */}
        <div className="profile-section">
          <div className="profile-section-title">
            Battle History
            {!profile.battlesPublic && profile.isOwn && (
              <span className="profile-private-badge">🔒 Private</span>
            )}
          </div>

          {profile.battles.length === 0 ? (
            <div className="profile-empty">No battles yet</div>
          ) : (
            <div className="profile-battles">
              {profile.battles.map(b => (
                <div key={b.roomId} className={`profile-battle ${b.won ? 'win' : 'loss'}`}>
                  <div className={`battle-result-badge ${b.won ? 'win' : 'loss'}`}>
                    {b.won ? 'W' : 'L'}
                  </div>
                  <div className="battle-info">
                    <div className="battle-opponent">vs <strong>{b.opponent || '—'}</strong></div>
                    <div className="battle-problem">{b.problem || 'Unknown problem'}</div>
                  </div>
                  <div className="battle-date">{b.startedAt}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {editOpen && (
        <EditModal
          profile={profile}
          onClose={() => setEditOpen(false)}
          onSaved={updated => { setProfile(p => ({ ...p, ...updated })); setEditOpen(false) }}
        />
      )}
    </div>
  )
}

function Avatar({ url, name, size = 36 }) {
  const letter = name?.[0]?.toUpperCase() || '?'
  if (url) {
    return (
      <img src={url} alt={name}
        style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover',
                 border: '2px solid var(--border2)', flexShrink: 0 }} />
    )
  }
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%', flexShrink: 0,
      background: 'linear-gradient(135deg,#3b82f6,#6366f1)',
      color: '#fff', fontWeight: 800,
      fontSize: size * 0.4,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      {letter}
    </div>
  )
}

function EditModal({ profile, onClose, onSaved }) {
  const [bio, setBio]               = useState(profile.bio || '')
  const [avatarURL, setAvatarURL]   = useState(profile.avatarURL || '')
  const [battlesPublic, setBattlesPublic] = useState(profile.battlesPublic ?? true)
  const [preview, setPreview]       = useState(profile.avatarURL || '')
  const [loading, setLoading]       = useState(false)
  const [error, setError]           = useState('')
  const fileRef = useRef(null)

  function handleFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 1_000_000) { setError('Image must be under 1 MB'); return }
    const reader = new FileReader()
    reader.onload = ev => {
      setAvatarURL(ev.target.result)
      setPreview(ev.target.result)
    }
    reader.readAsDataURL(file)
  }

  async function save(e) {
    e.preventDefault()
    setLoading(true); setError('')
    try {
      await updateProfile({ bio, avatarURL, battlesPublic })
      onSaved({ bio, avatarURL, battlesPublic })
    } catch (err) {
      setError(err.message)
    } finally { setLoading(false) }
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box">
        <div className="modal-header">
          <h2>Edit Profile</h2>
          <button className="btn btn-ghost btn-sm" style={{width:'auto'}} onClick={onClose}>✕</button>
        </div>

        <form onSubmit={save}>
          {/* Avatar */}
          <div className="modal-avatar-row">
            <Avatar url={preview} name={profile.username} size={72} />
            <div className="modal-avatar-actions">
              <button type="button" className="btn btn-secondary btn-sm"
                style={{width:'auto'}} onClick={() => fileRef.current?.click()}>
                Upload photo
              </button>
              <input ref={fileRef} type="file" accept="image/*"
                style={{display:'none'}} onChange={handleFile} />
              {preview && (
                <button type="button" className="btn btn-ghost btn-sm"
                  style={{width:'auto'}} onClick={() => { setAvatarURL(''); setPreview('') }}>
                  Remove
                </button>
              )}
            </div>
          </div>

          {/* Bio */}
          <div className="field">
            <label>Bio <span style={{color:'var(--muted)',fontWeight:400,textTransform:'none'}}>({bio.length}/300)</span></label>
            <textarea className="profile-bio-input" value={bio} maxLength={300}
              onChange={e => setBio(e.target.value)}
              placeholder="Tell others a bit about yourself…" rows={3} />
          </div>

          {/* Privacy toggle */}
          <div className="modal-toggle-row">
            <div>
              <div className="modal-toggle-label">Battle history</div>
              <div className="modal-toggle-sub">Others can see your past battles</div>
            </div>
            <button type="button"
              className={`toggle-btn ${battlesPublic ? 'on' : 'off'}`}
              onClick={() => setBattlesPublic(v => !v)}>
              <span className="toggle-knob" />
            </button>
          </div>

          {error && <p className="error">{error}</p>}

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost btn-sm" style={{width:'auto'}} onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm" style={{width:'auto'}} disabled={loading}>
              {loading ? <><span className="spinner" /> Saving…</> : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
