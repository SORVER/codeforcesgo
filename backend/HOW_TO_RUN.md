# How to Run

## Prerequisites

Install Go (1.22 or newer): https://go.dev/dl/

Verify:
```bash
go version
# should print: go version go1.22.x ...
```

---

## Start the Server

```bash
cd backend
go run .
# Server running on http://localhost:8080
```

`go run .` compiles and runs all `.go` files in the current directory.
Leave this terminal open — the server stays running until you `Ctrl+C`.

---

## Test the API

Open a second terminal. All examples use `curl`.

### 1. Register two users

```bash
curl -s -X POST http://localhost:8080/register \
  -H "Content-Type: application/json" \
  -d '{"username":"player1","password":"pass1"}'

curl -s -X POST http://localhost:8080/register \
  -H "Content-Type: application/json" \
  -d '{"username":"player2","password":"pass2"}'
```

Expected response:
```json
{"message":"registered successfully"}
```

---

### 2. Login and get a token

```bash
curl -s -X POST http://localhost:8080/login \
  -H "Content-Type: application/json" \
  -d '{"username":"player1","password":"pass1"}'
```

Expected response:
```json
{"token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."}
```

Save the token — you'll need it for all other requests.

```bash
# Save it to a shell variable for convenience
TOKEN1=$(curl -s -X POST http://localhost:8080/login \
  -H "Content-Type: application/json" \
  -d '{"username":"player1","password":"pass1"}' | grep -o '"token":"[^"]*"' | cut -d'"' -f4)

TOKEN2=$(curl -s -X POST http://localhost:8080/login \
  -H "Content-Type: application/json" \
  -d '{"username":"player2","password":"pass2"}' | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
```

---

### 3. Player 1 creates a room

```bash
curl -s -X POST http://localhost:8080/rooms \
  -H "Authorization: Bearer $TOKEN1" \
  -H "Content-Type: application/json" \
  -d '{"minRating":1200,"maxRating":1600,"tag":"dp"}'
```

Expected response:
```json
{
  "inviteLink": "/rooms/1713612345678901234/join",
  "roomId": "1713612345678901234"
}
```

Save the room ID:
```bash
ROOM_ID="1713612345678901234"   # paste your actual room ID here
```

---

### 4. Player 2 joins the room via the invite link

```bash
curl -s -X POST http://localhost:8080/rooms/$ROOM_ID/join \
  -H "Authorization: Bearer $TOKEN2"
```

Expected response — the battle starts and a problem is returned:
```json
{
  "problemUrl": "https://codeforces.com/problemset/problem/1234/A",
  "problem": {
    "contestId": 1234,
    "index": "A",
    "name": "Some Problem Name",
    "rating": 1400,
    "tags": ["dp"]
  },
  "roomId": "...",
  "startedAt": "2024-04-20T12:00:00Z"
}
```

Both players open the `problemUrl` and race to solve it on Codeforces.

---

### 5. Check room state

```bash
curl -s http://localhost:8080/rooms/$ROOM_ID \
  -H "Authorization: Bearer $TOKEN1"
```

---

### 6. Matchmaking (random opponent)

Both players call this endpoint. The second one to call gets matched with the first.

Terminal 1 (player1):
```bash
curl -s -X POST http://localhost:8080/matchmaking \
  -H "Authorization: Bearer $TOKEN1" \
  -H "Content-Type: application/json" \
  -d '{"minRating":1000,"maxRating":1400}'
```
Response: `{"status":"waiting","message":"waiting for an opponent..."}`

Terminal 2 (player2):
```bash
curl -s -X POST http://localhost:8080/matchmaking \
  -H "Authorization: Bearer $TOKEN2" \
  -H "Content-Type: application/json" \
  -d '{}'
```
Response: matched immediately, returns room + problem.

---

## Filter Options

All fields are optional when creating a room or joining matchmaking.

| Field | Type | Example | Description |
|---|---|---|---|
| `minRating` | int | `1200` | Minimum problem rating |
| `maxRating` | int | `1600` | Maximum problem rating |
| `tag` | string | `"dp"` | Codeforces problem tag |

Common tags: `dp`, `graphs`, `greedy`, `math`, `binary search`, `trees`,
`implementation`, `brute force`, `strings`, `number theory`.

---

## Build a Binary (optional)

Instead of `go run .`, build a single executable:

```bash
go build -o server .
./server
```

---

## Endpoints Summary

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/register` | No | Create account |
| POST | `/login` | No | Get JWT token |
| POST | `/rooms` | Yes | Create a room with filters |
| GET | `/rooms/:id` | Yes | Get room state |
| POST | `/rooms/:id/join` | Yes | Join a room (starts battle) |
| POST | `/matchmaking` | Yes | Join random queue |
