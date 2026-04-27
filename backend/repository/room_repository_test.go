package repository

import (
	"testing"
	"time"

	appdb "codeforcesgo/backend/db"
	"codeforcesgo/backend/models"
)

func openRoomTestDB(t *testing.T) *sqliteRoomRepository {
	t.Helper()
	db, err := appdb.Connect(":memory:")
	if err != nil {
		t.Fatalf("failed to open in-memory db: %v", err)
	}
	t.Cleanup(func() { db.Close() })
	return &sqliteRoomRepository{db: db}
}

func sampleRoom(id string) *models.Room {
	return &models.Room{
		ID:            id,
		OwnerID:       "owner1",
		GuestID:       "",
		OwnerUsername: "alice",
		GuestUsername: "",
		Filters:       models.ProblemFilters{MinRating: 800, MaxRating: 1600, Tag: "dp"},
	}
}

func TestRoomRepository_Create(t *testing.T) {
	r := openRoomTestDB(t)
	room := sampleRoom("room1")
	if err := r.Create(room); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestRoomRepository_GetByID(t *testing.T) {
	r := openRoomTestDB(t)
	room := sampleRoom("room2")
	r.Create(room)

	t.Run("existing room", func(t *testing.T) {
		got, err := r.GetByID("room2")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if got == nil {
			t.Fatal("expected room, got nil")
		}
		if got.OwnerUsername != "alice" {
			t.Errorf("expected owner alice, got %s", got.OwnerUsername)
		}
		if got.Filters.MinRating != 800 {
			t.Errorf("expected minRating=800, got %d", got.Filters.MinRating)
		}
		if got.Filters.Tag != "dp" {
			t.Errorf("expected tag=dp, got %s", got.Filters.Tag)
		}
	})

	t.Run("nonexistent room returns nil", func(t *testing.T) {
		got, err := r.GetByID("nope")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if got != nil {
			t.Errorf("expected nil, got %v", got)
		}
	})
}

func TestRoomRepository_Update(t *testing.T) {
	r := openRoomTestDB(t)
	room := sampleRoom("room3")
	r.Create(room)

	room.GuestID = "guest1"
	room.GuestUsername = "bob"
	room.Problem = &models.CFProblem{ContestID: 10, Index: "B", Name: "Hard Problem", Rating: 1800}
	room.StartedAt = time.Now().UTC().Truncate(time.Second)

	if err := r.Update(room); err != nil {
		t.Fatalf("update error: %v", err)
	}

	got, _ := r.GetByID("room3")
	if got.GuestUsername != "bob" {
		t.Errorf("expected GuestUsername=bob, got %s", got.GuestUsername)
	}
	if got.Problem == nil || got.Problem.Name != "Hard Problem" {
		t.Errorf("problem not persisted: %v", got.Problem)
	}
}

func TestRoomRepository_GetActiveRooms(t *testing.T) {
	r := openRoomTestDB(t)

	// active: has started_at, no winner
	active := sampleRoom("active1")
	active.GuestID = "g1"
	active.Problem = &models.CFProblem{ContestID: 1, Index: "A", Name: "P"}
	active.StartedAt = time.Now()
	r.Create(active)
	r.Update(active)

	// finished: has winner
	done := sampleRoom("done1")
	done.GuestID = "g2"
	done.Problem = &models.CFProblem{ContestID: 2, Index: "B", Name: "Q"}
	done.StartedAt = time.Now()
	done.Winner = "alice"
	r.Create(done)
	r.Update(done)

	// waiting: no started_at
	r.Create(sampleRoom("waiting1"))

	rooms, err := r.GetActiveRooms()
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(rooms) != 1 {
		t.Errorf("expected 1 active room, got %d", len(rooms))
	}
	if rooms[0].ID != "active1" {
		t.Errorf("expected active1, got %s", rooms[0].ID)
	}
}

func TestRoomRepository_GetUserBattles(t *testing.T) {
	r := openRoomTestDB(t)

	// alice won against bob
	b1 := sampleRoom("b1")
	b1.GuestID = "g1"
	b1.GuestUsername = "bob"
	b1.Problem = &models.CFProblem{ContestID: 1, Index: "A", Name: "P"}
	b1.StartedAt = time.Now()
	b1.Winner = "alice"
	r.Create(b1)
	r.Update(b1)

	// bob won against carol (alice not involved)
	b2 := &models.Room{
		ID: "b2", OwnerID: "o2", GuestID: "g2",
		OwnerUsername: "bob", GuestUsername: "carol",
		Problem:   &models.CFProblem{ContestID: 2, Index: "B", Name: "Q"},
		StartedAt: time.Now(), Winner: "bob",
	}
	r.Create(b2)
	r.Update(b2)

	// pending room — no winner
	r.Create(sampleRoom("pending"))

	t.Run("alice's battles", func(t *testing.T) {
		battles, err := r.GetUserBattles("alice")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if len(battles) != 1 {
			t.Errorf("expected 1 battle for alice, got %d", len(battles))
		}
	})

	t.Run("bob has two battles", func(t *testing.T) {
		battles, err := r.GetUserBattles("bob")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if len(battles) != 2 {
			t.Errorf("expected 2 battles for bob, got %d", len(battles))
		}
	})

	t.Run("unknown user has no battles", func(t *testing.T) {
		battles, err := r.GetUserBattles("nobody")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if len(battles) != 0 {
			t.Errorf("expected 0 battles, got %d", len(battles))
		}
	})
}
