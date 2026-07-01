-- Migration 0001: initial schema.
--
-- Migrations are plain, up-only SQL files applied in filename order by the
-- built-in migrator (see internal/database/migrate.go). They are also the
-- single source of truth that sqlc reads to generate typed Go (see sqlc.yaml).
-- Add a new file like db/migrations/0002_add_x.sql to evolve the schema.

CREATE TABLE IF NOT EXISTS tasks (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title      TEXT        NOT NULL,
    completed  BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tasks_created_at ON tasks (created_at DESC);
