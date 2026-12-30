import { useCallback, useEffect, useRef, useState } from 'react';
import { patchPanelDeviceWithStatus } from '../../api/panel';
import {
  isFreeformWidgetSize,
  isSingleWidgetSurface,
  normalizePanelWidgetSizeForSurface,
  type PanelLayout,
  type PanelSurface,
  type PanelWidget,
  type PanelWidgetSize,
  type ForcedGrid,
} from '../types';
import { lookupApp, sizesForSurface, appAvailableForSurface } from '../widgets/registry';
import { defaultLayoutForSurface } from './defaultLayout';
import { REMOVED_WIDGET_TYPES } from './removedWidgetTypes';
import { sizeToSpan } from './grid';
import type { PanelRecordState } from './usePanelRecord';
import { broadcastLayoutChanged } from './panelSync';
import {
  getMarketplaceListing,
  hasMarketplaceLoadedOnce,
  isMarketplaceRegistryExpired,
  isMarketplaceType,
  marketplaceIdFromType,
  normalizeAppType,
} from '../../widgets/marketplaceRegistry';


// PanelRoutes' 403 ApiResponse.Fail body for a phone-session layout save that
// introduces a privileged deck action (DeckLayoutPolicy). A 403 on this route
// can also come from the Pair Remote killswitch or a non-panel session, which
// this msg check excludes.
const DECK_ACTION_REQUIRES_DESKTOP_MSG = 'deck_action_requires_desktop';

const SAVE_FORBIDDEN_NOTICE_MS = 5000;

// Cell footprint; the round tile has the same footprint as 2x2.
const sizeArea = (size: PanelWidgetSize): number => {
  const span = sizeToSpan(size);
  return span.cols * span.rows;
};

// Pick the size from `allowed` closest in area to `requested`. Ties prefer
// the smaller size so the widget shrinks-to-fit rather than blowing up. The
// mapping is deterministic so re-normalizing a normalized layout is a no-op.
export function nearestAllowedSize(
  requested: PanelWidgetSize,
  allowed: readonly PanelWidgetSize[],
  fallback: PanelWidgetSize,
): PanelWidgetSize {
  if (allowed.includes(requested)) return requested;
  if (allowed.length === 0) return fallback;
  const target = sizeArea(requested);
  // A 4-wide widget (4x1, 4x2 or 4x4) becomes a square tile, never the tall 2x4 strip.
  const squares = requested === '4x1' || requested === '4x2' || requested === '4x4' ? allowed.filter(s => s !== '2x4') : allowed;
  return (squares.length > 0 ? squares : allowed).slice().sort((a, b) => {
    const da = Math.abs(sizeArea(a) - target);
    const db = Math.abs(sizeArea(b) - target);
    if (da !== db) return da - db;
    return sizeArea(a) - sizeArea(b);
  })[0];
}

