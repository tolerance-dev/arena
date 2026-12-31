// Package exhibit is the New Year exhibition on the front page: what each model made of the same three tasks, all of
// it open at once, with a like under every work. The owner hangs the works on /admin/exhibit. It shares nothing with
// the arena's runs and votes, so it can be taken down after the holidays by deleting it.
package exhibit

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/http"
	"net/url"
	"strings"
	"sync"

	"github.com/jackc/pgx/v5"

	"tolerance/internal/platform/db"
	"tolerance/internal/platform/httpx"
	"tolerance/internal/platform/idgen"
)

// File is a stored picture or video. W and H are its size on the page (0 for a video in full).
type File struct {
	Hash string `json:"hash"`
	URL  string `json:"url"`
	Type string `json:"type"`
	W    int    `json:"w,omitempty"`
	H    int    `json:"h,omitempty"`
}

type Work struct {
	ID        string   `json:"id"`
	Hall      string   `json:"hall"`
	Position  int      `json:"position"`
	Model     string   `json:"model"`
	Tool      string   `json:"tool"`
	Note      string   `json:"note"`
	Media     *File    `json:"media"`
	Preview   *File    `json:"preview"`
	AppURL    string   `json:"app_url"`
	CostUSD   *float64 `json:"cost_usd"`
	Seconds   *int     `json:"seconds"`
	Attempts  *int     `json:"attempts"`
	Published bool     `json:"published"`
	Likes     int      `json:"likes"`
	Liked     bool     `json:"liked"` // by the visitor asking
}

type Hall struct {
	Slug   string `json:"slug"`
	Prompt string `json:"prompt"`
	Source *File  `json:"source"`
	Works  []Work `json:"works"`
}

// maxMedia is the largest file: Caddy lets 24 MB through to the api.
const maxMedia = 20 << 20

// cacheMax caps the files kept in memory.
const cacheMax = 256 << 20

type Service struct {
	pool *db.Pool
	// LikeAllowed limits likes per visitor and address; nil allows everything.
	LikeAllowed func(r *http.Request, voter, work string) bool
	// LetterAllowed limits letters to the duck sites per address; nil allows everything.
	LetterAllowed func(r *http.Request) bool
	SecureCookies bool

	// Files by hash, so a crowd watching a video (a request per range) doesn't read it from the database each time.
	mu     sync.Mutex
	cache  map[string]blob
	cached int
}

type blob struct {
	typ  string
	data []byte
}

func NewService(pool *db.Pool) *Service { return &Service{pool: pool, cache: map[string]blob{}} }

func invalid(msg string) error { return httpx.New(http.StatusBadRequest, "invalid_exhibit", msg) }

func file(hash, typ *string, w, h int) *File {
	if hash == nil || typ == nil {
		return nil
	}
	return &File{Hash: *hash, URL: "/api/v1/exhibit/media/" + *hash, Type: *typ, W: w, H: h}
}

// Halls is the whole exhibition as voter sees it ("" = a visitor who has liked nothing); hidden works too when all.
func (s *Service) Halls(ctx context.Context, voter string, all bool) ([]Hall, error) {
	out := []Hall{}
	err := s.pool.Tx(ctx, func(ctx context.Context, tx pgx.Tx) error {
		rows, err := tx.Query(ctx, `SELECT h.slug, h.prompt, h.source, m.type, h.source_w, h.source_h
			FROM exhibit_halls h LEFT JOIN exhibit_media m ON m.hash = h.source ORDER BY h.position`)
		if err != nil {
			return err
		}
		at := map[string]int{}
		for rows.Next() {
			h := Hall{Works: []Work{}}
			var hash, typ *string
			var sw, sh int
			if err := rows.Scan(&h.Slug, &h.Prompt, &hash, &typ, &sw, &sh); err != nil {
				rows.Close()
				return err
			}
			h.Source = file(hash, typ, sw, sh)
			at[h.Slug] = len(out)
			out = append(out, h)
		}
		rows.Close()
		if err := rows.Err(); err != nil {
			return err
		}
		rows, err = tx.Query(ctx, `SELECT w.id, w.hall, w.position, w.model, w.tool, w.note, w.media, m.type, w.preview, p.type,
				w.preview_w, w.preview_h, w.app_url, w.cost_usd, w.seconds, w.attempts, w.published,
				(SELECT count(*) FROM exhibit_likes l WHERE l.work_id = w.id),
				EXISTS (SELECT 1 FROM exhibit_likes l WHERE l.work_id = w.id AND l.voter = $1)
			FROM exhibit_works w LEFT JOIN exhibit_media m ON m.hash = w.media LEFT JOIN exhibit_media p ON p.hash = w.preview
			WHERE w.published OR $2 ORDER BY w.position, w.created_at`, voter, all)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var w Work
			var media, mediaType, preview, previewType *string
			var pw, ph int
			if err := rows.Scan(&w.ID, &w.Hall, &w.Position, &w.Model, &w.Tool, &w.Note, &media, &mediaType, &preview, &previewType,
				&pw, &ph, &w.AppURL, &w.CostUSD, &w.Seconds, &w.Attempts, &w.Published, &w.Likes, &w.Liked); err != nil {
				return err
			}
			w.Media, w.Preview = file(media, mediaType, 0, 0), file(preview, previewType, pw, ph)
			i := at[w.Hall]
			out[i].Works = append(out[i].Works, w)
		}
		return rows.Err()
	})
	return out, err
}

