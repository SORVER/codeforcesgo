package controller

import (
	"encoding/json"
	"net/http"

	"codeforcesgo/backend/middleware"
	"codeforcesgo/backend/service"
)

type AuthController struct {
	auth *service.AuthService
}

func NewAuthController(auth *service.AuthService) *AuthController {
	return &AuthController{auth: auth}
}

// POST /register
func (c *AuthController) Register(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Username string `json:"username"`
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		jsonError(w, "invalid JSON", http.StatusBadRequest)
		return
	}
	if body.Username == "" || body.Email == "" || body.Password == "" {
		jsonError(w, "username, email and password required", http.StatusBadRequest)
		return
	}

	user, err := c.auth.Register(body.Username, body.Email, body.Password)
	if err != nil {
		httpError(w, err)
		return
	}
	jsonOK(w, map[string]string{
		"message":                  "registered successfully",
		"devEmailVerificationCode": user.EmailVerificationCode,
	})
}

// POST /login
func (c *AuthController) Login(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		jsonError(w, "invalid JSON", http.StatusBadRequest)
		return
	}

	token, user, err := c.auth.Login(body.Username, body.Password)
	if err != nil {
		httpError(w, err)
		return
	}
	jsonOK(w, map[string]any{
		"token":            token,
		"username":         user.Username,
		"email":            user.Email,
		"emailVerified":    user.EmailVerified,
		"cfHandle":         user.CFHandle,
		"cfHandleVerified": user.CFHandleVerified,
	})
}

// POST /email/verify  (requires auth)
func (c *AuthController) EmailVerify(w http.ResponseWriter, r *http.Request) {
	username := middleware.CurrentUser(r)

	var body struct {
		Code string `json:"code"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		jsonError(w, "invalid JSON", http.StatusBadRequest)
		return
	}

	if err := c.auth.VerifyEmail(username, body.Code); err != nil {
		httpError(w, err)
		return
	}
	jsonOK(w, map[string]string{"message": "email verified successfully"})
}

// POST /email/resend  (requires auth)
func (c *AuthController) EmailResend(w http.ResponseWriter, r *http.Request) {
	username := middleware.CurrentUser(r)

	code, err := c.auth.ResendEmailVerification(username)
	if err != nil {
		httpError(w, err)
		return
	}
	resp := map[string]string{"message": "verification code sent"}
	if code != "" {
		resp["devEmailVerificationCode"] = code
	}
	jsonOK(w, resp)
}

// GET /cf/challenge  (requires auth)
func (c *AuthController) CFChallenge(w http.ResponseWriter, r *http.Request) {
	challenge := c.auth.GetCFChallenge()
	jsonOK(w, challenge)
}

// POST /cf/verify  (requires auth)
func (c *AuthController) CFVerify(w http.ResponseWriter, r *http.Request) {
	username := middleware.CurrentUser(r)

	var body struct {
		CFHandle string `json:"cfHandle"`
	}
	json.NewDecoder(r.Body).Decode(&body)

	if err := c.auth.VerifyCFHandle(username, body.CFHandle); err != nil {
		httpError(w, err)
		return
	}
	jsonOK(w, map[string]string{"message": "CF handle verified successfully"})
}
