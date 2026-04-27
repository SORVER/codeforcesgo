// All calls to the Go backend go through here.
// Vite's proxy forwards /api/* → http://localhost:8080/*

const BASE = '/api'

function getToken() {
  return localStorage.getItem('token')
}

function authHeaders() {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${getToken()}`,
  }
}

async function handleResponse(res) {
  const contentType = res.headers.get('content-type')
  if (!contentType || !contentType.includes('application/json')) {
    const text = await res.text()
    if (!res.ok) throw new Error(text || `Request failed with status ${res.status}`)
    return text
  }

  const data = await res.json()
  if (!res.ok) throw new Error(data?.error || 'Request failed')
  return data
}

export async function register(username, email, password) {
  const res = await fetch(`${BASE}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, email, password }),
  })
  return handleResponse(res)
}

export async function login(username, password) {
  const res = await fetch(`${BASE}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  const data = await handleResponse(res)
  localStorage.setItem('token', data.token)
  localStorage.setItem('username', data.username)
  localStorage.setItem('email', data.email || '')
  localStorage.setItem('emailVerified', data.emailVerified ? 'true' : 'false')
  localStorage.setItem('cfHandle', data.cfHandle || '')
  localStorage.setItem('cfHandleVerified', data.cfHandleVerified ? 'true' : 'false')
  return data
}

export function logout() {
  localStorage.removeItem('token')
  localStorage.removeItem('username')
  localStorage.removeItem('email')
  localStorage.removeItem('emailVerified')
  localStorage.removeItem('emailVerificationCode')
  localStorage.removeItem('cfHandle')
  localStorage.removeItem('cfHandleVerified')
}

export async function verifyEmail(code) {
  const res = await fetch(`${BASE}/email/verify`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ code }),
  })
  const data = await handleResponse(res)
  localStorage.setItem('emailVerified', 'true')
  localStorage.removeItem('emailVerificationCode')
  return data
}

export async function resendEmailVerification() {
  const res = await fetch(`${BASE}/email/resend`, {
    method: 'POST',
    headers: authHeaders(),
  })
  const data = await handleResponse(res)
  if (data.devEmailVerificationCode) {
    localStorage.setItem('emailVerificationCode', data.devEmailVerificationCode)
  }
  return data
}

export async function getCFChallenge() {
  const res = await fetch(`${BASE}/cf/challenge`, { headers: authHeaders() })
  return handleResponse(res)
}

export async function verifyCFHandle(cfHandle) {
  const res = await fetch(`${BASE}/cf/verify`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ cfHandle }),
  })
  const data = await handleResponse(res)
  localStorage.setItem('cfHandle', cfHandle)
  localStorage.setItem('cfHandleVerified', 'true')
  return data
}

export async function createRoom(filters) {
  const res = await fetch(`${BASE}/rooms`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(filters),
  })
  return handleResponse(res)
}

export async function getRoom(roomId) {
  const res = await fetch(`${BASE}/rooms/${roomId}`, {
    headers: authHeaders(),
  })
  return handleResponse(res)
}

export async function joinRoom(roomId) {
  const res = await fetch(`${BASE}/rooms/${roomId}/join`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return handleResponse(res)
}

export async function getFriends() {
  const res = await fetch(`${BASE}/friends`, { headers: authHeaders() })
  return handleResponse(res)
}

export async function getPendingRequests() {
  const res = await fetch(`${BASE}/friends/pending`, { headers: authHeaders() })
  return handleResponse(res)
}

export async function sendFriendRequest(username) {
  const res = await fetch(`${BASE}/friends/request`, {
    method: 'POST', headers: authHeaders(),
    body: JSON.stringify({ username }),
  })
  return handleResponse(res)
}

export async function acceptFriendRequest(username) {
  const res = await fetch(`${BASE}/friends/accept`, {
    method: 'POST', headers: authHeaders(),
    body: JSON.stringify({ username }),
  })
  return handleResponse(res)
}

export async function rejectFriendRequest(username) {
  const res = await fetch(`${BASE}/friends/reject`, {
    method: 'POST', headers: authHeaders(),
    body: JSON.stringify({ username }),
  })
  return handleResponse(res)
}

export async function ping() {
  const res = await fetch(`${BASE}/ping`, { method: 'POST', headers: authHeaders() })
  return handleResponse(res)
}

export async function getOnlineUsers() {
  const res = await fetch(`${BASE}/online`, { headers: authHeaders() })
  return handleResponse(res)
}

export async function getProfile(username) {
  const res = await fetch(`${BASE}/profile/${username}`, { headers: authHeaders() })
  return handleResponse(res)
}

export async function updateProfile(data) {
  const res = await fetch(`${BASE}/profile`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(data),
  })
  return handleResponse(res)
}

export async function joinMatchmaking(filters) {
  const res = await fetch(`${BASE}/matchmaking`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(filters),
  })
  return handleResponse(res)
}
