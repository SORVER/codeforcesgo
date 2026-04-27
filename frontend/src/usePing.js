import { useEffect } from 'react'
import { ping } from './api'

// Sends a heartbeat every 30 s so the user appears online to others.
export function usePing() {
  useEffect(() => {
    if (!localStorage.getItem('token')) return
    ping().catch(() => {})
    const id = setInterval(() => ping().catch(() => {}), 30_000)
    return () => clearInterval(id)
  }, [])
}
