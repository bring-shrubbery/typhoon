.PHONY: help up down dev gen build server smoke clean

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-10s\033[0m %s\n", $$1, $$2}'

up: ## Start Postgres + Redis (docker compose)
	docker compose up -d --wait

down: ## Stop Postgres + Redis
	docker compose down

dev: up ## Start the full-stack dev server (Go + Vite, hot reload)
	npm run dev

gen: ## Regenerate the typed TypeScript client from Go
	typhoon gen ./src/rpc

build: ## Production build (Go server + frontend)
	go build -o ./.typhoon/server .
	npm run build

server: up ## Build and run just the Go server
	go run .

smoke: ## Bring up services and run the end-to-end smoke test
	./scripts/smoke.sh

clean: ## Remove build artifacts and stop services
	docker compose down -v
	rm -rf .typhoon dist src/rpc
