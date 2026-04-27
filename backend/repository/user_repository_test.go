package repository

import (
	"testing"

	appdb "codeforcesgo/backend/db"
	"codeforcesgo/backend/models"
)

func openTestDB(t *testing.T) *sqliteUserRepository {
	t.Helper()
	db, err := appdb.Connect(":memory:")
	if err != nil {
		t.Fatalf("failed to open in-memory db: %v", err)
	}
	t.Cleanup(func() { db.Close() })
	return &sqliteUserRepository{db: db}
}

func TestUserRepository_Create(t *testing.T) {
	r := openTestDB(t)

	t.Run("creates a new user", func(t *testing.T) {
		u := &models.User{
			ID:                    "id1",
			Username:              "alice",
			Email:                 "alice@example.com",
			Password:              "hash",
			EmailVerificationCode: "123456",
		}
		if err := r.Create(u); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
	})

	t.Run("duplicate username returns error", func(t *testing.T) {
		u := &models.User{ID: "id2", Username: "alice", Email: "alice2@example.com", Password: "hash"}
		if err := r.Create(u); err == nil {
			t.Error("expected error for duplicate username")
		}
	})

	t.Run("duplicate email returns error", func(t *testing.T) {
		u := &models.User{ID: "id3", Username: "alice3", Email: "alice@example.com", Password: "hash"}
		if err := r.Create(u); err == nil {
			t.Error("expected error for duplicate email")
		}
	})
}

func TestUserRepository_GetByUsername(t *testing.T) {
	r := openTestDB(t)
	r.Create(&models.User{ID: "id1", Username: "alice", Email: "alice@example.com", Password: "hash"})

	t.Run("existing user", func(t *testing.T) {
		u, err := r.GetByUsername("alice")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if u == nil || u.Username != "alice" {
			t.Errorf("expected alice, got %v", u)
		}
		if u.Email != "alice@example.com" {
			t.Errorf("expected alice@example.com, got %q", u.Email)
		}
	})

	t.Run("nonexistent user returns nil", func(t *testing.T) {
		u, err := r.GetByUsername("nobody")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if u != nil {
			t.Errorf("expected nil, got %v", u)
		}
	})
}

func TestUserRepository_GetByEmail(t *testing.T) {
	r := openTestDB(t)
	r.Create(&models.User{ID: "id1", Username: "alice", Email: "alice@example.com", Password: "hash"})

	t.Run("existing email", func(t *testing.T) {
		u, err := r.GetByEmail("alice@example.com")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if u == nil || u.Username != "alice" {
			t.Errorf("expected alice, got %v", u)
		}
	})

	t.Run("missing email returns nil", func(t *testing.T) {
		u, err := r.GetByEmail("missing@example.com")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if u != nil {
			t.Errorf("expected nil, got %v", u)
		}
	})
}

func TestUserRepository_GetByID(t *testing.T) {
	r := openTestDB(t)
	r.Create(&models.User{ID: "id42", Username: "bob", Email: "bob@example.com", Password: "hash"})

	t.Run("existing ID", func(t *testing.T) {
		u, err := r.GetByID("id42")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if u == nil || u.Username != "bob" {
			t.Errorf("expected bob, got %v", u)
		}
	})

	t.Run("missing ID returns nil", func(t *testing.T) {
		u, err := r.GetByID("nope")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if u != nil {
			t.Errorf("expected nil, got %v", u)
		}
	})
}

func TestUserRepository_UpdateEmailVerification(t *testing.T) {
	r := openTestDB(t)
	r.Create(&models.User{ID: "id1", Username: "carol", Email: "carol@example.com", Password: "hash", EmailVerificationCode: "111111"})

	if err := r.UpdateEmailVerification("carol", true, ""); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	u, _ := r.GetByUsername("carol")
	if !u.EmailVerified {
		t.Error("expected EmailVerified=true")
	}
	if u.EmailVerificationCode != "" {
		t.Errorf("expected code cleared, got %q", u.EmailVerificationCode)
	}
}

func TestUserRepository_UpdateCFHandle(t *testing.T) {
	r := openTestDB(t)
	r.Create(&models.User{ID: "id1", Username: "carol", Email: "carol@example.com", Password: "hash"})

	if err := r.UpdateCFHandle("carol", "carol_cf", true); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	u, _ := r.GetByUsername("carol")
	if u.CFHandle != "carol_cf" {
		t.Errorf("expected carol_cf, got %s", u.CFHandle)
	}
	if !u.CFHandleVerified {
		t.Error("expected CFHandleVerified=true")
	}
}

func TestUserRepository_UpdateProfile(t *testing.T) {
	r := openTestDB(t)
	r.Create(&models.User{ID: "id1", Username: "dave", Email: "dave@example.com", Password: "hash"})

	err := r.UpdateProfile("dave", "my bio", "https://pic.example/img.png", false)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	u, _ := r.GetByUsername("dave")
	if u.Bio != "my bio" {
		t.Errorf("expected bio 'my bio', got %q", u.Bio)
	}
	if u.AvatarURL != "https://pic.example/img.png" {
		t.Errorf("unexpected avatarURL: %s", u.AvatarURL)
	}
	if u.BattlesPublic {
		t.Error("expected BattlesPublic=false")
	}
}
