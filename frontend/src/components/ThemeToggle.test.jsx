import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ThemeToggle from './ThemeToggle'

beforeEach(() => {
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

describe('ThemeToggle', () => {
  it('renders a button', () => {
    render(<ThemeToggle />)
    expect(screen.getByRole('button')).toBeInTheDocument()
  })

  it('defaults to dark theme and shows sun icon', () => {
    render(<ThemeToggle />)
    // dark mode → sun icon to switch to light
    expect(screen.getByRole('button').textContent).toBe('☀️')
  })

  it('has aria-label Toggle theme', () => {
    render(<ThemeToggle />)
    expect(screen.getByLabelText('Toggle theme')).toBeInTheDocument()
  })

  it('toggles to light mode on click and persists to localStorage', () => {
    render(<ThemeToggle />)
    const btn = screen.getByRole('button')
    fireEvent.click(btn)
    // after toggle: light mode → shows moon icon
    expect(btn.textContent).toBe('🌙')
    expect(localStorage.getItem('theme')).toBe('light')
  })

  it('toggles back to dark mode on second click', () => {
    render(<ThemeToggle />)
    const btn = screen.getByRole('button')
    fireEvent.click(btn)
    fireEvent.click(btn)
    expect(btn.textContent).toBe('☀️')
    expect(localStorage.getItem('theme')).toBe('dark')
  })

  it('sets data-theme attribute on documentElement', () => {
    render(<ThemeToggle />)
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    fireEvent.click(screen.getByRole('button'))
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })

  it('restores persisted theme from localStorage', () => {
    localStorage.setItem('theme', 'light')
    render(<ThemeToggle />)
    // light mode → moon icon
    expect(screen.getByRole('button').textContent).toBe('🌙')
  })
})