// Drop widgets that no longer exist in the registry or are unsupported on the
// current surface, and snap any widget whose size is not in its meta.sizes
// list to the nearest allowed size. Without this, a profile saved with an
// out-of-spec size renders the widget at a size its CSS does not handle,
// producing layout glitches and re-render churn.
function reconcileAppsAgainstRegistry(
  widgets: readonly PanelWidget[],
  surface: PanelSurface,
  deviceTouch?: boolean,
  forcedGrid?: ForcedGrid,
  displayBound = false,
): PanelWidget[] {
  return widgets.flatMap((rawWidget): PanelWidget[] => {
    // A pre-v11 service (my.hellonexus.com against an older LAN box) still
    // serves legacy marketplace:-prefixed app placements; rewrite instead of
    // treating them as unknown, or this reconcile would delete them and the
    // layout writer would persist the loss.
    const type = normalizeAppType(rawWidget.type);
    const widget = type === rawWidget.type ? rawWidget : { ...rawWidget, type };
    const def = lookupApp(widget.type);
    if (!def) {
      // Marketplace widget rectangles can stick around in the layout
      // through one of two windows:
      //   1. App-start: the marketplace registry hasn't loaded yet, so
      //      every app:* type is "unknown" transiently. Preserve
      //      the rect so a slow first fetch doesn't silently delete the
      //      user's widgets; the cell renders empty at its span until the
      //      listing lands, since lookupApp resolves no component for it.
      //   2. Post-load: the registry HAS loaded but the listing for this
      //      id is missing - the widget was uninstalled (or renamed, e.g.
      //      com.nexus.* → com.hellonexus.*). Drop it from the layout so the
      //      panel doesn't show an "unknown:" cell forever.
      if (isMarketplaceType(widget.type)) {
        if (!hasMarketplaceLoadedOnce()) return [widget];
        const id = marketplaceIdFromType(widget.type);
        if (id && getMarketplaceListing(id)) return [widget];
        // A read past the freshness window cannot tell an uninstalled app from
        // one installed since it; useMarketplaceRegistryRefresh reloads and a
        // later pass decides.
        if (isMarketplaceRegistryExpired()) return [widget];
        // An uninstall purges the placement service-side, so a miss against a
        // current registry is an app the listing hides (OEM gating) or one whose
        // files went missing.
         
        console.info(`[panel-layout] dropping orphaned marketplace widget: ${widget.type}`);
        return [];
      }
      return [];
    }
    if (!appAvailableForSurface(def.meta, surface, { deviceTouch, forcedGrid, displayBound })) return [];
    const surfaceSize = normalizePanelWidgetSizeForSurface(widget.size, surface);
    const allowed = sizesForSurface(def.meta, surface, deviceTouch, forcedGrid);
    // A freeform widget keeps any span it was resized to; the grid clamps it per device.
    const finalSize = def.meta.freeform && isFreeformWidgetSize(surfaceSize) && allowed.length > 0
      ? surfaceSize
      : nearestAllowedSize(surfaceSize, allowed, def.meta.defaultSize);
    if (finalSize === widget.size) return [widget];
    return [{ ...widget, size: finalSize }];
  });
}

interface UsePanelLayoutResult {
  layout: PanelLayout;
  loaded: boolean;
  /**
   * No stored layout is in hand (the record is missing, or the service has
   * not answered yet), so the panel renders a default that must never be
   * written back over the stored one.
   */
  deviceMissing: boolean;
  /**
   * The last save was refused as a privileged deck edit from a phone session
   * (PanelRoutes' DeckLayoutPolicy). Drives a transient notice; cleared by
   * the next successful save.
   */
  saveForbidden: boolean;
  /**
   * `layout` is derived from the record's STORED layout, not from the local
   * seed. Anything acting on the user's placement (PanelApp's
   * immersive-on-load latch) waits for this: `loaded` only says the record
   * fetch settled, and the swap lands one render later.
   */
  hydrated: boolean;
  /** Raw source paired with the accepted, normalized layout. */
  acceptedSource?: PanelLayout;
  setLayout: (next: PanelLayout) => void;
}

