package service

import (
	"sort"
	"sync"
	"time"

	"codeforcesgo/backend/repository"
)

type OnlineUser struct {
	Username  string `json:"username"`
	CFHandle  string `json:"cfHandle"`
	Verified  bool   `json:"verified"`
	LastSeen  int64  `json:"lastSeen"` // unix ms
}

type PresenceService struct {
	mu       sync.RWMutex
	seen     map[string]time.Time // username → last ping time
	users    repository.UserRepository
}

func NewPresenceService(users repository.UserRepository) *PresenceService {
	svc := &PresenceService{
		seen:  make(map[string]time.Time),
		users: users,
	}
	go svc.cleanup()
	return svc
}

// Ping marks a user as online right now.
func (s *PresenceService) Ping(username string) {
	s.mu.Lock()
	s.seen[username] = time.Now()
	s.mu.Unlock()
}

// Online returns all users pinged within the last 65 seconds.
func (s *PresenceService) Online() []OnlineUser {
	cutoff := time.Now().Add(-65 * time.Second)

	s.mu.RLock()
	active := make([]string, 0, len(s.seen))
	for u, t := range s.seen {
		if t.After(cutoff) {
			active = append(active, u)
		}
	}
	s.mu.RUnlock()

	sort.Strings(active)

	result := make([]OnlineUser, 0, len(active))
	for _, username := range active {
		ou := OnlineUser{Username: username}
		if u, err := s.users.GetByUsername(username); err == nil && u != nil {
			ou.CFHandle = u.CFHandle
			ou.Verified = u.CFHandleVerified
		}
		result = append(result, ou)
	}
	return result
}

// cleanup removes stale entries every minute so the map doesn't grow forever.
func (s *PresenceService) cleanup() {
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()
	for range ticker.C {
		cutoff := time.Now().Add(-5 * time.Minute)
		s.mu.Lock()
		for u, t := range s.seen {
			if t.Before(cutoff) {
				delete(s.seen, u)
			}
		}
		s.mu.Unlock()
	}
}
