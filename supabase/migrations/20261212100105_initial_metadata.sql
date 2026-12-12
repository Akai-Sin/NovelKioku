-- Initial metadata schema. Synthetic content references only.
-- Requires Supabase auth.users and standard roles. No API grants or RPCs.
BEGIN;
-- Prerequisites for later isolated execution: Supabase auth.users and standard roles.
-- No provider access grants, RPCs, seed data, or object I/O in this draft.

CREATE SCHEMA novelkioku_private;
REVOKE ALL ON SCHEMA novelkioku_private FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE novelkioku_private.novels (
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  novel_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 512 AND btrim(title) <> ''),
  source_ref text CHECK (octet_length(source_ref) BETWEEN 1 AND 2048 AND btrim(source_ref) <> ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, novel_id),
  UNIQUE (owner_id, source_ref)
);

-- A novel without named volumes still has one logical default volume.
CREATE TABLE novelkioku_private.volumes (
  owner_id uuid NOT NULL,
  novel_id uuid NOT NULL,
  volume_id uuid NOT NULL,
  position integer NOT NULL CHECK (position > 0),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 512 AND btrim(title) <> ''),
  PRIMARY KEY (owner_id, novel_id, volume_id),
  UNIQUE (owner_id, novel_id, position),
  FOREIGN KEY (owner_id, novel_id)
    REFERENCES novelkioku_private.novels(owner_id, novel_id) ON DELETE RESTRICT
);

CREATE TABLE novelkioku_private.chapters (
  owner_id uuid NOT NULL,
  novel_id uuid NOT NULL,
  volume_id uuid NOT NULL,
  chapter_id uuid NOT NULL,
  position integer NOT NULL CHECK (position > 0),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 512 AND btrim(title) <> ''),
  source_ref text CHECK (octet_length(source_ref) BETWEEN 1 AND 2048 AND btrim(source_ref) <> ''),
  current_revision_id uuid,
  PRIMARY KEY (owner_id, chapter_id),
  UNIQUE (owner_id, novel_id, volume_id, position),
  UNIQUE (owner_id, novel_id, source_ref),
  FOREIGN KEY (owner_id, novel_id, volume_id)
    REFERENCES novelkioku_private.volumes(owner_id, novel_id, volume_id) ON DELETE RESTRICT
);

-- Plaintext synthetic reference format only. Phase 04 must specify encrypted envelopes.
-- Object identity is independent of revision identity to support future restore-as-new
-- history entries that reuse a retained immutable object. Never store chapter bodies here.
CREATE TABLE novelkioku_private.chapter_objects (
  owner_id uuid NOT NULL,
  chapter_id uuid NOT NULL,
  object_id uuid NOT NULL,
  object_key text NOT NULL CHECK (object_key = 'revisions/' || object_id::text),
  byte_length integer NOT NULL CHECK (byte_length BETWEEN 0 AND 2097152),
  sha256 text NOT NULL CHECK (char_length(sha256) = 64 AND sha256 ~ '^[0-9a-f]{64}$'),
  format text NOT NULL CHECK (format = 'text/plain; charset=utf-8'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, chapter_id, object_id),
  UNIQUE (object_id),
  UNIQUE (object_key),
  FOREIGN KEY (owner_id, chapter_id)
    REFERENCES novelkioku_private.chapters(owner_id, chapter_id) ON DELETE RESTRICT
);

