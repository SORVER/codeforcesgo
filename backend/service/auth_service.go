package service

import (
	"crypto/rand"
	"fmt"
	"log/slog"
	"math/big"
	"net/mail"
	"strings"
	"time"

	"codeforcesgo/backend/codeforces"
	"codeforcesgo/backend/models"
	"codeforcesgo/backend/repository"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

// verificationProblem is the fixed problem users must submit a CE to for handle verification.
var verificationProblem = struct {
	ContestID int
	Index     string
	Name      string
	URL       string
}{
	ContestID: 4,
	Index:     "A",
	Name:      "Watermelon",
	URL:       "https://codeforces.com/problemset/problem/4/A",
}

type AuthService struct {
	users     repository.UserRepository
	jwtSecret []byte
}

func NewAuthService(users repository.UserRepository, jwtSecret []byte) *AuthService {
	return &AuthService{users: users, jwtSecret: jwtSecret}
}

func (s *AuthService) Register(username, email, password string) (*models.User, error) {
	username = strings.TrimSpace(username)
	email, err := normalizeEmail(email)
	if err != nil {
		return nil, err
	}
	if username == "" || password == "" {
		return nil, fmt.Errorf("%w: username and password required", ErrBadRequest)
	}

	existing, err := s.users.GetByUsername(username)
	if err != nil {
		return nil, err
	}
	if existing != nil {
		return nil, fmt.Errorf("%w: username already taken", ErrConflict)
	}

	existing, err = s.users.GetByEmail(email)
	if err != nil {
		return nil, err
	}
	if existing != nil {
		return nil, fmt.Errorf("%w: email already registered", ErrConflict)
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	code, err := generateEmailVerificationCode()
	if err != nil {
		return nil, err
	}

	user := &models.User{
		ID:                    uuid.New().String(),
		Username:              username,
		Email:                 email,
		Password:              string(hash),
		EmailVerified:         false,
		EmailVerificationCode: code,
	}
	if err := s.users.Create(user); err != nil {
		return nil, err
	}

	slog.Info("user registered", "username", username, "email", email)
	slog.Info("email verification code generated", "username", username, "email", email, "code", code)
	return user, nil
}

func (s *AuthService) Login(username, password string) (string, *models.User, error) {
	user, err := s.users.GetByUsername(strings.TrimSpace(username))
	if err != nil {
		return "", nil, err
	}
	if user == nil {
		return "", nil, fmt.Errorf("%w: invalid credentials", ErrForbidden)
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(password)); err != nil {
		return "", nil, fmt.Errorf("%w: invalid credentials", ErrForbidden)
	}

	claims := jwt.RegisteredClaims{
		Subject:   user.Username,
		ExpiresAt: jwt.NewNumericDate(time.Now().Add(24 * time.Hour)),
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := token.SignedString(s.jwtSecret)
	if err != nil {
		return "", nil, err
	}

	slog.Info("user logged in", "username", username)
	return signed, user, nil
}

func (s *AuthService) VerifyEmail(username, code string) error {
	code = strings.TrimSpace(code)
	if code == "" {
		return fmt.Errorf("%w: verification code is required", ErrBadRequest)
	}

	user, err := s.users.GetByUsername(username)
	if err != nil {
		return err
	}
	if user == nil {
		return ErrNotFound
	}
	if user.EmailVerified {
		return nil
	}
	if user.EmailVerificationCode == "" || user.EmailVerificationCode != code {
		return fmt.Errorf("%w: invalid verification code", ErrForbidden)
	}
	if err := s.users.UpdateEmailVerification(username, true, ""); err != nil {
		return err
	}

	slog.Info("email verified", "username", username, "email", user.Email)
	return nil
}

func (s *AuthService) ResendEmailVerification(username string) (string, error) {
	user, err := s.users.GetByUsername(username)
	if err != nil {
		return "", err
	}
	if user == nil {
		return "", ErrNotFound
	}
	if user.Email == "" {
		return "", fmt.Errorf("%w: no email is attached to this account", ErrBadRequest)
	}
	if user.EmailVerified {
		return "", nil
	}

	code, err := generateEmailVerificationCode()
	if err != nil {
		return "", err
	}
	if err := s.users.UpdateEmailVerification(username, false, code); err != nil {
		return "", err
	}

	slog.Info("email verification code generated", "username", username, "email", user.Email, "code", code)
	return code, nil
}

func normalizeEmail(email string) (string, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" {
		return "", fmt.Errorf("%w: email required", ErrBadRequest)
	}
	parsed, err := mail.ParseAddress(email)
	if err != nil || parsed.Address != email {
		return "", fmt.Errorf("%w: invalid email address", ErrBadRequest)
	}
	return email, nil
}

func generateEmailVerificationCode() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(1000000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%06d", n.Int64()), nil
}

// GetCFChallenge returns the problem and instructions for CF handle verification.
func (s *AuthService) GetCFChallenge() map[string]any {
	return map[string]any{
		"contestId": verificationProblem.ContestID,
		"index":     verificationProblem.Index,
		"name":      verificationProblem.Name,
		"url":       verificationProblem.URL,
		"instructions": fmt.Sprintf(
			"Submit any code that gives a COMPILATION ERROR to problem %s on Codeforces. "+
				"Example: `int main() { this will not compile; }` Then click Verify below.",
			verificationProblem.Name,
		),
	}
}

// VerifyCFHandle checks that the given CF handle recently submitted a CE, then saves it.
func (s *AuthService) VerifyCFHandle(username, cfHandle string) error {
	if cfHandle == "" {
		return fmt.Errorf("%w: cf handle cannot be empty", ErrBadRequest)
	}

	found, err := codeforces.HasRecentCE(cfHandle, 10)
	if err != nil {
		if err == codeforces.ErrHandleNotFound {
			return fmt.Errorf("%w: handle '%s' does not exist on Codeforces", ErrBadRequest, cfHandle)
		}
		return fmt.Errorf("could not reach Codeforces API: %w", err)
	}
	if !found {
		return fmt.Errorf("%w: no recent compile error found for handle '%s'. "+
			"Please submit a CE to problem 4/A within the last 10 minutes and try again.",
			ErrForbidden, cfHandle)
	}

	if err := s.users.UpdateCFHandle(username, cfHandle, true); err != nil {
		return err
	}

	slog.Info("CF handle verified", "username", username, "cfHandle", cfHandle)
	return nil
}
