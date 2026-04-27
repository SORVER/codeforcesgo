package codeforces

import (
	"encoding/json"
	"fmt"
	"math/rand"
	"net/http"
	"net/url"
	"sync"
	"time"

	"codeforcesgo/backend/models"
)

type cfProblemsResponse struct {
	Status string `json:"status"`
	Result struct {
		Problems []models.CFProblem `json:"problems"`
	} `json:"result"`
}

type cfSubmissionsResponse struct {
	Status string                `json:"status"`
	Result []models.CFSubmission `json:"result"`
}

type cfUserInfoResponse struct {
	Status string `json:"status"`
	Result []struct {
		Handle string `json:"handle"`
		Rating int    `json:"rating"`
	} `json:"result"`
}

type ratingCacheEntry struct {
	rating    int
	expiresAt time.Time
}

var ratingCache = struct {
	sync.Mutex
	values map[string]ratingCacheEntry
}{values: map[string]ratingCacheEntry{}}

// FetchProblem calls the Codeforces API and returns a random problem matching the filters.
func FetchProblem(filters models.ProblemFilters) (*models.CFProblem, error) {
	url := "https://codeforces.com/api/problemset.problems"
	if filters.Tag != "" {
		url += "?tags=" + filters.Tag
	}

	resp, err := http.Get(url)
	if err != nil {
		return nil, fmt.Errorf("codeforces API error: %w", err)
	}
	defer resp.Body.Close()

	var result cfProblemsResponse
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return nil, fmt.Errorf("decode error: %w", err)
	}
	if result.Status != "OK" {
		return nil, fmt.Errorf("codeforces returned non-OK status")
	}

	var matched []models.CFProblem
	for _, p := range result.Result.Problems {
		if p.Rating == 0 {
			continue
		}
		if filters.MinRating > 0 && p.Rating < filters.MinRating {
			continue
		}
		if filters.MaxRating > 0 && p.Rating > filters.MaxRating {
			continue
		}
		matched = append(matched, p)
	}

	if len(matched) == 0 {
		return nil, fmt.Errorf("no problems found with given filters")
	}

	pick := matched[rand.Intn(len(matched))]
	return &pick, nil
}

func ProblemURL(p *models.CFProblem) string {
	return fmt.Sprintf("https://codeforces.com/problemset/problem/%d/%s", p.ContestID, p.Index)
}

// GetUserRating returns a handle's current Codeforces rating. Unrated handles return 0.
func GetUserRating(handle string) (int, error) {
	if handle == "" {
		return 0, nil
	}

	now := time.Now()
	ratingCache.Lock()
	if entry, ok := ratingCache.values[handle]; ok && now.Before(entry.expiresAt) {
		ratingCache.Unlock()
		return entry.rating, nil
	}
	ratingCache.Unlock()

	apiURL := fmt.Sprintf("https://codeforces.com/api/user.info?handles=%s", url.QueryEscape(handle))
	resp, err := http.Get(apiURL)
	if err != nil {
		return 0, fmt.Errorf("codeforces API error: %w", err)
	}
	defer resp.Body.Close()

	var result cfUserInfoResponse
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return 0, fmt.Errorf("decode error: %w", err)
	}
	if result.Status != "OK" || len(result.Result) == 0 {
		return 0, ErrHandleNotFound
	}

	rating := result.Result[0].Rating
	ratingCache.Lock()
	ratingCache.values[handle] = ratingCacheEntry{rating: rating, expiresAt: now.Add(15 * time.Minute)}
	ratingCache.Unlock()
	return rating, nil
}

// GetRecentSubmissions returns the latest N submissions for a CF handle.
func GetRecentSubmissions(handle string, count int) ([]models.CFSubmission, error) {
	url := fmt.Sprintf("https://codeforces.com/api/user.status?handle=%s&from=1&count=%d", handle, count)
	resp, err := http.Get(url)
	if err != nil {
		return nil, fmt.Errorf("codeforces API error: %w", err)
	}
	defer resp.Body.Close()

	var result cfSubmissionsResponse
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return nil, fmt.Errorf("decode error: %w", err)
	}
	if result.Status != "OK" {
		return nil, ErrHandleNotFound
	}
	return result.Result, nil
}

// ErrHandleNotFound is returned when a Codeforces handle does not exist.
var ErrHandleNotFound = fmt.Errorf("codeforces handle not found")

// HasRecentCE returns true if the handle has a COMPILATION_ERROR submission in the last windowMinutes.
func HasRecentCE(handle string, windowMinutes int) (bool, error) {
	subs, err := GetRecentSubmissions(handle, 10)
	if err != nil {
		return false, err
	}
	cutoff := time.Now().Add(-time.Duration(windowMinutes) * time.Minute).Unix()
	for _, s := range subs {
		if s.Verdict == "COMPILATION_ERROR" && s.CreationTimeSeconds >= cutoff {
			return true, nil
		}
	}
	return false, nil
}

// CheckACOnProblem returns true if the handle has an ACCEPTED submission on the given problem
// after the given start time.
func CheckACOnProblem(handle string, contestID int, index string, after time.Time) (bool, error) {
	subs, err := GetRecentSubmissions(handle, 20)
	if err != nil {
		return false, err
	}
	cutoff := after.Unix()
	for _, s := range subs {
		if s.CreationTimeSeconds < cutoff {
			break
		}
		if s.Verdict == "OK" &&
			s.Problem.ContestID == contestID &&
			s.Problem.Index == index {
			return true, nil
		}
	}
	return false, nil
}
