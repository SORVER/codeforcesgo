package models

import "time"

type User struct {
	ID                    string
	Username              string
	Email                 string
	Password              string
	EmailVerified         bool
	EmailVerificationCode string
	CFHandle              string
	CFHandleVerified      bool
	Bio                   string
	AvatarURL             string
	BattlesPublic         bool
}

type ProblemFilters struct {
	MinRating int    `json:"minRating"`
	MaxRating int    `json:"maxRating"`
	Tag       string `json:"tag"`
}

type CFProblem struct {
	ContestID int      `json:"contestId"`
	Index     string   `json:"index"`
	Name      string   `json:"name"`
	Rating    int      `json:"rating"`
	Tags      []string `json:"tags"`
}

type Room struct {
	ID            string
	OwnerID       string
	GuestID       string
	OwnerUsername string
	GuestUsername string
	OwnerCFHandle string
	GuestCFHandle string
	OwnerRating   int
	GuestRating   int
	Problem       *CFProblem
	Filters       ProblemFilters
	StartedAt     time.Time
	Winner        string // username of winner
}

type CFSubmission struct {
	ID      int    `json:"id"`
	Verdict string `json:"verdict"`
	Problem struct {
		ContestID int    `json:"contestId"`
		Index     string `json:"index"`
	} `json:"problem"`
	CreationTimeSeconds int64 `json:"creationTimeSeconds"`
}
