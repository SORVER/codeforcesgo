package service

import (
	"errors"
	"time"

	"codeforcesgo/backend/models"
)

// ──────────────────────────────────────────────
// in-memory UserRepository mock
// ──────────────────────────────────────────────

type mockUserRepo struct {
	users map[string]*models.User
}

func newMockUserRepo() *mockUserRepo {
	return &mockUserRepo{users: map[string]*models.User{}}
}

func (m *mockUserRepo) Create(u *models.User) error {
	if _, exists := m.users[u.Username]; exists {
		return errors.New("UNIQUE constraint failed: users.username")
	}
	for _, existing := range m.users {
		if u.Email != "" && existing.Email == u.Email {
			return errors.New("UNIQUE constraint failed: users.email")
		}
	}
	cp := *u
	m.users[u.Username] = &cp
	return nil
}

func (m *mockUserRepo) GetByUsername(username string) (*models.User, error) {
	u, ok := m.users[username]
	if !ok {
		return nil, nil
	}
	cp := *u
	return &cp, nil
}

func (m *mockUserRepo) GetByEmail(email string) (*models.User, error) {
	for _, u := range m.users {
		if u.Email == email {
			cp := *u
			return &cp, nil
		}
	}
	return nil, nil
}

func (m *mockUserRepo) GetByID(id string) (*models.User, error) {
	for _, u := range m.users {
		if u.ID == id {
			cp := *u
			return &cp, nil
		}
	}
	return nil, nil
}

func (m *mockUserRepo) UpdateEmailVerification(username string, verified bool, code string) error {
	if u, ok := m.users[username]; ok {
		u.EmailVerified = verified
		u.EmailVerificationCode = code
	}
	return nil
}

func (m *mockUserRepo) UpdateCFHandle(username, cfHandle string, verified bool) error {
	if u, ok := m.users[username]; ok {
		u.CFHandle = cfHandle
		u.CFHandleVerified = verified
	}
	return nil
}

func (m *mockUserRepo) UpdateProfile(username, bio, avatarURL string, battlesPublic bool) error {
	if u, ok := m.users[username]; ok {
		u.Bio = bio
		u.AvatarURL = avatarURL
		u.BattlesPublic = battlesPublic
	}
	return nil
}

// ──────────────────────────────────────────────
// in-memory RoomRepository mock
// ──────────────────────────────────────────────

type mockRoomRepo struct {
	rooms map[string]*models.Room
}

func newMockRoomRepo() *mockRoomRepo {
	return &mockRoomRepo{rooms: map[string]*models.Room{}}
}

func (m *mockRoomRepo) Create(r *models.Room) error {
	cp := *r
	m.rooms[r.ID] = &cp
	return nil
}

func (m *mockRoomRepo) GetByID(id string) (*models.Room, error) {
	r, ok := m.rooms[id]
	if !ok {
		return nil, nil
	}
	cp := *r
	return &cp, nil
}

func (m *mockRoomRepo) Update(r *models.Room) error {
	cp := *r
	m.rooms[r.ID] = &cp
	return nil
}

func (m *mockRoomRepo) GetActiveRooms() ([]*models.Room, error) {
	var active []*models.Room
	for _, r := range m.rooms {
		if !r.StartedAt.IsZero() && r.Winner == "" {
			cp := *r
			active = append(active, &cp)
		}
	}
	return active, nil
}

func (m *mockRoomRepo) GetUserBattles(username string) ([]*models.Room, error) {
	var battles []*models.Room
	for _, r := range m.rooms {
		if r.Winner != "" && (r.OwnerUsername == username || r.GuestUsername == username) {
			cp := *r
			battles = append(battles, &cp)
		}
	}
	return battles, nil
}

// seedBattle adds a completed battle to the mock room repo.
func (m *mockRoomRepo) seedBattle(id, owner, guest, winner string, problem *models.CFProblem) {
	m.rooms[id] = &models.Room{
		ID:            id,
		OwnerUsername: owner,
		GuestUsername: guest,
		Winner:        winner,
		Problem:       problem,
		StartedAt:     time.Now(),
	}
}
