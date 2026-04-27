package controller

import (
	"net/http"

	"codeforcesgo/backend/middleware"
	"codeforcesgo/backend/service"
)

type PresenceController struct {
	presence *service.PresenceService
}

func NewPresenceController(presence *service.PresenceService) *PresenceController {
	return &PresenceController{presence: presence}
}

// POST /ping  — heartbeat; keeps the user "online"
func (c *PresenceController) Ping(w http.ResponseWriter, r *http.Request) {
	username := middleware.CurrentUser(r)
	c.presence.Ping(username)
	jsonOK(w, map[string]string{"status": "ok"})
}

// GET /online  — list of currently online users
func (c *PresenceController) Online(w http.ResponseWriter, r *http.Request) {
	users := c.presence.Online()
	jsonOK(w, map[string]any{"users": users})
}
