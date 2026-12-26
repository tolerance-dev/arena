-- Anonymous votes (internal/runs/votes.go): the site is a showcase and visitors don't sign in, so a vote belongs to a
-- voter key, "c:<hash of the browser's voter cookie>", and one voter votes on a pair once. The signed-in votes from
-- before keep their user_id (Ratings still checks blocked users and account age for them) and get "u:<user id>".
ALTER TABLE pair_votes ADD COLUMN voter text;
UPDATE pair_votes SET voter = 'u:' || user_id;
-- The old key (user_id, run_a, run_b) can't hold anonymous votes; the voter index takes its place.
ALTER TABLE pair_votes DROP CONSTRAINT pair_votes_pkey;
ALTER TABLE pair_votes ALTER COLUMN user_id DROP NOT NULL;
CREATE UNIQUE INDEX pair_votes_voter_pair ON pair_votes (voter, run_a, run_b);
