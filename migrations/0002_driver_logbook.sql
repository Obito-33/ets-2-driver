CREATE TABLE IF NOT EXISTS driver_daily_logins (
  steam_id TEXT NOT NULL REFERENCES portfolios(steam_id) ON DELETE CASCADE,
  login_date TEXT NOT NULL,
  PRIMARY KEY (steam_id, login_date)
);

CREATE TABLE IF NOT EXISTS driver_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  steam_id TEXT NOT NULL REFERENCES portfolios(steam_id) ON DELETE CASCADE,
  origin TEXT NOT NULL,
  destination TEXT NOT NULL,
  cargo TEXT NOT NULL,
  truck TEXT NOT NULL DEFAULT '',
  distance_km REAL NOT NULL CHECK(distance_km > 0),
  income REAL NOT NULL CHECK(income >= 0),
  fuel_cost REAL NOT NULL DEFAULT 0 CHECK(fuel_cost >= 0),
  toll_cost REAL NOT NULL DEFAULT 0 CHECK(toll_cost >= 0),
  ferry_cost REAL NOT NULL DEFAULT 0 CHECK(ferry_cost >= 0),
  repair_cost REAL NOT NULL DEFAULT 0 CHECK(repair_cost >= 0),
  net_profit REAL NOT NULL,
  completed_on TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS driver_jobs_owner_date ON driver_jobs(steam_id, completed_on DESC, id DESC);
