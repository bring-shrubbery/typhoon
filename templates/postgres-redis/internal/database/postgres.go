// Package database holds hand-written infrastructure: the Postgres connection
// pool, the migration runner, and the Redis client. The typed query layer in
// internal/db is generated from SQL by sqlc.
package database

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// NewPool opens a pgx connection pool and waits (up to 30s) for Postgres to
// accept connections — handy right after `docker compose up`, when the database
// may still be starting.
func NewPool(ctx context.Context, dsn string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, fmt.Errorf("parse DATABASE_URL: %w", err)
	}

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("create pool: %w", err)
	}

	waitCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	for {
		if err = pool.Ping(waitCtx); err == nil {
			return pool, nil
		}
		select {
		case <-waitCtx.Done():
			pool.Close()
			return nil, fmt.Errorf("postgres not ready: %w", err)
		case <-time.After(500 * time.Millisecond):
		}
	}
}
