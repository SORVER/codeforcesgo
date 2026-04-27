package middleware

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

var testSecret = []byte("test-secret-key")

func makeToken(t *testing.T, subject string, expiry time.Time) string {
	t.Helper()
	claims := jwt.RegisteredClaims{
		Subject:   subject,
		ExpiresAt: jwt.NewNumericDate(expiry),
	}
	tok, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString(testSecret)
	if err != nil {
		t.Fatalf("failed to sign test token: %v", err)
	}
	return tok
}

func authMiddleware() func(http.HandlerFunc) http.HandlerFunc {
	return NewAuthMiddleware(testSecret)
}

// captureHandler records the username extracted from context.
func captureHandler(got *string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		*got = CurrentUser(r)
		w.WriteHeader(http.StatusOK)
	}
}

func TestAuthMiddleware_MissingHeader(t *testing.T) {
	var got string
	handler := authMiddleware()(captureHandler(&got))

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	w := httptest.NewRecorder()
	handler(w, req)

	if w.Code != http.StatusUnauthorized {
		t.Errorf("expected 401, got %d", w.Code)
	}
}

func TestAuthMiddleware_InvalidFormat(t *testing.T) {
	var got string
	handler := authMiddleware()(captureHandler(&got))

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Authorization", "Token abc123") // not "Bearer"
	w := httptest.NewRecorder()
	handler(w, req)

	if w.Code != http.StatusUnauthorized {
		t.Errorf("expected 401, got %d", w.Code)
	}
}

func TestAuthMiddleware_ExpiredToken(t *testing.T) {
	var got string
	handler := authMiddleware()(captureHandler(&got))

	expired := makeToken(t, "alice", time.Now().Add(-1*time.Hour))
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Authorization", "Bearer "+expired)
	w := httptest.NewRecorder()
	handler(w, req)

	if w.Code != http.StatusUnauthorized {
		t.Errorf("expected 401, got %d", w.Code)
	}
}

func TestAuthMiddleware_ValidToken(t *testing.T) {
	var got string
	handler := authMiddleware()(captureHandler(&got))

	token := makeToken(t, "alice", time.Now().Add(time.Hour))
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	handler(w, req)

	if w.Code != http.StatusOK {
		t.Errorf("expected 200, got %d", w.Code)
	}
	if got != "alice" {
		t.Errorf("expected username=alice in context, got %q", got)
	}
}

func TestAuthMiddleware_WrongSecret(t *testing.T) {
	var got string
	handler := authMiddleware()(captureHandler(&got))

	// Sign with a different secret
	claims := jwt.RegisteredClaims{
		Subject:   "eve",
		ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
	}
	badToken, _ := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte("wrong-secret"))

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Authorization", "Bearer "+badToken)
	w := httptest.NewRecorder()
	handler(w, req)

	if w.Code != http.StatusUnauthorized {
		t.Errorf("expected 401, got %d", w.Code)
	}
}

func TestCurrentUser_EmptyContext(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	username := CurrentUser(req)
	if username != "" {
		t.Errorf("expected empty string, got %q", username)
	}
}

func TestCurrentUser_FromContext(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	ctx := context.WithValue(req.Context(), userKey, "testuser")
	req = req.WithContext(ctx)
	if u := CurrentUser(req); u != "testuser" {
		t.Errorf("expected testuser, got %q", u)
	}
}
