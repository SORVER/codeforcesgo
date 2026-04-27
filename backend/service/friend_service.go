package service

import (
	"database/sql"
	"fmt"
	"time"

	"codeforcesgo/backend/repository"

	"github.com/google/uuid"
)

type FriendInfo struct {
	Username string `json:"username"`
	CFHandle string `json:"cfHandle"`
	Verified bool   `json:"verified"`
	Online   bool   `json:"online"`
	InBattle bool   `json:"inBattle"`
}

type PendingRequest struct {
	Username  string `json:"username"`
	CFHandle  string `json:"cfHandle"`
	Verified  bool   `json:"verified"`
	Direction string `json:"direction"` // "incoming" | "outgoing"
}

type FriendService struct {
	db       *sql.DB
	users    repository.UserRepository
	rooms    repository.RoomRepository
	presence *PresenceService
}

func NewFriendService(db *sql.DB, users repository.UserRepository, rooms repository.RoomRepository, presence *PresenceService) *FriendService {
	return &FriendService{db: db, users: users, rooms: rooms, presence: presence}
}

// SendRequest sends a friend request from `from` to `to`.
func (s *FriendService) SendRequest(from, to string) error {
	if from == to {
		return fmt.Errorf("%w: cannot add yourself", ErrBadRequest)
	}
	target, err := s.users.GetByUsername(to)
	if err != nil {
		return err
	}
	if target == nil {
		return fmt.Errorf("%w: user '%s' not found", ErrNotFound, to)
	}

	// Check if already friends or request already exists
	var status string
	err = s.db.QueryRow(
		`SELECT status FROM friendships WHERE (from_user=? AND to_user=?) OR (from_user=? AND to_user=?)`,
		from, to, to, from,
	).Scan(&status)
	if err == nil {
		if status == "accepted" {
			return fmt.Errorf("%w: already friends", ErrConflict)
		}
		return fmt.Errorf("%w: friend request already pending", ErrConflict)
	}

	_, err = s.db.Exec(
		`INSERT INTO friendships (id, from_user, to_user, status, created_at) VALUES (?,?,?,?,?)`,
		uuid.New().String(), from, to, "pending", time.Now().Format(time.RFC3339),
	)
	return err
}

// AcceptRequest accepts a pending request that `sender` sent to `me`.
func (s *FriendService) AcceptRequest(me, sender string) error {
	res, err := s.db.Exec(
		`UPDATE friendships SET status='accepted' WHERE from_user=? AND to_user=? AND status='pending'`,
		sender, me,
	)
	if err != nil {
		return err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return fmt.Errorf("%w: no pending request from '%s'", ErrNotFound, sender)
	}
	return nil
}

// RejectRequest rejects or removes a friendship/request in either direction.
func (s *FriendService) RejectRequest(me, other string) error {
	_, err := s.db.Exec(
		`DELETE FROM friendships WHERE (from_user=? AND to_user=?) OR (from_user=? AND to_user=?)`,
		me, other, other, me,
	)
	return err
}

// GetFriends returns accepted friends with online status.
func (s *FriendService) GetFriends(username string) ([]FriendInfo, error) {
	rows, err := s.db.Query(
		`SELECT CASE WHEN from_user=? THEN to_user ELSE from_user END AS friend
		 FROM friendships WHERE (from_user=? OR to_user=?) AND status='accepted'`,
		username, username, username,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	online   := s.onlineSet()
	inBattle := s.inBattleSet()
	var friends []FriendInfo
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			continue
		}
		fi := FriendInfo{Username: name, Online: online[name], InBattle: inBattle[name]}
		if u, err := s.users.GetByUsername(name); err == nil && u != nil {
			fi.CFHandle = u.CFHandle
			fi.Verified = u.CFHandleVerified
		}
		friends = append(friends, fi)
	}
	return friends, rows.Err()
}

// GetPending returns all pending requests involving this user.
func (s *FriendService) GetPending(username string) ([]PendingRequest, error) {
	rows, err := s.db.Query(
		`SELECT from_user, to_user FROM friendships WHERE (from_user=? OR to_user=?) AND status='pending'`,
		username, username,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var result []PendingRequest
	for rows.Next() {
		var from, to string
		if err := rows.Scan(&from, &to); err != nil {
			continue
		}
		var other, dir string
		if from == username {
			other, dir = to, "outgoing"
		} else {
			other, dir = from, "incoming"
		}
		pr := PendingRequest{Username: other, Direction: dir}
		if u, err := s.users.GetByUsername(other); err == nil && u != nil {
			pr.CFHandle = u.CFHandle
			pr.Verified = u.CFHandleVerified
		}
		result = append(result, pr)
	}
	return result, rows.Err()
}

func (s *FriendService) onlineSet() map[string]bool {
	set := map[string]bool{}
	for _, u := range s.presence.Online() {
		set[u.Username] = true
	}
	return set
}

func (s *FriendService) inBattleSet() map[string]bool {
	set := map[string]bool{}
	active, err := s.rooms.GetActiveRooms()
	if err != nil {
		return set
	}
	for _, r := range active {
		if r.OwnerUsername != "" { set[r.OwnerUsername] = true }
		if r.GuestUsername != "" { set[r.GuestUsername] = true }
	}
	return set
}
