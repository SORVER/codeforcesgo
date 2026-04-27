package service

import "errors"

// Sentinel errors let controllers map to the right HTTP status code
// without knowing anything about business logic.
var (
	ErrNotFound   = errors.New("not found")
	ErrForbidden  = errors.New("forbidden")
	ErrConflict   = errors.New("conflict")
	ErrBadInput   = errors.New("bad input")
	ErrBadRequest = errors.New("bad request")
)
