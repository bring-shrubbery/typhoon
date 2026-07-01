import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { typhoon } from "@typhoon/vite-plugin";

// The typhoon plugin owns the full-stack dev loop:
//   - runs `typhoon gen` on startup and whenever a .go file changes
//   - builds and hot-swaps the Go server (zero-downtime blue/green)
//   - proxies /api/* to the Go server and surfaces build errors in the browser
export default defineConfig({
  plugins: [
    react(),
    typhoon({
      proxyPrefix: "/api",
      build: "go build -o ./.typhoon/server .",
      buildOutput: "./.typhoon/server",
      start: (port) => ({
        cmd: ["./.typhoon/server"],
        env: { PORT: String(port) },
      }),
      rpcDir: "./src/rpc",
      // The `typhoon` CLI. Resolved from node_modules/.bin or PATH.
      // Override with TYPHOON_CMD for custom setups.
      typhoonCommand: process.env.TYPHOON_CMD
        ? process.env.TYPHOON_CMD.split(" ")
        : "typhoon",
    }),
  ],
});
