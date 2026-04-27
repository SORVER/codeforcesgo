# Go Backend Tutorial — Codeforces 1v1

This document walks through every file and every concept used in this backend.
No Go experience assumed.

---

## Table of Contents

1. [Project Structure](#1-project-structure)
2. [Go Basics You Need First](#2-go-basics-you-need-first)
3. [main.go — Entry Point & Routing](#3-maingo--entry-point--routing)
4. [store.go — Data Structures & Concurrency](#4-storogo--data-structures--concurrency)
5. [handlers.go — HTTP Handlers](#5-handlergo--http-handlers)
6. [middleware.go — Auth Middleware & Context](#6-middlewarego--auth-middleware--context)
7. [codeforces.go — Calling an External API](#7-codeforcesgo--calling-an-external-api)
8. [How HTTP Works in Go](#8-how-http-works-in-go)
9. [How JWT Auth Works](#9-how-jwt-auth-works)
10. [Request Flow End to End](#10-request-flow-end-to-end)

---

## 1. Project Structure

```
backend/
  main.go         ← starts the server, registers all routes
  store.go        ← in-memory database (structs + maps)
  handlers.go     ← functions that handle each HTTP request
  middleware.go   ← wraps handlers to check auth before they run
  codeforces.go   ← fetches problems from the Codeforces public API
  go.mod          ← declares the module name and dependencies
  go.sum          ← checksums for downloaded packages (auto-generated)
```

Every file starts with `package main`. This means they are all part of the same
program. Go compiles them together into one binary.

---

## 2. Go Basics You Need First

### Variables

```go
name := "ali"           // short declaration, type is inferred (string)
var age int = 22        // explicit type
const secret = "abc"    // constant, can't be changed
```

### Functions

```go
func add(a int, b int) int {
    return a + b
}

// Multiple return values — very common in Go
func divide(a, b float64) (float64, error) {
    if b == 0 {
        return 0, fmt.Errorf("cannot divide by zero")
    }
    return a / b, nil
}

result, err := divide(10, 2)
if err != nil {
    // handle error
}
```

Go functions can return multiple values. The convention is to return
`(value, error)`. If there's no error, return `nil` as the error.

### Structs

A struct is like a class with no methods by default.

```go
type User struct {
    ID       string
    Username string
    Password string
}

// Create one
u := User{ID: "1", Username: "ali", Password: "123"}
fmt.Println(u.Username) // "ali"
```

### Pointers

A pointer holds the memory address of a value instead of a copy.

```go
u := User{Username: "ali"}
p := &u          // p is a *User (pointer to User)
p.Username = "mo" // modifies the original u
fmt.Println(u.Username) // "mo"
```

Use pointers when:
- You want to modify the original value inside a function.
- The struct is large and you don't want to copy it on every call.

### Maps

```go
m := make(map[string]*User)   // key: string, value: pointer to User

m["ali"] = &User{Username: "ali"}

user, exists := m["ali"]  // two-value lookup: value + bool
if exists {
    fmt.Println(user.Username)
}
```

### Interfaces

An interface defines a set of method signatures. Any type that has those
methods satisfies the interface automatically.

```go
// The built-in error interface has one method:
type error interface {
    Error() string
}
```

`any` (also written `interface{}`) means "any type at all". Used when you
don't know the type at compile time — like when encoding JSON.

### Goroutines & Concurrency

Go runs each HTTP request in its own **goroutine** (a lightweight thread).

```go
go someFunction() // run in background
```

Because multiple goroutines can run at the same time, if two requests both
try to write to the same map you get a **race condition** — data corruption.
The solution is a **mutex** (mutual exclusion lock).

```go
var mu sync.Mutex

mu.Lock()       // only one goroutine can pass this at a time
m["key"] = val  // safe now
mu.Unlock()     // release the lock

// Cleaner: defer runs Unlock when the function returns, even on panic
mu.Lock()
defer mu.Unlock()
m["key"] = val
```

---

## 3. main.go — Entry Point & Routing

```go
var jwtSecret = []byte("super-secret-key-change-me")
```

`[]byte` is a slice of bytes. JWT signing requires bytes, not a string.
`[]byte("hello")` converts a string literal to bytes.

```go
func main() {
    mux := http.NewServeMux()
    ...
    http.ListenAndServe(":8080", mux)
}
```

`http.NewServeMux()` creates a **request multiplexer** — a router that maps
URL patterns to handler functions.

`http.ListenAndServe` starts the server. It blocks forever (or until the
process is killed). The first argument is the address to listen on.
`:8080` means "all network interfaces, port 8080".

### Route Registration

```go
mux.HandleFunc("POST /register", handleRegister)
```

Go 1.22 added method+path patterns directly:
- `"POST /register"` — only matches POST requests to `/register`.
- `"GET /rooms/"` — matches any GET request whose path starts with `/rooms/`
  (the trailing slash acts as a prefix wildcard).

```go
mux.HandleFunc("GET /rooms/", AuthMiddleware(routeRooms))
```

`AuthMiddleware(routeRooms)` wraps `routeRooms` — it returns a new handler
that checks auth first, then calls `routeRooms`. More on this in section 6.

### routeRooms — Manual Path Dispatch

Because Go's stdlib mux doesn't extract path parameters like `/rooms/{id}`,
we do it manually:

```go
func routeRooms(w http.ResponseWriter, r *http.Request) {
    path := strings.TrimSuffix(r.URL.Path, "/")
    parts := strings.Split(path, "/") // ["", "rooms", "123456"] or ["", "rooms", "123456", "join"]

    if len(parts) == 3 && r.Method == http.MethodGet {
        handleGetRoom(w, r)   // GET /rooms/{id}
        return
    }
    if len(parts) == 4 && parts[3] == "join" && r.Method == http.MethodPost {
        handleJoinRoom(w, r)  // POST /rooms/{id}/join
        return
    }
    http.NotFound(w, r)
}
```

`r.URL.Path` is the raw URL path string. We split it on `/` and check the
number of segments to decide which handler to call.

---

## 4. store.go — Data Structures & Concurrency

### The Models

```go
type User struct {
    ID       string
    Username string
    Password string
}
```

Simple struct. In production, you'd never store plain-text passwords — you'd
hash them with `bcrypt`. Kept simple here for learning.

```go
type Room struct {
    ID        string
    OwnerID   string
    GuestID   string
    Problem   *CFProblem      // pointer — nil until the battle starts
    Filters   ProblemFilters
    StartedAt time.Time
    Winner    string
}
```

`*CFProblem` is a pointer because it starts as `nil` (no problem yet) and
gets assigned later. A `time.Time` zero value is Jan 1, year 1 — also a
useful "not set yet" sentinel.

### The Store

```go
type Store struct {
    mu    sync.Mutex
    users map[string]*User
    rooms map[string]*Room
    queue []*User
}

var db = &Store{
    users: make(map[string]*User),
    rooms: make(map[string]*Room),
}
```

`var db = &Store{...}` creates one global store. The `&` gives us a pointer
to it, so all functions modify the same instance.

`make(map[string]*User)` initializes an empty map. Writing to a nil map
panics — always use `make`.

### Methods on Store

```go
func (s *Store) AddUser(u *User) {
    s.mu.Lock()
    defer s.mu.Unlock()
    s.users[u.Username] = u
}
```

`(s *Store)` is the **receiver** — it makes `AddUser` a method on `*Store`.
Think of it as `Store.AddUser(u)` called as `db.AddUser(u)`.

The `*` means it's a pointer receiver — changes to `s` affect the original.

### Matchmaking Queue

```go
func (s *Store) EnqueueUser(u *User) *User {
    s.mu.Lock()
    defer s.mu.Unlock()

    if len(s.queue) > 0 {
        opponent := s.queue[0]
        s.queue = s.queue[1:]  // remove first element
        return opponent
    }

    s.queue = append(s.queue, u)
    return nil
}
```

`s.queue[1:]` is a **slice expression** — it returns everything from index 1
onward, effectively removing the first element.

Returns `nil` when no opponent is found. The caller checks `if opponent == nil`.

---

## 5. handlers.go — HTTP Handlers

### Handler Signature

Every HTTP handler in Go has this exact signature:

```go
func myHandler(w http.ResponseWriter, r *http.Request)
```

- `w http.ResponseWriter` — you write the response into this (status code, headers, body).
- `r *http.Request` — contains everything about the incoming request (method, URL, headers, body).

### Helper Functions

```go
func jsonOK(w http.ResponseWriter, data any) {
    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(data)
}
```

`w.Header().Set(...)` must be called **before** writing the body.
`json.NewEncoder(w).Encode(data)` serializes `data` to JSON and writes it
directly to `w`. The `any` type means it accepts any value.

```go
func jsonError(w http.ResponseWriter, msg string, code int) {
    w.Header().Set("Content-Type", "application/json")
    w.WriteHeader(code)   // e.g. 400, 401, 404
    json.NewEncoder(w).Encode(map[string]string{"error": msg})
}
```

`w.WriteHeader(code)` sets the HTTP status code. If you don't call it,
Go defaults to `200 OK`. It must be called before writing the body.

`map[string]string{"error": msg}` creates an inline map — useful for
one-off JSON objects without defining a struct.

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

`var body struct{...}` declares an **anonymous struct** — a struct defined
inline without a name. Useful when you only need the type once.

The `` `json:"username"` `` part is a **struct tag** — it tells the JSON
decoder to map the key `"username"` in the JSON to the `Username` field.
Without tags, Go uses the field name as-is (case-insensitive match).

`json.NewDecoder(r.Body).Decode(&body)` reads from the request body stream
and fills `body`. We pass `&body` (pointer) so Decode can modify it.

### Creating a JWT Token

```go
claims := jwt.RegisteredClaims{
    Subject:   user.Username,
    ExpiresAt: jwt.NewNumericDate(time.Now().Add(24 * time.Hour)),
}
token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
tokenStr, err := token.SignedString(jwtSecret)
```

`jwt.RegisteredClaims` is a standard struct from the JWT spec.
`Subject` is where we store who this token belongs to (username).
`ExpiresAt` sets when the token stops being valid.

`jwt.SigningMethodHS256` is HMAC-SHA256 — a symmetric signing algorithm.
The same secret is used to sign and to verify.

### handleJoinRoom — Extracting Path Params

```go
parts := strings.Split(r.URL.Path, "/")
// r.URL.Path = "/rooms/123456/join"
// parts = ["", "rooms", "123456", "join"]
roomID := parts[2]
```

This is the manual approach to path parameters. Libraries like `gorilla/mux`
or `chi` handle this automatically, but doing it by hand shows you what's
really happening.

---

## 6. middleware.go — Auth Middleware & Context

### What is Middleware?

Middleware is a function that wraps a handler to run code before (or after) it.

```
Request → AuthMiddleware → handleCreateRoom → Response
```

Without middleware you'd have to repeat the auth check in every handler.

### Implementation

```go
func AuthMiddleware(next http.HandlerFunc) http.HandlerFunc {
    return func(w http.ResponseWriter, r *http.Request) {
        // ... check token ...
        // if valid:
        next(w, r)   // call the real handler
    }
}
```

`AuthMiddleware` takes a handler and returns a **new handler** (a closure).
The returned function is what actually runs when a request arrives.

A **closure** is a function that captures variables from its surrounding scope.
Here it captures `next`, the original handler.

### Reading the Header

```go
authHeader := r.Header.Get("Authorization")
// e.g. "Bearer eyJhbGciOiJIUzI1NiIsInR5..."

parts := strings.SplitN(authHeader, " ", 2)
// ["Bearer", "eyJhbGciOiJIUzI1NiIsInR5..."]
tokenStr := parts[1]
```

`strings.SplitN(..., 2)` splits into at most 2 parts — safe even if the
token itself contains spaces.

### Parsing the JWT

```go
claims := &jwt.RegisteredClaims{}
token, err := jwt.ParseWithClaims(tokenStr, claims, func(t *jwt.Token) (interface{}, error) {
    return jwtSecret, nil
})
```

The third argument is a **key function** — a callback that returns the secret
used to verify the signature. It receives the parsed (but not yet verified)
token so you could use different secrets per token if needed.

### Passing Data via Context

```go
ctx := context.WithValue(r.Context(), userKey, claims.Subject)
next(w, r.WithContext(ctx))
```

`context.WithValue` attaches a key-value pair to the request context.
`r.WithContext(ctx)` returns a new request with that context attached.

The handler retrieves it with:

```go
func currentUser(r *http.Request) string {
    username, _ := r.Context().Value(userKey).(string)
    return username
}
```

`.(string)` is a **type assertion** — it extracts the value as a string.
The `_` discards the second return value (a bool indicating success).

We use a custom type `contextKey` for the key to avoid collisions:

```go
type contextKey string
const userKey contextKey = "user"
```

If we used a plain `"user"` string as the key, another package might
accidentally overwrite it. A custom type prevents that.

---

## 7. codeforces.go — Calling an External API

### Making the HTTP Request

```go
resp, err := http.Get(url)
if err != nil {
    return nil, fmt.Errorf("codeforces API error: %w", err)
}
defer resp.Body.Close()
```

`http.Get` sends a GET request and returns a `*http.Response`.

`defer resp.Body.Close()` schedules the body to be closed when the function
returns. The body is an open network stream — always close it to free
the connection. `defer` guarantees this even if the function panics.

`fmt.Errorf("...: %w", err)` creates a new error that **wraps** the original.
The `%w` verb allows callers to unwrap and inspect the original error.

### Decoding the Response

```go
var result cfProblemsResponse
if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
    return nil, fmt.Errorf("decode error: %w", err)
}
```

Same pattern as reading a request body — `json.NewDecoder` reads from any
`io.Reader`. `resp.Body` implements `io.Reader`, so it works directly.

### Filtering

```go
var matched []CFProblem
for _, p := range result.Result.Problems {
    if p.Rating == 0 { continue }
    if filters.MinRating > 0 && p.Rating < filters.MinRating { continue }
    if filters.MaxRating > 0 && p.Rating > filters.MaxRating { continue }
    matched = append(matched, p)
}
```

`for _, p := range slice` iterates over a slice. `_` discards the index.
`append` adds to a slice; you must assign the result back (`matched = append(...)`).

### Picking a Random Problem

```go
pick := matched[rand.Intn(len(matched))]
```

`rand.Intn(n)` returns a random integer in `[0, n)`. Used as an index.
In Go 1.20+, the global `rand` is automatically seeded — no `rand.Seed` needed.

---

## 8. How HTTP Works in Go

When a request arrives, Go's `net/http` package:

1. Accepts the TCP connection.
2. Parses the HTTP request line (`POST /login HTTP/1.1`), headers, and body.
3. Finds the matching handler in the mux.
4. Spawns a **goroutine** and calls your handler in it.
5. Your handler writes to `w` — Go buffers and sends the response.

Every request runs concurrently. That's why the mutex in `store.go` matters:
two requests could call `db.AddUser` at the same moment.

### Status Codes You'll See

| Code | Meaning |
|------|---------|
| 200 | OK — default success |
| 400 | Bad Request — the client sent invalid data |
| 401 | Unauthorized — missing or invalid token |
| 404 | Not Found — route or resource doesn't exist |
| 409 | Conflict — e.g., username already taken |
| 503 | Service Unavailable — downstream API failed |

---

## 9. How JWT Auth Works

JWT = JSON Web Token. It's a string of three base64-encoded parts:

```
header.payload.signature
```

- **header**: algorithm used (`HS256`)
- **payload**: the claims (`subject`, `expiresAt`, etc.)
- **signature**: `HMAC(header + "." + payload, secret)`

Anyone can read the header and payload (they're just base64). But only the
server can produce a valid signature, because only it knows the secret.

**Flow in this app:**

```
1. Client sends POST /login with username+password
2. Server verifies password
3. Server signs a token: { subject: "ali", expiresAt: tomorrow }
4. Client stores the token

5. Client sends POST /rooms with header: Authorization: Bearer <token>
6. AuthMiddleware verifies signature + expiry
7. Extracts "ali" from Subject
8. Passes "ali" to the handler via context
```

The server never stores tokens. It just checks the signature on every request.

---

## 10. Request Flow End to End

Let's trace `POST /rooms` from start to finish:

```
1. mux.HandleFunc("POST /rooms", AuthMiddleware(handleCreateRoom))
   — at startup, we register this route

2. Request arrives: POST /rooms
   Body: {"minRating": 1200, "maxRating": 1600, "tag": "dp"}
   Header: Authorization: Bearer eyJ...

3. mux matches "POST /rooms" → calls AuthMiddleware(handleCreateRoom)

4. AuthMiddleware runs:
   - reads Authorization header
   - parses JWT, checks signature and expiry
   - extracts username "ali" from claims.Subject
   - calls context.WithValue to attach "ali" to the request
   - calls handleCreateRoom(w, r) with the modified request

5. handleCreateRoom runs:
   - calls currentUser(r) → reads "ali" from context
   - decodes request body into ProblemFilters{}
   - calls db.GetUser("ali") to get the User struct
   - creates a Room with a random ID
   - calls db.AddRoom(room)
   - writes JSON response: { roomId: "...", inviteLink: "/rooms/.../join" }

6. net/http sends the response back to the client
```

---

## Key Takeaways

| Concept | Where |
|---|---|
| Structs and methods | `store.go` |
| Maps and pointers | `store.go` |
| Mutex for concurrency safety | `store.go` — `sync.Mutex` |
| HTTP handlers | `handlers.go` — `func(w, r)` |
| Reading JSON body | `handlers.go` — `json.NewDecoder` |
| Writing JSON response | `handlers.go` — `json.NewEncoder` |
| Middleware pattern | `middleware.go` — function returning function |
| Context for passing values | `middleware.go` — `context.WithValue` |
| Calling external HTTP API | `codeforces.go` — `http.Get` + `defer Body.Close` |
| Error wrapping | `codeforces.go` — `fmt.Errorf("%w", err)` |
| JWT creation and parsing | `handlers.go` + `middleware.go` |
