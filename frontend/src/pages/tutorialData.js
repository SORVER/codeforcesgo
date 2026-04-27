export const tutorialChapters = [
  {
    id: 'intro',
    title: '1. Project Structure',
    content: `Every file in this Go backend starts with \`package main\`. This means they are all part of the same program. Go compiles them together into one binary.\n\nThis makes it incredibly easy to navigate without complex dependency injection or circular dependencies. You just write the functions and call them.`,
    code: `backend/
  main.go         ← starts the server, registers all routes
  store.go        ← in-memory database (structs + maps)
  handlers.go     ← functions that handle each HTTP request
  middleware.go   ← wraps handlers to check auth before they run
  codeforces.go   ← fetches problems from the Codeforces public API
  go.mod          ← declares the module name and dependencies
  go.sum          ← checksums for downloaded packages`,
    language: 'plaintext'
  },
  {
    id: 'basics',
    title: '2. Go Basics: Variables & Functions',
    content: `Go is statically typed, but uses type inference with \`:=\` to keep things brief.\n\nFunctions can return multiple values. The convention is to return \`(value, error)\`. If there's no error, return \`nil\` as the error.`,
    code: `name := "ali"           // short declaration, type inferred
var age int = 22        // explicit type
const secret = "abc"    // constant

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
}`,
    language: 'go'
  },
  {
    id: 'structs',
    title: '3. Structs, Pointers & Maps',
    content: `Since you're coming from C++, here's how Go compares:\n\n**Structs:** Go structs are very similar to C++ structs/classes, but there is no inheritance. Instead, Go uses composition. By default, structs have no methods inside them; methods are defined separately using a "receiver".\n\n**Pointers:** Like C++, Go has pointers (\`*Type\` and \`&value\`). However, Go has **no pointer arithmetic** (you can't do \`ptr++\`). The dot operator (\`.\`) automatically dereferences pointers for you, so you don't need the \`->\` operator like in C++.\n\n**Maps:** Think of a Go map like \`std::unordered_map\` in C++. However, in Go, maps must be initialized using the \`make()\` function before you can insert into them. If you declare a map without \`make()\`, it starts as \`nil\` and writing to it will crash your program. When looking up a value in a map, it can return two values: the value itself and a boolean indicating if the key exists.`,
    code: `type User struct {
    ID       string
    Username string
}

// m is like std::unordered_map<std::string, User*>
m := make(map[string]*User)

// Insert into the map
m["ali"] = &User{Username: "ali"}

// Lookup: returns value and a boolean 'exists'
user, exists := m["ali"]  
if exists {
    // Notice we use '.' instead of '->'
    // Go automatically dereferences the pointer!
    fmt.Println(user.Username)
}`,
    language: 'go'
  },
  {
    id: 'concurrency',
    title: '4. Goroutines & Concurrency',
    content: `Go runs each HTTP request in its own **goroutine** (a lightweight thread).\n\nBecause multiple goroutines can run at the same time, if two requests both try to write to the same map you get a **race condition**. The solution is a **mutex** (mutual exclusion lock).`,
    code: `var mu sync.Mutex

// Only one goroutine can pass this at a time
mu.Lock()

// defer runs Unlock when the function returns, 
// even if a panic occurs later in the function.
defer mu.Unlock()

m["key"] = val  // safe now`,
    language: 'go'
  },
  {
    id: 'routing',
    title: '5. main.go — Entry Point & Routing',
    content: `\`http.NewServeMux()\` creates a **request multiplexer** — a router that maps URL patterns to handler functions.\n\nGo 1.22 added HTTP methods directly in the path pattern (e.g. \`"POST /register"\`).\n\n\`http.ListenAndServe\` starts the server and blocks forever.`,
    code: `func main() {
    mux := http.NewServeMux()
    
    // Exact match for POST /register
    mux.HandleFunc("POST /register", handleRegister)
    
    // Prefix match for GET /rooms/
    // AuthMiddleware checks auth before routing
    mux.HandleFunc("GET /rooms/", AuthMiddleware(routeRooms))
    
    http.ListenAndServe(":8080", mux)
}`,
    language: 'go'
  },
  {
    id: 'store',
    title: '6. store.go — The Database',
    content: `Our app uses an in-memory store. The \`&Store\` gives us a pointer to it, so all functions modify the same global instance.\n\nMethods in Go are just functions with a **receiver** argument (like \`(s *Store)\`). This makes \`AddUser\` a method on the Store struct.`,
    code: `type Store struct {
    mu    sync.Mutex
    users map[string]*User
    rooms map[string]*Room
    queue []*User
}

var db = &Store{
    users: make(map[string]*User),
    rooms: make(map[string]*Room),
}

// Method with a pointer receiver
func (s *Store) AddUser(u *User) {
    s.mu.Lock()
    defer s.mu.Unlock()
    s.users[u.Username] = u
}`,
    language: 'go'
  },
  {
    id: 'handlers',
    title: '7. handlers.go — HTTP Handlers',
    content: `Every HTTP handler in Go has the exact signature: \`func(w http.ResponseWriter, r *http.Request)\`.\n\nTo parse JSON, we use \`json.NewDecoder()\` to read directly from the request stream without loading the whole body into memory first.\n\nTo write JSON, we must set the \`Content-Type\` and status code **before** writing the body.`,
    code: `func handleRegister(w http.ResponseWriter, r *http.Request) {
    // Anonymous struct to hold incoming data
    var body struct {
        Username string \`json:"username"\`
        Password string \`json:"password"\`
    }
    
    if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
        // Send a 400 Bad Request
        w.WriteHeader(http.StatusBadRequest)
        json.NewEncoder(w).Encode(map[string]string{"error": "bad request"})
        return
    }
    
    // Process registration...
}`,
    language: 'go'
  },
  {
    id: 'middleware',
    title: '8. middleware.go — Auth & Context',
    content: `Middleware is a function that wraps a handler to run code before (or after) it.\n\nIt parses the JWT token from the \`Authorization\` header. If valid, it extracts the username and passes it to the next handler using the request's **Context**.\n\nA custom type \`contextKey\` is used to prevent accidental collisions with other packages using the same context.`,
    code: `type contextKey string
const userKey contextKey = "user"

func AuthMiddleware(next http.HandlerFunc) http.HandlerFunc {
    return func(w http.ResponseWriter, r *http.Request) {
        tokenStr := extractToken(r)
        
        claims := &jwt.RegisteredClaims{}
        // ... verify token signature ...
        
        // Attach username to the request context
        ctx := context.WithValue(r.Context(), userKey, claims.Subject)
        
        // Call the real handler with the new context
        next(w, r.WithContext(ctx))
    }
}`,
    language: 'go'
  },
  {
    id: 'external-api',
    title: '9. codeforces.go — External APIs',
    content: `Calling external APIs is simple with \`http.Get()\`. \n\nAlways use \`defer resp.Body.Close()\` to ensure the network connection is freed when you're done, even if the function panics or returns early.\n\nWe also use \`fmt.Errorf("%w", err)\` to wrap the original error, allowing higher-level functions to inspect what went wrong.`,
    code: `func fetchProblems() ([]CFProblem, error) {
    url := "https://codeforces.com/api/problemset.problems"
    
    resp, err := http.Get(url)
    if err != nil {
        return nil, fmt.Errorf("codeforces API error: %w", err)
    }
    // Ensures the connection is closed later
    defer resp.Body.Close()

    var result cfProblemsResponse
    if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
        return nil, fmt.Errorf("decode error: %w", err)
    }
    
    return result.Result.Problems, nil
}`,
    language: 'go'
  },
  {
    id: 'terminal',
    title: '10. Testing the API in Terminal',
    content: `Now that you understand the code, you can run the server with \`go run .\` inside the backend folder.\n\nYou can interact with the API using cURL commands. First, register and login to get a JWT token. Then, use that token in the \`Authorization\` header to create a room.`,
    code: `# Start the server
cd backend
go run .

# In another terminal, register a user
curl -s -X POST http://localhost:8080/register \\
  -H "Content-Type: application/json" \\
  -d '{"username":"player1","password":"pass1"}'

# Login to get a token
curl -s -X POST http://localhost:8080/login \\
  -H "Content-Type: application/json" \\
  -d '{"username":"player1","password":"pass1"}'`,
    language: 'bash',
    isTerminal: true
  }
];
