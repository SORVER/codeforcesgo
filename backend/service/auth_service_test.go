package service

import (
	"errors"
	"testing"
)

func TestAuthService_Register(t *testing.T) {
	svc := NewAuthService(newMockUserRepo(), []byte("testsecret"))

	t.Run("success", func(t *testing.T) {
		user, err := svc.Register("alice", "alice@example.com", "password123")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if user.Email != "alice@example.com" {
			t.Fatalf("expected normalized email, got %q", user.Email)
		}
		if user.EmailVerified {
			t.Fatal("expected new users to start unverified")
		}
		if user.EmailVerificationCode == "" {
			t.Fatal("expected email verification code")
		}
	})

	t.Run("duplicate username returns ErrConflict", func(t *testing.T) {
		_, err := svc.Register("alice", "alice2@example.com", "otherpassword")
		if !errors.Is(err, ErrConflict) {
			t.Fatalf("expected ErrConflict, got %v", err)
		}
	})

	t.Run("duplicate email returns ErrConflict", func(t *testing.T) {
		_, err := svc.Register("alice2", "alice@example.com", "password123")
		if !errors.Is(err, ErrConflict) {
			t.Fatalf("expected ErrConflict, got %v", err)
		}
	})

	t.Run("invalid email returns ErrBadRequest", func(t *testing.T) {
		_, err := svc.Register("charlie", "not-an-email", "password123")
		if !errors.Is(err, ErrBadRequest) {
			t.Fatalf("expected ErrBadRequest, got %v", err)
		}
	})

	t.Run("different users can register independently", func(t *testing.T) {
		if _, err := svc.Register("bob", "bob@example.com", "bobspass"); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
	})
}

func TestAuthService_Login(t *testing.T) {
	repo := newMockUserRepo()
	svc := NewAuthService(repo, []byte("testsecret"))
	if _, err := svc.Register("bob", "bob@example.com", "mypassword"); err != nil {
		t.Fatal(err)
	}

	t.Run("valid credentials returns a non-empty JWT", func(t *testing.T) {
		token, user, err := svc.Login("bob", "mypassword")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if token == "" {
			t.Error("expected a non-empty token")
		}
		if user == nil || user.Username != "bob" {
			t.Errorf("expected user bob, got %v", user)
		}
		if user.Email != "bob@example.com" {
			t.Errorf("expected email bob@example.com, got %q", user.Email)
		}
	})

	t.Run("wrong password returns ErrForbidden", func(t *testing.T) {
		_, _, err := svc.Login("bob", "wrongpassword")
		if !errors.Is(err, ErrForbidden) {
			t.Fatalf("expected ErrForbidden, got %v", err)
		}
	})

	t.Run("nonexistent user returns ErrForbidden", func(t *testing.T) {
		_, _, err := svc.Login("nobody", "password")
		if !errors.Is(err, ErrForbidden) {
			t.Fatalf("expected ErrForbidden, got %v", err)
		}
	})
}

func TestAuthService_EmailVerification(t *testing.T) {
	repo := newMockUserRepo()
	svc := NewAuthService(repo, []byte("testsecret"))
	user, err := svc.Register("alice", "alice@example.com", "password123")
	if err != nil {
		t.Fatal(err)
	}

	t.Run("wrong code returns ErrForbidden", func(t *testing.T) {
		err := svc.VerifyEmail("alice", "000000")
		if !errors.Is(err, ErrForbidden) {
			t.Fatalf("expected ErrForbidden, got %v", err)
		}
	})

	t.Run("valid code marks email verified", func(t *testing.T) {
		if err := svc.VerifyEmail("alice", user.EmailVerificationCode); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		stored, _ := repo.GetByUsername("alice")
		if !stored.EmailVerified {
			t.Fatal("expected email verified")
		}
		if stored.EmailVerificationCode != "" {
			t.Fatalf("expected code to be cleared, got %q", stored.EmailVerificationCode)
		}
	})
}

func TestAuthService_GetCFChallenge(t *testing.T) {
	svc := NewAuthService(newMockUserRepo(), []byte("s"))
	ch := svc.GetCFChallenge()

	if ch["contestId"] != 4 {
		t.Errorf("expected contestId=4, got %v", ch["contestId"])
	}
	if ch["index"] != "A" {
		t.Errorf("expected index=A, got %v", ch["index"])
	}
	if ch["instructions"] == "" {
		t.Error("expected non-empty instructions")
	}
}
