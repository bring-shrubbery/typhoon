.PHONY: help bootstrap build test go-test e2e clean

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

bootstrap: ## Install JS deps and build the @typhoon/* packages
	npm install
	npm run build

build: ## Build the Go runtime and the TypeScript packages
	go build ./...
	npm run build

test: go-test ## Run all tests (Go)

go-test: ## Run the Go test suite
	go test ./...

e2e: ## Full end-to-end: scaffold an app and smoke-test it (needs Docker)
	./scripts/e2e.sh

clean: ## Remove build artifacts
	rm -rf packages/*/dist packages/vite-plugin/src/generated node_modules
