package service

import (
	"fmt"
	"log/slog"
	"sync"
	"time"

	"codeforcesgo/backend/codeforces"
	"codeforcesgo/backend/models"
	"codeforcesgo/backend/repository"

	"github.com/google/uuid"
)

type RoomService struct {
	rooms repository.RoomRepository
	users repository.UserRepository
	queue []*models.User
	mu    sync.Mutex
}

func NewRoomService(rooms repository.RoomRepository, users repository.UserRepository) *RoomService {
	svc := &RoomService{rooms: rooms, users: users}
	go svc.winnerDetectionLoop()
	return svc
}

func (s *RoomService) CreateRoom(username string, filters models.ProblemFilters) (*models.Room, error) {
	user, err := s.users.GetByUsername(username)
	if err != nil {
		return nil, err
	}
	if user == nil {
		return nil, fmt.Errorf("%w: user not found", ErrNotFound)
	}

	room := &models.Room{
		ID:            uuid.New().String(),
		OwnerID:       user.ID,
		OwnerUsername: user.Username,
		Filters:       filters,
	}
	if err := s.rooms.Create(room); err != nil {
		return nil, err
	}

	slog.Info("room created", "roomId", room.ID, "owner", username)
	return room, nil
}

func (s *RoomService) GetRoom(id string) (*models.Room, error) {
	room, err := s.rooms.GetByID(id)
	if err != nil {
		return nil, err
	}
	if room == nil {
		return nil, fmt.Errorf("%w: room %s", ErrNotFound, id)
	}
	s.populateUserDetails(room)
	return room, nil
}

func (s *RoomService) JoinRoom(username, roomID string) (*models.Room, error) {
	user, err := s.users.GetByUsername(username)
	if err != nil {
		return nil, err
	}
	if user == nil {
		return nil, fmt.Errorf("%w: user not found", ErrNotFound)
	}

	room, err := s.rooms.GetByID(roomID)
	if err != nil {
		return nil, err
	}
	if room == nil {
		return nil, fmt.Errorf("%w: room not found", ErrNotFound)
	}
	if room.OwnerID == user.ID {
		return nil, fmt.Errorf("%w: you created this room", ErrForbidden)
	}
	if room.GuestID != "" {
		return nil, fmt.Errorf("%w: room is already full", ErrConflict)
	}

	problem, err := codeforces.FetchProblem(room.Filters)
	if err != nil {
		return nil, err
	}

	room.GuestID = user.ID
	room.GuestUsername = user.Username
	room.Problem = problem
	room.StartedAt = time.Now()

	if err := s.rooms.Update(room); err != nil {
		return nil, err
	}

	s.populateUserDetails(room)
	slog.Info("battle started", "roomId", room.ID, "problem", problem.Name, "rating", problem.Rating)
	return room, nil
}

func (s *RoomService) JoinMatchmaking(username string, filters models.ProblemFilters) (*models.Room, string, error) {
	user, err := s.users.GetByUsername(username)
	if err != nil {
		return nil, "", err
	}
	if user == nil {
		return nil, "", fmt.Errorf("%w: user not found", ErrNotFound)
	}

	s.mu.Lock()
	for _, u := range s.queue {
		if u.ID == user.ID {
			s.mu.Unlock()
			return nil, "waiting", nil
		}
	}
	var opponent *models.User
	if len(s.queue) > 0 {
		opponent = s.queue[0]
		s.queue = s.queue[1:]
	} else {
		s.queue = append(s.queue, user)
	}
	s.mu.Unlock()

	if opponent == nil {
		slog.Info("user queued for matchmaking", "username", username)
		return nil, "waiting", nil
	}

	problem, err := codeforces.FetchProblem(filters)
	if err != nil {
		s.mu.Lock()
		s.queue = append([]*models.User{opponent}, s.queue...)
		s.mu.Unlock()
		return nil, "", err
	}

	room := &models.Room{
		ID:            uuid.New().String(),
		OwnerID:       opponent.ID,
		OwnerUsername: opponent.Username,
		GuestID:       user.ID,
		GuestUsername: user.Username,
		Filters:       filters,
		Problem:       problem,
		StartedAt:     time.Now(),
	}
	if err := s.rooms.Create(room); err != nil {
		return nil, "", err
	}

	s.populateUserDetails(room)
	slog.Info("match found", "roomId", room.ID, "player1", opponent.Username, "player2", username)
	return room, "matched", nil
}

// populateUsernames fills in OwnerUsername and GuestUsername by looking up users.
func (s *RoomService) populateUsernames(room *models.Room) {
	if room.OwnerUsername == "" && room.OwnerID != "" {
		if u, err := s.users.GetByID(room.OwnerID); err == nil && u != nil {
			room.OwnerUsername = u.Username
		}
	}
	if room.GuestUsername == "" && room.GuestID != "" {
		if u, err := s.users.GetByID(room.GuestID); err == nil && u != nil {
			room.GuestUsername = u.Username
		}
	}
}

func (s *RoomService) populateUserDetails(room *models.Room) {
	if room.OwnerID != "" {
		if u, err := s.users.GetByID(room.OwnerID); err == nil && u != nil {
			if room.OwnerUsername == "" {
				room.OwnerUsername = u.Username
			}
			if u.CFHandle != "" {
				room.OwnerCFHandle = u.CFHandle
			}
			room.OwnerRating = ratingForUser(u)
		}
	}
	if room.GuestID != "" {
		if u, err := s.users.GetByID(room.GuestID); err == nil && u != nil {
			if room.GuestUsername == "" {
				room.GuestUsername = u.Username
			}
			if u.CFHandle != "" {
				room.GuestCFHandle = u.CFHandle
			}
			room.GuestRating = ratingForUser(u)
		}
	}
}

func ratingForUser(user *models.User) int {
	if user == nil || !user.CFHandleVerified || user.CFHandle == "" {
		return 0
	}
	rating, err := codeforces.GetUserRating(user.CFHandle)
	if err != nil {
		return 0
	}
	return rating
}

// winnerDetectionLoop polls active rooms every 10 seconds to check for an AC submission.
func (s *RoomService) winnerDetectionLoop() {
	ticker := time.NewTicker(10 * time.Second)
	defer ticker.Stop()
	for range ticker.C {
		s.checkActiveRooms()
	}
}

func (s *RoomService) checkActiveRooms() {
	active, err := s.rooms.GetActiveRooms()
	if err != nil {
		return
	}
	for _, room := range active {
		s.checkRoomWinner(room)
	}
}

func (s *RoomService) checkRoomWinner(room *models.Room) {
	if room.Problem == nil || room.StartedAt.IsZero() {
		return
	}
	s.populateUsernames(room)

	checkHandle := func(userID, username string) bool {
		u, err := s.users.GetByID(userID)
		if err != nil || u == nil || u.CFHandle == "" {
			return false
		}
		won, err := codeforces.CheckACOnProblem(u.CFHandle, room.Problem.ContestID, room.Problem.Index, room.StartedAt)
		if err != nil {
			return false
		}
		if won {
			room.Winner = username
			s.rooms.Update(room)
			slog.Info("winner detected", "roomId", room.ID, "winner", username)
			return true
		}
		return false
	}

	if checkHandle(room.OwnerID, room.OwnerUsername) {
		return
	}
	checkHandle(room.GuestID, room.GuestUsername)
}
