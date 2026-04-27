import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import Home from './Home'
import * as api from '../api'

function renderHome() {
  return render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>,
  )
}

function renderHomeWithRoutes() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<div>Login Page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

// Helper: the GO submit button (not "Logout" which also contains "go")
function getGoButton() {
  return screen.getByText('GO').closest('button')
}

// Helper: the filters-toggle button
function getFiltersToggle() {
  return document.querySelector('button.filters-toggle')
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('token', 'test-token')
  localStorage.setItem('emailVerified', 'true')
  localStorage.setItem('username', 'testuser')
  vi.restoreAllMocks()
})

describe('Home page rendering', () => {
  it('renders the CodeforcesGO logo', () => {
    renderHome()
    expect(screen.getByText('CodeforcesGO')).toBeInTheDocument()
  })

  it('renders logged-in username', () => {
    renderHome()
    expect(screen.getByText('testuser')).toBeInTheDocument()
  })

  it('renders Quick Match and Duel mode buttons', () => {
    renderHome()
    expect(screen.getByText(/Quick Match/i)).toBeInTheDocument()
    expect(screen.getByText(/Duel/i)).toBeInTheDocument()
  })

  it('renders the GO button', () => {
    renderHome()
    expect(getGoButton()).toBeInTheDocument()
    expect(getGoButton().textContent).toBe('GO')
  })

  it('renders the Logout button', () => {
    renderHome()
    expect(screen.getByRole('button', { name: /logout/i })).toBeInTheDocument()
  })

  it('renders guest home with login button when logged out', () => {
    localStorage.clear()
    renderHome()
    expect(screen.getByText('guest')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /login/i })).toBeInTheDocument()
    expect(screen.getAllByText('Master').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Newbie').length).toBeGreaterThan(0)
    expect(screen.getByText('tourist')).toBeInTheDocument()
    expect(screen.getByText('3900+')).toBeInTheDocument()
  })

  it('renders the CLI teaser section title', () => {
    renderHome()
    expect(screen.getByText('CodeforcesGO CLI')).toBeInTheDocument()
  })

  it('renders the CLI teaser badge', () => {
    renderHome()
    // there may be multiple "Coming Soon" occurrences — just assert at least one exists
    expect(screen.getAllByText(/Coming Soon/i).length).toBeGreaterThan(0)
  })

  it('renders the Squads teaser', () => {
    renderHome()
    expect(screen.getByText(/Squads/i)).toBeInTheDocument()
  })

  it('renders footer with LinkedIn and GitHub links', () => {
    renderHome()
    const linkedin = screen.getByRole('link', { name: /linkedin/i })
    const github = screen.getByRole('link', { name: /github/i })
    expect(linkedin).toHaveAttribute('href', 'https://www.linkedin.com/in/abdelsalam-mostafa/')
    expect(github).toHaveAttribute('href', 'https://github.com/SORVER')
  })
})

describe('Mode toggle', () => {
  it('Quick Match is selected by default', () => {
    renderHome()
    const quickBtn = screen.getByText(/Quick Match/i).closest('button')
    expect(quickBtn).toHaveClass('active')
  })

  it('switches to Duel mode on click', () => {
    renderHome()
    const duelBtn = screen.getByText(/Duel/i).closest('button')
    fireEvent.click(duelBtn)
    expect(duelBtn).toHaveClass('active')
  })

  it('shows correct description for Quick Match', () => {
    renderHome()
    expect(screen.getByText(/random opponent/i)).toBeInTheDocument()
  })

  it('shows correct description for Duel after switching', () => {
    renderHome()
    fireEvent.click(screen.getByText(/Duel/i).closest('button'))
    expect(screen.getByText(/private room/i)).toBeInTheDocument()
  })
})

describe('Filters', () => {
  it('filters are hidden by default', () => {
    renderHome()
    // inputs only appear after opening filters
    expect(screen.queryByPlaceholderText('800')).not.toBeInTheDocument()
  })

  it('filters shown after clicking the toggle', () => {
    renderHome()
    fireEvent.click(getFiltersToggle())
    expect(screen.getByPlaceholderText('800')).toBeInTheDocument()   // Min Rating
    expect(screen.getByPlaceholderText('3500')).toBeInTheDocument()  // Max Rating
    expect(screen.getByRole('combobox')).toBeInTheDocument()          // Topic select
  })

  it('active dot appears when a filter is set', () => {
    renderHome()
    fireEvent.click(getFiltersToggle())
    fireEvent.change(screen.getByPlaceholderText('800'), { target: { value: '1200' } })
    expect(document.querySelector('.filters-active-dot')).toBeInTheDocument()
  })

  it('applies rating bands to the numeric filter range', () => {
    renderHome()
    const expertBand = screen.getByRole('button', { name: /^Expert$/i })
    fireEvent.click(expertBand)
    expect(expertBand).toHaveClass('active')

    fireEvent.click(getFiltersToggle())
    expect(screen.getByPlaceholderText('800')).toHaveValue(1600)
    expect(screen.getByPlaceholderText('3500')).toHaveValue(1899)
  })
})

describe('Quick Match flow', () => {
  it('sends guests to login when pressing GO', async () => {
    localStorage.clear()
    const matchmaking = vi.spyOn(api, 'joinMatchmaking')
    renderHomeWithRoutes()
    fireEvent.click(getGoButton())
    await waitFor(() => {
      expect(screen.getByText('Login Page')).toBeInTheDocument()
    })
    expect(matchmaking).not.toHaveBeenCalled()
  })

  it('calls joinMatchmaking on GO and shows waiting screen on "waiting" status', async () => {
    vi.spyOn(api, 'joinMatchmaking').mockResolvedValue({ status: 'waiting' })
    renderHome()
    fireEvent.click(getGoButton())
    await waitFor(() => {
      expect(screen.getByText(/Searching for an opponent/i)).toBeInTheDocument()
    })
  })

  it('shows error if joinMatchmaking rejects', async () => {
    vi.spyOn(api, 'joinMatchmaking').mockRejectedValue(new Error('server down'))
    renderHome()
    fireEvent.click(getGoButton())
    await waitFor(() => {
      expect(screen.getByText(/server down/i)).toBeInTheDocument()
    })
  })
})

describe('Duel mode flow', () => {
  it('calls createRoom on GO in Duel mode', async () => {
    vi.spyOn(api, 'createRoom').mockResolvedValue({ roomId: 'xyz' })
    renderHome()
    fireEvent.click(screen.getByText(/Duel/i).closest('button'))
    fireEvent.click(getGoButton())
    await waitFor(() => {
      expect(api.createRoom).toHaveBeenCalledOnce()
    })
  })
})

describe('Waiting screen', () => {
  it('cancel button hides the waiting screen', async () => {
    vi.spyOn(api, 'joinMatchmaking').mockResolvedValue({ status: 'waiting' })
    renderHome()
    fireEvent.click(getGoButton())
    await waitFor(() => screen.getByText(/Searching for an opponent/i))
    fireEvent.click(screen.getByText(/Cancel/i))
    expect(getGoButton()).toBeInTheDocument()
  })
})
