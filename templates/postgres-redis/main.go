package main

import (
	"context"
	"embed"
	"io/fs"
	"log"
	"net/http"
	"os"

	"app/internal/database"
	"app/internal/db"

	"github.com/redis/go-redis/v9"
	"typhoon.dev/middleware"
	"typhoon.dev/typhoon"
	"typhoon.dev/typhoongen"
)

//go:embed db/migrations/*.sql
var migrationsFS embed.FS

// Package-level dependencies. They are populated in main() before the server
// starts. `typhoon gen` analyzes the handlers statically (it never runs main),
// so these being nil at generation time is fine.
var (
	queries *db.Queries
	rdb     *redis.Client
	version = typhoon.NewLiveValue(&Version{Value: 0})
)

// SetupApp wires the Tasks service. The typhoon CLI discovers the app by finding
// this exported function that returns *typhoon.App, then generates the typed
// TypeScript client from the registered handlers.
func SetupApp() *typhoon.App {
	app := typhoon.NewApp()
	app.WithMiddleware(middleware.CORSAllowAll())

	tasks := app.Service("Tasks")
	tasks.Register("List", typhoon.Query(ListTasks))
	tasks.Register("Create", typhoon.Exec(CreateTask))
	tasks.Register("Toggle", typhoon.Exec(ToggleTask))
	tasks.Register("Delete", typhoon.Exec(DeleteTask))
	tasks.Register("Version", version.Handler())

	return app
}

// TyphoonConfig customizes the TypeScript generator. Returning WithFlavor(Zod)
// emits Zod schemas for client-side validation from your Go `validate` tags.
func TyphoonConfig(g *typhoongen.Generator) *typhoongen.Generator {
	return g.
		EnumStyle("union").
		OptionalType("undefined").
		WithDiscovery().
		WithFlavor(typhoongen.FlavorZod)
}

func main() {
	ctx := context.Background()

	dbURL := env("DATABASE_URL", "postgres://typhoon:typhoon@localhost:5432/typhoon?sslmode=disable")
	redisURL := env("REDIS_URL", "redis://localhost:6379/0")
	port := env("PORT", "8080")

	pool, err := database.NewPool(ctx, dbURL)
	if err != nil {
		log.Fatalf("postgres: %v", err)
	}
	defer pool.Close()

	migrations, err := fs.Sub(migrationsFS, "db/migrations")
	if err != nil {
		log.Fatalf("migrations fs: %v", err)
	}
	if err := database.Migrate(ctx, pool, migrations); err != nil {
		log.Fatalf("migrate: %v", err)
	}

	redisClient, err := database.NewRedis(ctx, redisURL)
	if err != nil {
		log.Fatalf("redis: %v", err)
	}
	defer redisClient.Close()

	queries = db.New(pool)
	rdb = redisClient
	go watchChanges(ctx)

	addr := ":" + port
	log.Printf("typhoon server listening on %s", addr)
	if err := http.ListenAndServe(addr, SetupApp().Handler()); err != nil {
		log.Fatal(err)
	}
}

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
