# CF Battle — Project Documentation

A complete walkthrough of the project: what it does, why every decision was made,
and exactly how every file fits together.

---

## Table of Contents

1. [What the Project Does](#1-what-the-project-does)
2. [Project Structure](#2-project-structure)
3. [Dependency Graph](#3-dependency-graph)
4. [The Database](#4-the-database)
5. [The Data Models](#5-the-data-models)
6. [The Repository Layer](#6-the-repository-layer)
7. [The Service Layer](#7-the-service-layer)
8. [The Middleware Layer](#8-the-middleware-layer)
9. [The Controller Layer](#9-the-controller-layer)
10. [The Codeforces Client](#10-the-codeforces-client)
11. [main.go — How Everything Connects](#11-maingo--how-everything-connects)
12. [API Reference](#12-api-reference)
13. [Game Flows — Step by Step](#13-game-flows--step-by-step)
14. [Error Handling System](#14-error-handling-system)
15. [Security Measures](#15-security-measures)
16. [Environment Variables](#16-environment-variables)
17. [What's Missing for True Production](#17-whats-missing-for-true-production)

---

## 1. What the Project Does

CF Battle is a 1v1 competitive programming game built on top of Codeforces.

**The idea:**
- Two players race to solve the same Codeforces problem
- The first one to get an accepted submission wins
- Players can either invite a specific friend or get matched with a random opponent

**Two ways to play:**

```
Mode 1 — Private Room (invite a friend)
────────────────────────────────────────
Player 1 creates a room with filters (rating range, topic tag)
    → gets an invite link
Player 1 sends the link to Player 2
Player 2 joins the room
    → backend fetches a matching problem from Codeforces
    → battle starts, both players see the same problem URL

Mode 2 — Random Matchmaking
────────────────────────────────────────
Player 1 calls POST /matchmaking → enters the queue
Player 2 calls POST /matchmaking → immediately matched with Player 1
    → backend fetches a problem
    → battle starts for both
```

The backend does not track who solved it yet (that requires Codeforces handle
verification + submission polling — see section 17).

---

## 2. Project Structure

```
backend/
│
├── main.go                  ← entry point: wires all layers, starts server
│
├── models/
│   └── models.go            ← plain data structs (User, Room, CFProblem, etc.)
│
├── db/
│   └── db.go                ← opens SQLite, creates tables on first run
│
├── repository/
│   ├── user_repository.go   ← interface + SQLite impl: CRUD for users
│   └── room_repository.go   ← interface + SQLite impl: CRUD for rooms
│
├── service/
│   ├── errors.go            ← typed sentinel errors (ErrNotFound, etc.)
│   ├── auth_service.go      ← register, login, JWT creation
│   └── room_service.go      ← room creation, joining, matchmaking queue
│
├── controller/
│   ├── helpers.go           ← jsonOK, jsonError, httpError (maps errors → HTTP codes)
│   ├── auth_controller.go   ← HTTP handlers for /register and /login
│   └── room_controller.go   ← HTTP handlers for /rooms and /matchmaking
│
├── middleware/
│   ├── auth.go              ← JWT verification, attaches username to context
│   ├── cors.go              ← sets Access-Control headers
│   ├── logger.go            ← logs every request (method, path, status, duration)
│   └── ratelimit.go         ← per-IP rate limiter for auth endpoints
│
├── codeforces/
│   └── codeforces.go        ← calls Codeforces public API, filters problems
│
├── go.mod                   ← module name + dependencies
├── go.sum                   ← checksums (auto-generated, don't edit)
├── .env.example             ← template for required environment variables
└── game.db                  ← SQLite database file (created on first run)
```

---

## 3. Dependency Graph

The most important rule in this project: **imports only flow downward**.
No package ever imports a package above it in this diagram.

```
main.go
  ├── db/
  ├── repository/  (depends on: models, db)
  ├── service/     (depends on: models, repository, codeforces)
  ├── controller/  (depends on: models, service, middleware, codeforces)
  └── middleware/

models/      ← no internal dependencies (only stdlib)
codeforces/  ← depends on: models
```

If you ever try to import `service` from `repository`, Go will refuse to
compile with a circular import error. This forces clean architecture.

**Why this matters:** If you need to change how rooms are stored (say, switch
from SQLite to Postgres), you only touch `repository/`. Nothing in `service/`
or `controller/` changes because they only interact with the
`RoomRepository` interface — they don't know or care about SQLite.

---

## 4. The Database

**File:** `db/db.go`

We use SQLite via `modernc.org/sqlite` — a pure Go driver, no C compilation needed.

### How the connection works

```go
db, err := sql.Open("sqlite", "./game.db")
```

`sql.Open` registers the driver and returns a `*sql.DB` — a **connection pool**,
not a single connection. Go's `database/sql` manages connections automatically:
opens them when needed, reuses idle ones, closes old ones.

`game.db` is a regular file on disk. It's created automatically on first run.
If you delete it, all data is gone — users need to re-register.

### Schema

```sql
CREATE TABLE IF NOT EXISTS users (
    id        TEXT PRIMARY KEY,   -- UUID (e.g. "f47ac10b-58cc-4372-a567-0e02b2c3d479")
    username  TEXT UNIQUE NOT NULL,
    password  TEXT NOT NULL,      -- bcrypt hash, never plain text
    cf_handle TEXT NOT NULL DEFAULT ''  -- Codeforces username (for future submission checking)
);

CREATE TABLE IF NOT EXISTS rooms (
    id           TEXT PRIMARY KEY,   -- UUID
    owner_id     TEXT NOT NULL,      -- user.id of the creator
    guest_id     TEXT NOT NULL DEFAULT '',    -- empty until someone joins
    problem_json TEXT NOT NULL DEFAULT '',    -- CFProblem serialized as JSON
    filters_json TEXT NOT NULL DEFAULT '',    -- ProblemFilters serialized as JSON
    started_at   TEXT NOT NULL DEFAULT '',    -- RFC3339 timestamp or empty
    winner       TEXT NOT NULL DEFAULT ''     -- user.id of winner or empty
);
```

**Why store problem and filters as JSON text?**

`CFProblem` is a struct with a `[]string` field (tags). SQLite doesn't have
an array type. We could normalize into separate tables, but that would add
complexity for no real benefit at this scale. Instead we serialize to JSON:

```
Go struct CFProblem  →  json.Marshal  →  TEXT in SQLite
TEXT in SQLite       →  json.Unmarshal  →  Go struct CFProblem
```

The migration runs every time the server starts (`CREATE TABLE IF NOT EXISTS`
means it's a no-op if the table already exists).

---

## 5. The Data Models

**File:** `models/models.go`

This package contains only plain structs. No methods, no business logic,
no imports from other internal packages. It's the shared vocabulary of the project.

```go
type User struct {
    ID       string  // UUID
    Username string
    Password string  // bcrypt hash in storage
    CFHandle string  // Codeforces username (for future winner detection)
}
```

```go
type ProblemFilters struct {
    MinRating int    `json:"minRating"`
    MaxRating int    `json:"maxRating"`
    Tag       string `json:"tag"`
}
```

These filters are what Player 1 sets when creating a room. They define which
problem gets picked. All fields are optional — zero values mean "no filter".

```go
type CFProblem struct {
    ContestID int      `json:"contestId"`
    Index     string   `json:"index"`    // "A", "B", "C1", etc.
    Name      string   `json:"name"`
    Rating    int      `json:"rating"`
    Tags      []string `json:"tags"`
}
```

This mirrors the shape of the Codeforces API response exactly. The `json` struct
tags tell `encoding/json` how to map between Go field names and JSON keys.

```go
type Room struct {
    ID        string
    OwnerID   string         // user.ID of creator
    GuestID   string         // user.ID of second player (empty = waiting)
    Problem   *CFProblem     // pointer: nil before battle starts
    Filters   ProblemFilters
    StartedAt time.Time      // zero value before battle starts
    Winner    string         // user.ID of winner (empty = battle ongoing)
}
```

`Problem *CFProblem` is a **pointer** because it starts as `nil` (no problem
chosen yet) and gets assigned when the second player joins. A non-pointer
field can never be nil in Go.

---

## 6. The Repository Layer

**Files:** `repository/user_repository.go`, `repository/room_repository.go`

The repository layer is the only part of the project that knows SQL exists.
Everything above it (service, controller) talks through interfaces.

### The Interface Pattern

```go
// What we expose to the service layer
type UserRepository interface {
    Create(u *models.User) error
    GetByUsername(username string) (*models.User, error)
}

// The concrete implementation — unexported (lowercase u)
type sqliteUserRepository struct {
    db *sql.DB
}

// The constructor — exported, returns the interface (not the concrete type)
func NewUserRepository(db *sql.DB) UserRepository {
    return &sqliteUserRepository{db: db}
}
```

`sqliteUserRepository` starts with a lowercase letter — it's unexported.
Code outside the `repository` package can never reference it directly.
They only ever see `UserRepository` (the interface). This is how Go enforces
that the service layer stays decoupled from the storage choice.

### User Repository — How Queries Work

**Create:**
```go
db.Exec(
    `INSERT INTO users (id, username, password, cf_handle) VALUES (?, ?, ?, ?)`,
    u.ID, u.Username, u.Password, u.CFHandle,
)
```

`?` are placeholders. The actual values are passed separately — the database
driver sends them as parameters, never as part of the SQL string. This prevents
SQL injection completely.

**GetByUsername:**
```go
err := db.QueryRow(
    `SELECT id, username, password, cf_handle FROM users WHERE username = ?`,
    username,
).Scan(&u.ID, &u.Username, &u.Password, &u.CFHandle)

if err == sql.ErrNoRows {
    return nil, nil  // user doesn't exist — not an error
}
```

`Scan` reads the result row into Go variables. The order of arguments to `Scan`
must match the order of columns in `SELECT`.

`sql.ErrNoRows` is a special error meaning the query matched zero rows.
We return `nil, nil` (no user, no error) so the service can decide what to do:
AuthService treats a missing user as "invalid credentials", not an internal error.

### Room Repository — Handling Complex Fields

**The serialization round-trip:**

Writing to DB:
```go
func marshalRoom(room *models.Room) (problemJSON, filtersJSON, startedAt string) {
    if room.Problem != nil {
        b, _ := json.Marshal(room.Problem)  // struct → JSON bytes → string
        problemJSON = string(b)
    }
    b, _ := json.Marshal(room.Filters)
    filtersJSON = string(b)
    if !room.StartedAt.IsZero() {
        startedAt = room.StartedAt.Format(time.RFC3339)  // time → "2024-04-20T12:00:00Z"
    }
    return
}
```

Reading from DB:
```go
if problemJSON != "" {
    room.Problem = &models.CFProblem{}
    json.Unmarshal([]byte(problemJSON), room.Problem)  // JSON string → struct
}
if startedAtStr != "" {
    room.StartedAt, _ = time.Parse(time.RFC3339, startedAtStr)
}
```

`time.RFC3339` is a constant `"2006-01-02T15:04:05Z07:00"` — Go's reference
time format. Go uses this specific date (Mon Jan 2 15:04:05 MST 2006) for all
time formatting — it's a mnemonic, not magic.

---

## 7. The Service Layer

**Files:** `service/errors.go`, `service/auth_service.go`, `service/room_service.go`

Services contain business logic. They answer questions like:
- "Is this username already taken?"
- "Can this user join this room?"
- "Is there someone in the matchmaking queue?"

They don't know about HTTP status codes or SQL queries.

### Typed Errors

```go
// service/errors.go
var (
    ErrNotFound  = errors.New("not found")
    ErrForbidden = errors.New("forbidden")
    ErrConflict  = errors.New("conflict")
    ErrBadInput  = errors.New("bad input")
)
```

Services wrap these with context:
```go
return nil, fmt.Errorf("%w: room is already full", ErrConflict)
```

The `%w` verb wraps `ErrConflict` inside a new error that also carries the
message "room is already full". Controllers then use `errors.Is()` to check
what kind of error it is and map it to the right HTTP status code — without
ever hardcoding `409` inside the service.

### AuthService — Register

```go
func (s *AuthService) Register(username, password string) error {
    // 1. Check if username is taken
    existing, err := s.users.GetByUsername(username)
    if err != nil { return err }
    if existing != nil {
        return fmt.Errorf("%w: username already taken", ErrConflict)
    }

    // 2. Hash the password — NEVER store plain text
    hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
    if err != nil { return err }

    // 3. Create the user record
    user := &models.User{
        ID:       uuid.New().String(),   // globally unique ID, not a timestamp
        Username: username,
        Password: string(hash),          // only the hash is stored
    }
    return s.users.Create(user)
}
```

**bcrypt** is a password hashing algorithm designed to be slow on purpose.
It adds a random "salt" to the password before hashing, so two users with the
same password get different hashes. Even if the database leaks, attackers
can't reverse the hashes quickly.

`bcrypt.DefaultCost` (10) means bcrypt runs 2^10 = 1024 rounds of hashing.
This takes ~100ms on modern hardware — fast enough for users, slow enough to
make brute-force attacks impractical.

`uuid.New().String()` generates a UUID like `f47ac10b-58cc-4372-a567-0e02b2c3d479`.
We used `time.Now().UnixNano()` before but two rooms created in the same
nanosecond would get the same ID. UUIDs are statistically guaranteed unique.

### AuthService — Login

```go
func (s *AuthService) Login(username, password string) (string, error) {
    user, err := s.users.GetByUsername(username)
    if err != nil { return "", err }
    if user == nil {
        return "", fmt.Errorf("%w: invalid credentials", ErrForbidden)
    }

    // Compare submitted password against stored hash
    if err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(password)); err != nil {
        return "", fmt.Errorf("%w: invalid credentials", ErrForbidden)
    }

    // Build a JWT
    claims := jwt.RegisteredClaims{
        Subject:   user.Username,
        ExpiresAt: jwt.NewNumericDate(time.Now().Add(24 * time.Hour)),
    }
    token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
    return token.SignedString(s.jwtSecret)
}
```

Notice: both "user not found" and "wrong password" return the same error
message `"invalid credentials"`. This is intentional — if you returned
"user not found" vs "wrong password" separately, an attacker could use
your API to enumerate which usernames exist.

### RoomService — CreateRoom

```go
func (s *RoomService) CreateRoom(username string, filters models.ProblemFilters) (*models.Room, error) {
    user, _ := s.users.GetByUsername(username)
    // (error handling omitted for readability)

    room := &models.Room{
        ID:      uuid.New().String(),
        OwnerID: user.ID,
        Filters: filters,
        // Problem is nil — not picked yet
        // GuestID is "" — no one joined yet
    }
    s.rooms.Create(room)
    return room, nil
}
```

The room is saved to the database at this point but has no problem yet.
The problem is picked only when the second player joins — that way both
players start at exactly the same moment.

### RoomService — JoinRoom

```go
func (s *RoomService) JoinRoom(username, roomID string) (*models.Room, error) {
    user, _ := s.users.GetByUsername(username)
    room, _ := s.rooms.GetByID(roomID)

    // Business rule checks
    if room.OwnerID == user.ID {
        return nil, fmt.Errorf("%w: you created this room", ErrForbidden)
    }
    if room.GuestID != "" {
        return nil, fmt.Errorf("%w: room is already full", ErrConflict)
    }

    // Pick the problem NOW — this is the starting gun
    problem, err := codeforces.FetchProblem(room.Filters)
    if err != nil { return nil, err }

    room.GuestID = user.ID
    room.Problem = problem
    room.StartedAt = time.Now()
    s.rooms.Update(room)   // persist to SQLite

    return room, nil
}
```

### RoomService — JoinMatchmaking

The matchmaking queue is an in-memory slice. This means:
- It's fast (no DB query to check the queue)
- It's lost if the server restarts (a real production queue would use Redis)

```go
type RoomService struct {
    queue []*models.User  // the waiting queue
    mu    sync.Mutex      // protects queue from concurrent goroutines
}
```

```go
func (s *RoomService) JoinMatchmaking(username string, ...) (*models.Room, string, error) {
    user, _ := s.users.GetByUsername(username)

    // LOCK — only one goroutine can manipulate the queue at a time
    s.mu.Lock()

    // Already in queue? Don't add twice
    for _, u := range s.queue {
        if u.ID == user.ID {
            s.mu.Unlock()
            return nil, "waiting", nil
        }
    }

    var opponent *models.User
    if len(s.queue) > 0 {
        opponent = s.queue[0]      // take the first person waiting
        s.queue = s.queue[1:]      // remove them from queue
    } else {
        s.queue = append(s.queue, user)  // nobody waiting, add yourself
    }

    // UNLOCK before the slow parts (DB + API call)
    s.mu.Unlock()

    if opponent == nil {
        return nil, "waiting", nil  // you're in the queue now
    }

    // Match found — fetch problem and create room
    problem, err := codeforces.FetchProblem(filters)
    if err != nil {
        // Put opponent back — they shouldn't lose their spot
        s.mu.Lock()
        s.queue = append([]*models.User{opponent}, s.queue...)
        s.mu.Unlock()
        return nil, "", err
    }

    room := &models.Room{ ... }
    s.rooms.Create(room)
    return room, "matched", nil
}
```

**Why unlock before the Codeforces API call?**

If we held the lock during `codeforces.FetchProblem` (which can take 500ms+
because it's a network request), every other goroutine trying to use the queue
would be blocked waiting. Releasing the lock early means other matchmaking
requests can proceed concurrently.

---

## 8. The Middleware Layer

**Files:** `middleware/auth.go`, `middleware/cors.go`, `middleware/logger.go`, `middleware/ratelimit.go`

Middleware are functions that wrap handlers to add behavior before or after them.
The pattern is always: function that takes a handler, returns a new handler.

### The Middleware Chain

In `main.go`:
```go
server.Handler = middleware.Logger(middleware.CORS(origin)(mux))
```

Every request flows through this chain in order:

```
Request arrives
    │
    ▼
Logger middleware        ← records start time
    │
    ▼
CORS middleware          ← sets Access-Control headers
    │
    ▼
ServeMux (router)        ← finds matching route
    │
    ▼
Auth middleware          ← only on protected routes
    │
    ▼
Rate limit middleware    ← only on /login and /register
    │
    ▼
Your handler function
    │
    ▼ (response flows back up through the chain)
Logger middleware        ← logs method, path, status, duration
    │
    ▼
Response sent to client
```

### middleware/auth.go

```go
func NewAuthMiddleware(jwtSecret []byte) func(http.HandlerFunc) http.HandlerFunc {
    return func(next http.HandlerFunc) http.HandlerFunc {
        return func(w http.ResponseWriter, r *http.Request) {
            // 1. Get the Authorization header
            authHeader := r.Header.Get("Authorization")
            // Expected format: "Bearer eyJhbGci..."

            // 2. Split "Bearer" from the token
            parts := strings.SplitN(authHeader, " ", 2)
            tokenStr := parts[1]

            // 3. Parse and verify the JWT
            claims := &jwt.RegisteredClaims{}
            token, err := jwt.ParseWithClaims(tokenStr, claims, func(t *jwt.Token) (interface{}, error) {
                return jwtSecret, nil
            })
            if err != nil || !token.Valid {
                writeError(w, "invalid or expired token", 401)
                return
            }

            // 4. Attach username to context — handler can read it with CurrentUser(r)
            ctx := context.WithValue(r.Context(), userKey, claims.Subject)
            next(w, r.WithContext(ctx))
        }
    }
}
```

`NewAuthMiddleware` takes `jwtSecret` as a parameter and returns a middleware
factory. This is because the secret is read from an environment variable at
startup — we need to pass it into the middleware without using a global variable.

### middleware/ratelimit.go

Rate limiting prevents brute-force attacks on `/login` and `/register`.
We track a separate limiter per IP address:

```go
type ipLimiter struct {
    limiters map[string]*rate.Limiter  // IP → limiter
    mu       sync.Mutex
}
```

When a request comes in:
1. Extract client IP (respecting `X-Forwarded-For` for clients behind proxies)
2. Look up (or create) the limiter for that IP
3. Call `limiter.Allow()` — returns `false` if the rate limit is exceeded
4. If exceeded, return `429 Too Many Requests`

In `main.go`:
```go
authLimit := middleware.RateLimit(rate.Every(12*time.Second), 5)
// rate.Every(12*time.Second) = 1 token added every 12 seconds
// burst of 5 = first 5 requests go through immediately
// net effect: 5 requests per minute per IP
```

### middleware/cors.go

Browsers enforce the Same-Origin Policy: a page from `localhost:5173` (React)
cannot make API calls to `localhost:8080` (Go server) by default.
CORS headers tell the browser "this server allows requests from that origin".

```go
w.Header().Set("Access-Control-Allow-Origin", allowedOrigin)
// e.g. "http://localhost:5173"

w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")

if r.Method == http.MethodOptions {
    w.WriteHeader(204)
    return  // Preflight complete — no need to call the handler
}
```

The `OPTIONS` method is a "preflight" request — the browser sends it first
to ask "can I make a POST with these headers?". We respond immediately with
`204 No Content` and the allowed headers.

### middleware/logger.go

To log the HTTP status code, we need to intercept `WriteHeader`. Go's
`http.ResponseWriter` interface doesn't expose the status after writing,
so we wrap it:

```go
type responseWriter struct {
    http.ResponseWriter    // embedded — inherits all other methods
    status int
}

func (rw *responseWriter) WriteHeader(code int) {
    rw.status = code                    // capture it
    rw.ResponseWriter.WriteHeader(code) // call the original
}
```

Embedding `http.ResponseWriter` means our struct automatically satisfies the
interface — we only need to override `WriteHeader`. Every other method
(`Write`, `Header`) is promoted from the embedded field.

---

## 9. The Controller Layer

**Files:** `controller/auth_controller.go`, `controller/room_controller.go`, `controller/helpers.go`

Controllers are thin. They only:
1. Parse the HTTP request (body, headers, path)
2. Call the service
3. Write the HTTP response

No business logic. No SQL.

### controller/helpers.go

```go
func jsonOK(w http.ResponseWriter, data any) {
    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(data)
}

func jsonError(w http.ResponseWriter, msg string, code int) {
    w.Header().Set("Content-Type", "application/json")
    w.WriteHeader(code)
    json.NewEncoder(w).Encode(map[string]string{"error": msg})
}
```

`json.NewEncoder(w).Encode(data)` streams JSON directly into the response
writer without buffering the whole response in memory first.

```go
func httpError(w http.ResponseWriter, err error) {
    switch {
    case errors.Is(err, service.ErrNotFound):
        jsonError(w, err.Error(), http.StatusNotFound)      // 404
    case errors.Is(err, service.ErrForbidden):
        jsonError(w, err.Error(), http.StatusForbidden)     // 403
    case errors.Is(err, service.ErrConflict):
        jsonError(w, err.Error(), http.StatusConflict)      // 409
    case errors.Is(err, service.ErrBadInput):
        jsonError(w, err.Error(), http.StatusBadRequest)    // 400
    default:
        jsonError(w, "internal server error", http.StatusInternalServerError)  // 500
    }
}
```

`errors.Is(err, service.ErrNotFound)` unwraps the error chain. Even if the
error is `fmt.Errorf("%w: room xyz", ErrNotFound)`, `errors.Is` finds
`ErrNotFound` inside it and returns `true`.

The `default` branch returns a generic `500` message — never leaking internal
error details to the client, which could be a security risk.

### Reading the Request Body

```go
var body struct {
    Username string `json:"username"`
    Password string `json:"password"`
}
if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
    jsonError(w, "invalid JSON", http.StatusBadRequest)
    return
}
```

`r.Body` is a `io.Reader` — a stream you read once. After `Decode` completes,
the body has been consumed. You cannot read it again.

### Extracting Path Parameters

Go's stdlib mux (even in 1.22) doesn't extract path segments by name.
We do it manually:

```go
func extractRoomID(path string) string {
    // path = "/rooms/f47ac10b-58cc-4372/join"
    parts := strings.Split(strings.TrimSuffix(path, "/"), "/")
    // parts = ["", "rooms", "f47ac10b-58cc-4372", "join"]
    if len(parts) >= 3 {
        return parts[2]  // "f47ac10b-58cc-4372"
    }
    return ""
}
```

---

## 10. The Codeforces Client

**File:** `codeforces/codeforces.go`

This package is a thin HTTP client for the Codeforces public API.
No authentication needed — the problem list is public.

### FetchProblem

```go
func FetchProblem(filters models.ProblemFilters) (*models.CFProblem, error) {
    // Build URL with optional tag filter
    url := "https://codeforces.com/api/problemset.problems"
    if filters.Tag != "" {
        url += "?tags=" + filters.Tag
    }

    // Make the HTTP GET request
    resp, err := http.Get(url)
    if err != nil {
        return nil, fmt.Errorf("codeforces API error: %w", err)
    }
    defer resp.Body.Close()  // always close the response body

    // Decode the JSON response
    var result cfProblemsResponse
    json.NewDecoder(resp.Body).Decode(&result)

    // Filter by rating
    var matched []models.CFProblem
    for _, p := range result.Result.Problems {
        if p.Rating == 0 { continue }  // skip unrated
        if filters.MinRating > 0 && p.Rating < filters.MinRating { continue }
        if filters.MaxRating > 0 && p.Rating > filters.MaxRating { continue }
        matched = append(matched, p)
    }

    // Pick one at random
    pick := matched[rand.Intn(len(matched))]
    return &pick, nil
}
```

**Why `defer resp.Body.Close()`?**

`resp.Body` is an open network connection. If you don't close it, the TCP
connection is held open and Go's HTTP client can't reuse it for future requests.
Over many requests this leaks connections. `defer` guarantees it runs even
if the function returns early due to an error.

**The Codeforces API response shape:**

```json
{
  "status": "OK",
  "result": {
    "problems": [
      {
        "contestId": 1A,
        "index": "A",
        "name": "Theatre Square",
        "rating": 1000,
        "tags": ["math"]
      },
      ...
    ]
  }
}
```

The API returns ALL problems (thousands). We filter locally in Go because
the API only supports filtering by tag, not by rating.

---

## 11. main.go — How Everything Connects

```go
func main() {
    // Step 1: Read config from environment
    jwtSecret := []byte(os.Getenv("JWT_SECRET"))
    port          := os.Getenv("PORT")           // default "8080"
    frontendOrigin := os.Getenv("FRONTEND_ORIGIN") // default "http://localhost:5173"
    dbPath        := os.Getenv("DB_PATH")        // default "./game.db"

    // Step 2: Open database (creates game.db if it doesn't exist)
    db, _ := appdb.Connect(dbPath)
    defer db.Close()

    // Step 3: Build layers bottom-up
    //   Each constructor receives its dependencies as arguments.
    //   This is manual dependency injection — no framework.

    userRepo := repository.NewUserRepository(db)   // needs *sql.DB
    roomRepo := repository.NewRoomRepository(db)   // needs *sql.DB

    authSvc := service.NewAuthService(userRepo, jwtSecret)  // needs UserRepository + secret
    roomSvc := service.NewRoomService(roomRepo, userRepo)   // needs both repos

    authCtrl := controller.NewAuthController(authSvc)  // needs AuthService
    roomCtrl := controller.NewRoomController(roomSvc)  // needs RoomService

    // Step 4: Build middleware
    auth      := middleware.NewAuthMiddleware(jwtSecret)
    authLimit := middleware.RateLimit(rate.Every(12*time.Second), 5) // 5/min

    // Step 5: Register routes
    mux := http.NewServeMux()
    mux.HandleFunc("GET /health",       healthHandler)
    mux.HandleFunc("POST /register",    authLimit(authCtrl.Register))
    mux.HandleFunc("POST /login",       authLimit(authCtrl.Login))
    mux.HandleFunc("POST /rooms",       auth(roomCtrl.CreateRoom))
    mux.HandleFunc("POST /matchmaking", auth(roomCtrl.Matchmaking))
    mux.HandleFunc("GET /rooms/",       auth(routeRooms(roomCtrl)))
    mux.HandleFunc("POST /rooms/",      auth(routeRooms(roomCtrl)))

    // Step 6: Start server with timeouts + middleware chain
    server := &http.Server{
        Addr:         ":" + port,
        Handler:      middleware.Logger(middleware.CORS(frontendOrigin)(mux)),
        ReadTimeout:  5 * time.Second,
        WriteTimeout: 15 * time.Second,
        IdleTimeout:  60 * time.Second,
    }
    server.ListenAndServe()
}
```

**Why `routeRooms` exists:**

```go
mux.HandleFunc("GET /rooms/",  auth(routeRooms(roomCtrl)))
mux.HandleFunc("POST /rooms/", auth(routeRooms(roomCtrl)))
```

Go's mux uses `/rooms/` (trailing slash) as a prefix match — it catches
`/rooms/abc123` and `/rooms/abc123/join`. We need one registration to
catch all sub-routes, then dispatch internally:

```go
func routeRooms(ctrl *controller.RoomController) http.HandlerFunc {
    return func(w http.ResponseWriter, r *http.Request) {
        parts := strings.Split(r.URL.Path, "/")
        // /rooms/abc123        → ["", "rooms", "abc123"]        → GetRoom
        // /rooms/abc123/join   → ["", "rooms", "abc123", "join"] → JoinRoom
        switch {
        case len(parts) == 3 && r.Method == "GET":
            ctrl.GetRoom(w, r)
        case len(parts) == 4 && parts[3] == "join" && r.Method == "POST":
            ctrl.JoinRoom(w, r)
        default:
            http.NotFound(w, r)
        }
    }
}
```

---

## 12. API Reference

All endpoints except `/health`, `/register`, and `/login` require:
```
Authorization: Bearer <token>
```

### Auth

#### `POST /register`
Create a new account.

Request:
```json
{ "username": "ali", "password": "mypassword" }
```
Response `200`:
```json
{ "message": "registered successfully" }
```
Errors: `400` (missing fields), `409` (username taken)

---

#### `POST /login`
Get a JWT token.

Request:
```json
{ "username": "ali", "password": "mypassword" }
```
Response `200`:
```json
{ "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." }
```
Errors: `403` (wrong credentials), `429` (rate limited)

---

### Rooms

#### `POST /rooms`
Create a private room with problem filters.

Request:
```json
{ "minRating": 1200, "maxRating": 1600, "tag": "dp" }
```
All fields are optional. Omit for no filter.

Response `200`:
```json
{
  "roomId": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "inviteLink": "/rooms/f47ac10b-58cc-4372-a567-0e02b2c3d479/join"
}
```

---

#### `POST /rooms/:id/join`
Join a room as the second player. **This is the starting gun** — it picks
the problem and starts the timer.

No request body needed.

Response `200`:
```json
{
  "roomId": "f47ac10b...",
  "problem": {
    "contestId": 1234,
    "index": "B",
    "name": "Sorted Adjacent Differences",
    "rating": 1400,
    "tags": ["dp", "greedy"]
  },
  "problemUrl": "https://codeforces.com/problemset/problem/1234/B",
  "startedAt": "2024-04-20T14:32:00Z"
}
```
Errors: `403` (you created this room), `404` (room not found), `409` (room full)

---

#### `GET /rooms/:id`
Get current room state. Use this to check if the battle has started,
who's in the room, and if there's a winner.

Response `200`:
```json
{
  "roomId": "f47ac10b...",
  "ownerID": "uuid-of-player1",
  "guestID": "uuid-of-player2",
  "problem": { ... },
  "startedAt": "2024-04-20T14:32:00Z",
  "winner": ""
}
```
`guestID` is empty string if no one has joined yet.
`problem` is null if the battle hasn't started.
`winner` is empty string if no one has won yet.

---

#### `POST /matchmaking`
Join the random matchmaking queue.

Request (optional filters):
```json
{ "minRating": 1000, "maxRating": 1500 }
```

Response when no one is waiting `200`:
```json
{ "status": "waiting", "message": "waiting for an opponent..." }
```

Response when matched `200`:
```json
{
  "status": "matched",
  "roomId": "...",
  "problem": { ... },
  "problemUrl": "https://codeforces.com/problemset/problem/...",
  "startedAt": "2024-04-20T14:32:00Z"
}
```

If you get `"waiting"`, call this endpoint again after a few seconds to check.
(A WebSocket would be better for real-time notification — see section 17.)

---

#### `GET /health`
Health check. Returns `200` if the server is running.
```json
{ "status": "ok" }
```

---

## 13. Game Flows — Step by Step

### Flow A: Private Room

```
Player 1                          Server                         Player 2
    │                               │                               │
    │── POST /login ───────────────►│                               │
    │◄─ { token: "eyJ..." } ────────│                               │
    │                               │                               │
    │── POST /rooms ───────────────►│                               │
    │   { minRating: 1200,          │  1. Verify JWT                │
    │     maxRating: 1600,          │  2. Create room in SQLite     │
    │     tag: "dp" }               │     (no problem yet)          │
    │◄─ { roomId, inviteLink } ─────│                               │
    │                               │                               │
    │  [shares link with Player 2]  │                               │
    │                               │                               │
    │                               │◄── POST /login ───────────────│
    │                               │─── { token } ────────────────►│
    │                               │                               │
    │                               │◄── POST /rooms/:id/join ──────│
    │                               │  1. Verify JWT                │
    │                               │  2. Check room exists         │
    │                               │  3. Check room not full       │
    │                               │  4. FetchProblem(filters) ──► CF API
    │                               │  5. Set GuestID, Problem,     │
    │                               │     StartedAt in SQLite       │
    │                               │─── { problem, problemUrl } ──►│
    │                               │                               │
    │── GET /rooms/:id ────────────►│                               │
    │◄─ { problem, startedAt } ─────│                               │
    │                               │                               │
    │  [both open problemUrl and race to solve on Codeforces.com]   │
```

### Flow B: Matchmaking

```
Player 1                          Server                         Player 2
    │                               │                               │
    │── POST /matchmaking ─────────►│                               │
    │   { minRating: 1000 }         │  queue is empty               │
    │◄─ { status: "waiting" } ──────│  → add Player 1 to queue      │
    │                               │                               │
    │                               │◄── POST /matchmaking ─────────│
    │                               │  queue has Player 1           │
    │                               │  → dequeue Player 1           │
    │                               │  → FetchProblem() ──► CF API  │
    │                               │  → create room in SQLite      │
    │                               │─── { status: "matched",       │
    │                               │     roomId, problem } ────────►│
    │                               │                               │
    │── POST /matchmaking ─────────►│  (Player 1 polls again)       │
    │◄─ { status: "waiting" } ──────│  still in queue               │
    │                               │                               │
```

Player 1 needs to poll by re-calling `/matchmaking` to discover they've been
matched. In a production app, a WebSocket would push the match notification
to Player 1 instantly.

---

## 14. Error Handling System

The error system has three layers that each play a specific role:

```
service/errors.go          ← defines what kinds of errors exist
service/*.go               ← wraps errors with context using fmt.Errorf("%w", ...)
controller/helpers.go      ← maps error types to HTTP status codes
```

**Full example — joining a full room:**

```
1. Client: POST /rooms/abc/join

2. controller/room_controller.go:
       room, err := c.rooms.JoinRoom(username, roomID)

3. service/room_service.go:
       if room.GuestID != "" {
           return nil, fmt.Errorf("%w: room is already full", ErrConflict)
       }
       // err = "conflict: room is already full" (wraps ErrConflict)

4. back in controller:
       if err != nil {
           httpError(w, err)
           return
       }

5. controller/helpers.go httpError():
       errors.Is(err, service.ErrConflict) → true
       jsonError(w, err.Error(), 409)

6. Client receives:
       HTTP 409
       { "error": "conflict: room is already full" }
```

Each layer only knows what it needs to know:
- Service knows the business rule was violated, not what HTTP means
- Controller knows HTTP codes, not business rules
- The error type is the bridge between them

---

## 15. Security Measures

### Passwords — bcrypt

Passwords are hashed with bcrypt before storage. The stored hash looks like:
```
$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy
```

It contains: `$2a$` (algorithm), `$10$` (cost factor), then the salt and hash
combined. `bcrypt.CompareHashAndPassword` re-derives the hash from the
submitted password and compares — you never decrypt a bcrypt hash.

### JWT Secret — Environment Variable

```go
jwtSecret := []byte(os.Getenv("JWT_SECRET"))
if len(jwtSecret) == 0 {
    log.Fatal("JWT_SECRET environment variable is required")
}
```

The server refuses to start without a secret. Generate one with:
```bash
openssl rand -hex 32
```

### Rate Limiting

`/login` and `/register` are limited to 5 requests per minute per IP.
This makes brute-force password guessing impractical — 5 guesses/minute
= 7,200 guesses/day vs billions needed for random passwords.

### SQL Injection Prevention

All queries use `?` placeholders:
```go
db.QueryRow(`SELECT * FROM users WHERE username = ?`, username)
```
The driver sends SQL and parameters separately. The parameter is never
interpreted as SQL, no matter what characters it contains.

### CORS

The `Access-Control-Allow-Origin` header is set to the specific frontend URL
from `FRONTEND_ORIGIN`, not `*`. This means only your frontend can make
cross-origin requests — not arbitrary websites.

### Error Messages

Internal errors return `"internal server error"` — never the raw Go error
message (which could leak database schema, file paths, etc.):
```go
default:
    jsonError(w, "internal server error", http.StatusInternalServerError)
```

---

## 16. Environment Variables

Defined in `.env.example`:

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `JWT_SECRET` | **Yes** | — | Signs and verifies JWT tokens. Changing it invalidates all existing tokens. |
| `PORT` | No | `8080` | Port the server listens on |
| `FRONTEND_ORIGIN` | No | `http://localhost:5173` | Allowed CORS origin |
| `DB_PATH` | No | `./game.db` | Path to the SQLite database file |

**To set them for development:**
```bash
export JWT_SECRET=$(openssl rand -hex 32)
go run .
```

**Or create a `.env` file and load it:**
```bash
cp .env.example .env
# Edit .env with your values
export $(cat .env | xargs)
go run .
```

---

## 17. What's Missing for True Production

Listed in order of importance:

### Winner Detection (core feature gap)
The `winner` field on Room is never set. To detect the winner:
1. Add `cf_handle` to the registration form (Codeforces username)
2. When a battle starts, record the problem (`contestId` + `index`)
3. Add `POST /rooms/:id/check` endpoint
4. That endpoint calls `https://codeforces.com/api/user.status?handle=<username>`
5. Check if any recent submission has `verdict: "OK"` for our problem
6. First player with `OK` = winner, set `room.Winner`

### Real-time Updates (WebSocket)
Currently:
- Player 2 must manually refresh to check if the battle ended
- Player 1 in matchmaking must poll to find out they got matched

A WebSocket connection would let the server push notifications instantly.
Go's `golang.org/x/net/websocket` or `gorilla/websocket` handles this.

### Database Migrations (versioning)
`CREATE TABLE IF NOT EXISTS` only handles the initial creation.
If you add a column to the schema, existing databases won't have it.
Use a migration tool like `golang-migrate` to track schema versions.

### Password Strength Validation
Currently any password is accepted, including `"a"`.
Add minimum length and complexity checks in `AuthController.Register`.

### Persistent Matchmaking Queue
The queue lives in memory. Server restart = everyone in queue is silently dropped.
For production, store queue state in Redis or a DB table.

### HTTPS
In production, traffic must be encrypted. Use a reverse proxy like nginx
with a Let's Encrypt certificate in front of the Go server.

### Tests
The repository pattern makes testing straightforward:
```go
// Mock the repository — no real database needed
type mockUserRepo struct { users map[string]*models.User }
func (m *mockUserRepo) GetByUsername(u string) (*models.User, error) { ... }

// Test the service with the mock
authSvc := service.NewAuthService(&mockUserRepo{users: map[string]*models.User{}}, secret)
err := authSvc.Register("ali", "password")
// assert err == nil
```
