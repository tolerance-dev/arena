package runs

import (
	"crypto/rand"
	"encoding/hex"
	"net/http"
	"strconv"
	"time"

	"tolerance/internal/identity"
	"tolerance/internal/platform/httpx"
	"tolerance/internal/tasks"
)

// TaskView is a task page: the brief as the agents get it, the data files, the leaderboard and the latest runs.
type TaskView struct {
	TaskSummary
	Brief     string   `json:"brief"`
	DataFiles []string `json:"data_files"`
	Checks    []string `json:"checks"`
	Compare   []Run    `json:"compare"`
	Recent    []Run    `json:"recent"`
	// Ratings is the agents' Elo from people's blind votes, by agent id (only agents someone voted on).
	Ratings map[string]Rating `json:"ratings"`
}

// RegisterPublicRoutes mounts the public reads.
func RegisterPublicRoutes(mux *http.ServeMux, s *Service) {
	mux.HandleFunc("GET /api/v1/tasks", func(w http.ResponseWriter, r *http.Request) {
		items, err := memoize(&s.public, "tasks", publicTTL, func() ([]TaskSummary, error) { return s.Summaries(r.Context()) })
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.Respond(w, http.StatusOK, map[string]any{"items": items})
	})
	mux.HandleFunc("GET /api/v1/tasks/{slug}", func(w http.ResponseWriter, r *http.Request) {
		t := tasks.BySlug(r.PathValue("slug"))
		if t == nil {
			httpx.WriteError(w, r, httpx.NotFound())
			return
		}
		v, err := memoize(&s.public, "task\x00"+t.Slug, publicTTL, func() (TaskView, error) {
			v := TaskView{Brief: t.Brief, DataFiles: t.DataNames(), Checks: t.CheckNames()}
			var err error
			if v.TaskSummary, err = s.Summary(r.Context(), t); err == nil {
				v.Recent, err = s.Recent(r.Context(), t.Slug, "", 20)
			}
			if err == nil {
				v.Compare, err = s.Compare(r.Context(), t.Slug)
			}
			if err == nil {
				v.Ratings, err = s.CachedRatings(r.Context(), t.Slug)
			}
			return v, err
		})
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.Respond(w, http.StatusOK, v)
	})
	mux.HandleFunc("GET /api/v1/tasks/{slug}/bundle.zip", func(w http.ResponseWriter, r *http.Request) {
		t := tasks.BySlug(r.PathValue("slug"))
		if t == nil {
			httpx.WriteError(w, r, httpx.NotFound())
			return
		}
		data, err := t.BundleZip()
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		w.Header().Set("Content-Type", "application/zip")
		w.Header().Set("Content-Disposition", `attachment; filename="`+t.Slug+`-task.zip"`)
		_, _ = w.Write(data)
	})
	mux.HandleFunc("GET /api/v1/runs", func(w http.ResponseWriter, r *http.Request) {
		limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
		if limit <= 0 || limit > 100 {
			limit = 30
		}
		q := r.URL.Query()
		key := "runs\x00" + q.Get("active") + "\x00" + q.Get("agent") + "\x00" + strconv.Itoa(limit)
		items, err := memoize(&s.public, key, publicTTL, func() ([]Run, error) {
			if q.Get("active") == "1" {
				return s.Active(r.Context())
			}
			return s.Recent(r.Context(), "", q.Get("agent"), limit)
		})
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.Respond(w, http.StatusOK, map[string]any{"items": items})
	})
	mux.HandleFunc("GET /api/v1/runs/{id}", func(w http.ResponseWriter, r *http.Request) {
		run, err := s.Get(r.Context(), r.PathValue("id"))
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.Respond(w, http.StatusOK, run)
	})
	blob := func(column, ctype, disposition string) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			b, err := s.Blob(r.Context(), r.PathValue("id"), column)
			if err != nil {
				httpx.WriteError(w, r, err)
				return
			}
			w.Header().Set("Content-Type", ctype)
			if disposition != "" {
				w.Header().Set("Content-Disposition", disposition)
			} else {
				w.Header().Set("Cache-Control", "public, max-age=3600")
			}
			_, _ = w.Write(b)
		}
	}
	mux.HandleFunc("GET /api/v1/runs/{id}/shot.jpg", blob("shot", "image/jpeg", ""))
	mux.HandleFunc("GET /api/v1/runs/{id}/shot-mobile.jpg", blob("shot_mobile", "image/jpeg", ""))
	mux.HandleFunc("GET /api/v1/runs/{id}/source.zip", func(w http.ResponseWriter, r *http.Request) {
		blob("source_zip", "application/zip", `attachment; filename="`+PreviewHost(r.PathValue("id"))+`-source.zip"`)(w, r)
	})

	// Anonymous voting: visitors don't sign in. A browser is one voter by its voter cookie, set on its first pair;
	// rate limits by address (main.go) keep a cookie-clearing script from stuffing the ratings.
	mux.HandleFunc("GET /api/v1/vote", func(w http.ResponseWriter, r *http.Request) {
		if s.GuestPairAllowed != nil && !s.GuestPairAllowed(r) {
			httpx.WriteError(w, r, httpx.New(http.StatusTooManyRequests, "rate_limited", "Too many pairs: take a break and come back later"))
			return
		}
		p, err := s.NextPair(r.Context(), s.voter(w, r), r.URL.Query().Get("task"))
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.Respond(w, http.StatusOK, map[string]any{"pair": p})
	})
	mux.HandleFunc("POST /api/v1/vote", func(w http.ResponseWriter, r *http.Request) {
		s.handleVote(w, r, s.voter(w, r))
	})
	voteShot := func(column string) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			b, err := s.VoteShot(r.Context(), r.PathValue("alias"), column)
			if err != nil {
				httpx.WriteError(w, r, err)
				return
			}
			w.Header().Set("Content-Type", "image/jpeg")
			w.Header().Set("Cache-Control", "private, max-age=3600")
			_, _ = w.Write(b)
		}
	}
	mux.HandleFunc("GET /api/v1/vote/{alias}/shot.jpg", voteShot("shot"))
	mux.HandleFunc("GET /api/v1/vote/{alias}/shot-mobile.jpg", voteShot("shot_mobile"))
}

