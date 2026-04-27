package controller

import (
	"encoding/json"
	"errors"
	"net/http"

	"codeforcesgo/backend/service"
)

func jsonOK(w http.ResponseWriter, data any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(data)
}

func jsonError(w http.ResponseWriter, msg string, code int) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(map[string]string{"error": msg})
}

// httpError maps a service-layer error to the correct HTTP status code.
// Controllers call this instead of hardcoding status codes.
func httpError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, service.ErrNotFound):
		jsonError(w, err.Error(), http.StatusNotFound)
	case errors.Is(err, service.ErrForbidden):
		jsonError(w, err.Error(), http.StatusForbidden)
	case errors.Is(err, service.ErrConflict):
		jsonError(w, err.Error(), http.StatusConflict)
	case errors.Is(err, service.ErrBadInput):
		jsonError(w, err.Error(), http.StatusBadRequest)
	case errors.Is(err, service.ErrBadRequest):
		jsonError(w, err.Error(), http.StatusBadRequest)
	default:
		jsonError(w, "internal server error", http.StatusInternalServerError)
	}
}
