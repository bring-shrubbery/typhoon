import { useState, useEffect, useCallback, FormEvent } from "react";
import { createClient, ServerError, ValidationError } from "@typhoon/client";
import { registry } from "./rpc/manifest";
import { schemaMap } from "./rpc/schemas.map.zod";
import type { Task } from "./rpc/types";
import { useAtom } from "./useAtom";

// One typed client for the whole app. `baseUrl: "/api"` matches the plugin's
// proxyPrefix in vite.config.ts. Requests are validated against the Zod schemas
// generated from your Go `validate` tags before they ever hit the network.
const client = createClient(registry, {
  baseUrl: "/api",
  schemas: schemaMap,
  validate: { request: true },
});

function formatError(err: unknown): string {
  if (err instanceof ValidationError) {
    return err.issues
      .map((i) => (i.path?.length ? `${i.path.join(".")}: ${i.message}` : i.message))
      .join("; ");
  }
  if (err instanceof ServerError) return err.message;
  return err instanceof Error ? err.message : "Unknown error";
}

export default function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Real-time: the server bumps a Version LiveValue (over Redis pub/sub) on every
  // change. We subscribe and refetch — so every browser tab and server instance
  // stays in sync automatically.
  const version = useAtom(client.Tasks.Version);

  const fetchTasks = useCallback(async () => {
    try {
      setTasks(await client.Tasks.List({}));
      setError(null);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  useEffect(() => {
    if (version.data?.value !== undefined) fetchTasks();
  }, [version.data?.value, fetchTasks]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    try {
      await client.Tasks.Create({ title: t });
      setTitle("");
      setError(null);
    } catch (err) {
      setError(formatError(err));
    }
  };

  const handleToggle = async (task: Task) => {
    try {
      await client.Tasks.Toggle({ id: task.id });
    } catch (err) {
      setError(formatError(err));
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await client.Tasks.Delete({ id });
    } catch (err) {
      setError(formatError(err));
    }
  };

  const remaining = tasks.filter((t) => !t.completed).length;

  return (
    <main className="app">
      <header>
        <h1>🌀 Typhoon Tasks</h1>
        <span className={`status ${version.isConnected ? "on" : "off"}`}>
          {version.isConnected ? "● live" : version.isConnecting ? "○ connecting" : "◌ offline"}
        </span>
      </header>

      <form onSubmit={handleCreate}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What needs to be done?"
          autoFocus
        />
        <button type="submit">Add</button>
      </form>

      {error && <div className="error">{error}</div>}
      {loading && <p className="hint">Loading…</p>}

      <ul className="tasks">
        {tasks.map((task) => (
          <li key={task.id} className={task.completed ? "done" : ""}>
            <label>
              <input
                type="checkbox"
                checked={task.completed}
                onChange={() => handleToggle(task)}
              />
              <span>{task.title}</span>
            </label>
            <button className="delete" onClick={() => handleDelete(task.id)} aria-label="Delete">
              ×
            </button>
          </li>
        ))}
      </ul>

      {!loading && tasks.length === 0 && (
        <p className="hint">No tasks yet. Add one above ↑</p>
      )}
      {tasks.length > 0 && (
        <footer className="hint">
          {remaining} of {tasks.length} remaining · open a second tab to see real-time sync
        </footer>
      )}
    </main>
  );
}
