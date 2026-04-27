package controller

import (
	"encoding/json"
	"net/http"

	"codeforcesgo/backend/middleware"
	"codeforcesgo/backend/service"
)

type ProfileController struct {
	svc *service.ProfileService
}

func NewProfileController(svc *service.ProfileService) *ProfileController {
	return &ProfileController{svc: svc}
}

// GET /profile/{username}
func (c *ProfileController) GetProfile(w http.ResponseWriter, r *http.Request) {
	username := r.PathValue("username")
	viewer := middleware.CurrentUser(r)

	profile, err := c.svc.GetProfile(username, viewer)
	if err != nil {
		httpError(w, err)
		return
	}
	jsonOK(w, profile)
}

// PUT /profile
func (c *ProfileController) UpdateProfile(w http.ResponseWriter, r *http.Request) {
	username := middleware.CurrentUser(r)

	var body struct {
		Bio           string `json:"bio"`
		AvatarURL     string `json:"avatarURL"`
		BattlesPublic bool   `json:"battlesPublic"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		jsonError(w, "invalid request body", http.StatusBadRequest)
		return
	}

	if err := c.svc.UpdateProfile(username, body.Bio, body.AvatarURL, body.BattlesPublic); err != nil {
		httpError(w, err)
		return
	}
	jsonOK(w, map[string]bool{"ok": true})
}
