CREATE TABLE IF NOT EXISTS portfolios (
  steam_id TEXT PRIMARY KEY NOT NULL CHECK(length(steam_id) = 17),
  display_name TEXT NOT NULL DEFAULT '',
  tagline TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  vtc TEXT NOT NULL DEFAULT '',
  favorite_truck TEXT NOT NULL DEFAULT '',
  favorite_route TEXT NOT NULL DEFAULT '',
  achievement TEXT NOT NULL DEFAULT '',
  link_url TEXT NOT NULL DEFAULT '',
  is_public INTEGER NOT NULL DEFAULT 0 CHECK(is_public IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS portfolio_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  steam_id TEXT NOT NULL REFERENCES portfolios(steam_id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS portfolio_sessions_expiry ON portfolio_sessions(expires_at);
CREATE TABLE IF NOT EXISTS steam_openid_nonces (
  response_nonce TEXT PRIMARY KEY NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS steam_openid_nonces_expiry ON steam_openid_nonces(expires_at);