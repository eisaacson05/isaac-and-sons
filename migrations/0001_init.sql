CREATE TABLE projects (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One row per uploaded image. The three size variants live in R2 at
-- "<key>-480.<ext>", "<key>-960.<ext>" and "<key>-1920.<ext>".
CREATE TABLE project_images (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  key TEXT NOT NULL UNIQUE,
  ext TEXT NOT NULL CHECK (ext IN ('webp', 'jpg')),
  alt TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL,
  is_cover INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX project_images_project ON project_images (project_id, position);

CREATE TABLE testimonials (
  id INTEGER PRIMARY KEY,
  quote TEXT NOT NULL,
  name TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO settings (key, value) VALUES ('testimonials_enabled', '0');

CREATE TABLE contact_submissions (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  email_sent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
