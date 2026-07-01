package database

import (
	"context"
	"fmt"
	"time"

	"github.com/redis/go-redis/v9"
)

// NewRedis connects to Redis and waits (up to 30s) for it to respond to PING.
func NewRedis(ctx context.Context, url string) (*redis.Client, error) {
	opt, err := redis.ParseURL(url)
	if err != nil {
		return nil, fmt.Errorf("parse REDIS_URL: %w", err)
	}

	client := redis.NewClient(opt)

	waitCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	for {
		if err = client.Ping(waitCtx).Err(); err == nil {
			return client, nil
		}
		select {
		case <-waitCtx.Done():
			_ = client.Close()
			return nil, fmt.Errorf("redis not ready: %w", err)
		case <-time.After(500 * time.Millisecond):
		}
	}
}
