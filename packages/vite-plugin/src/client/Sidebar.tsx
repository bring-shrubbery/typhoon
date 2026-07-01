import { Show, For, createSignal, createEffect, onCleanup, onMount, createResource } from "solid-js";
import type { GetStatusResponse } from "../devserver/types";
import type { TyphoonRpcError, DiscoverySchema, TypeRef, TypeDescriptor } from "./types";
import type { SidebarSide } from "./DevTools";
import { Pane, type DropPosition } from "./Pane";

declare const __TYPHOON_VERSION__: string;

// Check if a type reference is "empty" (typhoon.Empty, Any, or Empty primitive)
function isEmptyType(ref: TypeRef | undefined): boolean {
  if (!ref) return true;
  if (ref.kind === "primitive") {
    const pk = ref.primitiveKind?.toLowerCase();
    return pk === "any" || pk === "empty";
  }
  if (ref.kind === "reference" && ref.name === "Empty") return true;
  return false;
}

// Format a type reference for display (simplified: elide nullability and empty)
function formatTypeRef(ref: TypeRef | undefined): string {
  if (!ref || isEmptyType(ref)) return "";
  switch (ref.kind) {
    case "reference": return ref.name || "";
    case "primitive": return ref.primitiveKind?.toLowerCase() || "";
    case "array": {
      const el = formatTypeRef(ref.element);
      return el ? `${el}[]` : "";
    }
    case "ptr": return formatTypeRef(ref.element); // unwrap nullable
    default: return "";
  }
}

// Format request parameters as field names
function formatRequestParams(ref: TypeRef | undefined, types: TypeDescriptor[] | undefined): string {
  if (!ref || isEmptyType(ref) || ref.kind !== "reference" || !types) return "";
  const typeDef = types.find(t => t.Name.name === ref.name);
  if (!typeDef?.Fields?.length) return "";
  const fields = typeDef.Fields;
  if (fields.length <= 3) {
    return fields.map(f => f.jsonName).join(", ");
  }
  return fields.slice(0, 2).map(f => f.jsonName).join(", ") + ", ...";
}

// Fetch discovery schema from typhoon plugin endpoint
const fetchDiscovery = async (): Promise<DiscoverySchema | null> => {
  try {
    const res = await fetch("/__typhoon/discovery");
    if (!res.ok) return null;
    const data = await res.json();
    // Unwrap RPC response format: { result: { discovery: {...} } }
    return data.result?.discovery ?? data;
  } catch {
    return null;
  }
};

interface ConnectionStalledInfo {
  opId: string;
  message: string;
  docsUrl: string;
}

interface DevToolsState {
  status: GetStatusResponse | null;
  rpcError: TyphoonRpcError | null;
  disconnectedSince: number | null;
  errorSince: number | null;
  connectionStalled: ConnectionStalledInfo | null;
}

interface SidebarProps {
  state: DevToolsState;
  side: SidebarSide;
  docked: boolean;
  onCollapse: () => void;
  onToggleDocked: () => void;
  onDismissRpcError: () => void;
}

const PHASE_LABELS: Record<string, string> = {
  prebuild: "Prebuild",
  build: "Build",
  runtime: "Runtime",
};

