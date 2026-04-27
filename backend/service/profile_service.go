package service

import (
	"fmt"

	"codeforcesgo/backend/repository"
)

type BattleRecord struct {
	RoomID    string `json:"roomId"`
	Opponent  string `json:"opponent"`
	Won       bool   `json:"won"`
	Problem   string `json:"problem"`
	StartedAt string `json:"startedAt"`
}

type ProfileInfo struct {
	Username      string         `json:"username"`
	CFHandle      string         `json:"cfHandle"`
	CFVerified    bool           `json:"cfVerified"`
	Bio           string         `json:"bio"`
	AvatarURL     string         `json:"avatarURL"`
	BattlesPublic bool           `json:"battlesPublic"`
	Battles       []BattleRecord `json:"battles"`
	IsOwn         bool           `json:"isOwn"`
}

type ProfileService struct {
	users repository.UserRepository
	rooms repository.RoomRepository
}

func NewProfileService(users repository.UserRepository, rooms repository.RoomRepository) *ProfileService {
	return &ProfileService{users: users, rooms: rooms}
}

func (s *ProfileService) GetProfile(username, viewer string) (*ProfileInfo, error) {
	u, err := s.users.GetByUsername(username)
	if err != nil {
		return nil, err
	}
	if u == nil {
		return nil, fmt.Errorf("%w: user '%s' not found", ErrNotFound, username)
	}

	info := &ProfileInfo{
		Username:      u.Username,
		CFHandle:      u.CFHandle,
		CFVerified:    u.CFHandleVerified,
		Bio:           u.Bio,
		AvatarURL:     u.AvatarURL,
		BattlesPublic: u.BattlesPublic,
		IsOwn:         username == viewer,
		Battles:       []BattleRecord{},
	}

	if u.BattlesPublic || username == viewer {
		battles, err := s.rooms.GetUserBattles(username)
		if err == nil {
			for _, r := range battles {
				opponent := r.GuestUsername
				if r.GuestUsername == username {
					opponent = r.OwnerUsername
				}
				problem := ""
				if r.Problem != nil {
					problem = fmt.Sprintf("%d%s - %s", r.Problem.ContestID, r.Problem.Index, r.Problem.Name)
				}
				info.Battles = append(info.Battles, BattleRecord{
					RoomID:    r.ID,
					Opponent:  opponent,
					Won:       r.Winner == username,
					Problem:   problem,
					StartedAt: r.StartedAt.Format("2006-01-02 15:04"),
				})
			}
		}
	}

	return info, nil
}

func (s *ProfileService) UpdateProfile(username, bio, avatarURL string, battlesPublic bool) error {
	if len(bio) > 300 {
		return fmt.Errorf("%w: bio must be 300 characters or less", ErrBadRequest)
	}
	if len(avatarURL) > 2000 {
		return fmt.Errorf("%w: avatar URL too long", ErrBadRequest)
	}
	return s.users.UpdateProfile(username, bio, avatarURL, battlesPublic)
}
