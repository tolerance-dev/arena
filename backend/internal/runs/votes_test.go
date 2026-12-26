package runs

import (
	"context"
	"encoding/json"
	"errors"
	"math"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"tolerance/internal/platform/db/dbtest"
	"tolerance/internal/platform/httpx"
)

type contender struct{ agent, run, shot string }

// Pairs carry nothing that names a run or an agent, each alias serves its own side's shot, a pair takes one vote, and a
// vote for side "a" counts for the agent behind alias a, whatever order the pair is stored in.
func TestVoteBlind(t *testing.T) {
	pool := dbtest.New(t)
	f := fixture{t, pool}
	s := NewService(pool, "http://{id}.preview.test", 1)
	ctx := context.Background()

	voter, other := VoterKey(strings.Repeat("v", 48)), VoterKey(strings.Repeat("o", 48))
	var all []contender
	for _, name := range []string{"red", "green", "blue"} {
		ag := f.agent(f.user("owner-"+name, 48*time.Hour), "agent-"+name)
		all = append(all, contender{ag, f.done(ag, "marketplace", 50, "shot-"+name), "shot-" + name})
	}
	byShot := map[string]contender{}
	for _, c := range all {
		byShot[c.shot] = c
	}

	for left := 3; left > 0; left-- {
		p, err := s.NextPair(ctx, voter, "marketplace")
		if err != nil {
			t.Fatal(err)
		}
		if p == nil {
			t.Fatalf("no pair with %d left", left)
		}
		if p.Left != left {
			t.Errorf("left = %d, want %d", p.Left, left)
		}
		body, _ := json.Marshal(p)
		for _, c := range all {
			for _, secret := range []string{c.run, PreviewHost(c.run), c.agent, "agent-", "owner-"} {
				if strings.Contains(string(body), secret) {
					t.Fatalf("pair leaks %q: %s", secret, body)
				}
			}
		}

		side := func(alias string) contender {
			t.Helper()
			shot, err := s.VoteShot(ctx, alias, "shot")
			if err != nil {
				t.Fatalf("shot of %s: %v", alias, err)
			}
			c, ok := byShot[string(shot)]
			if !ok {
				t.Fatalf("alias %s serves %q: an unknown run", alias, shot)
			}
			return c
		}
		a, b := side(p.A.Alias), side(p.B.Alias)

		before, err := s.Ratings(ctx, "marketplace")
		if err != nil {
			t.Fatal(err)
		}
		reveal, err := s.Vote(ctx, voter, p.ID, "a")
		if err != nil {
			t.Fatal(err)
		}
		if reveal.A.ID != a.agent || reveal.B.ID != b.agent {
			t.Fatalf("reveal names %s vs %s, the shots were %s vs %s", reveal.A.ID, reveal.B.ID, a.agent, b.agent)
		}
		after, err := s.Ratings(ctx, "marketplace")
		if err != nil {
			t.Fatal(err)
		}
		if after[a.agent].Wins != before[a.agent].Wins+1 || after[b.agent].Losses != before[b.agent].Losses+1 {
			t.Fatalf("a vote for side a did not count for the agent shown as a")
		}
		if _, err := s.Vote(ctx, other, p.ID, "a"); !isStatus(err, http.StatusConflict) {
			t.Fatalf("voted twice with one pair: %v", err)
		}
	}
	if p, err := s.NextPair(ctx, voter, "marketplace"); err != nil || p != nil {
		t.Fatalf("pair after every pair was voted on: %+v, %v", p, err)
	}
}

// Voters are keyed by a hash of their cookie, and each votes once per pair of apps, also through a fresh pair of the
// same two.
func TestVoteOncePerVoter(t *testing.T) {
	pool := dbtest.New(t)
	f := fixture{t, pool}
	s := NewService(pool, "", 1)
	ctx := context.Background()

	owner := f.user("owner", 48*time.Hour)
	x, y := f.agent(owner, "x"), f.agent(owner, "y")
	f.done(x, "marketplace", 50, "x")
	f.done(y, "marketplace", 50, "y")
	alice, bob := VoterKey(strings.Repeat("a", 48)), VoterKey(strings.Repeat("b", 48))
	if alice == bob || strings.Contains(alice, "aaaa") {
		t.Fatalf("voter keys %q %q: want distinct and hashed", alice, bob)
	}

	pair := func(v string) *Pair {
		t.Helper()
		p, err := s.NextPair(ctx, v, "marketplace")
		if err != nil || p == nil {
			t.Fatalf("pair for %s: %+v, %v", v, p, err)
		}
		return p
	}
	if _, err := s.Vote(ctx, alice, pair(alice).ID, "a"); err != nil {
		t.Fatal(err)
	}
	if p, err := s.NextPair(ctx, alice, "marketplace"); err != nil || p != nil {
		t.Fatalf("a pair after alice voted on the only one: %+v, %v", p, err)
	}
	if _, err := s.Vote(ctx, alice, pair(bob).ID, "b"); !isStatus(err, http.StatusConflict) {
		t.Fatalf("alice voted twice on one pair through another pair: %v", err)
	}
	if _, err := s.Vote(ctx, bob, pair(bob).ID, "a"); err != nil {
		t.Fatal(err)
	}
	r, err := s.Ratings(ctx, "marketplace")
	if err != nil {
		t.Fatal(err)
	}
	if r[x].Votes != 2 || r[y].Votes != 2 {
		t.Fatalf("ratings %+v: want both votes counted", r)
	}
}

