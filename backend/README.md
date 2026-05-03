# Backend README

This folder contains the Go backend for **CodeforcesGO**.

The backend is a JSON API server that:

1. Handles registration, login, email verification, and Codeforces handle verification.
2. Stores users, rooms, friendships, and profiles in SQLite.
3. Creates Codeforces battle rooms and matchmaking games.
4. Talks to the Codeforces public API to fetch problems and check submissions.

This README is written for Go beginners. It explains what each package does,
how requests move through the server, and how the main pieces fit together.

---

## 1. Big Picture

The backend follows a simple layered design:

```text
HTTP request
  → middleware
  → controller
  → service
  → repository
  → database
```

The important idea is separation of concerns:

- `controller` handles HTTP requests and responses.
- `service` contains business logic.
- `repository` reads and writes data.
- `models` defines shared structs.
- `middleware` adds cross-cutting concerns like auth, CORS, logging, and rate limits.
- `codeforces` talks to the Codeforces API.

If you are new to Go, think of this as a clean way to keep each package focused on one job.

---

## 2. What The Backend Does

The backend supports these main features:

- User registration and login
- Email verification
- Codeforces handle verification
- Private battle rooms
- Random matchmaking
- Friend requests and friend lists
- Profiles and battle history
- Online presence tracking
- Winner detection for live battles

The frontend is just the UI. The backend is the source of truth for users, rooms, and requests.

---

## 3. Project Structure

```text
backend/
├── main.go
├── README.md
├── HOW_TO_RUN.md
├── PROJECT.md
├── TUTORIAL.md
├── DEEP_DIVE.md
├── go.mod
├── go.sum
├── db/
├── models/
├── repository/
├── service/
├── controller/
├── middleware/
└── codeforces/
```

Short version of each package:

- `main.go`: wires everything together and starts the server
- `db/`: opens SQLite and creates tables
- `models/`: plain data structs
- `repository/`: database access
- `service/`: business logic
- `controller/`: HTTP handlers
- `middleware/`: auth, logging, CORS, rate limiting
- `codeforces/`: Codeforces API client

---

## 4. How A Request Flows

Example: `POST /rooms`

1. The browser sends a request with a JWT token.
2. `middleware.Auth` verifies the token and puts the username into the request context.
3. `controller.RoomController.CreateRoom` reads the JSON body.
4. The controller calls `service.RoomService.CreateRoom`.
5. The service loads the user from the repository and creates a room model.
6. The repository saves the room in SQLite.
7. The controller returns JSON to the frontend.

That same pattern is used throughout the backend.

---

## 5. `main.go`

`main.go` is the entry point.

It does four main things:

1. Reads environment variables like `JWT_SECRET`, `PORT`, `FRONTEND_ORIGIN`, and `DB_PATH`.
2. Opens the database.
3. Creates repositories, services, controllers, and middleware.
4. Registers HTTP routes and starts the server.

The dependency chain is important:

```text
db → repository → service → controller → http server
```

That direction keeps the code easy to test and prevents circular imports.

---

## 6. Package Guide

### `models`

`models/models.go` contains the shared structs used across the backend.

Examples:

- `User`
- `Room`
- `ProblemFilters`
- `CFProblem`

These structs are simple data containers. They do not contain business logic.

### `repository`

The repository layer talks to SQLite.

It is responsible for:

- inserting rows
- reading rows
- updating rows
- converting between database rows and Go structs

This layer exists so the rest of the app does not care that SQLite is the storage engine.

### `service`

The service layer contains the real application logic.

Examples:

- `AuthService` handles registration, login, and verification
- `RoomService` handles room creation, joining, matchmaking, and winner detection
- `FriendService` handles requests and accepted friends
- `ProfileService` handles profile views and updates
- `PresenceService` tracks who is online

If you want to understand what the app actually does, this is the most important layer to read.

### `controller`

Controllers are HTTP handlers.

They:

- decode JSON request bodies
- call the correct service method
- translate errors into HTTP responses
- return JSON to the frontend

Controllers should stay thin. They should not contain much business logic.

### `middleware`

Middleware runs before or after handlers.

This project uses middleware for:

- JWT authentication
- CORS headers
- request logging
- rate limiting

### `codeforces`

This package is the bridge to the Codeforces API.

It fetches:

- problem data for a room
- recent submissions for winner detection
- user rating information

If Codeforces is unavailable, room creation or winner detection may fail or return partial data.

---

## 7. The Database

SQLite is used through `database/sql` with the `modernc.org/sqlite` driver.

The database file is created on first run. By default it is `./game.db`.

### Tables

#### `users`

Stores account and profile data.

Important columns:

- `username`
- `email`
- `password`
- `email_verified`
- `cf_handle`
- `cf_handle_verified`
- `bio`
- `avatar_url`
- `battles_public`

#### `rooms`

Stores battle room state.

Important columns:

- `owner_id`
- `guest_id`
- `problem_json`
- `filters_json`
- `started_at`
- `winner`

#### `friendships`

Stores friend requests and accepted friendships.

Important columns:

- `from_user`
- `to_user`
- `status`

### Why JSON fields are used in rooms

`Room` contains nested data like `CFProblem` and `ProblemFilters`.
Instead of creating many extra tables, the backend stores those fields as JSON text.

That keeps the schema simple and is a good tradeoff for a small app.

---

## 8. Authentication

Authentication uses JWT tokens.

Flow:

1. User logs in.
2. Backend creates a JWT.
3. Frontend stores the token.
4. Frontend sends `Authorization: Bearer <token>` on protected requests.
5. `middleware.Auth` validates the token and attaches the username to the request.

Protected endpoints include:

- rooms
- matchmaking
- friends
- profile
- Codeforces verification
- presence ping

---

## 9. Main API Routes

### Auth

- `POST /register`
- `POST /login`
- `POST /email/verify`
- `POST /email/resend`
- `GET /cf/challenge`
- `POST /cf/verify`

### Presence

- `POST /ping`
- `GET /online`

### Friends

- `POST /friends/request`
- `POST /friends/accept`
- `POST /friends/reject`
- `GET /friends`
- `GET /friends/pending`

### Profile

- `GET /profile/{username}`
- `PUT /profile`

### Rooms

- `POST /rooms`
- `GET /rooms/{id}`
- `POST /rooms/{id}/join`
- `POST /matchmaking`

### Health

- `GET /health`

---

## 10. Battle Flow

### Private room

1. Player A creates a room with filters.
2. Backend stores the room and returns an invite link.
3. Player B joins the room.
4. Backend fetches a Codeforces problem that matches the filters.
5. Both players receive the same problem.
6. The backend periodically checks Codeforces submissions to detect the winner.

### Matchmaking

1. Player A calls matchmaking and enters a queue.
2. Player B calls matchmaking.
3. Backend matches the two players.
4. Backend fetches a problem and creates a room immediately.

### Winner detection

The service polls active rooms in a background goroutine.
For each live room, it checks whether either player has an accepted submission on the room problem after the room started.

---

## 11. Friend System

The backend supports:

- sending a friend request
- accepting a request
- rejecting a request
- listing accepted friends
- listing incoming and outgoing pending requests

This is why the sidebar can show request badges and accept buttons.

---

## 12. Presence

Presence is a lightweight online tracking system.

When the frontend sends `POST /ping`, the backend remembers that user as online.
If the pings stop, the user eventually falls out of the online list.

This is used for:

- friend status
- sidebar presence
- battle indicators

---

## 13. Beginner Notes For Go

If Go is new to you, these are the most important ideas in this codebase.

### Structs

Go uses structs for data:

```go
type User struct {
    Username string
    Email    string
}
```

### Interfaces

Interfaces define what a type can do, not how it does it.

The repository layer uses interfaces so the service layer does not depend on SQLite-specific code.

### Zero values

If a field is not set, Go gives it a default zero value:

- `""` for strings
- `0` for numbers
- `false` for booleans
- `nil` for pointers, slices, maps, and interfaces

That is why the code often checks `if room.GuestID != ""` or `if user == nil`.

### Pointers

Many functions take pointers like `*models.Room`.
That lets the code update the same object instead of copying it.

### Error handling

Go usually returns errors explicitly:

```go
room, err := svc.GetRoom(id)
if err != nil {
    return err
}
```

This is normal Go style.

---

## 14. Environment Variables

Required or commonly used environment variables:

- `JWT_SECRET`: secret used to sign JWT tokens
- `PORT`: HTTP port, defaults to `8080`
- `FRONTEND_ORIGIN`: allowed CORS origin, defaults to `http://localhost:5173`
- `DB_PATH`: SQLite database path, defaults to `./game.db`

---

## 15. Running The Backend

See `HOW_TO_RUN.md` for the quick start.

Short version:

```bash
cd backend
go run .
```

The backend will start on `http://localhost:8080` unless `PORT` is set.

---

## 16. Testing

The repository includes tests for:

- middleware
- repository
- service
- API wrapper behavior on the frontend

Run backend tests with:

```bash
go test ./...
```

---

## 17. Where To Read Next

If you want a deeper explanation of the design, read:

- `PROJECT.md` for the full architecture walkthrough
- `TUTORIAL.md` for a more educational Go explanation
- `DEEP_DIVE.md` for implementation details and reasoning

This README is the “how it works” overview.
Those files are the deeper references.
