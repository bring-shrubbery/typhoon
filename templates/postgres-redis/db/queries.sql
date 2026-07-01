-- sqlc queries. Run `make gen` (or `sqlc generate`) after editing to regenerate
-- the typed Go in internal/db/. Those types flow through typhoon into TypeScript,
-- so a column change here becomes a compile error in your frontend.

-- name: ListTasks :many
SELECT * FROM tasks
ORDER BY created_at DESC;

-- name: GetTask :one
SELECT * FROM tasks
WHERE id = $1;

-- name: CreateTask :one
INSERT INTO tasks (title)
VALUES ($1)
RETURNING *;

-- name: ToggleTask :one
UPDATE tasks
SET completed = NOT completed
WHERE id = $1
RETURNING *;

-- name: DeleteTask :exec
DELETE FROM tasks
WHERE id = $1;
