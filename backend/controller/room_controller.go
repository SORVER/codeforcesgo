package controller

import (
	"encoding/json"
	"net/http"
	"strings"

	"codeforcesgo/backend/codeforces"
	"codeforcesgo/backend/middleware"
	"codeforcesgo/backend/models"
	"codeforcesgo/backend/service"
)

type RoomController struct {
	rooms *service.RoomService
}

func NewRoomController(rooms *service.RoomService) *RoomController {
	return &RoomController{rooms: rooms}
}

// POST /rooms
func (c *RoomController) CreateRoom(w http.ResponseWriter, r *http.Request) {
	username := middleware.CurrentUser(r)

	var filters models.ProblemFilters
	json.NewDecoder(r.Body).Decode(&filters)

	room, err := c.rooms.CreateRoom(username, filters)
	if err != nil {
		httpError(w, err)
		return
	}

	jsonOK(w, map[string]string{
		"roomId":     room.ID,
		"inviteLink": "/rooms/" + room.ID + "/join",
	})
}

// GET /rooms/{id}
func (c *RoomController) GetRoom(w http.ResponseWriter, r *http.Request) {
	roomID := extractRoomID(r.URL.Path)
	if roomID == "" {
		jsonError(w, "invalid path", http.StatusBadRequest)
		return
	}

	room, err := c.rooms.GetRoom(roomID)
	if err != nil {
		httpError(w, err)
		return
	}

	jsonOK(w, map[string]any{
		"roomId":        room.ID,
		"ownerID":       room.OwnerID,
		"guestID":       room.GuestID,
		"ownerUsername": room.OwnerUsername,
		"guestUsername": room.GuestUsername,
		"ownerCFHandle": room.OwnerCFHandle,
		"guestCFHandle": room.GuestCFHandle,
		"ownerRating":   room.OwnerRating,
		"guestRating":   room.GuestRating,
		"problem":       room.Problem,
		"startedAt":     room.StartedAt,
		"winner":        room.Winner,
	})
}

// POST /rooms/{id}/join
func (c *RoomController) JoinRoom(w http.ResponseWriter, r *http.Request) {
	username := middleware.CurrentUser(r)
	roomID := extractRoomID(r.URL.Path)
	if roomID == "" {
		jsonError(w, "invalid path", http.StatusBadRequest)
		return
	}

	room, err := c.rooms.JoinRoom(username, roomID)
	if err != nil {
		httpError(w, err)
		return
	}

	jsonOK(w, map[string]any{
		"roomId":        room.ID,
		"ownerID":       room.OwnerID,
		"guestID":       room.GuestID,
		"ownerUsername": room.OwnerUsername,
		"guestUsername": room.GuestUsername,
		"ownerCFHandle": room.OwnerCFHandle,
		"guestCFHandle": room.GuestCFHandle,
		"ownerRating":   room.OwnerRating,
		"guestRating":   room.GuestRating,
		"problem":       room.Problem,
		"problemUrl":    codeforces.ProblemURL(room.Problem),
		"startedAt":     room.StartedAt,
	})
}

// POST /matchmaking
func (c *RoomController) Matchmaking(w http.ResponseWriter, r *http.Request) {
	username := middleware.CurrentUser(r)

	var filters models.ProblemFilters
	json.NewDecoder(r.Body).Decode(&filters)

	room, status, err := c.rooms.JoinMatchmaking(username, filters)
	if err != nil {
		httpError(w, err)
		return
	}

	if status == "waiting" {
		jsonOK(w, map[string]string{"status": "waiting", "message": "waiting for an opponent..."})
		return
	}

	jsonOK(w, map[string]any{
		"status":        "matched",
		"roomId":        room.ID,
		"ownerUsername": room.OwnerUsername,
		"guestUsername": room.GuestUsername,
		"ownerCFHandle": room.OwnerCFHandle,
		"guestCFHandle": room.GuestCFHandle,
		"ownerRating":   room.OwnerRating,
		"guestRating":   room.GuestRating,
		"problem":       room.Problem,
		"problemUrl":    codeforces.ProblemURL(room.Problem),
		"startedAt":     room.StartedAt,
	})
}

func extractRoomID(path string) string {
	parts := strings.Split(strings.TrimSuffix(path, "/"), "/")
	if len(parts) >= 3 {
		return parts[2]
	}
	return ""
}