// Like sets or takes back voter's like of a published work and returns the work's likes after it.
func (s *Service) Like(ctx context.Context, voter, work string, on bool) (int, error) {
	n := 0
	err := s.pool.Tx(ctx, func(ctx context.Context, tx pgx.Tx) error {
		var ok bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM exhibit_works WHERE id = $1 AND published)`, work).Scan(&ok); err != nil {
			return err
		}
		if !ok {
			return httpx.NotFound()
		}
		q := `DELETE FROM exhibit_likes WHERE work_id = $1 AND voter = $2`
		if on {
			q = `INSERT INTO exhibit_likes (work_id, voter) VALUES ($1, $2) ON CONFLICT DO NOTHING`
		}
		if _, err := tx.Exec(ctx, q, work, voter); err != nil {
			return err
		}
		return tx.QueryRow(ctx, `SELECT count(*) FROM exhibit_likes WHERE work_id = $1`, work).Scan(&n)
	})
	return n, err
}

// mediaTypes are the files a work may be. No SVG: it can carry scripts, and it would run on the site's own origin
// (the admin page turns one into a PNG before uploading).
var mediaTypes = map[string]bool{"image/jpeg": true, "image/png": true, "image/webp": true, "image/gif": true, "video/mp4": true, "video/webm": true}

// AddMedia stores a file and returns its address. The type comes from its bytes, not from what the browser claims.
func (s *Service) AddMedia(ctx context.Context, data []byte) (File, error) {
	typ := http.DetectContentType(data)
	if !mediaTypes[typ] {
		return File{}, invalid("Use a JPEG, PNG, WebP or GIF picture or an MP4 or WebM video")
	}
	sum := sha256.Sum256(data)
	hash := hex.EncodeToString(sum[:16])
	err := s.pool.Tx(ctx, func(ctx context.Context, tx pgx.Tx) error {
		// Files left behind by replaced and deleted works; a day covers one uploaded for a form not saved yet.
		if _, err := tx.Exec(ctx, `DELETE FROM exhibit_media m WHERE created_at < now() - interval '1 day' AND hash <> $1
			AND NOT EXISTS (SELECT 1 FROM exhibit_works w WHERE w.media = m.hash OR w.preview = m.hash)
			AND NOT EXISTS (SELECT 1 FROM exhibit_halls h WHERE h.source = m.hash)`, hash); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `INSERT INTO exhibit_media (hash, type, data) VALUES ($1, $2, $3)
			ON CONFLICT (hash) DO UPDATE SET created_at = now()`, hash, typ, data)
		return err
	})
	if err != nil {
		return File{}, err
	}
	return *file(&hash, &typ, 0, 0), nil
}

// media returns a file's bytes. The lock is held while one loads, so a crowd asking for a new file reads it once.
func (s *Service) media(ctx context.Context, hash string) (blob, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if b, ok := s.cache[hash]; ok {
		return b, nil
	}
	var b blob
	err := s.pool.Raw().QueryRow(ctx, `SELECT type, data FROM exhibit_media WHERE hash = $1`, hash).Scan(&b.typ, &b.data)
	if errors.Is(err, pgx.ErrNoRows) {
		return b, httpx.NotFound()
	}
	if err != nil {
		return b, err
	}
	if s.cached+len(b.data) > cacheMax {
		clear(s.cache)
		s.cached = 0
	}
	s.cache[hash] = b
	s.cached += len(b.data)
	return b, nil
}

// WorkInput is a work as the admin form sends it: files by hash (AddMedia), "" = none.
type WorkInput struct {
	Hall      string   `json:"hall"`
	Position  int      `json:"position"`
	Model     string   `json:"model"`
	Tool      string   `json:"tool"`
	Note      string   `json:"note"`
	Media     string   `json:"media"`
	Preview   string   `json:"preview"`
	PreviewW  int      `json:"preview_w"`
	PreviewH  int      `json:"preview_h"`
	AppURL    string   `json:"app_url"`
	CostUSD   *float64 `json:"cost_usd"`
	Seconds   *int     `json:"seconds"`
	Attempts  *int     `json:"attempts"`
	Published bool     `json:"published"`
}

func (in *WorkInput) check() error {
	in.Model, in.Tool, in.Note, in.AppURL = strings.TrimSpace(in.Model), strings.TrimSpace(in.Tool), strings.TrimSpace(in.Note), strings.TrimSpace(in.AppURL)
	if !httpx.ValidText(in.Model, 1, 60) {
		return invalid("Name the model, up to 60 characters")
	}
	if !httpx.ValidText(in.Tool, 0, 80) || !httpx.ValidText(in.Note, 0, 600) {
		return invalid("The tool is up to 80 characters and the note up to 600")
	}
	if in.AppURL != "" {
		if u, err := url.Parse(in.AppURL); err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" {
			return invalid("The app's address must start with https://")
		}
	}
	if (in.CostUSD != nil && *in.CostUSD < 0) || (in.Seconds != nil && *in.Seconds < 0) || (in.Attempts != nil && *in.Attempts < 1) {
		return invalid("Cost and time can't be negative, and there is at least one attempt")
	}
	if in.Published && in.Preview == "" {
		return invalid("Add a picture before publishing")
	}
	return nil
}

func null(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

// SaveWork creates a work (id "") or replaces one, keeping its likes.
func (s *Service) SaveWork(ctx context.Context, id string, in WorkInput) (string, error) {
	if err := in.check(); err != nil {
		return "", err
	}
	err := s.pool.Tx(ctx, func(ctx context.Context, tx pgx.Tx) error {
		var ok bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM exhibit_halls WHERE slug = $1)
			AND ($2::text IS NULL OR EXISTS (SELECT 1 FROM exhibit_media WHERE hash = $2))
			AND ($3::text IS NULL OR EXISTS (SELECT 1 FROM exhibit_media WHERE hash = $3))`,
			in.Hall, null(in.Media), null(in.Preview)).Scan(&ok); err != nil {
			return err
		}
		if !ok {
			return invalid("Unknown hall or file: upload the file again")
		}
		args := []any{in.Hall, in.Position, in.Model, in.Tool, in.Note, null(in.Media), null(in.Preview), in.PreviewW, in.PreviewH,
			in.AppURL, in.CostUSD, in.Seconds, in.Attempts, in.Published}
		if id == "" {
			id = idgen.New("work")
			_, err := tx.Exec(ctx, `INSERT INTO exhibit_works (hall, position, model, tool, note, media, preview, preview_w, preview_h,
				app_url, cost_usd, seconds, attempts, published, id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
				append(args, id)...)
			return err
		}
		tag, err := tx.Exec(ctx, `UPDATE exhibit_works SET hall = $1, position = $2, model = $3, tool = $4, note = $5, media = $6,
			preview = $7, preview_w = $8, preview_h = $9, app_url = $10, cost_usd = $11, seconds = $12, attempts = $13, published = $14
			WHERE id = $15`, append(args, id)...)
		if err == nil && tag.RowsAffected() == 0 {
			return httpx.NotFound()
		}
		return err
	})
	return id, err
}

func (s *Service) DeleteWork(ctx context.Context, id string) error {
	return s.pool.Tx(ctx, func(ctx context.Context, tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `DELETE FROM exhibit_works WHERE id = $1`, id)
		if err == nil && tag.RowsAffected() == 0 {
			return httpx.NotFound()
		}
		return err
	})
}

// HallInput is a hall's task and source material as the admin form sends them.
type HallInput struct {
	Prompt  string `json:"prompt"`
	Source  string `json:"source"`
	SourceW int    `json:"source_w"`
	SourceH int    `json:"source_h"`
}

func (s *Service) SaveHall(ctx context.Context, slug string, in HallInput) error {
	if !httpx.ValidText(in.Prompt, 0, 8000) {
		return invalid("The task is up to 8000 characters")
	}
	return s.pool.Tx(ctx, func(ctx context.Context, tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `UPDATE exhibit_halls SET prompt = $2, source = (SELECT hash FROM exhibit_media WHERE hash = $3),
			source_w = $4, source_h = $5 WHERE slug = $1`, slug, strings.TrimSpace(in.Prompt), in.Source, in.SourceW, in.SourceH)
		if err == nil && tag.RowsAffected() == 0 {
			return httpx.NotFound()
		}
		return err
	})
}
