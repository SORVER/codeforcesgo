package main

import (
	"log"
	"log/slog"
	"net/http"
	"os"
	"strings"
	"time"

	"codeforcesgo/backend/controller"
	appdb "codeforcesgo/backend/db"
	"codeforcesgo/backend/middleware"
	"codeforcesgo/backend/repository"
	"codeforcesgo/backend/service"

	"golang.org/x/time/rate"
)

func main() {
	// --- Config from environment variables ---
	jwtSecret := []byte(os.Getenv("JWT_SECRET"))
	if len(jwtSecret) == 0 {
		log.Fatal("JWT_SECRET environment variable is required")
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	frontendOrigin := os.Getenv("FRONTEND_ORIGIN")
	if frontendOrigin == "" {
		frontendOrigin = "http://localhost:5173" // Vite dev server default
	}

	dbPath := os.Getenv("DB_PATH")
	if dbPath == "" {
		dbPath = "./game.db"
	}

	// --- Database ---
	db, err := appdb.Connect(dbPath)
	if err != nil {
		log.Fatal("failed to connect to database:", err)
	}
	defer db.Close()

	// --- Dependency injection ---
	userRepo := repository.NewUserRepository(db)
	roomRepo := repository.NewRoomRepository(db)

	authSvc := service.NewAuthService(userRepo, jwtSecret)
	roomSvc := service.NewRoomService(roomRepo, userRepo)
	presenceSvc := service.NewPresenceService(userRepo)
	friendSvc := service.NewFriendService(db, userRepo, roomRepo, presenceSvc)

	profileSvc := service.NewProfileService(userRepo, roomRepo)

	authCtrl := controller.NewAuthController(authSvc)
	roomCtrl := controller.NewRoomController(roomSvc)
	presenceCtrl := controller.NewPresenceController(presenceSvc)
	friendCtrl := controller.NewFriendController(friendSvc)
	profileCtrl := controller.NewProfileController(profileSvc)

	auth := middleware.NewAuthMiddleware(jwtSecret)
	authLimit := middleware.RateLimit(rate.Every(12*time.Second), 5) // 5 per minute burst

	// --- Routes ---
	mux := http.NewServeMux()

	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"status":"ok"}`))
	})

	mux.HandleFunc("POST /register", authLimit(authCtrl.Register))
	mux.HandleFunc("POST /login", authLimit(authCtrl.Login))
	mux.HandleFunc("POST /email/verify", auth(authCtrl.EmailVerify))
	mux.HandleFunc("POST /email/resend", auth(authCtrl.EmailResend))
	mux.HandleFunc("GET /cf/challenge", auth(authCtrl.CFChallenge))
	mux.HandleFunc("POST /cf/verify", auth(authCtrl.CFVerify))
	mux.HandleFunc("POST /ping", auth(presenceCtrl.Ping))
	mux.HandleFunc("GET /online", auth(presenceCtrl.Online))
	mux.HandleFunc("POST /friends/request", auth(friendCtrl.SendRequest))
	mux.HandleFunc("POST /friends/accept", auth(friendCtrl.AcceptRequest))
	mux.HandleFunc("POST /friends/reject", auth(friendCtrl.RejectRequest))
	mux.HandleFunc("GET /friends", auth(friendCtrl.GetFriends))
	mux.HandleFunc("GET /friends/pending", auth(friendCtrl.GetPending))
	mux.HandleFunc("GET /profile/{username}", auth(profileCtrl.GetProfile))
	mux.HandleFunc("PUT /profile", auth(profileCtrl.UpdateProfile))
	mux.HandleFunc("POST /rooms", auth(roomCtrl.CreateRoom))
	mux.HandleFunc("POST /matchmaking", auth(roomCtrl.Matchmaking))
	mux.HandleFunc("GET /rooms/", auth(routeRooms(roomCtrl)))
	mux.HandleFunc("POST /rooms/", auth(routeRooms(roomCtrl)))

	// --- Server with timeouts ---
	server := &http.Server{
		Addr:         ":" + port,
		Handler:      middleware.Logger(middleware.CORS(frontendOrigin)(mux)),
		ReadTimeout:  5 * time.Second,
		WriteTimeout: 15 * time.Second, // 15s to give Codeforces API time to respond
		IdleTimeout:  60 * time.Second,
	}

	slog.Info("server starting", "addr", server.Addr, "origin", frontendOrigin)
	log.Fatal(server.ListenAndServe())
}

func routeRooms(ctrl *controller.RoomController) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		path := strings.TrimSuffix(r.URL.Path, "/")
		parts := strings.Split(path, "/")

		switch {
		case len(parts) == 3 && r.Method == http.MethodGet:
			ctrl.GetRoom(w, r)
		case len(parts) == 4 && parts[3] == "join" && r.Method == http.MethodPost:
			ctrl.JoinRoom(w, r)
		default:
			http.NotFound(w, r)
		}
	}
}