// Of the signed-in votes from before voting went anonymous, those of blocked accounts never count, of accounts under a
// day old not yet, and a settled account's first-day votes do; anonymous ones count at once: three wins of x over y.
func TestRatings(t *testing.T) {
	pool := dbtest.New(t)
	f := fixture{t, pool}
	s := NewService(pool, "", 1)
	ctx := context.Background()

	x := f.agent(f.user("ox", 48*time.Hour), "x")
	y := f.agent(f.user("oy", 48*time.Hour), "y")
	rx, ry := f.done(x, "marketplace", 50, "x"), f.done(y, "marketplace", 50, "y")
	a, b, winX, winY := rx, ry, "a", "b"
	if a > b {
		a, b, winX, winY = ry, rx, "b", "a"
	}
	vote := func(user, winner string) {
		f.exec(`INSERT INTO pair_votes (user_id, voter, task, run_a, run_b, winner) VALUES ($1, 'u:' || $1, 'marketplace', $2, $3, $4)`, user, a, b, winner)
	}
	vote(f.user("fresh", time.Hour), winY)
	blocked := f.user("blocked", 48*time.Hour)
	f.exec(`UPDATE users SET blocked = true WHERE id = $1`, blocked)
	vote(blocked, winY)
	vote(f.user("judge", 48*time.Hour), winX)
	// Cast in the account's first hour, two days ago: the account is a day old now, so it counts (and counts first).
	settled := f.user("settled", 48*time.Hour)
	f.exec(`INSERT INTO pair_votes (user_id, voter, task, run_a, run_b, winner, created_at) VALUES ($1, 'u:' || $1, 'marketplace', $2, $3, $4, now() - interval '47 hours')`,
		settled, a, b, winX)
	// An anonymous vote counts at once: no account to be blocked or too young.
	f.exec(`INSERT INTO pair_votes (voter, task, run_a, run_b, winner) VALUES ('c:anon', 'marketplace', $1, $2, $3)`, a, b, winX)

	r, err := s.Ratings(ctx, "marketplace")
	if err != nil {
		t.Fatal(err)
	}
	if got := r[x]; got.Votes != 3 || got.Wins != 3 || got.Elo <= 1000 || !got.Provisional {
		t.Errorf("winner: %+v, want three counted wins, above 1000, provisional", got)
	}
	if got := r[y]; got.Votes != 3 || got.Losses != 3 || got.Elo != 2000-r[x].Elo {
		t.Errorf("loser: %+v, want three counted losses, as far below 1000 as the winner is above", got)
	}
}

func isStatus(err error, status int) bool {
	var p *httpx.Problem
	return errors.As(err, &p) && p.Status == status
}

func games(a, b string, wins, losses, ties int) []game {
	var g []game
	for range wins {
		g = append(g, game{a, b, 1})
	}
	for range losses {
		g = append(g, game{a, b, 0})
	}
	for range ties {
		g = append(g, game{a, b, 0.5})
	}
	return g
}

// Bradley–Terry rates from all the votes at once: the order doesn't matter, an even record is a tie at 1000, more
// votes narrow the interval, an unbeaten agent stays finite, and a beats c through b without ever meeting it.
func TestBradleyTerry(t *testing.T) {
	near := func(x, y float64) bool { return math.Abs(x-y) < 1e-6 }

	g := append(games("a", "b", 7, 3, 0), games("b", "c", 6, 4, 2)...)
	r1, ci1 := bradleyTerry(g)
	slices.Reverse(g)
	r2, _ := bradleyTerry(g)
	for id := range r1 {
		if !near(r1[id], r2[id]) {
			t.Errorf("%s: %v, then %v with the votes reversed", id, r1[id], r2[id])
		}
	}
	if !(r1["a"] > r1["b"] && r1["b"] > r1["c"]) {
		t.Errorf("want a > b > c: %v", r1)
	}
	if ci1["b"] >= ci1["a"] {
		t.Errorf("b has the most votes, want its interval narrowest: %v", ci1)
	}

	even, _ := bradleyTerry(games("a", "b", 5, 5, 3))
	if !near(even["a"], 1000) || !near(even["b"], 1000) {
		t.Errorf("even record: %v, want 1000 each", even)
	}

	_, few := bradleyTerry(games("a", "b", 3, 2, 0))
	_, many := bradleyTerry(games("a", "b", 300, 200, 0))
	if !(many["a"] < few["a"]/3) {
		t.Errorf("interval: %v with 5 votes, %v with 500: want much narrower", few["a"], many["a"])
	}

	unbeaten, ci := bradleyTerry(games("a", "b", 20, 0, 0))
	if math.IsInf(unbeaten["a"], 0) || math.IsNaN(unbeaten["a"]) || unbeaten["a"] <= 1000 || math.IsNaN(ci["a"]) {
		t.Errorf("unbeaten: %v ± %v", unbeaten["a"], ci["a"])
	}
	// 1000 votes at 60%: the prior hardly matters, the gap is the observed log-odds, ln 1.5 (≈ 70 Elo points).
	big, _ := bradleyTerry(games("a", "b", 600, 400, 0))
	if d := big["a"] - big["b"]; math.Abs(d-eloUnit*math.Log(1.5)) > 2 {
		t.Errorf("gap at 60%% of 1000 votes: %.1f, want ≈ %.1f", d, eloUnit*math.Log(1.5))
	}
}