// RegisterAdminRoutes mounts what only admins do with runs (the caller wraps it in RequireSession + RequireAdmin).
func RegisterAdminRoutes(mux *http.ServeMux, s *Service) {
	mux.HandleFunc("GET /api/v1/admin/tournament", func(w http.ResponseWriter, r *http.Request) {
		out, err := s.TournamentState(r.Context(), identity.MustFromContext(r.Context()).UserID, time.Now())
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.Respond(w, http.StatusOK, out)
	})
	mux.HandleFunc("POST /api/v1/admin/tournament", func(w http.ResponseWriter, r *http.Request) {
		n, err := s.StartTournament(r.Context(), identity.MustFromContext(r.Context()).UserID)
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.Respond(w, http.StatusCreated, map[string]int{"runs": n})
	})
	mux.HandleFunc("PUT /api/v1/admin/tournament/weekly", func(w http.ResponseWriter, r *http.Request) {
		raw, err := httpx.ReadBody(w, r)
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		var in struct {
			On bool `json:"on"`
		}
		if err := httpx.Decode(raw, &in); err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		if err := s.SetTournamentWeekly(r.Context(), identity.MustFromContext(r.Context()).UserID, in.On); err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("GET /api/v1/admin/rechecks", func(w http.ResponseWriter, r *http.Request) {
		out, err := s.RecheckState(r.Context())
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.Respond(w, http.StatusOK, out)
	})
	mux.HandleFunc("POST /api/v1/admin/rechecks", func(w http.ResponseWriter, r *http.Request) {
		n, err := s.RecheckStale(r.Context())
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.Respond(w, http.StatusCreated, map[string]int{"runs": n})
	})
	mux.HandleFunc("POST /api/v1/admin/runs/{id}/recheck", func(w http.ResponseWriter, r *http.Request) {
		if err := s.Recheck(r.Context(), r.PathValue("id")); err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}

// RegisterOwnerRoutes mounts starting, cancelling and deleting runs for any signed-in user, on their own agents
// (an admin: on any agent).
func RegisterOwnerRoutes(mux *http.ServeMux, s *Service) {
	mux.HandleFunc("GET /api/v1/my/runs", func(w http.ResponseWriter, r *http.Request) {
		var items []Run
		var err error
		if r.URL.Query().Get("latest") == "1" {
			items, err = s.Latest(r.Context(), identity.MustFromContext(r.Context()).UserID)
		} else {
			items, err = s.Mine(r.Context(), identity.MustFromContext(r.Context()).UserID, 30)
		}
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.Respond(w, http.StatusOK, map[string]any{"items": items})
	})
	// The run history on /my: finished runs, a page at a time, filtered by agent, task and outcome.
	mux.HandleFunc("GET /api/v1/my/runs/history", func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		page, _ := strconv.Atoi(q.Get("page"))
		out, err := s.History(r.Context(), identity.MustFromContext(r.Context()).UserID, q.Get("agent"), q.Get("task"), q.Get("outcome"), page, 10)
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.Respond(w, http.StatusOK, out)
	})
	mux.HandleFunc("POST /api/v1/my/runs", func(w http.ResponseWriter, r *http.Request) {
		raw, err := httpx.ReadBody(w, r)
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		var in struct {
			AgentID     string `json:"agent_id"`
			Task        string `json:"task"`
			TimeLimitS  int    `json:"time_limit_s"`
			TokenBudget int64  `json:"token_budget"`
		}
		if err := httpx.Decode(raw, &in); err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		run, err := s.Create(r.Context(), identity.OwnerScope(r.Context()), in.AgentID, in.Task, in.TimeLimitS, in.TokenBudget)
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.Respond(w, http.StatusCreated, run)
	})
	mux.HandleFunc("POST /api/v1/my/runs/{id}/cancel", func(w http.ResponseWriter, r *http.Request) {
		if err := s.Cancel(r.Context(), identity.OwnerScope(r.Context()), r.PathValue("id")); err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("DELETE /api/v1/my/runs/{id}", func(w http.ResponseWriter, r *http.Request) {
		// The snapshot goes with the worker's hourly collectImages: the api has no docker.sock.
		if err := s.Delete(r.Context(), identity.OwnerScope(r.Context()), r.PathValue("id")); err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}

// voterCookie names an anonymous voter's browser: a random token, sent back on every vote request.
const voterCookie = "arena_voter"

// voter is the request's voter key (VoterKey), from its cookie; a browser without one gets a new one.
func (s *Service) voter(w http.ResponseWriter, r *http.Request) string {
	if c, err := r.Cookie(voterCookie); err == nil && len(c.Value) >= 32 && len(c.Value) <= 64 {
		return VoterKey(c.Value)
	}
	var b [24]byte
	if _, err := rand.Read(b[:]); err != nil {
		panic(err)
	}
	token := hex.EncodeToString(b[:])
	http.SetCookie(w, &http.Cookie{Name: voterCookie, Value: token, Path: "/api/v1/vote", HttpOnly: true, Secure: s.SecureCookies,
		SameSite: http.SameSiteLaxMode, MaxAge: int((365 * 24 * time.Hour).Seconds())})
	return VoterKey(token)
}

// handleVote reads {pair, winner} and records voter's vote in that pair.
func (s *Service) handleVote(w http.ResponseWriter, r *http.Request, voter string) {
	raw, err := httpx.ReadBody(w, r)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	var in struct {
		Pair   string `json:"pair"`
		Winner string `json:"winner"`
	}
	if err := httpx.Decode(raw, &in); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	if s.VoteAllowed != nil && !s.VoteAllowed(r, voter) {
		httpx.WriteError(w, r, httpx.New(http.StatusTooManyRequests, "rate_limited", "Too many votes: take a break and come back later"))
		return
	}
	rev, err := s.Vote(r.Context(), voter, in.Pair, in.Winner)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.Respond(w, http.StatusCreated, rev)
}
