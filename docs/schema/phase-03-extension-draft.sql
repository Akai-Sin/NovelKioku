-- DESIGN DRAFT ONLY: apply after phase-03-core-draft.sql in a disposable test DB.
-- Not a Supabase migration. Never run against the live project.
BEGIN;

CREATE TABLE novelkioku_private.draft_objects (
  owner_id uuid NOT NULL,
  chapter_id uuid NOT NULL,
  object_id uuid NOT NULL,
  object_key text NOT NULL UNIQUE CHECK (object_key = 'drafts/' || object_id::text),
  byte_length integer NOT NULL CHECK (byte_length BETWEEN 0 AND 2097152),
  sha256 text NOT NULL CHECK (char_length(sha256) = 64 AND sha256 ~ '^[0-9a-f]{64}$'),
  format text NOT NULL CHECK (format = 'text/plain; charset=utf-8'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, chapter_id, object_id),
  FOREIGN KEY (owner_id, chapter_id)
    REFERENCES novelkioku_private.chapters(owner_id, chapter_id) ON DELETE RESTRICT
);

CREATE TABLE novelkioku_private.drafts (
  owner_id uuid NOT NULL,
  chapter_id uuid NOT NULL,
  draft_id uuid NOT NULL,
  base_revision_id uuid,
  object_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  state text NOT NULL CHECK (state IN ('active', 'conflict', 'archived')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, chapter_id, draft_id),
  FOREIGN KEY (owner_id, chapter_id, object_id)
    REFERENCES novelkioku_private.draft_objects(owner_id, chapter_id, object_id) ON DELETE RESTRICT,
  FOREIGN KEY (owner_id, chapter_id, base_revision_id)
    REFERENCES novelkioku_private.chapter_revisions(owner_id, chapter_id, revision_id) ON DELETE RESTRICT
);

-- Provisional synthetic image limits, not decoded image verification.
CREATE TABLE novelkioku_private.cover_objects (
  owner_id uuid NOT NULL,
  novel_id uuid NOT NULL,
  object_id uuid NOT NULL,
  object_key text NOT NULL UNIQUE CHECK (object_key = 'covers/' || object_id::text),
  byte_length integer NOT NULL CHECK (byte_length BETWEEN 1 AND 5242880),
  sha256 text NOT NULL CHECK (char_length(sha256) = 64 AND sha256 ~ '^[0-9a-f]{64}$'),
  media_type text NOT NULL CHECK (media_type IN ('image/jpeg', 'image/png', 'image/webp')),
  width_px integer NOT NULL CHECK (width_px BETWEEN 1 AND 4096),
  height_px integer NOT NULL CHECK (height_px BETWEEN 1 AND 4096),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, novel_id, object_id),
  FOREIGN KEY (owner_id, novel_id)
    REFERENCES novelkioku_private.novels(owner_id, novel_id) ON DELETE RESTRICT,
  CHECK (width_px::bigint * height_px::bigint <= 12000000)
);

ALTER TABLE novelkioku_private.novels ADD COLUMN cover_object_id uuid;
ALTER TABLE novelkioku_private.novels
  ADD CONSTRAINT novel_cover_object_fk
  FOREIGN KEY (owner_id, novel_id, cover_object_id)
  REFERENCES novelkioku_private.cover_objects(owner_id, novel_id, object_id) ON DELETE RESTRICT;

-- Offsets refer to verified UTF-8 bytes of the exact immutable revision.
-- These CHECKs bound metadata only; actual scalar boundaries need application validation.
CREATE TABLE novelkioku_private.reading_progress (
  owner_id uuid NOT NULL,
  chapter_id uuid NOT NULL,
  revision_id uuid NOT NULL,
  locator_version integer NOT NULL CHECK (locator_version = 1),
  byte_offset integer NOT NULL CHECK (byte_offset BETWEEN 0 AND 2097152),
  version integer NOT NULL CHECK (version > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, chapter_id),
  FOREIGN KEY (owner_id, chapter_id, revision_id)
    REFERENCES novelkioku_private.chapter_revisions(owner_id, chapter_id, revision_id) ON DELETE RESTRICT
);

CREATE TABLE novelkioku_private.bookmarks (
  owner_id uuid NOT NULL,
  chapter_id uuid NOT NULL,
  bookmark_id uuid NOT NULL,
  revision_id uuid NOT NULL,
  locator_version integer NOT NULL CHECK (locator_version = 1),
  byte_offset integer NOT NULL CHECK (byte_offset BETWEEN 0 AND 2097152),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, chapter_id, bookmark_id),
  FOREIGN KEY (owner_id, chapter_id, revision_id)
    REFERENCES novelkioku_private.chapter_revisions(owner_id, chapter_id, revision_id) ON DELETE RESTRICT
);

CREATE INDEX draft_object_lookup ON novelkioku_private.drafts (owner_id, chapter_id, object_id);
CREATE INDEX draft_base_revision_lookup ON novelkioku_private.drafts (owner_id, chapter_id, base_revision_id);
CREATE INDEX bookmark_revision_lookup ON novelkioku_private.bookmarks (owner_id, chapter_id, revision_id);
CREATE INDEX reading_progress_revision_lookup ON novelkioku_private.reading_progress (owner_id, chapter_id, revision_id);

ALTER TABLE novelkioku_private.draft_objects ENABLE ROW LEVEL SECURITY;
ALTER TABLE novelkioku_private.drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE novelkioku_private.cover_objects ENABLE ROW LEVEL SECURITY;
ALTER TABLE novelkioku_private.reading_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE novelkioku_private.bookmarks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA novelkioku_private FROM PUBLIC, anon, authenticated, service_role;
COMMIT;
