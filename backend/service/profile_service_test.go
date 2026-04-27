package service

import (
	"errors"
	"strings"
	"testing"

	"codeforcesgo/backend/models"
)

func TestProfileService_GetProfile(t *testing.T) {
	users := newMockUserRepo()
	rooms := newMockRoomRepo()
	svc := NewProfileService(users, rooms)

	users.users["alice"] = &models.User{
		ID: "u1", Username: "alice", Bio: "hello", BattlesPublic: true,
	}
	rooms.seedBattle("r1", "alice", "bob", "alice",
		&models.CFProblem{ContestID: 1, Index: "A", Name: "Problem A"})

	t.Run("existing user — owner sees full profile", func(t *testing.T) {
		p, err := svc.GetProfile("alice", "alice")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if p.Username != "alice" {
			t.Errorf("expected alice, got %s", p.Username)
		}
		if !p.IsOwn {
			t.Error("expected IsOwn=true when viewer==subject")
		}
		if len(p.Battles) != 1 {
			t.Errorf("expected 1 battle, got %d", len(p.Battles))
		}
		if !p.Battles[0].Won {
			t.Error("alice won the battle; Won should be true")
		}
		if p.Battles[0].Opponent != "bob" {
			t.Errorf("expected opponent=bob, got %s", p.Battles[0].Opponent)
		}
	})

	t.Run("nonexistent user returns ErrNotFound", func(t *testing.T) {
		_, err := svc.GetProfile("nobody", "alice")
		if !errors.Is(err, ErrNotFound) {
			t.Fatalf("expected ErrNotFound, got %v", err)
		}
	})

	t.Run("battles hidden from others when BattlesPublic=false", func(t *testing.T) {
		users.users["alice"].BattlesPublic = false
		defer func() { users.users["alice"].BattlesPublic = true }()

		p, err := svc.GetProfile("alice", "bob")
		if err != nil {
			t.Fatal(err)
		}
		if len(p.Battles) != 0 {
			t.Errorf("expected battles hidden, got %d", len(p.Battles))
		}
	})

	t.Run("owner can always see own battles even when BattlesPublic=false", func(t *testing.T) {
		users.users["alice"].BattlesPublic = false
		defer func() { users.users["alice"].BattlesPublic = true }()

		p, err := svc.GetProfile("alice", "alice")
		if err != nil {
			t.Fatal(err)
		}
		if len(p.Battles) == 0 {
			t.Error("owner should always see own battles")
		}
	})

	t.Run("IsOwn false when viewer differs", func(t *testing.T) {
		p, err := svc.GetProfile("alice", "bob")
		if err != nil {
			t.Fatal(err)
		}
		if p.IsOwn {
			t.Error("expected IsOwn=false for a different viewer")
		}
	})
}

func TestProfileService_UpdateProfile(t *testing.T) {
	users := newMockUserRepo()
	users.users["alice"] = &models.User{ID: "u1", Username: "alice"}
	svc := NewProfileService(users, newMockRoomRepo())

	t.Run("success", func(t *testing.T) {
		err := svc.UpdateProfile("alice", "my bio", "https://example.com/pic.jpg", true)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if users.users["alice"].Bio != "my bio" {
			t.Error("bio was not persisted")
		}
		if !users.users["alice"].BattlesPublic {
			t.Error("battlesPublic was not persisted")
		}
	})

	t.Run("bio over 300 chars returns ErrBadRequest", func(t *testing.T) {
		long := strings.Repeat("a", 301)
		err := svc.UpdateProfile("alice", long, "", true)
		if !errors.Is(err, ErrBadRequest) {
			t.Fatalf("expected ErrBadRequest, got %v", err)
		}
	})

	t.Run("avatar URL over 2000 chars returns ErrBadRequest", func(t *testing.T) {
		long := strings.Repeat("x", 2001)
		err := svc.UpdateProfile("alice", "", long, true)
		if !errors.Is(err, ErrBadRequest) {
			t.Fatalf("expected ErrBadRequest, got %v", err)
		}
	})

	t.Run("exactly 300-char bio is accepted", func(t *testing.T) {
		bio300 := strings.Repeat("b", 300)
		if err := svc.UpdateProfile("alice", bio300, "", false); err != nil {
			t.Fatalf("unexpected error for 300-char bio: %v", err)
		}
	})
}
