// Panel to kiosk-host messages: WebView2 takes objects, the WKWebView `nexusPanel` handler takes a JSON string.

export interface HitRect { x: number; y: number; w: number; h: number }

export type PanelHostMessage =
  // CSS px. `region`: only these rects take input; `full`: the whole window does.
  // `lease`: a transient full that the host drops unless it is renewed.
  | { type: 'nexus.panel.hitTest'; mode: 'region' | 'full'; dpr: number; rects: HitRect[]; lease?: boolean }
  | { type: 'nexus.panel.raise'; value: boolean }
  // The kiosk may take the keyboard while a surface with a text field is open.
  | { type: 'nexus.panel.activatable'; value: boolean }
  // Card areas the host blurs natively behind a see-through panel; `none` when frost is off or the panel is opaque.
  | FrostMessage;

export type FrostLevel = 'light' | 'heavy' | 'none';

export interface FrostMessage {
  type: 'nexus.panel.frost';
  level: FrostLevel;
  // The panel's own strength, so a host can scale its blur finer than the two levels.
  percent: number;
  dpr: number;
  // Card corner radius, CSS px.
  radius: number;
  rects: HitRect[];
  // The panel's resolved theme, so the host tints the frost to match. Hosts treat a missing theme as dark.
  theme?: FrostTheme;
}

export type FrostTheme = 'light' | 'dark';

interface HostPoster {
  postMessage(payload: unknown): void;
  addEventListener?(type: 'message', listener: (event: Event) => void): void;
  removeEventListener?(type: 'message', listener: (event: Event) => void): void;
}

// Cast at the call site: other surfaces declare their own webkit.messageHandlers shape.
interface PanelBridgeWindow {
  chrome?: { webview?: HostPoster };
  webkit?: { messageHandlers?: { nexusPanel?: HostPoster } };
}

let nextMonitorRequest = 0;
const MONITOR_REPLY_TIMEOUT_MS = 2000;

/** The Windows kiosk acknowledges queuing the command, not the monitors' physical state. */
export function requestMonitorsOff(onResult: (accepted: boolean) => void): () => void {
  const host = (window as unknown as PanelBridgeWindow).chrome?.webview;
  const requestId = ++nextMonitorRequest;
  let pending = true;
  const cleanup = () => {
    pending = false;
    window.clearTimeout(timer);
    host?.removeEventListener?.('message', onMessage);
    window.removeEventListener('pointerdown', interrupt, true);
    window.removeEventListener('keydown', interrupt, true);
    document.removeEventListener('visibilitychange', interrupt);
    pageObserver?.disconnect();
  };
  const cancel = () => {
    if (!pending) return;
    cleanup();
    try {
      host?.postMessage({ type: 'nexus.panel.cancelMonitorsOff', requestId });
    } catch {
      // The kiosk also expires pending requests independently of the page.
    }
  };
  const interrupt = () => {
    if (!pending) return;
    cancel();
    onResult(false);
  };
  const page = document.activeElement?.closest('[data-panel-page-id]');
  const pageObserver = page ? new MutationObserver(() => {
    if (page.getAttribute('aria-hidden') === 'true') interrupt();
  }) : null;
  const finish = (accepted: boolean) => {
    if (!pending) return;
    cleanup();
    onResult(accepted);
  };
  const onMessage = (event: Event) => {
    const msg = parsed((event as MessageEvent).data);
    if (msg?.type === 'nexus.panel.monitorsOffResult' && msg.requestId === requestId) {
      finish(msg.accepted === true);
    }
  };
  const timer = window.setTimeout(interrupt, MONITOR_REPLY_TIMEOUT_MS);
  try {
    window.addEventListener('pointerdown', interrupt, true);
    window.addEventListener('keydown', interrupt, true);
    document.addEventListener('visibilitychange', interrupt);
    if (page) pageObserver?.observe(page, { attributes: true, attributeFilter: ['aria-hidden'] });
    host?.addEventListener?.('message', onMessage);
    host?.postMessage({ type: 'nexus.panel.monitorsOff', requestId });
  } catch {
    finish(false);
  }
  return cancel;
}

function hostPoster(): { post: (msg: PanelHostMessage) => void } | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as PanelBridgeWindow;
  const win = w.chrome?.webview;
  if (win) return { post: msg => win.postMessage(msg) };
  const mac = w.webkit?.messageHandlers?.nexusPanel;
  if (mac) return { post: msg => mac.postMessage(JSON.stringify(msg)) };
  return null;
}

/** True inside the Windows kiosk (WebView2). */
export function panelHostIsWindows(): boolean {
  return typeof window !== 'undefined' && Boolean((window as unknown as PanelBridgeWindow).chrome?.webview);
}

/** True when a kiosk host is listening; a browser tab has none. */
export function panelHostAvailable(): boolean {
  return hostPoster() !== null;
}

/** Whether this kiosk must report its input region: display-bound panels, and the Y70 kiosk, which never has a display id. */
export function panelHitTestBound(kioskBehavior: boolean, displayBound: boolean, glassSurface: string, hostAvailable: boolean): boolean {
  return kioskBehavior && hostAvailable && (displayBound || glassSurface === 'y70');
}

