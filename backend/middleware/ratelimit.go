package middleware

import (
	"net"
	"net/http"
	"strings"
	"sync"

	"golang.org/x/time/rate"
)

type ipLimiter struct {
	mu       sync.Mutex
	limiters map[string]*rate.Limiter
	r        rate.Limit
	burst    int
}

func newIPLimiter(r rate.Limit, burst int) *ipLimiter {
	return &ipLimiter{
		limiters: make(map[string]*rate.Limiter),
		r:        r,
		burst:    burst,
	}
}

func (il *ipLimiter) get(ip string) *rate.Limiter {
	il.mu.Lock()
	defer il.mu.Unlock()
	l, ok := il.limiters[ip]
	if !ok {
		l = rate.NewLimiter(il.r, il.burst)
		il.limiters[ip] = l
	}
	return l
}

// RateLimit returns a middleware that allows `burst` requests up front and then
// refills at `r` requests per second per IP address.
//
// Example: RateLimit(5, 10) allows bursts of 10 then 5 req/s sustained.
// For login: RateLimit(1.0/12, 5) → 5 per minute.
func RateLimit(r rate.Limit, burst int) func(http.HandlerFunc) http.HandlerFunc {
	limiter := newIPLimiter(r, burst)
	return func(next http.HandlerFunc) http.HandlerFunc {
		return func(w http.ResponseWriter, req *http.Request) {
			ip := realIP(req)
			if !limiter.get(ip).Allow() {
				writeError(w, "too many requests, slow down", http.StatusTooManyRequests)
				return
			}
			next(w, req)
		}
	}
}

// realIP extracts the client IP, respecting X-Forwarded-For from proxies.
func realIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		return strings.TrimSpace(strings.Split(xff, ",")[0])
	}
	ip, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return ip
}