// Geometry (positions, overlap, bounds) is NOT normalize's concern: a size
// snap here may introduce overlap, and repaginatePanelLayout - which every
// render path runs against the real grid capacity - repairs it there. Keeping
// normalize geometry-neutral gives the normalize/repaginate composition a
// fixed point at any capacity (see panelEditorLayoutSync.test.ts).
export function normalizePanelLayout(layout: PanelLayout, surface: PanelSurface, deviceTouch?: boolean, forcedGrid?: ForcedGrid, displayBound = false): PanelLayout {
  const reconciledPages = layout.pages.map(page => ({
    ...page,
    widgets: reconcileAppsAgainstRegistry(
      page.widgets.filter(widget => !REMOVED_WIDGET_TYPES.has(widget.type)),
      surface,
      deviceTouch,
      forcedGrid,
      displayBound,
    ),
  }));

  // Single-widget surface invariant: collapse to one page, one widget,
  // snapped to the surface's allowed size. The earlier reconciliation
  // pass has already normalized each widget's size via
  // normalizePanelWidgetSizeForSurface, so we just keep the first
  // surviving widget across all pages.
  let finalPages = reconciledPages;
  if (isSingleWidgetSurface(surface)) {
    const firstWidget = reconciledPages.flatMap(p => p.widgets)[0];
    const firstPageId = reconciledPages[0]?.id;
    finalPages = [{
      id: firstPageId ?? '',
      widgets: firstWidget ? [{ ...firstWidget, col: 0, row: 0 }] : [],
    }];
  }

  // Drop a mark whose widget is gone from the layout entirely; anything else is
  // left alone. resolveImmersiveOnLoadWidget already ignores a mark that is not
  // on Home, so a widget dragged elsewhere keeps it (inert) and gets
  // it back on the way home - clearing on placement instead would destroy the
  // setting on a resize cascade, and clearing on surface capability would
  // destroy it in the window before a monitor's `deviceTouch` has loaded.
  const immersiveOnLoadWidgetId =
    layout.immersiveOnLoadWidgetId !== undefined
    && finalPages.some(page => page.widgets.some(w => w.id === layout.immersiveOnLoadWidgetId))
      ? layout.immersiveOnLoadWidgetId
      : undefined;

  // A removed type leaves no remembered config or playlist entry behind either.
  const rememberedConfigs = layout.singleWidgetConfigs
    ? Object.fromEntries(Object.entries(layout.singleWidgetConfigs).filter(([type]) => !REMOVED_WIDGET_TYPES.has(type)))
    : undefined;
  const widgetPlaylist = layout.widgetPlaylist && {
    ...layout.widgetPlaylist,
    types: layout.widgetPlaylist.types?.filter(type => !REMOVED_WIDGET_TYPES.has(type)),
    order: layout.widgetPlaylist.order?.filter(type => !REMOVED_WIDGET_TYPES.has(type)),
    cursor: layout.widgetPlaylist.cursor && REMOVED_WIDGET_TYPES.has(layout.widgetPlaylist.cursor.type) ? undefined : layout.widgetPlaylist.cursor,
  };

  return {
    ...layout,
    surface,
    pages: finalPages,
    immersiveOnLoadWidgetId,
    ...(rememberedConfigs ? { singleWidgetConfigs: rememberedConfigs } : {}),
    ...(widgetPlaylist ? { widgetPlaylist } : {}),
  };
}

export function canonicalJson(v: unknown): string {
  const walk = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(walk);
    if (x && typeof x === 'object') {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(x as object).sort()) {
        const val = (x as Record<string, unknown>)[k];
        if (val !== null && val !== undefined) out[k] = walk(val);
      }
      return out;
    }
    return x;
  };
  return JSON.stringify(walk(v));
}

/**
 * The panel's layout, read from the shared device record and written back
 * with a 250 ms debounce. Sibling tabs and other devices refresh through the
 * record store; this hook owns only the local edit path.
 */