-- Only successful publication transactions append committed revisions.
CREATE TABLE novelkioku_private.chapter_revisions (
  owner_id uuid NOT NULL,
  chapter_id uuid NOT NULL,
  revision_id uuid NOT NULL,
  object_id uuid NOT NULL,
  parent_revision_id uuid,
  sequence_number integer NOT NULL CHECK (sequence_number > 0),
  -- Generated predecessor ordinal prevents a gap, backward edge or wrong parent.
  parent_sequence_number integer GENERATED ALWAYS AS
    (CASE WHEN sequence_number > 1 THEN sequence_number - 1 ELSE NULL END) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, chapter_id, revision_id),
  UNIQUE (revision_id),
  UNIQUE (owner_id, chapter_id, sequence_number),
  UNIQUE (owner_id, chapter_id, revision_id, sequence_number),
  UNIQUE (owner_id, chapter_id, revision_id, object_id),
  CHECK (parent_revision_id IS NULL OR parent_revision_id <> revision_id),
  CHECK ((sequence_number = 1 AND parent_revision_id IS NULL) OR
         (sequence_number > 1 AND parent_revision_id IS NOT NULL)),
  FOREIGN KEY (owner_id, chapter_id, object_id)
    REFERENCES novelkioku_private.chapter_objects(owner_id, chapter_id, object_id) ON DELETE RESTRICT,
  FOREIGN KEY (owner_id, chapter_id, parent_revision_id, parent_sequence_number)
    REFERENCES novelkioku_private.chapter_revisions(owner_id, chapter_id, revision_id, sequence_number) ON DELETE RESTRICT
);

ALTER TABLE novelkioku_private.chapters
  ADD CONSTRAINT chapter_current_revision_fk
  FOREIGN KEY (owner_id, chapter_id, current_revision_id)
  REFERENCES novelkioku_private.chapter_revisions(owner_id, chapter_id, revision_id) ON DELETE RESTRICT;

CREATE TABLE novelkioku_private.publish_requests (
  owner_id uuid NOT NULL,
  chapter_id uuid NOT NULL,
  request_id text NOT NULL CHECK (char_length(request_id) BETWEEN 1 AND 128 AND request_id ~ '^[A-Za-z0-9_-]+$'),
  expected_revision_id uuid,
  reserved_revision_id uuid NOT NULL,
  object_id uuid NOT NULL,
  committed_revision_id uuid,
  state text NOT NULL CHECK (state IN ('pending', 'committed', 'conflict')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, chapter_id, request_id),
  UNIQUE (reserved_revision_id),
  CHECK (
    (state = 'committed' AND committed_revision_id IS NOT NULL AND committed_revision_id = reserved_revision_id)
    OR (state IN ('pending', 'conflict') AND committed_revision_id IS NULL)
  ),
  FOREIGN KEY (owner_id, chapter_id, object_id)
    REFERENCES novelkioku_private.chapter_objects(owner_id, chapter_id, object_id) ON DELETE RESTRICT,
  FOREIGN KEY (owner_id, chapter_id, expected_revision_id)
    REFERENCES novelkioku_private.chapter_revisions(owner_id, chapter_id, revision_id) ON DELETE RESTRICT,
  FOREIGN KEY (owner_id, chapter_id, committed_revision_id, object_id)
    REFERENCES novelkioku_private.chapter_revisions(owner_id, chapter_id, revision_id, object_id) ON DELETE RESTRICT
);

-- Foreign-key lookup indexes for future retention/reconciliation checks.
CREATE INDEX chapter_object_revision_lookup
  ON novelkioku_private.chapter_revisions (owner_id, chapter_id, object_id);
CREATE INDEX chapter_revision_parent_lookup
  ON novelkioku_private.chapter_revisions (owner_id, chapter_id, parent_revision_id);
CREATE INDEX publication_object_lookup
  ON novelkioku_private.publish_requests (owner_id, chapter_id, object_id);

-- Default-deny: no policies or role grants until reviewed migration/integration work.
-- Table owners and BYPASSRLS roles are privileged; these settings alone are not auth.
ALTER TABLE novelkioku_private.novels ENABLE ROW LEVEL SECURITY;
ALTER TABLE novelkioku_private.volumes ENABLE ROW LEVEL SECURITY;
ALTER TABLE novelkioku_private.chapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE novelkioku_private.chapter_objects ENABLE ROW LEVEL SECURITY;
ALTER TABLE novelkioku_private.chapter_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE novelkioku_private.publish_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA novelkioku_private FROM PUBLIC, anon, authenticated, service_role;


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
