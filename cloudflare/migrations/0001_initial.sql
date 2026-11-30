CREATE TABLE IF NOT EXISTS forms (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, state TEXT NOT NULL,
  department TEXT NOT NULL, language TEXT NOT NULL, source_url TEXT NOT NULL,
  detail_url TEXT, status TEXT NOT NULL, notes TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS forms_state_category ON forms(state,category);
CREATE TABLE IF NOT EXISTS usage_daily (
  usage_date TEXT PRIMARY KEY, request_count INTEGER NOT NULL DEFAULT 0
);
