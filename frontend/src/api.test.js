import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  register, login, logout, createRoom, getRoom,
  joinRoom, getProfile, updateProfile, joinMatchmaking,
  sendFriendRequest, acceptFriendRequest, rejectFriendRequest,
  getFriends, getPendingRequests, ping,
  verifyEmail, resendEmailVerification,
} from './api'

function mockFetch(body, ok = true, status = 200) {
  return vi.fn().mockResolvedValue({
    ok,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
    text: async () => JSON.stringify(body),
  })
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('register', () => {
  it('posts to /api/register', async () => {
    globalThis.fetch = mockFetch({ ok: true })
    await register('alice', 'alice@example.com', 'password')
    expect(fetch).toHaveBeenCalledWith(
      '/api/register',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ username: 'alice', email: 'alice@example.com', password: 'password' }),
      }),
    )
  })

  it('throws on server error', async () => {
    globalThis.fetch = mockFetch({ error: 'username taken' }, false, 409)
    await expect(register('alice', 'alice@example.com', 'pass')).rejects.toThrow('username taken')
  })
})

describe('login', () => {
  it('stores token and username in localStorage', async () => {
    globalThis.fetch = mockFetch({
      token: 'jwt-abc',
      username: 'alice',
      email: 'alice@example.com',
      emailVerified: true,
      cfHandle: 'alice_cf',
      cfHandleVerified: true,
    })
    await login('alice', 'pass')
    expect(localStorage.getItem('token')).toBe('jwt-abc')
    expect(localStorage.getItem('username')).toBe('alice')
    expect(localStorage.getItem('email')).toBe('alice@example.com')
    expect(localStorage.getItem('emailVerified')).toBe('true')
    expect(localStorage.getItem('cfHandle')).toBe('alice_cf')
    expect(localStorage.getItem('cfHandleVerified')).toBe('true')
  })
})

describe('logout', () => {
  it('clears localStorage keys', () => {
    localStorage.setItem('token', 'x')
    localStorage.setItem('username', 'alice')
    localStorage.setItem('email', 'alice@example.com')
    localStorage.setItem('emailVerified', 'true')
    localStorage.setItem('emailVerificationCode', '123456')
    localStorage.setItem('cfHandle', 'h')
    localStorage.setItem('cfHandleVerified', 'true')
    logout()
    expect(localStorage.getItem('token')).toBeNull()
    expect(localStorage.getItem('username')).toBeNull()
    expect(localStorage.getItem('email')).toBeNull()
    expect(localStorage.getItem('emailVerified')).toBeNull()
    expect(localStorage.getItem('emailVerificationCode')).toBeNull()
    expect(localStorage.getItem('cfHandle')).toBeNull()
    expect(localStorage.getItem('cfHandleVerified')).toBeNull()
  })
})

describe('email verification', () => {
  it('verifies email code and stores verified state', async () => {
    globalThis.fetch = mockFetch({ ok: true })
    await verifyEmail('123456')
    expect(localStorage.getItem('emailVerified')).toBe('true')
    expect(fetch).toHaveBeenCalledWith('/api/email/verify', expect.objectContaining({ method: 'POST' }))
  })

  it('resends email verification and stores dev code', async () => {
    globalThis.fetch = mockFetch({ devEmailVerificationCode: '987654' })
    await resendEmailVerification()
    expect(localStorage.getItem('emailVerificationCode')).toBe('987654')
    expect(fetch).toHaveBeenCalledWith('/api/email/resend', expect.objectContaining({ method: 'POST' }))
  })
})

describe('createRoom', () => {
  it('posts filters to /api/rooms', async () => {
    globalThis.fetch = mockFetch({ roomId: 'r1' })
    const data = await createRoom({ minRating: 800, maxRating: 1600, tag: 'dp' })
    expect(data.roomId).toBe('r1')
    expect(fetch).toHaveBeenCalledWith(
      '/api/rooms',
      expect.objectContaining({ method: 'POST' }),
    )
  })
})

describe('getRoom', () => {
  it('GETs /api/rooms/:id', async () => {
    globalThis.fetch = mockFetch({ id: 'r1' })
    const data = await getRoom('r1')
    expect(data.id).toBe('r1')
    expect(fetch).toHaveBeenCalledWith('/api/rooms/r1', expect.any(Object))
  })
})

describe('joinRoom', () => {
  it('POSTs to /api/rooms/:id/join', async () => {
    globalThis.fetch = mockFetch({ ok: true })
    await joinRoom('r99')
    expect(fetch).toHaveBeenCalledWith('/api/rooms/r99/join', expect.objectContaining({ method: 'POST' }))
  })
})

describe('joinMatchmaking', () => {
  it('returns status matched with roomId', async () => {
    globalThis.fetch = mockFetch({ status: 'matched', roomId: 'rm1' })
    const data = await joinMatchmaking({ minRating: 0, maxRating: 0, tag: '' })
    expect(data.status).toBe('matched')
    expect(data.roomId).toBe('rm1')
  })

  it('returns waiting status', async () => {
    globalThis.fetch = mockFetch({ status: 'waiting' })
    const data = await joinMatchmaking({})
    expect(data.status).toBe('waiting')
  })
})

describe('getProfile', () => {
  it('GETs /api/profile/:username', async () => {
    globalThis.fetch = mockFetch({ username: 'alice', bio: 'hello', battles: [] })
    const p = await getProfile('alice')
    expect(p.username).toBe('alice')
    expect(fetch).toHaveBeenCalledWith('/api/profile/alice', expect.any(Object))
  })
})

describe('updateProfile', () => {
  it('PUTs to /api/profile', async () => {
    globalThis.fetch = mockFetch({ ok: true })
    await updateProfile({ bio: 'new bio', battlesPublic: true })
    expect(fetch).toHaveBeenCalledWith(
      '/api/profile',
      expect.objectContaining({ method: 'PUT' }),
    )
  })
})

describe('friend operations', () => {
  it('sendFriendRequest POSTs to /api/friends/request', async () => {
    globalThis.fetch = mockFetch({ ok: true })
    await sendFriendRequest('bob')
    expect(fetch).toHaveBeenCalledWith('/api/friends/request', expect.objectContaining({ method: 'POST' }))
  })

  it('acceptFriendRequest POSTs to /api/friends/accept', async () => {
    globalThis.fetch = mockFetch({ ok: true })
    await acceptFriendRequest('bob')
    expect(fetch).toHaveBeenCalledWith('/api/friends/accept', expect.objectContaining({ method: 'POST' }))
  })

  it('rejectFriendRequest POSTs to /api/friends/reject', async () => {
    globalThis.fetch = mockFetch({ ok: true })
    await rejectFriendRequest('bob')
    expect(fetch).toHaveBeenCalledWith('/api/friends/reject', expect.objectContaining({ method: 'POST' }))
  })

  it('getFriends GETs /api/friends', async () => {
    globalThis.fetch = mockFetch([{ username: 'bob', online: true }])
    const friends = await getFriends()
    expect(friends).toHaveLength(1)
  })

  it('getPendingRequests GETs /api/friends/pending', async () => {
    globalThis.fetch = mockFetch([{ username: 'carol', direction: 'incoming' }])
    const pending = await getPendingRequests()
    expect(pending[0].direction).toBe('incoming')
  })
})

describe('ping', () => {
  it('POSTs to /api/ping', async () => {
    globalThis.fetch = mockFetch({ ok: true })
    await ping()
    expect(fetch).toHaveBeenCalledWith('/api/ping', expect.objectContaining({ method: 'POST' }))
  })
})