export function postPanelHostMessage(msg: PanelHostMessage): void {
  hostPoster()?.post(msg);
}

interface Measurable { getBoundingClientRect(): { left: number; top: number; right: number; bottom: number } }

/** On-screen boxes of `elements` as whole CSS px clipped to the viewport; a paged-out widget adds nothing. */
export function collectHitRects(
  elements: Iterable<Measurable>,
  viewport: { width: number; height: number },
): HitRect[] {
  const rects: HitRect[] = [];
  for (const el of elements) {
    const r = el.getBoundingClientRect();
    const left = Math.max(0, Math.floor(r.left));
    const top = Math.max(0, Math.floor(r.top));
    const right = Math.min(viewport.width, Math.ceil(r.right));
    const bottom = Math.min(viewport.height, Math.ceil(r.bottom));
    if (right <= left || bottom <= top) continue;
    rects.push({ x: left, y: top, w: right - left, h: bottom - top });
  }
  return rects;
}

/** What the host should be told for the panel's current state. */
export function hitTestMessage(
  full: boolean,
  rects: HitRect[],
  dpr: number,
  lease = false,
): Extract<PanelHostMessage, { type: 'nexus.panel.hitTest' }> {
  if (!full) return { type: 'nexus.panel.hitTest', mode: 'region', dpr, rects };
  return { type: 'nexus.panel.hitTest', mode: 'full', ...(lease ? { lease: true } : {}), dpr, rects: [] };
}

export const REQUEST_HIT_TEST = 'nexus.panel.requestHitTest';
export const ORIGIN_MESSAGE = 'nexus.panel.origin';

/** Where the kiosk window sits in the monitor's full frame, CSS px; the full size is present when the host sends it. */
export interface KioskOrigin { originX: number; originY: number; fullW?: number; fullH?: number }

interface HostHook {
  requestHitTest(): void;
  setOrigin(origin: KioskOrigin): void;
}
type HostWindow = PanelBridgeWindow & { __nexusPanelHost?: HostHook };

const requestSubscribers = new Set<() => void>();
const originSubscribers = new Set<(origin: KioskOrigin) => void>();
let detach: (() => void) | null = null;

function fireRequest(): void {
  for (const cb of [...requestSubscribers]) cb();
}

function fireOrigin(origin: KioskOrigin): void {
  for (const cb of [...originSubscribers]) cb(origin);
}

function parsed(data: unknown): { type?: unknown; [key: string]: unknown } | null {
  if (typeof data === 'string') {
    try { return JSON.parse(data) as { type?: unknown } | null; } catch { return null; }
  }
  return typeof data === 'object' && data !== null ? data as { type?: unknown } : null;
}

const finite = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

function originOf(msg: Record<string, unknown>): KioskOrigin {
  return { originX: finite(msg.originX) ?? 0, originY: finite(msg.originY) ?? 0, fullW: finite(msg.fullW), fullH: finite(msg.fullH) };
}

function onMessage(event: Event): void {
  const msg = parsed((event as MessageEvent).data);
  if (msg?.type === REQUEST_HIT_TEST) fireRequest();
  else if (msg?.type === ORIGIN_MESSAGE) fireOrigin(originOf(msg));
}

// One hook and one listener pair serve every subscriber; the last unsubscribe removes them.
function subscribe<T>(set: Set<T>, cb: T): () => void {
  if (typeof window === 'undefined') return () => {};
  const w = window as unknown as HostWindow;
  if (requestSubscribers.size + originSubscribers.size === 0) {
    w.__nexusPanelHost = { requestHitTest: fireRequest, setOrigin: fireOrigin };
    w.chrome?.webview?.addEventListener?.('message', onMessage);
    window.addEventListener('message', onMessage);
    detach = () => {
      w.chrome?.webview?.removeEventListener?.('message', onMessage);
      window.removeEventListener('message', onMessage);
      delete w.__nexusPanelHost;
    };
  }
  set.add(cb);
  return () => {
    set.delete(cb);
    if (requestSubscribers.size + originSubscribers.size === 0) detach?.();
  };
}

/** Runs `cb` when the host asks for a re-report: macOS calls `__nexusPanelHost.requestHitTest()`, Windows posts a message. */
export function onHostRequestHitTest(cb: () => void): () => void {
  return subscribe(requestSubscribers, cb);
}

/** Runs `cb` when the host refits the kiosk and reports its new origin: macOS calls `__nexusPanelHost.setOrigin(...)`, Windows posts a message. */
export function onHostOrigin(cb: (origin: KioskOrigin) => void): () => void {
  return subscribe(originSubscribers, cb);
}

/** Strength bands the host maps to a native blur radius. */
export function frostLevelOf(percent: number): FrostLevel {
  if (!(percent > 0)) return 'none';
  return percent <= 50 ? 'light' : 'heavy';
}

export function frostMessage(percent: number, seeThrough: boolean, rects: HitRect[], dpr: number, radius: number, theme: FrostTheme = 'dark'): FrostMessage {
  const level = seeThrough ? frostLevelOf(percent) : 'none';
  if (level === 'none') return { type: 'nexus.panel.frost', level, percent: 0, dpr, radius: 0, rects: [] };
  return { type: 'nexus.panel.frost', level, percent, dpr, radius, rects, theme };
}
