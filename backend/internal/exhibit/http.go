package exhibit

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"io"
	"net/http"
	"time"

	"tolerance/internal/platform/httpx"
	"tolerance/internal/runs"
)

// visitorCookie names an anonymous visitor's browser, so it likes a work once and can take the like back. It is set
// with the first like: only looking leaves no cookie.
const visitorCookie = "arena_guest"

// visitor is the request's visitor key (a hash of the cookie), "" for a browser that hasn't liked anything yet.
func visitor(r *http.Request) string {
	if c, err := r.Cookie(visitorCookie); err == nil && len(c.Value) >= 32 && len(c.Value) <= 64 {
		return runs.VoterKey(c.Value)
	}
	return ""
}

func (s *Service) newVisitor(w http.ResponseWriter) string {
	var b [24]byte
	if _, err := rand.Read(b[:]); err != nil {
		panic(err)
	}
	token := hex.EncodeToString(b[:])
	http.SetCookie(w, &http.Cookie{Name: visitorCookie, Value: token, Path: "/api/v1/exhibit", HttpOnly: true, Secure: s.SecureCookies,
		SameSite: http.SameSiteLaxMode, MaxAge: int((365 * 24 * time.Hour).Seconds())})
	return runs.VoterKey(token)
}

func RegisterPublicRoutes(mux *http.ServeMux, s *Service) {
	mux.HandleFunc("GET /api/v1/exhibit", func(w http.ResponseWriter, r *http.Request) {
		halls, err := s.Halls(r.Context(), visitor(r), false)
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.Respond(w, http.StatusOK, map[string]any{"halls": halls})
	})
	mux.HandleFunc("GET /api/v1/exhibit/media/{hash}", func(w http.ResponseWriter, r *http.Request) {
		b, err := s.media(r.Context(), r.PathValue("hash"))
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		// A video on a slow phone takes longer than the server's usual 2 minutes.
		_ = http.NewResponseController(w).SetWriteDeadline(time.Now().Add(15 * time.Minute))
		w.Header().Set("Content-Type", b.typ)
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(b.data))
	})
	like := func(on bool) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			id, who := r.PathValue("id"), visitor(r)
			if s.LikeAllowed != nil && !s.LikeAllowed(r, who, id) {
				w.Header().Set("Retry-After", "600")
				httpx.WriteError(w, r, httpx.New(http.StatusTooManyRequests, "rate_limited", "Too many likes from here, try again later"))
				return
			}
			if who == "" {
				who = s.newVisitor(w)
			}
			n, err := s.Like(r.Context(), who, id, on)
			if err != nil {
				httpx.WriteError(w, r, err)
				return
			}
			httpx.Respond(w, http.StatusOK, map[string]any{"likes": n, "liked": on})
		}
	}
	// Caddy asks this before it passes a letter to a duck site (deploy/duck): the sites themselves limit nothing. They
	// show the visitor the "error" of a refusal, hence not httpx's shape.
	mux.HandleFunc("GET /api/v1/exhibit/letter", func(w http.ResponseWriter, r *http.Request) {
		if s.LetterAllowed != nil && !s.LetterAllowed(r) {
			w.Header().Set("Retry-After", "600")
			httpx.Respond(w, http.StatusTooManyRequests, map[string]string{"error": "С вашего адреса сейчас слишком много писем. Попробуйте позже."})
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("PUT /api/v1/exhibit/works/{id}/like", like(true))
	mux.HandleFunc("DELETE /api/v1/exhibit/works/{id}/like", like(false))
}

func RegisterAdminRoutes(mux *http.ServeMux, s *Service) {
	mux.HandleFunc("GET /api/v1/admin/exhibit", func(w http.ResponseWriter, r *http.Request) {
		halls, err := s.Halls(r.Context(), "", true)
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.Respond(w, http.StatusOK, map[string]any{"halls": halls})
	})
	// The body is the file itself.
	mux.HandleFunc("POST /api/v1/admin/exhibit/media", func(w http.ResponseWriter, r *http.Request) {
		data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxMedia))
		var tooBig *http.MaxBytesError
		if err != nil && !errors.As(err, &tooBig) {
			httpx.WriteError(w, r, httpx.New(http.StatusBadRequest, "invalid_upload", "The upload was cut off, try again"))
			return
		}
		if err != nil {
			httpx.WriteError(w, r, httpx.New(http.StatusRequestEntityTooLarge, "file_too_large", "The file is over 20 MB"))
			return
		}
		f, err := s.AddMedia(r.Context(), data)
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.Respond(w, http.StatusCreated, f)
	})
	save := func(w http.ResponseWriter, r *http.Request) {
		var in WorkInput
		if !decode(w, r, &in) {
			return
		}
		id, err := s.SaveWork(r.Context(), r.PathValue("id"), in)
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.Respond(w, http.StatusOK, map[string]string{"id": id})
	}
	mux.HandleFunc("POST /api/v1/admin/exhibit/works", save)
	mux.HandleFunc("PUT /api/v1/admin/exhibit/works/{id}", save)
	mux.HandleFunc("DELETE /api/v1/admin/exhibit/works/{id}", func(w http.ResponseWriter, r *http.Request) {
		if err := s.DeleteWork(r.Context(), r.PathValue("id")); err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("PUT /api/v1/admin/exhibit/halls/{slug}", func(w http.ResponseWriter, r *http.Request) {
		var in HallInput
		if !decode(w, r, &in) {
			return
		}
		if err := s.SaveHall(r.Context(), r.PathValue("slug"), in); err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}

func decode(w http.ResponseWriter, r *http.Request, dst any) bool {
	raw, err := httpx.ReadBody(w, r)
	if err == nil {
		err = httpx.Decode(raw, dst)
	}
	if err != nil {
		httpx.WriteError(w, r, err)
		return false
	}
	return true
}