function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h`;
}

interface Rawr { color: string; weight: string; size: number; text: string }
let _r: Rawr[] = [];
let _i = 0;

export function Sidebar(props: SidebarProps) {
  const [copied, setCopied] = createSignal(false);
  const [expandedServices, setExpandedServices] = createSignal<Record<string, boolean>>({});

  // Track when server becomes ready to refetch discovery schema
  const [schemaVersion, setSchemaVersion] = createSignal(0);
  let wasReloading = false;
  createEffect(() => {
    const status = props.state.status?.status;
    if (wasReloading && status === "ok") {
      // Server just finished reloading - refetch schema
      setSchemaVersion(v => v + 1);
    }
    wasReloading = status === "reloading" || status === "starting";
  });

  // Refetch discovery when schemaVersion changes
  const [discovery] = createResource(schemaVersion, fetchDiscovery);

  const toggleService = (name: string) => {
    setExpandedServices(prev => ({ ...prev, [name]: !prev[name] }));
  };

  // Tick for duration updates
  const [tick, setTick] = createSignal(0);
  const interval = setInterval(() => setTick((t) => t + 1), 1000);
  onCleanup(() => clearInterval(interval));

  // Pane state management
  const STORAGE_KEY_COLLAPSED = "typhoon-panes-collapsed";
  const STORAGE_KEY_ORDER = "typhoon-panes-order";
  const DEFAULT_ORDER = ["system", "services"];

  const loadPaneState = () => {
    try {
      return {
        collapsed: JSON.parse(sessionStorage.getItem(STORAGE_KEY_COLLAPSED) || "{}") as Record<string, boolean>,
        order: JSON.parse(sessionStorage.getItem(STORAGE_KEY_ORDER) || "null") as string[] | null,
      };
    } catch {
      return { collapsed: {}, order: null };
    }
  };

  const initial = loadPaneState();
  // Merge stored order with DEFAULT_ORDER to include any new panes
  const mergedOrder = initial.order
    ? [...initial.order, ...DEFAULT_ORDER.filter((id) => !initial.order!.includes(id))]
    : DEFAULT_ORDER;
  const [paneCollapsed, setPaneCollapsed] = createSignal<Record<string, boolean>>(initial.collapsed);
  const [paneOrder, setPaneOrder] = createSignal<string[]>(mergedOrder);
  const [draggedPane, setDraggedPane] = createSignal<string | null>(null);
  let dragStartOrder: string[] | null = null;

  // Persist pane state to sessionStorage
  createEffect(() => {
    sessionStorage.setItem(STORAGE_KEY_COLLAPSED, JSON.stringify(paneCollapsed()));
    sessionStorage.setItem(STORAGE_KEY_ORDER, JSON.stringify(paneOrder()));
  });

  const togglePane = (id: string) => {
    setPaneCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleDragStart = (paneId: string) => {
    dragStartOrder = [...paneOrder()];
    setDraggedPane(paneId);
  };

  const movePane = (targetId: string, position: DropPosition) => {
    const fromId = draggedPane();
    if (!fromId || fromId === targetId) return;

    const order = [...paneOrder()];
    const fromIndex = order.indexOf(fromId);

    // Special case: dropping at the start
    if (targetId === "__start__") {
      if (fromIndex === 0) return;
      order.splice(fromIndex, 1);
      order.unshift(fromId);
    } else if (targetId === "__end__") {
      // Special case: dropping at the end
      if (fromIndex === order.length - 1) return;
      order.splice(fromIndex, 1);
      order.push(fromId);
    } else {
      const toIndex = order.indexOf(targetId);
      if (fromIndex === -1 || toIndex === -1) return;

      // Calculate insert position based on drop position indicator
      let insertIndex: number;
      if (position === "before") {
        insertIndex = fromIndex < toIndex ? toIndex - 1 : toIndex;
      } else {
        insertIndex = fromIndex < toIndex ? toIndex : toIndex + 1;
      }
      // Skip if already in position
      if (insertIndex === fromIndex) return;

      order.splice(fromIndex, 1);
      order.splice(insertIndex, 0, fromId);
    }

    setPaneOrder(order);
  };

  const handleDragEnd = (e: DragEvent) => {
    // dropEffect is "none" when dropped outside valid targets (cancelled)
    if (e.dataTransfer?.dropEffect === "none" && dragStartOrder) {
      setPaneOrder(dragStartOrder);
    }
    dragStartOrder = null;
    setDraggedPane(null);
  };

  // Vite status: connected unless vite_disconnected
  const viteStatus = (): { label: string; state: "ok" | "disconnected" } => {
    const s = props.state.status;
    if (!s || s.status === "vite_disconnected") {
      return { label: "Disconnected", state: "disconnected" };
    }
    return { label: "✓", state: "ok" };
  };

  // API status: derived from the status
  const apiStatus = (): { label: string; state: "ok" | "error" | "building" | "disconnected" } => {
    const s = props.state.status;
    if (!s) return { label: "Connecting...", state: "disconnected" };

    switch (s.status) {
      case "ok":
        return { label: "✓", state: "ok" };
      case "error":
        return { label: `${PHASE_LABELS[s.phase] || "Build"} Error`, state: "error" };
      case "reloading":
        return { label: "Reloading...", state: "building" };
      case "starting":
        return { label: "Starting...", state: "building" };
      case "disconnected":
        return { label: "Disconnected", state: "disconnected" };
      case "vite_disconnected":
        return { label: "—", state: "disconnected" };
    }
  };

  const duration = () => {
    tick();
    const timestamp = props.state.errorSince ?? props.state.disconnectedSince;
    if (!timestamp) return null;
    return formatDuration(Date.now() - timestamp);
  };

  const errorStatus = () => {
    const s = props.state.status;
    return s?.status === "error" ? s : null;
  };

  // Auto-expand system pane and move to top on mount if there's an error
  onMount(() => {
    if (errorStatus()) {
      // Expand system pane
      setPaneCollapsed((prev) => ({ ...prev, system: false }));
      // Move system to top
      const order = paneOrder();
      const systemIndex = order.indexOf("system");
      if (systemIndex > 0) {
        const newOrder = ["system", ...order.filter((id) => id !== "system")];
        setPaneOrder(newOrder);
      }
    }
  });

  const copyError = async () => {
    const err = errorStatus();
    if (!err) return;
    const text = (err.command ? `${err.cwd}$ ${err.command}\n\n` : "") + err.error.trim();
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const onTigerClick = () => {
    const s = props.state.status;
    if (s?.status === "ok" && s.rawrData?.length && !_r.length) {
      for (const b of s.rawrData) {
        try {
          const [color, weight, size, text] = atob(b).split("|");
          _r.push({ color, weight, size: parseInt(size, 10), text });
        } catch {}
      }
    }
    if (!_r.length) return;
    const m = _r[_i];
    const style = `color:${m.color};font-weight:${m.weight};font-size:${m.size}px`;
    console.log(`%c🐯 ${m.text}`, style);
    _i = (_i + 1) % _r.length;
  };

  return (
    <div class="typhoon-sidebar" classList={{
      "typhoon-sidebar--left": props.side === "left",
      "typhoon-sidebar--docked": props.docked
    }}>
      {/* Header */}
      <div class="typhoon-sidebar-header">
        <div class="typhoon-sidebar-title">
          <span class="typhoon-sidebar-icon" onClick={onTigerClick}>🐯</span>
          <span class="typhoon-sidebar-name">typhoon dev tools</span>
          <span class="typhoon-sidebar-version">v{__TYPHOON_VERSION__}</span>
        </div>
        <div class="typhoon-sidebar-header-actions">
          <button
            class="typhoon-sidebar-dock-btn"
            classList={{ "typhoon-sidebar-dock-btn--active": props.docked }}
            onClick={props.onToggleDocked}
            title={props.docked ? "Undock (overlay mode)" : "Dock (shift page content)"}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <line x1="15" y1="3" x2="15" y2="21" />
            </svg>
          </button>
          <button class="typhoon-sidebar-collapse" onClick={props.onCollapse} title="Collapse">
            {props.side === "right" ? "→" : "←"}
          </button>
        </div>
      </div>

      {/* Panes */}
      <div class="typhoon-sidebar-panes" ondragend={handleDragEnd}>
        {/* Drop zone for moving to start of list */}
        <Show when={draggedPane()}>
          <div
            class="typhoon-pane-drop-end"
            ondragover={(e) => {
              e.preventDefault();
              e.stopPropagation();
              movePane("__start__", "before");
            }}
          />
        </Show>
        <For each={paneOrder()}>
          {(paneId) => {
            if (paneId === "system") {
              const systemCollapsedStatus = () => {
                const vite = viteStatus();
                const api = apiStatus();
                if (vite.state !== "ok") return vite.label;
                if (api.state !== "ok") return api.label;
                return "OK";
              };

              return (
                <Pane
                  id="system"
                  title="System Status"
                  collapsed={paneCollapsed().system ?? false}
                  collapsedStatus={systemCollapsedStatus}
                  onToggle={() => togglePane("system")}
                  onDragStart={() => handleDragStart("system")}
                  onDragOver={(pos) => movePane("system", pos)}
                  isDragging={draggedPane() === "system"}
                >
                  <div class="typhoon-sidebar-status-grid">
                    <div class="typhoon-sidebar-status-item">
                      <span class="typhoon-sidebar-status-name">Vite</span>
                      <span class={`typhoon-sidebar-status-value typhoon-sidebar-status-value--${viteStatus().state}`}>
                        {viteStatus().label}
                      </span>
                      <Show when={duration() && viteStatus().state === "disconnected"}>
                        <span class="typhoon-sidebar-status-duration">{duration()}</span>
                      </Show>
                    </div>
                    <div class="typhoon-sidebar-status-item">
                      <span class="typhoon-sidebar-status-name">Go</span>
                      <span class={`typhoon-sidebar-status-value typhoon-sidebar-status-value--${apiStatus().state}`}>
                        {apiStatus().label}
                      </span>
                      <Show when={duration() && viteStatus().state === "ok" && apiStatus().state !== "ok"}>
                        <span class="typhoon-sidebar-status-duration">{duration()}</span>
                      </Show>
                      <Show when={props.state.status?.status === "ok" && props.state.status?.port}>
                        <span class="typhoon-sidebar-status-port">port {props.state.status?.port}</span>
                      </Show>
                    </div>
                  </div>
                  <Show when={errorStatus()}>
                    {(err) => (
                      <div class="typhoon-sidebar-error">
                        <div class="typhoon-sidebar-error-header">
                          <span class="typhoon-sidebar-error-title">Error Output</span>
                          <button
                            class="typhoon-sidebar-error-copy"
                            classList={{ "typhoon-sidebar-error-copy--copied": copied() }}
                            onClick={copyError}
                          >
                            {copied() ? "Copied" : "Copy"}
                          </button>
                        </div>
                        <Show when={err().command}>
                          <p class="typhoon-sidebar-error-cmd">$ {err().command}</p>
                        </Show>
                        <pre class="typhoon-sidebar-error-output">{err().error}</pre>
                        <p class="typhoon-sidebar-error-hint">Fix the error and save — auto-reloads when fixed.</p>
                      </div>
                    )}
                  </Show>
                </Pane>
              );
            }

            if (paneId === "services") {
              const services = () => discovery()?.Services ?? [];

              return (
                <Pane
                  id="services"
                  title="Services"
                  collapsed={paneCollapsed().services ?? false}
                  collapsedStatus={() => {
                    const count = services().length;
                    return count > 0 ? `${count}` : null;
                  }}
                  onToggle={() => togglePane("services")}
                  onDragStart={() => handleDragStart("services")}
                  onDragOver={(pos) => movePane("services", pos)}
                  isDragging={draggedPane() === "services"}
                >
                  <Show when={services().length > 0} fallback={
                    <div class="typhoon-pane-empty">{discovery.loading ? "Loading..." : "No services available"}</div>
                  }>
                    <ul class="typhoon-sidebar-services">
                      <For each={services()}>
                        {(svc) => (
                          <li class="typhoon-sidebar-service">
                            <div
                              class="typhoon-sidebar-service-header"
                              onClick={() => toggleService(svc.name)}
                            >
                              <span class="typhoon-sidebar-service-toggle">
                                {expandedServices()[svc.name] ? "▼" : "▶"}
                              </span>
                              <span class="typhoon-sidebar-service-name">{svc.name}</span>
                              <span class="typhoon-sidebar-service-count">({svc.endpoints.length})</span>
                            </div>
                            <Show when={expandedServices()[svc.name]}>
                              <ul class="typhoon-sidebar-endpoints">
                                <For each={svc.endpoints}>
                                  {(ep) => {
                                    const primitive = ep.primitive || "exec";
                                    const label = {
                                      query: "Query",
                                      exec: "Exec",
                                      stream: "Stream",
                                      livevalue: "LiveValue",
                                    }[primitive] || primitive;
                                    const params = formatRequestParams(ep.request, discovery()?.Types);
                                    const res = formatTypeRef(ep.response);
                                    return (
                                      <li class="typhoon-sidebar-endpoint">
                                        <div class="typhoon-sidebar-endpoint-left">
                                          <span class={`typhoon-sidebar-endpoint-verb typhoon-sidebar-endpoint-verb--${primitive}`}>
                                            {label}
                                          </span>
                                          <span class="typhoon-sidebar-endpoint-sig">
                                            {ep.name}({params})
                                          </span>
                                        </div>
                                        {res && <span class="typhoon-sidebar-endpoint-res"><span class="typhoon-sidebar-endpoint-arrow">→</span> {res}</span>}
                                      </li>
                                    );
                                  }}
                                </For>
                              </ul>
                            </Show>
                          </li>
                        )}
                      </For>
                    </ul>
                  </Show>
                </Pane>
              );
            }

            return null;
          }}
        </For>
        {/* Drop zone for moving to end of list */}
        <Show when={draggedPane()}>
          <div
            class="typhoon-pane-drop-end"
            ondragover={(e) => {
              e.preventDefault();
              movePane("__end__", "after");
            }}
          />
        </Show>
      </div>

      {/* RPC Error */}
      <Show when={props.state.rpcError}>
        {(rpcErr) => (
          <div class="typhoon-sidebar-rpc-error">
            <div class="typhoon-sidebar-error-header">
              <span class="typhoon-sidebar-error-title">RPC Error</span>
              <button class="typhoon-sidebar-error-dismiss" onClick={props.onDismissRpcError}>×</button>
            </div>
            <div class="typhoon-sidebar-rpc-endpoint">
              {rpcErr().service}.{rpcErr().method}
            </div>
            <div class="typhoon-sidebar-rpc-details">
              <span class="typhoon-sidebar-rpc-code">{rpcErr().code}</span>
              <span class="typhoon-sidebar-rpc-message">{rpcErr().message}</span>
            </div>
          </div>
        )}
      </Show>

      {/* Connection Stalled Warning */}
      <Show when={props.state.connectionStalled}>
        {(stalled) => (
          <div class="typhoon-sidebar-warning">
            <div class="typhoon-sidebar-warning-header">
              <span class="typhoon-sidebar-warning-icon">⚠️</span>
              <span class="typhoon-sidebar-warning-title">Connection Stalled</span>
            </div>
            <div class="typhoon-sidebar-warning-message">
              "{stalled().opId}" has been connecting for 3+ seconds.
              This is likely caused by browser HTTP/1.1 connection limits.
            </div>
            <div class="typhoon-sidebar-warning-fix">
              <strong>Fix:</strong> Enable HTTP/2 by adding <code>@vitejs/plugin-basic-ssl</code> to your vite.config
            </div>
            <a
              class="typhoon-sidebar-warning-link"
              href={stalled().docsUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Learn more →
            </a>
          </div>
        )}
      </Show>

    </div>
  );
}