export function usePanelLayout(
  recordState: PanelRecordState,
  deviceId: string,
  surface: PanelSurface,
  deviceTouch?: boolean,
  forcedGrid?: ForcedGrid,
): UsePanelLayoutResult {
  const { record, loaded, missing, refetch } = recordState;
  const displayBound = !!record?.displayId;
  const [layout, setLayoutState] = useState<PanelLayout>(() => defaultLayoutForSurface(surface));
  // Keep the raw source paired with its normalized layout. A registry
  // refresh can filter a placement before its removal reaches this record.
  const [acceptedSource, setAcceptedSource] = useState<PanelLayout>();
  const [saveForbidden, setSaveForbidden] = useState(false);
  const writeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const writesInFlightRef = useRef(0);
  // Writes are allowed only against a layout we actually read back.
  const storedLayout = record?.layout ?? null;
  const storedRef = useRef(storedLayout);
  useEffect(() => { storedRef.current = storedLayout; }, [storedLayout]);
  const writable = !missing && record !== null;
  const writableRef = useRef(writable);
  // No dependency list: a 404 clears the ref directly, and a later successful
  // read can hand back the same `writable` value, which would never re-arm it.
  useEffect(() => { writableRef.current = writable; });

  // What the pending debounced write was based on, and every layout this hook
  // queued or sent recently (any of their echoes must not cancel a newer edit).
  const pendingBaseRef = useRef<string | null>(null);
  const ownWritesRef = useRef<string[]>([]);

  // One canonical form for both sides of the echo comparison: the hook's own
  // normalization, then a key-sorted serialization that drops null/undefined,
  // so key order and omitted-vs-null fields from the service never matter.
  const canonKey = useCallback((l: PanelLayout | null) => canonicalJson(
    normalizePanelLayout(l ?? defaultLayoutForSurface(surface), surface, deviceTouch, forcedGrid, displayBound)),
  [surface, deviceTouch, forcedGrid, displayBound]);

  useEffect(() => {
    const incoming = canonKey(storedLayout);
    const own = ownWritesRef.current;
    const at = own.lastIndexOf(incoming);
    // A reconnect can reread the pre-edit record before the debounced save
    // lands. Keep the local intent during both its debounce and in-flight
    // window; preserving only the timer still lets the old page repaint.
    if (own.length > 0 && (writeTimer.current || writesInFlightRef.current > 0)
      && incoming === pendingBaseRef.current) return;
    // A record that moved on under a pending edit (profile switch) must not
    // be overwritten by the stale edit.
    if (own.length > 0 && pendingBaseRef.current !== null
      && incoming !== pendingBaseRef.current && at < 0) {
      if (writeTimer.current) clearTimeout(writeTimer.current);
      writeTimer.current = null;
      ownWritesRef.current = [];
      pendingBaseRef.current = null;
    } else if (at >= 0) {
      // Echo seen: older writes are superseded. The newest entry is kept
      // while a newer edit is queued, since a duplicate echo can still land.
      ownWritesRef.current = at === own.length - 1 && !writeTimer.current ? [] : own.slice(at);
      // An echo of our older write acknowledges it, not the newer local edit.
      if (at < own.length - 1 && (writeTimer.current || writesInFlightRef.current > 0)) return;
    }
    setLayoutState(normalizePanelLayout(storedLayout ?? defaultLayoutForSurface(surface), surface, deviceTouch, forcedGrid, displayBound));
    setAcceptedSource(storedLayout ?? undefined);
  }, [storedLayout, surface, deviceTouch, forcedGrid, displayBound, canonKey]);

  const setLayout = useCallback((next: PanelLayout) => {
    const normalized = normalizePanelLayout(next, surface, deviceTouch, forcedGrid, displayBound);
    setLayoutState(normalized);
    if (!writableRef.current) return;
    if (writeTimer.current) clearTimeout(writeTimer.current);
    else pendingBaseRef.current = canonKey(storedRef.current);
    ownWritesRef.current = [...ownWritesRef.current, canonicalJson(normalized)].slice(-8);
    writeTimer.current = setTimeout(() => {
      writeTimer.current = null;
      writesInFlightRef.current += 1;
      void patchPanelDeviceWithStatus(deviceId, { layout: normalized }).then(result => {
        if (result.ok) {
          setSaveForbidden(false);
          broadcastLayoutChanged();
          // Confirmed save ends base protection. A fresh read also supersedes
          // pre-ack GETs in usePanelRecord, even if the socket echo was lost.
          refetch();
        } else if (result.status === 404) {
          writableRef.current = false;
          refetch();
        } else if (result.status === 403 && result.msg === DECK_ACTION_REQUIRES_DESKTOP_MSG) {
          // The desktop app owns privileged deck actions; snap back to the
          // stored copy so the refused edit stops re-patching.
          setSaveForbidden(true);
          setLayoutState(normalizePanelLayout(
            storedRef.current ?? defaultLayoutForSurface(surface), surface, deviceTouch, forcedGrid, displayBound));
        }
      }).finally(() => { writesInFlightRef.current -= 1; });
    }, 250);
  }, [deviceId, surface, deviceTouch, forcedGrid, displayBound, refetch, canonKey]);

  useEffect(() => {
    if (!saveForbidden) return undefined;
    const timer = window.setTimeout(() => setSaveForbidden(false), SAVE_FORBIDDEN_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [saveForbidden]);

  useEffect(() => () => {
    if (writeTimer.current) {
      clearTimeout(writeTimer.current);
      writeTimer.current = null;
    }
  }, []);

  return { layout, loaded, deviceMissing: !writable, saveForbidden, hydrated: !!acceptedSource, acceptedSource, setLayout };
}
