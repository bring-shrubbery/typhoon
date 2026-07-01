#!/usr/bin/env node
// create-typhoon-app — scaffold a new Typhoon app.
//
// Usage:
//   npx create-typhoon-app [name] [options]
//
// Options:
//   --no-install     Skip `npm install`
//   --no-gen         Skip generating the typed client (`typhoon gen`)
//   --no-git         Skip `git init`
//   --template <t>   Template to use (default: postgres-redis)
//   -h, --help       Show help
//
// It copies a template, wires the frontend to the @typhoon/* packages and the Go
// module to the typhoon runtime, installs dependencies, builds the `typhoon` CLI,
// and generates the typed client — leaving you with an app that runs immediately.

import { execFileSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  cpSync,
  mkdirSync,
  readdirSync,
} from "node:fs";
import { join, resolve, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// ── tiny ANSI helpers ──────────────────────────────────────────────────────
const c = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
};
const log = (m = "") => console.log(m);
const step = (m) => console.log(`${c.cyan}▸${c.reset} ${m}`);
const ok = (m) => console.log(`  ${c.green}✓${c.reset} ${m}`);
const warn = (m) => console.log(`  ${c.yellow}!${c.reset} ${m}`);
const die = (m) => {
  console.error(`\n${c.red}✗ ${m}${c.reset}\n`);
  process.exit(1);
};

// ── parse args ─────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const opts = {
  install: true,
  gen: true,
  git: true,
  template: "postgres-redis",
  name: null,
};
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--no-install") opts.install = false;
  else if (a === "--no-gen") opts.gen = false;
  else if (a === "--no-git") opts.git = false;
  else if (a === "--template") opts.template = args[++i];
  else if (a === "-h" || a === "--help") {
    log(`${c.bold}create-typhoon-app${c.reset} — scaffold a Typhoon app

Usage: npx create-typhoon-app [name] [options]

Options:
  --no-install     Skip npm install
  --no-gen         Skip generating the typed client
  --no-git         Skip git init
  --template <t>   Template (default: postgres-redis)
  -h, --help       Show this help`);
    process.exit(0);
  } else if (a.startsWith("-")) die(`Unknown option: ${a}`);
  else if (!opts.name) opts.name = a;
}

// ── locate the typhoon fork + template ─────────────────────────────────────
// forkRoot is the checkout that holds the Go runtime and @typhoon/* packages.
const forkRoot = resolve(__dirname, "..", "..");
const bundledTemplates = join(__dirname, "templates");
const forkTemplates = join(forkRoot, "templates");
const templatesDir = existsSync(bundledTemplates) ? bundledTemplates : forkTemplates;
const templateDir = join(templatesDir, opts.template);

const isLocalFork =
  existsSync(join(forkRoot, "go.mod")) &&
  readFileSync(join(forkRoot, "go.mod"), "utf8").includes("module typhoon.dev") &&
  existsSync(join(forkRoot, "packages", "client")) &&
  existsSync(join(forkRoot, "packages", "vite-plugin"));

if (!existsSync(templateDir)) {
  die(
    `Template "${opts.template}" not found at ${templateDir}.\n` +
      `Available: ${existsSync(templatesDir) ? readdirSync(templatesDir).join(", ") : "(none)"}`,
  );
}
if (!isLocalFork) {
  // Published @typhoon/* + typhoon.dev module distribution is not wired yet.
  die(
    `create-typhoon-app currently runs from a typhoon monorepo checkout.\n` +
      `Clone https://github.com/… and run it from there (published mode is coming).`,
  );
}

// ── resolve target dir ─────────────────────────────────────────────────────
const rawName = opts.name || "typhoon-app";
const targetDir = resolve(process.cwd(), rawName);
const appName = basename(targetDir).replace(/[^a-zA-Z0-9._-]/g, "-").toLowerCase() || "typhoon-app";

if (existsSync(targetDir) && readdirSync(targetDir).length > 0) {
  die(`Target directory ${c.bold}${rawName}${c.reset} exists and is not empty.`);
}

log();
log(`${c.bold}🌀 Creating a Typhoon app${c.reset} ${c.dim}(${opts.template})${c.reset}`);
log(`   ${c.dim}${targetDir}${c.reset}`);
log();

// ── 1. copy template ───────────────────────────────────────────────────────
step("Copying template");
const SKIP = new Set(["node_modules", ".typhoon", "dist", "src/rpc"]);
mkdirSync(targetDir, { recursive: true });
cpSync(templateDir, targetDir, {
  recursive: true,
  filter: (src) => {
    const rel = src.slice(templateDir.length + 1).replace(/\\/g, "/");
    if (!rel) return true;
    if (SKIP.has(rel)) return false;
    if (rel.startsWith("src/rpc") || rel.startsWith(".typhoon") || rel.startsWith("node_modules"))
      return false;
    return true;
  },
});
ok("template files copied");

