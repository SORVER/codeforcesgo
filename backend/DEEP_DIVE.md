# Go Backend — Deep Dive for NestJS & C++ Developers

This document assumes you know:
- **C++**: pointers, memory, structs, templates, namespaces, compilation
- **NestJS**: modules, controllers, services, decorators, guards, DI container

Every concept in this codebase is explained by comparing it to what you already know.

---

## Table of Contents

1. [The Mental Model Shift](#1-the-mental-model-shift)
2. [Packages vs Namespaces vs NestJS Modules](#2-packages-vs-namespaces-vs-nestjs-modules)
3. [Types: Structs, Interfaces, Pointers](#3-types-structs-interfaces-pointers)
4. [Error Handling — No Exceptions](#4-error-handling--no-exceptions)
5. [Interfaces — The Go Way](#5-interfaces--the-go-way)
6. [Goroutines vs Threads vs Node.js Event Loop](#6-goroutines-vs-threads-vs-nodejs-event-loop)
7. [The HTTP Server](#7-the-http-server)
8. [Middleware — Functions Wrapping Functions](#8-middleware--functions-wrapping-functions)
9. [Controller / Service / Repository](#9-controller--service--repository)
10. [Dependency Injection Without a Framework](#10-dependency-injection-without-a-framework)
11. [database/sql — Raw SQL Without an ORM](#11-databasesql--raw-sql-without-an-orm)
12. [JWT & Authentication](#12-jwt--authentication)
13. [Concurrency: Mutex and the Race Condition Problem](#13-concurrency-mutex-and-the-race-condition-problem)
14. [Request Lifecycle End to End](#14-request-lifecycle-end-to-end)
15. [What Go Deliberately Does Not Have](#15-what-go-deliberately-does-not-have)

---

## 1. The Mental Model Shift

### Coming from C++

C++ and Go are both compiled, statically typed, and close to the metal. But they solve problems very differently:

| | C++ | Go |
|---|---|---|
| Memory | Manual (`new`/`delete`) | Garbage collected |
| Concurrency | `std::thread`, mutex, atomic | Goroutines (lightweight threads built in) |
| Error handling | Exceptions (`throw`/`catch`) | Return values `(T, error)` |
| Compilation | Headers + translation units | Packages, single binary |
| Generics | Templates (compile-time) | Generics (Go 1.18+), rarely used |
| OOP | Classes, inheritance, virtual | Structs + interfaces, no inheritance |
| Build | CMake, Makefiles | `go build`, `go run` — one command |

Go throws away most of C++'s complexity on purpose. No header files. No manual memory. No exceptions. No classes. Simpler — but you have to rethink how you structure code.

### Coming from NestJS

NestJS is a framework. It gives you:
- A DI container
- Decorators that wire everything
- Modules that encapsulate features
- Lifecycle hooks, guards, interceptors, pipes

Go is a **language**, not a framework. The stdlib is rich enough to build production HTTP servers with zero dependencies. In this project:

| NestJS | Go equivalent (in this codebase) |
|---|---|
| `@Controller()` | `controller/` package — plain structs with methods |
| `@Injectable()` | Nothing — we just pass dependencies as constructor args |
| `@Module({ imports })` | `main.go` — manual wiring |
| `@Get()`, `@Post()` | `mux.HandleFunc("GET /path", handler)` |
| `@UseGuards(AuthGuard)` | `auth(handler)` — middleware wrapping |
| `@Body()` | `json.NewDecoder(r.Body).Decode(&body)` |
| `HttpException` | `service.ErrNotFound`, `service.ErrForbidden`, etc. |
| Interceptors | Middleware functions |
| Pipes | Manual validation in handlers |
| `app.listen(3000)` | `http.ListenAndServe(":8080", mux)` |

---

## 2. Packages vs Namespaces vs NestJS Modules

### C++ Namespaces

In C++ you use namespaces to avoid name collisions and organize code:
```cpp
namespace repository {
    class UserRepository { ... };
}
// usage:
repository::UserRepository repo;
```
Namespaces are just name scopes — they don't enforce file structure.

### NestJS Modules

NestJS modules explicitly declare what they provide and what they import:
```typescript
@Module({
  providers: [UserService, UserRepository],
  exports: [UserService],
})
export class UserModule {}
```
The framework reads these at runtime and manages the dependency graph.

### Go Packages

Go packages are **directories**. Every `.go` file in a directory belongs to the same package. The package name is declared at the top of each file:

```go
// file: repository/user_repository.go
package repository   // ← this file belongs to the "repository" package
```

Rules:
- All files in `repository/` must declare `package repository`
- A package is imported by its **module path**, not just its name
- There is no explicit "module" class or decorator — the directory IS the module
- Circular imports are a **compile error** in Go (unlike C++ where you can hack around it with forward declarations)

```go
// main.go — import by full path
import "codeforcesgo/backend/repository"

// then use it:
repo := repository.NewUserRepository(db)
```

The module path `codeforcesgo/backend` is declared in `go.mod`. Everything after that is a directory path.

**Key difference from NestJS**: Go packages don't have a runtime registry. There's no `ModuleRef` or `container.get()`. Dependencies are just passed as function arguments at startup.

---

## 3. Types: Structs, Interfaces, Pointers

### Structs

Go structs look like C structs but behave more like lightweight C++ classes without inheritance:

```go
// Go
type User struct {
    ID       string
    Username string
    Password string
}
```

```cpp
// C++ equivalent
struct User {
    std::string id;
    std::string username;
    std::string password;
};
```

```typescript
// TypeScript/NestJS equivalent
export class User {
    id: string;
    username: string;
    password: string;
}
```

### Methods on Structs

In C++ you define methods inside the class body. In Go, methods are defined outside the struct using a **receiver**:

```go
// Go — method defined outside the struct
type AuthService struct {
    users repository.UserRepository
}

func (s *AuthService) Register(username, password string) error {
    // s is like "this" in C++ or NestJS
}
```

```cpp
// C++ equivalent
class AuthService {
public:
    void Register(std::string username, std::string password);
private:
    UserRepository* users;
};
void AuthService::Register(...) { ... }
```

`(s *AuthService)` is called the **receiver**. The `*` means it's a **pointer receiver** — mutations to `s` affect the original struct. Without `*` you'd get a copy.

### Pointers — Familiar but Simpler

Go pointers work like C++ pointers but without pointer arithmetic:

```go
user := User{Username: "ali"}  // value (stack or heap, Go decides)
ptr  := &user                  // pointer to user
ptr.Username = "mo"            // dereference is automatic, no ->
fmt.Println(user.Username)     // "mo"
```

```cpp
// C++ equivalent
User user{"ali"};
User* ptr = &user;
ptr->username = "mo";  // must use -> in C++
```

Go doesn't have `->`. You use `.` for both values and pointers — the compiler handles dereferencing.

**When to use pointers in Go:**

```go
// Use a pointer when:
// 1. You need to modify the original
func (s *Store) AddUser(u *User) { s.users[u.Username] = u }

// 2. The struct is large (avoid copying)
func processRoom(r *Room) { ... }

// 3. nil means "not found" (like nullptr in C++)
func (r *repo) GetByID(id string) (*Room, error) {
    // returns nil, nil if not found
}
```

### Struct Tags

Struct tags are metadata attached to fields, read at runtime via reflection. You use them for JSON serialization:

```go
type ProblemFilters struct {
    MinRating int    `json:"minRating"`
    MaxRating int    `json:"maxRating"`
    Tag       string `json:"tag"`
}
```

This is similar to NestJS decorators but simpler — just a string in backticks. The `encoding/json` package reads these tags to map between JSON keys and Go field names.

Without tags:
- Go uses the field name as-is → `MinRating` in JSON
- With `json:"minRating"` → `minRating` in JSON (camelCase)
- With `json:"-"` → field is completely ignored in JSON

---

## 4. Error Handling — No Exceptions

This is the biggest mindset change coming from both C++ and NestJS.

### C++ way
```cpp
try {
    auto user = repo.getByUsername(username);
} catch (const NotFoundException& e) {
    // handle
} catch (const std::exception& e) {
    // handle
}
```

### NestJS way
```typescript
@Get(':id')
async getRoom(@Param('id') id: string) {
    const room = await this.roomService.getRoom(id);
    if (!room) throw new NotFoundException('room not found');
    return room;
}
```

### Go way — errors are return values

```go
room, err := s.rooms.GetByID(id)
if err != nil {
    return nil, err  // propagate up
}
if room == nil {
    return nil, fmt.Errorf("%w: room not found", ErrNotFound)
}
return room, nil
```

There are **no exceptions** in Go (there's `panic`/`recover` but it's for truly unrecoverable situations, not normal flow). Every function that can fail returns `(value, error)`.

**Why this is actually good:**
- Every error is visible at the call site — you can't miss them
- No hidden control flow (exceptions can jump anywhere in the call stack)
- The compiler forces you to handle or explicitly ignore errors

**The `error` type** is just an interface:
```go
type error interface {
    Error() string
}
```

Anything that has an `Error() string` method satisfies it.

### Typed errors with `fmt.Errorf` + `%w`

In this codebase we define sentinel errors:
```go
// service/errors.go
var ErrNotFound  = errors.New("not found")
var ErrForbidden = errors.New("forbidden")
```

And wrap them with context:
```go
return nil, fmt.Errorf("%w: room %s does not exist", ErrNotFound, id)
```

The `%w` verb **wraps** the original error. The caller can then use `errors.Is()` to check what kind of error it is, regardless of the message:

```go
// controller/helpers.go
func httpError(w http.ResponseWriter, err error) {
    switch {
    case errors.Is(err, service.ErrNotFound):
        jsonError(w, err.Error(), 404)  // unwraps through the chain
    case errors.Is(err, service.ErrForbidden):
        jsonError(w, err.Error(), 403)
    }
}
```

`errors.Is(err, ErrNotFound)` returns true even if `err` is
`fmt.Errorf("%w: room xyz", ErrNotFound)` — it unwraps the chain.

This is the Go equivalent of NestJS's `HttpException` hierarchy, but without any framework.

---

## 5. Interfaces — The Go Way

### C++ interfaces (pure virtual classes)
```cpp
class UserRepository {
public:
    virtual User* GetByUsername(std::string username) = 0;
    virtual ~UserRepository() = default;
};

class SqliteUserRepository : public UserRepository {
public:
    User* GetByUsername(std::string username) override { ... }
};
```

### TypeScript interfaces
```typescript
interface UserRepository {
    getByUsername(username: string): Promise<User | null>;
}

@Injectable()
class SqliteUserRepository implements UserRepository {
    getByUsername(username: string) { ... }
}
```

### Go interfaces — implicit satisfaction

The crucial difference: **Go interfaces are satisfied implicitly**. No `implements` keyword. No inheritance. If a type has the required methods, it satisfies the interface automatically.

```go
// Define the interface
type UserRepository interface {
    Create(u *models.User) error
    GetByUsername(username string) (*models.User, error)
}

// sqliteUserRepository satisfies UserRepository automatically
// because it has both methods. No declaration needed.
type sqliteUserRepository struct {
    db *sql.DB
}

func (r *sqliteUserRepository) Create(u *models.User) error { ... }
func (r *sqliteUserRepository) GetByUsername(username string) (*models.User, error) { ... }
```

This means:
- You can define an interface **after** writing the implementation
- Third-party types can satisfy your interface without modifying them
- Testing is easy — write a mock struct with the same methods

### Why interfaces matter here

`AuthService` is declared as:
```go
type AuthService struct {
    users repository.UserRepository  // ← interface, not concrete type
}
```

This means you can swap the storage without changing `AuthService` at all:

```go
// Production: SQLite
userRepo := repository.NewUserRepository(db)

// Testing: in-memory mock
type mockUserRepo struct { users map[string]*models.User }
func (m *mockUserRepo) Create(u *models.User) error { m.users[u.Username] = u; return nil }
func (m *mockUserRepo) GetByUsername(u string) (*models.User, error) { return m.users[u], nil }
// mockUserRepo satisfies UserRepository because it has both methods
```

---

## 6. Goroutines vs Threads vs Node.js Event Loop

### C++ threads
```cpp
#include <thread>
std::thread t([]{ doWork(); });
t.join();
```
OS threads are heavy — ~1MB stack each, expensive to create, limited count.

### Node.js Event Loop (NestJS)
Node.js is **single-threaded** with an event loop. Async I/O is handled by libuv under the hood. `async/await` doesn't create threads — it registers callbacks and the event loop runs them when I/O is ready.

```typescript
// Runs on the single Node.js thread
async getRoom(id: string) {
    const room = await this.db.findOne(id);  // pauses here, event loop continues
    return room;
}
```

### Go Goroutines

Go's HTTP server **spawns a goroutine for every request**. Goroutines are:
- **Lightweight** — ~2KB stack (grows automatically, vs 1MB for OS threads)
- **Multiplexed** by the Go scheduler onto OS threads (M:N threading)
- **Created** with just the `go` keyword

```go
// The Go HTTP server essentially does this for every request:
go handleRequest(conn)
```

You don't write `go` for HTTP handlers — the framework does it. But you need to know it's happening because **multiple goroutines run at the same time**, which creates race conditions.

```
Request 1: goroutine A ──────────────────────────────►
Request 2:      goroutine B ─────────────────────────►
Request 3:           goroutine C ────────────────────►
```

All three goroutines may execute simultaneously on different CPU cores. If they all write to the same map — data corruption.

**Node.js doesn't have this problem** because it's single-threaded. **C++ threads have the same problem** and you solve it the same way: mutexes.

---

## 7. The HTTP Server

### NestJS
```typescript
const app = await NestFactory.create(AppModule);
await app.listen(3000);
// NestJS reads decorators, builds DI container, registers routes
```

### Go
```go
mux := http.NewServeMux()
mux.HandleFunc("POST /login", authCtrl.Login)

server := &http.Server{
    Addr:         ":8080",
    Handler:      mux,
    ReadTimeout:  5 * time.Second,
    WriteTimeout: 15 * time.Second,
}
server.ListenAndServe()
```

`http.NewServeMux()` is Go's built-in router. It:
- Matches incoming requests against registered patterns
- Dispatches to the correct handler function
- Go 1.22 added method-qualified patterns: `"POST /login"` only matches POST requests

### Handler Functions

Every HTTP handler has exactly this signature — always, no exceptions:
```go
func(w http.ResponseWriter, r *http.Request)
```

- `w http.ResponseWriter` — write your response here (headers, status code, body)
- `r *http.Request` — everything about the incoming request

Compare to NestJS:
```typescript
// NestJS
@Post('/login')
login(@Body() body: LoginDto): Promise<{ token: string }> { ... }
// NestJS handles parsing the body, serializing the response, setting Content-Type

// Go — you do all of that manually
func (c *AuthController) Login(w http.ResponseWriter, r *http.Request) {
    var body struct { Username string `json:"username"` }
    json.NewDecoder(r.Body).Decode(&body)  // parse manually
    // ...
    w.Header().Set("Content-Type", "application/json")  // set header manually
    json.NewEncoder(w).Encode(map[string]string{"token": token})  // serialize manually
}
```

Go is more verbose than NestJS, but you see everything that's happening.

### The `http.Server` Struct and Why Timeouts Matter

Without timeouts, a slow or malicious client can hold a connection open indefinitely:

```go
server := &http.Server{
    ReadTimeout:  5 * time.Second,   // time to read the full request body
    WriteTimeout: 15 * time.Second,  // time to write the full response
    IdleTimeout:  60 * time.Second,  // time a keep-alive connection can be idle
}
```

In NestJS you'd configure this in the underlying HTTP adapter (Fastify or Express). In Go it's a first-class field on `http.Server`.

---

## 8. Middleware — Functions Wrapping Functions

### NestJS Middleware / Guards

```typescript
// Guard
@Injectable()
export class AuthGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
        const token = context.switchToHttp().getRequest().headers.authorization;
        // verify token...
        return true;
    }
}

// Applied with decorator
@UseGuards(AuthGuard)
@Get('/rooms/:id')
getRoom(@Param('id') id: string) { ... }
```

NestJS uses decorators + a DI container to attach guards. The framework calls `canActivate` before your handler.

### Go Middleware — Higher-Order Functions

Go has no decorators. Middleware is just a **function that takes a handler and returns a new handler**:

```go
// Type: func(http.HandlerFunc) http.HandlerFunc
func NewAuthMiddleware(jwtSecret []byte) func(http.HandlerFunc) http.HandlerFunc {
    return func(next http.HandlerFunc) http.HandlerFunc {   // ← returns a function
        return func(w http.ResponseWriter, r *http.Request) {  // ← that function IS the middleware
            // 1. Check auth
            token := r.Header.Get("Authorization")
            if !valid(token) {
                w.WriteHeader(401)
                return  // ← stop here, never call next
            }
            // 2. Call the real handler
            next(w, r)
        }
    }
}
```

This is a **closure** — the returned function "closes over" `jwtSecret` and `next`, capturing them even after `NewAuthMiddleware` returns.

**Usage:**
```go
auth := middleware.NewAuthMiddleware(jwtSecret)

// auth(roomCtrl.CreateRoom) returns a NEW handler:
//   request → auth check → roomCtrl.CreateRoom
mux.HandleFunc("POST /rooms", auth(roomCtrl.CreateRoom))
```

In C++ terms: it's like a function pointer to a function pointer, but with captured state (like a lambda with a capture list):
```cpp
// C++ rough equivalent
auto makeAuthMiddleware = [&jwtSecret](Handler next) -> Handler {
    return [&jwtSecret, next](Request& req, Response& res) {
        if (!validateToken(req.header("Authorization"), jwtSecret)) {
            res.status(401).send();
            return;
        }
        next(req, res);
    };
};
```

### Middleware Chaining

In `main.go`, middleware wraps from outside in:
```go
server.Handler = middleware.Logger(middleware.CORS(origin)(mux))
```

Reading inside out:
1. `mux` — the router
2. `middleware.CORS(origin)(mux)` — CORS wraps the mux
3. `middleware.Logger(...)` — Logger wraps CORS+mux

Every request passes through: `Logger → CORS → mux → auth (if route needs it) → handler`

### Context — Passing Data Between Middleware and Handler

When the auth middleware validates a token, it needs to tell the handler "this request belongs to user X". In NestJS you'd attach it to the request object. In Go, you use `context`:

```go
// In middleware — attach username to request context
ctx := context.WithValue(r.Context(), userKey, "ali")
next(w, r.WithContext(ctx))  // pass modified request to handler

// In handler — read it back
username := r.Context().Value(userKey).(string)  // "ali"
```

`context.WithValue` creates a **new context** with the key-value pair attached. `r.WithContext(ctx)` creates a new request with that context — the original is unchanged (Go values are immutable when you use this pattern).

The custom `contextKey` type prevents collisions:
```go
type contextKey string
const userKey contextKey = "username"
```

If you used a plain `string` key, another package could accidentally use `"username"` as a key and overwrite yours. A distinct type makes that impossible at compile time.

---

## 9. Controller / Service / Repository

This is the same three-layer architecture you'd use in NestJS. The difference is there's no framework enforcing it — it's just a convention enforced by import direction.

```
HTTP Request
     │
     ▼
┌─────────────┐
│ Controller  │  Knows: HTTP (parse body, status codes, JSON)
│             │  Does NOT know: SQL, business rules
└──────┬──────┘
       │ calls
       ▼
┌─────────────┐
│   Service   │  Knows: Business rules (can you join? is it full?)
│             │  Does NOT know: SQL, HTTP
└──────┬──────┘
       │ calls
       ▼
┌─────────────┐
│ Repository  │  Knows: SQL, SQLite
│             │  Does NOT know: HTTP, business rules
└─────────────┘
       │
       ▼
    SQLite
```

**The rule**: imports only go downward. Repository never imports Service. Service never imports Controller. This is enforced by Go's circular import check — if you try, it won't compile.

### Comparing the layers

**NestJS controller:**
```typescript
@Controller('rooms')
export class RoomController {
    constructor(private roomService: RoomService) {}

    @Post()
    @UseGuards(AuthGuard)
    async createRoom(@Body() dto: CreateRoomDto, @Request() req) {
        return this.roomService.createRoom(req.user.username, dto);
    }
}
```

**Go controller:**
```go
type RoomController struct {
    rooms *service.RoomService
}

func (c *RoomController) CreateRoom(w http.ResponseWriter, r *http.Request) {
    username := middleware.CurrentUser(r)   // equivalent of @Request() req.user

    var filters models.ProblemFilters
    json.NewDecoder(r.Body).Decode(&filters)  // equivalent of @Body() dto

    room, err := c.rooms.CreateRoom(username, filters)
    if err != nil {
        httpError(w, err)
        return
    }
    jsonOK(w, room)
}
```

Same responsibilities, no magic.

---

## 10. Dependency Injection Without a Framework

### NestJS DI

NestJS has an IoC container. You declare dependencies with `@Injectable()` and the framework resolves them at startup by reading metadata from decorators. You never call `new`:

```typescript
@Injectable()
class RoomService {
    constructor(
        private roomRepo: RoomRepository,  // ← injected by framework
        private userRepo: UserRepository,
    ) {}
}
```

### Go — Manual DI in `main.go`

Go has no DI container. You wire dependencies yourself in `main.go`:

```go
func main() {
    db, _ := appdb.Connect("./game.db")

    // Build from bottom up — each layer receives its dependencies
    userRepo := repository.NewUserRepository(db)    // needs db
    roomRepo := repository.NewRoomRepository(db)    // needs db

    authSvc  := service.NewAuthService(userRepo, jwtSecret)  // needs userRepo
    roomSvc  := service.NewRoomService(roomRepo, userRepo)   // needs both repos

    authCtrl := controller.NewAuthController(authSvc)  // needs authSvc
    roomCtrl := controller.NewRoomController(roomSvc)  // needs roomSvc
}
```

This is called the **constructor pattern** or **manual DI**. It's more verbose than NestJS but:
- You see the entire dependency graph in one place
- No reflection, no magic, no runtime overhead
- Compiler verifies all types match — can't forget a dependency

Think of it as C++'s approach to DI — explicit construction, pass dependencies through constructors.

### Why `NewXxx` functions instead of direct struct creation?

```go
// This would work but exposes internals:
repo := &repository.sqliteUserRepository{db: db}  // ERROR: unexported type

// The constructor function is the only way in:
repo := repository.NewUserRepository(db)  // ✓
```

`sqliteUserRepository` (lowercase `s`) is **unexported** — invisible outside its package. This is how Go enforces encapsulation. Callers only see the `UserRepository` interface they get back.

In C++ terms: the struct is `private`, the constructor is `public`.

---

## 11. database/sql — Raw SQL Without an ORM

### TypeORM (NestJS)
```typescript
@Entity()
class User {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ unique: true })
    username: string;
}

// Usage
const user = await this.userRepo.findOne({ where: { username } });
```

TypeORM reads decorators and generates SQL for you. You almost never write SQL.

### Go database/sql

Go's stdlib has `database/sql` — a generic SQL interface. You write SQL yourself:

```go
// Query a single row
var user models.User
err := db.QueryRow(
    `SELECT id, username, password FROM users WHERE username = ?`,
    username,
).Scan(&user.ID, &user.Username, &user.Password)
```

This is closer to how you'd use a SQL library in C++. You write the query, then **scan** the result into Go variables.

**Three key methods:**

```go
// 1. Exec — for INSERT, UPDATE, DELETE (no rows returned)
result, err := db.Exec(`INSERT INTO users (id, username) VALUES (?, ?)`, id, username)

// 2. QueryRow — for SELECT that returns exactly one row
row := db.QueryRow(`SELECT id FROM users WHERE username = ?`, username)
err  := row.Scan(&user.ID)

// 3. Query — for SELECT that returns multiple rows
rows, err := db.Query(`SELECT id, username FROM users`)
defer rows.Close()
for rows.Next() {
    var u models.User
    rows.Scan(&u.ID, &u.Username)
}
```

**Why `?` placeholders instead of string interpolation?**

```go
// NEVER do this — SQL injection vulnerability
db.Query("SELECT * FROM users WHERE username = '" + username + "'")

// Always use placeholders
db.QueryRow("SELECT * FROM users WHERE username = ?", username)
```

The `?` is a **parameterized query**. The database driver sends the query and the parameters separately — the parameter can never be interpreted as SQL. This is the same as prepared statements in C++ SQL libraries.

### Why we store JSON in SQLite

Our `Room` struct has complex fields: `Problem *CFProblem` and `Filters ProblemFilters`. SQLite doesn't have native JSON columns (its JSON1 extension does, but we keep it simple). We serialize them to strings:

```go
// Writing: Go struct → JSON string → SQLite TEXT column
b, _ := json.Marshal(room.Problem)
db.Exec(`UPDATE rooms SET problem_json = ?`, string(b))

// Reading: SQLite TEXT column → JSON string → Go struct
var problemJSON string
row.Scan(&problemJSON)
json.Unmarshal([]byte(problemJSON), &room.Problem)
```

---

## 12. JWT & Authentication

### NestJS approach
```typescript
// passport-jwt strategy
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
    validate(payload: JwtPayload) {
        return { username: payload.sub };  // attached to req.user
    }
}
// guard applied with @UseGuards(JwtAuthGuard)
```

NestJS uses Passport.js, a whole ecosystem of authentication strategies.

### Go approach — explicit

**Creating a token** (in `AuthService.Login`):
```go
claims := jwt.RegisteredClaims{
    Subject:   user.Username,           // who this token belongs to
    ExpiresAt: jwt.NewNumericDate(      // when it expires
        time.Now().Add(24 * time.Hour),
    ),
}
token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
signed, _ := token.SignedString(jwtSecret)
// signed = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhbGkiLCJleHAiOjE2..."}
```

A JWT is: `base64(header) + "." + base64(payload) + "." + HMAC(header+payload, secret)`

The secret is what makes it unforgeable. Anyone can decode the base64 and read the payload — it's not encrypted. But they can't create a valid signature without knowing the secret.

**Verifying a token** (in `middleware/auth.go`):
```go
claims := &jwt.RegisteredClaims{}
token, err := jwt.ParseWithClaims(tokenStr, claims, func(t *jwt.Token) (interface{}, error) {
    return jwtSecret, nil  // provide the secret for signature verification
})
if err != nil || !token.Valid {
    // reject
}
username := claims.Subject  // "ali"
```

`ParseWithClaims` does three things:
1. Decodes the base64 header and payload
2. Verifies the signature with the secret
3. Checks the expiry time

**The key function** (`func(t *jwt.Token) (interface{}, error)`) is a callback that returns the secret. It receives the token before verification so you could theoretically use different secrets per token (e.g. rotate keys). For simplicity we always return the same secret.

---

## 13. Concurrency: Mutex and the Race Condition Problem

### Why this is familiar from C++

In C++, if two threads write to the same `std::unordered_map` simultaneously:
```cpp
// Thread 1
users["ali"] = &user1;

// Thread 2 (simultaneously)
users["mo"] = &user2;

// Result: undefined behavior, possible crash
```

Go has the exact same problem. The matchmaking queue is a slice (`[]*models.User`) shared across all goroutines:

```go
type RoomService struct {
    queue []*models.User  // shared state — danger!
    mu    sync.Mutex
}
```

### The Mutex Solution

```go
func (s *RoomService) JoinMatchmaking(username string, ...) {
    // Lock: only ONE goroutine can pass this point at a time
    s.mu.Lock()

    // Check duplicates, dequeue opponent, or enqueue self
    // (safe because we hold the lock)
    var opponent *models.User
    if len(s.queue) > 0 {
        opponent = s.queue[0]
        s.queue = s.queue[1:]
    } else {
        s.queue = append(s.queue, user)
    }

    // Unlock: other goroutines can now enter
    s.mu.Unlock()

    // Now do the slow work (DB, Codeforces API) WITHOUT the lock held
    // This is important: holding a lock during I/O blocks all other requests
    if opponent != nil {
        problem, _ := codeforces.FetchProblem(filters)  // can take 500ms
        ...
    }
}
```

**Key rule**: hold the lock for as short a time as possible. If you hold it during a database query or HTTP call, every other request that needs the queue has to wait.

### `defer mu.Unlock()` — The Go Idiom

```go
s.mu.Lock()
defer s.mu.Unlock()  // runs when the function returns, even if it panics
```

`defer` schedules a function call to run when the surrounding function returns. This pattern guarantees the mutex is always released, even if the function returns early due to an error. It's equivalent to RAII in C++:

```cpp
// C++ RAII equivalent
std::lock_guard<std::mutex> lock(mu);  // unlocks automatically when lock goes out of scope
```

---

## 14. Request Lifecycle End to End

Let's trace `POST /rooms` through every layer:

```
Client sends:
  POST /rooms HTTP/1.1
  Authorization: Bearer eyJ...
  Content-Type: application/json
  {"minRating": 1200, "maxRating": 1600, "tag": "dp"}
```

**Step 1: TCP → Logger middleware**
```go
// middleware/logger.go
// Records start time, wraps ResponseWriter to capture status code
start := time.Now()
rw := &responseWriter{ResponseWriter: w, status: 200}
next.ServeHTTP(rw, r)
slog.Info("request", "method", "POST", "path", "/rooms", "status", 201, "duration", "3ms")
```

**Step 2: CORS middleware**
```go
// middleware/cors.go
w.Header().Set("Access-Control-Allow-Origin", "http://localhost:5173")
next.ServeHTTP(w, r)  // not an OPTIONS, so continue
```

**Step 3: ServeMux routing**
```go
// main.go
// "POST /rooms" matches → calls auth(roomCtrl.CreateRoom)
```

**Step 4: Auth middleware**
```go
// middleware/auth.go
authHeader := r.Header.Get("Authorization")  // "Bearer eyJ..."
// parse and verify JWT → Subject = "ali"
ctx := context.WithValue(r.Context(), userKey, "ali")
next(w, r.WithContext(ctx))  // pass to controller with username in context
```

**Step 5: Controller**
```go
// controller/room_controller.go
username := middleware.CurrentUser(r)  // "ali" — from context
var filters models.ProblemFilters
json.NewDecoder(r.Body).Decode(&filters)  // {minRating:1200, maxRating:1600, tag:"dp"}
room, err := c.rooms.CreateRoom("ali", filters)
if err != nil { httpError(w, err); return }
jsonOK(w, map[string]string{"roomId": room.ID, "inviteLink": "/rooms/.../join"})
```

**Step 6: Service**
```go
// service/room_service.go
user, _ := s.users.GetByUsername("ali")  // calls repository
room := &models.Room{
    ID:      uuid.New().String(),  // "f47ac10b-58cc-..."
    OwnerID: user.ID,
    Filters: filters,
}
s.rooms.Create(room)  // calls repository
return room, nil
```

**Step 7: Repository**
```go
// repository/room_repository.go
filtersJSON, _ := json.Marshal(room.Filters)  // `{"minRating":1200,...}`
db.Exec(
    `INSERT INTO rooms (id, owner_id, filters_json) VALUES (?, ?, ?)`,
    room.ID, room.OwnerID, string(filtersJSON),
)
// SQLite writes to game.db
```

**Step 8: Response flows back up**
```
Repository returns nil error
→ Service returns room, nil
→ Controller writes JSON: {"roomId":"f47ac10b...","inviteLink":"/rooms/f47ac10b.../join"}
→ Logger logs: POST /rooms 200 4.2ms
→ TCP sends response to client
```

---

## 15. What Go Deliberately Does Not Have

Understanding what Go omits is as important as what it includes.

### No class inheritance

```cpp
// C++ — you can do this
class Animal { virtual void speak() = 0; };
class Dog : public Animal { void speak() { cout << "woof"; } };
```

Go has no `extends`. Composition over inheritance:
```go
// Go — embed one struct in another
type Animal struct { Name string }
type Dog struct {
    Animal         // embedded — Dog gets Animal's fields and methods
    Breed string
}
d := Dog{Animal: Animal{Name: "Rex"}, Breed: "Husky"}
fmt.Println(d.Name)  // promoted field — works directly
```

### No generics abuse (mostly)

Go added generics in 1.18 but they're used sparingly. The standard library is mostly concrete types. You'll rarely see them in typical web services.

### No function overloading

```cpp
// C++ — same name, different signatures
void log(string s) { ... }
void log(int n) { ... }
```

Go doesn't allow this. Use different names or variadic functions.

### No `null` — just `nil` for pointers and interfaces

Go has `nil` for pointers, interfaces, slices, maps, and channels. But value types (int, string, struct) can never be nil. This eliminates many null pointer bugs common in C++.

### No `try`/`catch`

Already covered. Use `(value, error)` returns.

### No runtime DI container

No reflection-based wiring like NestJS. Explicit constructors in `main.go`.

### No implicit conversions

```go
var x int = 5
var y int64 = x  // compile error: cannot use int as int64
var y int64 = int64(x)  // must be explicit
```

C++ allows many implicit numeric conversions. Go forbids them all.

---

## Summary

| Concept | C++ | NestJS | Go (this project) |
|---|---|---|---|
| Types | Classes + structs | Classes + interfaces | Structs + interfaces |
| Methods | Inside class body | Inside class body | Receiver functions outside struct |
| OOP | Inheritance + virtual | Inheritance + decorators | Composition + implicit interfaces |
| Error handling | Exceptions | HttpException | `(value, error)` return values |
| Concurrency | std::thread + mutex | Single-threaded + async/await | Goroutines + sync.Mutex |
| HTTP routing | External library | Decorators | `http.ServeMux` |
| Middleware | External library | NestJS pipeline | Higher-order functions |
| DI | Manual or framework | IoC container | Manual constructors in main.go |
| Database | ORM or raw | TypeORM | database/sql (raw SQL) |
| Build | CMake / Makefile | tsc + webpack | `go build` |
| Package system | Namespaces + headers | NestJS Modules | Directories |
