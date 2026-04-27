package controller

import (
	"encoding/json"
	"net/http"

	"codeforcesgo/backend/middleware"
	"codeforcesgo/backend/service"
)

type FriendController struct {
	friends *service.FriendService
}

func NewFriendController(friends *service.FriendService) *FriendController {
	return &FriendController{friends: friends}
}

// POST /friends/request  {"username":"..."}
func (c *FriendController) SendRequest(w http.ResponseWriter, r *http.Request) {
	me := middleware.CurrentUser(r)
	var body struct{ Username string `json:"username"` }
	json.NewDecoder(r.Body).Decode(&body)
	if err := c.friends.SendRequest(me, body.Username); err != nil {
		httpError(w, err)
		return
	}
	jsonOK(w, map[string]string{"message": "friend request sent"})
}

// POST /friends/accept  {"username":"..."}
func (c *FriendController) AcceptRequest(w http.ResponseWriter, r *http.Request) {
	me := middleware.CurrentUser(r)
	var body struct{ Username string `json:"username"` }
	json.NewDecoder(r.Body).Decode(&body)
	if err := c.friends.AcceptRequest(me, body.Username); err != nil {
		httpError(w, err)
		return
	}
	jsonOK(w, map[string]string{"message": "friend request accepted"})
}

// POST /friends/reject  {"username":"..."}
func (c *FriendController) RejectRequest(w http.ResponseWriter, r *http.Request) {
	me := middleware.CurrentUser(r)
	var body struct{ Username string `json:"username"` }
	json.NewDecoder(r.Body).Decode(&body)
	if err := c.friends.RejectRequest(me, body.Username); err != nil {
		httpError(w, err)
		return
	}
	jsonOK(w, map[string]string{"message": "ok"})
}

// GET /friends
func (c *FriendController) GetFriends(w http.ResponseWriter, r *http.Request) {
	me := middleware.CurrentUser(r)
	friends, err := c.friends.GetFriends(me)
	if err != nil {
		httpError(w, err)
		return
	}
	jsonOK(w, map[string]any{"friends": friends})
}

// GET /friends/pending
func (c *FriendController) GetPending(w http.ResponseWriter, r *http.Request) {
	me := middleware.CurrentUser(r)
	pending, err := c.friends.GetPending(me)
	if err != nil {
		httpError(w, err)
		return
	}
	jsonOK(w, map[string]any{"pending": pending})
}
