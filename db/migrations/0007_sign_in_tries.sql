-- Tries to sign in to the admin pages, one row per browser IP (decision 0017).
CREATE TABLE sign_in_tries (
  ip TEXT PRIMARY KEY,
  tries INTEGER NOT NULL DEFAULT 1,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_tried_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