// ── 2. wire go.mod to the local typhoon runtime ────────────────────────────
step("Wiring the Go module to the typhoon runtime");
const goModPath = join(targetDir, "go.mod");
let goMod = readFileSync(goModPath, "utf8");
goMod = goMod.replace(
  /replace typhoon\.dev => .*/,
  `replace typhoon.dev => ${forkRoot}`,
);
writeFileSync(goModPath, goMod);
ok(`replace typhoon.dev => ${c.dim}${forkRoot}${c.reset}`);

// ── 3. wire frontend deps to the local @typhoon/* packages ─────────────────
step("Wiring frontend deps to @typhoon/* packages");
const pkgPath = join(targetDir, "package.json");
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
pkg.name = appName;
pkg.dependencies["@typhoon/client"] = `file:${join(forkRoot, "packages", "client")}`;
pkg.devDependencies["@typhoon/vite-plugin"] = `file:${join(forkRoot, "packages", "vite-plugin")}`;
writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
ok("package.json points at local @typhoon/client and @typhoon/vite-plugin");

// ── 4. .env from .env.example ──────────────────────────────────────────────
const envExample = join(targetDir, ".env.example");
if (existsSync(envExample) && !existsSync(join(targetDir, ".env"))) {
  writeFileSync(join(targetDir, ".env"), readFileSync(envExample));
  ok(".env created from .env.example");
}

// ── helper to run commands ─────────────────────────────────────────────────
function run(cmd, cmdArgs, cwd, quiet = true) {
  return execFileSync(cmd, cmdArgs, {
    cwd,
    stdio: quiet ? ["ignore", "pipe", "pipe"] : "inherit",
    encoding: "utf8",
  });
}

// ── 5. ensure the vite plugin is built (its dist is generated on demand) ────
const vitePluginDist = join(forkRoot, "packages", "vite-plugin", "dist", "index.js");
if (!existsSync(vitePluginDist)) {
  step("Building @typhoon/vite-plugin");
  try {
    run("npm", ["run", "build", "--workspace", "@typhoon/vite-plugin"], forkRoot);
    ok("@typhoon/vite-plugin built");
  } catch (e) {
    warn("could not build @typhoon/vite-plugin automatically; run `npm run build` in the fork");
  }
}

// ── 6. install frontend deps ───────────────────────────────────────────────
if (opts.install) {
  step("Installing npm dependencies");
  try {
    run("npm", ["install"], targetDir, false);
    ok("dependencies installed");
  } catch {
    die("npm install failed");
  }
}

// ── 7. build the `typhoon` CLI into node_modules/.bin ──────────────────────
if (opts.install) {
  step("Building the typhoon CLI");
  const binDir = join(targetDir, "node_modules", ".bin");
  mkdirSync(binDir, { recursive: true });
  try {
    run("go", ["build", "-o", join(binDir, "typhoon"), "./cmd/typhoon"], forkRoot);
    ok("typhoon CLI available in node_modules/.bin");
  } catch (e) {
    warn("could not build the typhoon CLI; run `go build -o node_modules/.bin/typhoon ./cmd/typhoon` from the fork");
  }
}

// ── 8. tidy go modules ─────────────────────────────────────────────────────
step("Resolving Go modules (go mod tidy)");
try {
  run("go", ["mod", "tidy"], targetDir);
  ok("go modules resolved");
} catch {
  warn("go mod tidy failed (network?). Run it manually before building the server.");
}

// ── 9. generate the typed client ───────────────────────────────────────────
if (opts.gen && opts.install) {
  step("Generating the typed TypeScript client");
  try {
    const bin = join(targetDir, "node_modules", ".bin", "typhoon");
    run(existsSync(bin) ? bin : "typhoon", ["gen", "./src/rpc"], targetDir);
    ok("src/rpc generated");
  } catch {
    warn("could not run `typhoon gen`; it will run automatically on `npm run dev`");
  }
}

// ── 10. git init ───────────────────────────────────────────────────────────
if (opts.git && !existsSync(join(targetDir, ".git"))) {
  try {
    run("git", ["init", "-q"], targetDir);
    run("git", ["add", "-A"], targetDir);
    // -c commit.gpgsign=false avoids hanging on a pinentry prompt if the user
    // has global commit signing enabled.
    run(
      "git",
      ["-c", "commit.gpgsign=false", "commit", "-q", "-m", "Initial commit from create-typhoon-app"],
      targetDir,
    );
    ok("git repository initialized");
  } catch {
    warn("git init skipped");
  }
}

// ── done ───────────────────────────────────────────────────────────────────
log();
log(`${c.green}${c.bold}✔ Your Typhoon app is ready!${c.reset}`);
log();
log(`Next steps:`);
log(`  ${c.cyan}cd ${rawName}${c.reset}`);
if (!opts.install) log(`  ${c.cyan}npm install${c.reset}`);
log(`  ${c.cyan}npm run db:up${c.reset}   ${c.dim}# start Postgres + Redis (needs Docker)${c.reset}`);
log(`  ${c.cyan}npm run dev${c.reset}     ${c.dim}# Go + Vite, hot reload → http://localhost:5173${c.reset}`);
log();
log(`Validate everything end to end:`);
log(`  ${c.cyan}make smoke${c.reset}`);
log();
