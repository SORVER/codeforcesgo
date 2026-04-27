package middleware

import (
	"context"
	"net/http"
	"strings"

	"github.com/golang-jwt/jwt/v5"
)

type contextKey string

const userKey contextKey = "username"

// NewAuthMiddleware returns a middleware function that verifies JWTs.
// It's a function that returns a function — this lets us inject the secret.
//
// Usage in main.go:
//   auth := middleware.NewAuthMiddleware(jwtSecret)
//   mux.HandleFunc("POST /rooms", auth(roomCtrl.CreateRoom))
func NewAuthMiddleware(jwtSecret []byte) func(http.HandlerFunc) http.HandlerFunc {
	return func(next http.HandlerFunc) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			authHeader := r.Header.Get("Authorization")
			if authHeader == "" {
				writeError(w, "missing Authorization header", http.StatusUnauthorized)
				return
			}

			parts := strings.SplitN(authHeader, " ", 2)
			if len(parts) != 2 || parts[0] != "Bearer" {
				writeError(w, "invalid Authorization format", http.StatusUnauthorized)
				return
			}

			claims := &jwt.RegisteredClaims{}
			token, err := jwt.ParseWithClaims(parts[1], claims, func(t *jwt.Token) (interface{}, error) {
				return jwtSecret, nil
			})
			if err != nil || !token.Valid {
				writeError(w, "invalid or expired token", http.StatusUnauthorized)
				return
			}

			// Attach the username to the request context so handlers can read it
			ctx := context.WithValue(r.Context(), userKey, claims.Subject)
			next(w, r.WithContext(ctx))
		}
	}
}

// CurrentUser reads the username that AuthMiddleware stored in the context.
func CurrentUser(r *http.Request) string {
	username, _ := r.Context().Value(userKey).(string)
	return username
}

func writeError(w http.ResponseWriter, msg string, code int) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	w.Write([]byte(`{"error":"` + msg + `"}`))
}
