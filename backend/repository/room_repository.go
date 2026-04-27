package repository

import (
	"database/sql"
	"encoding/json"
	"time"

	"codeforcesgo/backend/models"
)

type RoomRepository interface {
	Create(r *models.Room) error
	GetByID(id string) (*models.Room, error)
	Update(r *models.Room) error
	GetActiveRooms() ([]*models.Room, error)
	GetUserBattles(username string) ([]*models.Room, error)
}

type sqliteRoomRepository struct {
	db *sql.DB
}

func NewRoomRepository(db *sql.DB) RoomRepository {
	return &sqliteRoomRepository{db: db}
}

func (r *sqliteRoomRepository) Create(room *models.Room) error {
	problemJSON, filtersJSON, startedAt := marshalRoom(room)
	_, err := r.db.Exec(
		`INSERT INTO rooms (id, owner_id, guest_id, problem_json, filters_json, started_at, winner, owner_username, guest_username)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		room.ID, room.OwnerID, room.GuestID, problemJSON, filtersJSON, startedAt, room.Winner,
		room.OwnerUsername, room.GuestUsername,
	)
	return err
}

func (r *sqliteRoomRepository) GetByID(id string) (*models.Room, error) {
	var room models.Room
	var problemJSON, filtersJSON, startedAtStr string

	err := r.db.QueryRow(
		`SELECT id, owner_id, guest_id, problem_json, filters_json, started_at, winner,
		        COALESCE(owner_username,''), COALESCE(guest_username,'')
		 FROM rooms WHERE id = ?`, id,
	).Scan(&room.ID, &room.OwnerID, &room.GuestID, &problemJSON, &filtersJSON, &startedAtStr, &room.Winner,
		&room.OwnerUsername, &room.GuestUsername)

	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}

	unmarshalRoom(&room, problemJSON, filtersJSON, startedAtStr)
	return &room, nil
}

func (r *sqliteRoomRepository) Update(room *models.Room) error {
	problemJSON, _, startedAt := marshalRoom(room)
	_, err := r.db.Exec(
		`UPDATE rooms SET guest_id = ?, problem_json = ?, started_at = ?, winner = ?, guest_username = ? WHERE id = ?`,
		room.GuestID, problemJSON, startedAt, room.Winner, room.GuestUsername, room.ID,
	)
	return err
}

// GetActiveRooms returns rooms that have started but have no winner yet.
func (r *sqliteRoomRepository) GetActiveRooms() ([]*models.Room, error) {
	rows, err := r.db.Query(
		`SELECT id, owner_id, guest_id, problem_json, filters_json, started_at, winner
		 FROM rooms WHERE started_at != '' AND winner = ''`,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var rooms []*models.Room
	for rows.Next() {
		var room models.Room
		var problemJSON, filtersJSON, startedAtStr string
		if err := rows.Scan(&room.ID, &room.OwnerID, &room.GuestID, &problemJSON, &filtersJSON, &startedAtStr, &room.Winner); err != nil {
			continue
		}
		unmarshalRoom(&room, problemJSON, filtersJSON, startedAtStr)
		rooms = append(rooms, &room)
	}
	return rooms, rows.Err()
}

func (r *sqliteRoomRepository) GetUserBattles(username string) ([]*models.Room, error) {
	rows, err := r.db.Query(
		`SELECT id, owner_id, guest_id, problem_json, filters_json, started_at, winner,
		        COALESCE(owner_username,''), COALESCE(guest_username,'')
		 FROM rooms
		 WHERE (owner_username = ? OR guest_username = ?) AND winner != ''
		 ORDER BY started_at DESC`,
		username, username,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var rooms []*models.Room
	for rows.Next() {
		var room models.Room
		var problemJSON, filtersJSON, startedAtStr string
		if err := rows.Scan(&room.ID, &room.OwnerID, &room.GuestID, &problemJSON, &filtersJSON,
			&startedAtStr, &room.Winner, &room.OwnerUsername, &room.GuestUsername); err != nil {
			continue
		}
		unmarshalRoom(&room, problemJSON, filtersJSON, startedAtStr)
		rooms = append(rooms, &room)
	}
	return rooms, rows.Err()
}

func unmarshalRoom(room *models.Room, problemJSON, filtersJSON, startedAtStr string) {
	if problemJSON != "" {
		room.Problem = &models.CFProblem{}
		json.Unmarshal([]byte(problemJSON), room.Problem)
	}
	if filtersJSON != "" {
		json.Unmarshal([]byte(filtersJSON), &room.Filters)
	}
	if startedAtStr != "" {
		room.StartedAt, _ = time.Parse(time.RFC3339, startedAtStr)
	}
}

func marshalRoom(room *models.Room) (problemJSON, filtersJSON, startedAt string) {
	if room.Problem != nil {
		b, _ := json.Marshal(room.Problem)
		problemJSON = string(b)
	}
	b, _ := json.Marshal(room.Filters)
	filtersJSON = string(b)
	if !room.StartedAt.IsZero() {
		startedAt = room.StartedAt.Format(time.RFC3339)
	}
	return
}
