import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, Trash2, Upload, Sparkles, LayoutDashboard, Palette, Settings, Download, Unplug, Camera, Wallpaper, ExternalLink, PanelsTopLeft } from 'lucide-react';
import { ViewHeader } from '../../common/ViewHeader/ViewHeader';
import { resolveHomePage, setHomePage } from '../../../panel/engine/homePage';
import { usePanelLayoutWriter } from './usePanelLayoutWriter';
import { Y70PageReorder } from './Y70PageReorder';
import { movePanelPage } from './pageReorderModel';
import { SettingsSection } from '../../common/SettingsSection/SettingsSection';
import { D215RotationSettings } from './D215RotationSettings';
import { D215RestartSettings } from './D215RestartSettings';
import { Notice } from '../../common/Notice/Notice';
import { PanelGlassSurfaceProvider } from '../../../panel/widgets/common/PanelGlassSurfaceContext';
import { WidgetContextMenu } from '../../../panel/widgets/common/WidgetContextMenu';
import { BackgroundQuickImport, type BackgroundQuickImportHandle } from '../../../panel/background/BackgroundQuickImport';
import { onBackgroundMediaCommitted } from '../../../api/panelBackgroundMedia';
import { useMediaChangeNotice } from '../../../panel/background/useMediaChangeNotice';
import { previewFit } from '../../../panel/widgets/common/widgetPreviewFit';
import { SIZE_ICONS } from '../../../panel/widgets/common/SizeIcons';
import { WidgetControlGroup } from '../../../panel/widgets/common/WidgetControlGroup';
import { PanelGaugeGradientProvider, type PanelGaugeGradientValue } from '../../../panel/widgets/common/PanelGaugeGradientContext';
import { slotLayoutLabelKey, slotLayoutOptionsForSize, slotLayoutPatch, resolvedSlotLayout, slotLayoutKey, type SlotLayout } from '../../../panel/widgets/monitoring/perfSlots';
import { SlotLayoutIcon } from '../../../panel/widgets/monitoring/SlotCountIcons';
import {
  BLANK_PAGE_ID,
  appendWidget,
  canAppendWidget,
  patchWidgetById,
  pruneEmptyPages,
  removeWidgetById,
  swapSingleWidget,
  tryResizeWidget,
} from '../../../panel/engine/panelLayoutOps';
import {
  playingPlaylistTypes,
  setWidgetPlaylistEnabled,
  stepPlaylistType,
  updateWidgetPlaylist,
  widgetPlaylistOf,
} from '../../../panel/engine/widgetPlaylist';
import { findWidgetById } from '../../../panel/engine/panelLayoutHelpers';
import { takePanelEditorTarget, type PanelEditorTarget } from '../../../panel/engine/panelEditorLink';
import { resolveWidgetsLocked } from '../../../panel/engine/widgetLock';
import { recordWidgetSizeOf } from '../../../panel/engine/recordWidgetSize';
import { percentAtTrackIndex, stopForWidgetSize, trackIndexOfPercent, widgetSizeStops as widgetSizeStops_, widgetSizeTrackStops } from '../../../panel/engine/widgetSizeStops';
import { monitorGridCapacity, recordCanvasOf } from '../../../panel/engine/recordCanvas';
import { DEFAULT_SURFACE_DPI, densityShortSideSlots, MAX_PANEL_PAGES } from '../../../panel/engine/panelGrid';
import {
  panelGridCapacityForCanvas,
  panelWidgetPaddingRatio,
  PANEL_GRID_COLS,
  PANEL_Y70_LONG_AXIS_CELLS,
} from '../../../panel/engine/grid';
import { normalizePanelWidgetPadding } from '../../../panel/background/panelBackground';
import { isLocalPanelClient, panelAudioReactiveAllowed } from '../../../panel/background/panelAudio';
import { panelSystemFontsAvailable } from '../../../panel/theme/panelFont';
import { normalizePanelLayout } from '../../../panel/engine/usePanelLayout';
import { useAppsChangedSync } from '../../../panel/engine/useAppsChangedSync';
import { useMarketplaceRegistryRefresh } from '../../../panel/engine/useMarketplaceRegistryRefresh';
import { firstPageView, heldPages, repaginatePanelLayout, withHeldPages } from '../../../panel/engine/paginate';
import { fitLayoutForWidgetSize, widgetSizeCapacity } from '../../../panel/engine/widgetSizeFit';
import { simulatedPanelEditorCapacity } from '../../../panel/embed/simulatedPanelViewport';
import { ensureSimulatedPanelRecord, getPanelGridSizingSettings, getSimulatedPanelRecordId } from '../../../lib/panelSimulation';
import {
  canMarkImmersiveOnLoad,
  isImmersiveOnLoadWidget,
  setImmersiveOnLoadWidgetId,
} from '../../../panel/engine/immersiveOnLoad';
import { JUNGLE_LEOPARD_D215_FAMILY, largeChromeGrid, previewChromeGrid, forcedGridOf, isSingleWidgetSurface, PANEL_WIDGET_SIZE_MODES, panelLayoutDpi, panelLayoutSurface, panelShortSideSlots, panelWidgetSizeOptions, resolvePanelWidgetSize, singleWidgetSurfaceSize, surfaceAllowsPages, isGenericDisplayPanel, genericSinglePage, surfaceSupportsMountOrientation, surfaceDisplayShape, surfaceSupportsTouch, widgetSizeShortSideSlots, type ForcedGrid, type PanelWidgetSizeMode } from '../../../panel/types';
import { supportsDesktopWallpaper } from '../../../panel/device/wiredPanel';
import { fetchService, postService } from '../../../api/service';
import {
  fetchDisplays,
  fetchDisplayTopology,
  fetchXeneonEdgeSettings,
  launchTouchSetupWizard,
  openTouchPermissionSettings,
  repairTouchMapping,
  rotateDisplay,
  setDisplayBrightness,
  setXeneonEdgeSettings,
  type XeneonEdgeSettings,
} from '../../../api/displays';
import { fetchPreferences, savePreferences } from '../../../api/profiles';
import {
  allocatePanelDevice,
  fetchPanelDevice,
  fetchPanelDevices,
  patchPanelDevice,
  resetPanelDevice,
  resetPanelDeviceHardware,
  factoryResetPanelDevice,
  type PanelDevicePatch,
  type PanelDeviceRecord,
} from '../../../api/panel';
import {
  getQSeriesRotation,
  setQSeriesRotation,
  getQSeriesDisplay,
  setQSeriesDisplay,
  rebootQSeriesPanel,
  getQSeriesLinkState,
  repairQSeriesLink,
  type QSeriesOrientation,
  type QSeriesLinkState,
} from '../../../api/qseries';
import { useTopicCallback } from '../../../hooks/useMultiplexSocket';
import { useFlashStatus } from '../../../hooks/useFlashStatus';
import { useTranslation } from '../../../lib/i18n';
import { troubleshootingUrl } from '../../../lib/externalLinks';
import { createUuid } from '../../../lib/uuid';
import { TroubleshootLink } from '../../common/TroubleshootLink/TroubleshootLink';
import { IconLabelButton } from '../../common/IconLabelButton/IconLabelButton';
import { SettingRow, SettingSelect, SettingSlider, SettingToggle } from '../../common/SettingRow/SettingRow';
import { ConfirmModal } from '../../common/ConfirmModal/ConfirmModal';
import { useToast, useToastSafe } from '../../common/Toast/Toast';
import { PanelEmbedFrame, type PanelEmbedFrameHandle } from './PanelEmbedFrame';
import { MonoPreviewFilter } from './MonoPreviewFilter';
import { MONO_FILTER_ID, isMonoFamily, keepsSidePreview } from './monoPreview';
import { PanelPresetToolbar } from './PanelPresetToolbar';
import { D215BrightnessSettings } from './D215BrightnessSettings';
import { D215PanelsEditor } from './D215PanelsEditor';
import { readD215Panels } from '../../../panel/d215/d215Panels';
import { readD215Widget, setD215WidgetEnabled } from '../../../panel/d215/d215Widget';
import { FrameRateSetting } from './FrameRateSetting';
import { showsFrameRateSetting } from './frameRateOptions';
import { resolvePanelNativeCanvas } from '../../../panel/embed/panelNativeCanvas';
import { saveBlobToFile } from '../../../lib/saveFile';
import { sanitizeFileName } from '../../../panel/widgets/lighting/page/mappingUtils';
import { QSeriesCoolerSettings } from './QSeriesCoolerSettings';
import { KrakenCoolerSettings } from './KrakenCoolerSettings';
import { CorsairLcdSettings } from './CorsairLcdSettings';
import { HydroShift2RingSettings } from './HydroShift2RingSettings';
import { HydroShift2CurveHeadSettings } from './HydroShift2CurveHeadSettings';
import { HydroShift2CurveSettings } from './HydroShift2CurveSettings';
import { AsusGlacialLcdControls } from './AsusGlacialLcdDevicePage';
import { useHydroShift2CurveScreen } from './useHydroShift2CurveScreen';
import { hydroShift2CurveMediaPreviewUrl } from '../../../api/hydroshift2Curve';
import { useFirmwareStatus } from '../../../hooks/useFirmwareStatus';
import { EmptyState } from '../../common/EmptyState/EmptyState';
import { Button } from '../../common/Button/Button';
import { PanelArrowButton } from '../../../panel/chrome/PanelArrowButton';
import { broadcastLayoutChanged } from '../../../panel/engine/panelSync';
import { usePanelRecord } from '../../../panel/engine/usePanelRecord';
import { syncedAppThemeMode } from '../../../lib/settings';
import { buildPanelThemeVars, panelAccentColor, usePanelTheme, useResolvedPanelThemeMode } from '../../../panel/theme/panelTheme';
import { resolveGaugeGradient } from '../../../panel/theme/gaugeGradient';
import { PanelThemeSettings } from '../../../panel/editor/PanelThemeSettings';
import { lookupApp, sizesForSurface } from '../../../panel/widgets/registry';
import type { DeckEditView } from '../../../panel/widgets/types';
import { sizeToSpan } from '../../../panel/engine/grid';
import { useDeckInstance, DeckInstanceProvider } from '../../../panel/widgets/deck/useDeckInstance';
import { innerGridForSize } from '../../../panel/widgets/deck/deckLayout';
import { ErrorBoundary } from '../../common/ErrorBoundary/ErrorBoundary';
import {
  NZXT_KRAKEN_FAMILY,
  type PanelLayout,
  type PanelSurface,
  type PanelWidget,
  type PanelWidgetSize,
  type PanelConfigValue,
} from '../../../panel/types';
import { isRemotePanel, type PanelDevice } from '../../../panel/device/panelDevices';
import { defaultLayoutForSurface } from '../../../panel/engine/defaultLayout';
import { PanelWidgetCatalog, catalogEntriesFor } from '../../../panel/editor/PanelWidgetCatalog';
import { WidgetPlaylistEditor } from '../../../panel/editor/WidgetPlaylistEditor';
import { Card } from '../../common/Card/Card';
import '../../../panel/styles/tokens.scss';
import { useFocusStaticBackground } from '../../../panel/background/focusStaticBackground';
import styles from './PanelDevicePage.module.scss';

function isLandscapeCanvas(canvas?: { width?: number | null; height?: number | null }): boolean {
  return !!canvas?.width && !!canvas.height && canvas.width > canvas.height;
}


interface PanelDevicePageProps {
  device: PanelDevice;
  /** The service host's platform, empty until the ping lands. */
  platform?: string;
  // Threaded from the app router (Dashboard); useRoute is per-instance, so a
  // navigate() owned here would update the URL but not drive the visible page.
  onOpenFirmware?: () => void;
  // Deep-link a widget's edit sheet to a dashboard section (e.g. the gallery
  // widget's "Manage gallery" button opening the gallery page).
  onSectionNavigate?: (section: string) => void;
}

interface BrightnessResponse { brightness: number }
interface RotationParams { orientation: string; forceOrientation: boolean }
interface ToggleResponse { toggle: boolean }
interface CompatibilityRenderingResponse { enabled: boolean; supported: boolean }
interface KeepCursorOffResponse { enabled: boolean; supported: boolean }

const Y70_ORIENTATIONS = ['Landscape', 'Portrait', 'LandscapeFlipped', 'PortraitFlipped'] as const;
type Y70Orientation = (typeof Y70_ORIENTATIONS)[number];

// Bounds the wait for a rebooted panel to re-register. The cold qshell
// bootstrap runs ~2 min over USB-FFS; this only fires when the panel is not
// coming back at all (a wedged USB gadget needs a physical replug).
const REBOOT_COMPLETION_TIMEOUT_MS = 300_000;

// Q60/Q80 mount portrait or portrait-flipped only; no landscape orientation exists.
const QSERIES_ORIENTATIONS: readonly Y70Orientation[] = ['Portrait', 'PortraitFlipped'];

// While the disconnected empty state is showing, re-poll the USB/adb link so
// the page can tell apart "unplugged", "enumerated but adb wedged", and
// "Windows deferred the USB reset" without a full reload.
const QSERIES_LINK_POLL_INTERVAL_MS = 5_000;
// Monitor DDC/CI can answer minutes after host boot; the host scan retries for about 15 minutes.
export const DDC_PROBE_MS = 12_000;
const DDC_PROBE_TIMEOUT_MS = 20 * 60_000;
// After a manual repair, poll faster and give up once the recovery pass has
// had a realistic chance to bring adb back.
const QSERIES_LINK_REPAIR_POLL_INTERVAL_MS = 3_000;
const QSERIES_LINK_REPAIR_POLL_TIMEOUT_MS = 60_000;

function normalizeOrientation(value: string | undefined | null): Y70Orientation {
  // The Y70 panel is a fixed portrait strip; an unset/unknown value defaults to
  // PortraitFlipped rather than landscape.
  if (!value) return 'PortraitFlipped';
  // Map legacy lowercase 'landscape' / 'portrait' to the Windows-style
  // PascalCase values the backend expects.
  const lower = value.toLowerCase();
  if (lower === 'portrait') return 'Portrait';
  if (lower === 'landscapeflipped' || lower === 'landscape_flipped') return 'LandscapeFlipped';
  if (lower === 'portraitflipped' || lower === 'portrait_flipped') return 'PortraitFlipped';
  if (lower === 'landscape') return 'Landscape';
  return (Y70_ORIENTATIONS as readonly string[]).includes(value)
    ? (value as Y70Orientation)
    : 'PortraitFlipped';
}

const TOUCH_REPAIR_ERROR_STATUSES = ['noPanel', 'noDigitizer', 'noHelper', 'failed'] as const;
type TouchRepairErrorStatus = (typeof TOUCH_REPAIR_ERROR_STATUSES)[number];

function toTouchRepairErrorStatus(status: string): TouchRepairErrorStatus {
  return (TOUCH_REPAIR_ERROR_STATUSES as readonly string[]).includes(status)
    ? (status as TouchRepairErrorStatus)
    : 'failed';
}

const WRITE_FAIL_TOAST_GAP_MS = 4000;
const PANEL_SCOPE_RETRY_MS = [500, 1500, 3000] as const;

type Tab = 'widgets' | 'panels' | 'theme' | 'background' | 'settings';

type XeneonEdgeControlKey = 'brightness' | 'backlight' | 'contrast' | 'red' | 'green' | 'blue';

interface XeneonEdgeSettingsValues {
  brightness: number;
  backlight: number;
  contrast: number;
  red: number;
  green: number;
  blue: number;
}

// Backlight a dimmable cooler LCD runs at until the user moves the slider.
// Matches LianLiAioHandshake.DefaultBrightness in nexus-service.
const DEFAULT_LCD_BRIGHTNESS = 100;
const RENDER_MODES = ['performance', 'resolution'] as const;

// Bench-measured factory defaults (nexus-service XeneonEdgeDefaults); used
// only as a fallback if a settings read comes back with an unset field.
const XENEON_EDGE_DEFAULTS: XeneonEdgeSettingsValues = {
  brightness: 50,
  backlight: 100,
  contrast: 50,
  red: 151,
  green: 127,
  blue: 139,
};

function xeneonEdgePatchFor(key: XeneonEdgeControlKey, value: number): Partial<XeneonEdgeSettings> {
  switch (key) {
    case 'brightness': return { brightness: value };
    case 'backlight': return { backlight: value };
    case 'contrast': return { contrast: value };
    case 'red': return { red: value };
    case 'green': return { green: value };
    case 'blue': return { blue: value };
  }
}

const XENEON_EDGE_CONTROLS: { key: XeneonEdgeControlKey; labelKey: string; min: number; max: number }[] = [
  { key: 'brightness', labelKey: 'devices.y70.brightness', min: 0, max: 100 },
  { key: 'backlight', labelKey: 'devices.xeneonEdge.backlight', min: 0, max: 100 },
  { key: 'contrast', labelKey: 'devices.xeneonEdge.contrast', min: 0, max: 100 },
  { key: 'red', labelKey: 'devices.xeneonEdge.red', min: 0, max: 255 },
  { key: 'green', labelKey: 'devices.xeneonEdge.green', min: 0, max: 255 },
  { key: 'blue', labelKey: 'devices.xeneonEdge.blue', min: 0, max: 255 },
];

// Record-backed entries (promoted monitors) bind by their explicit record id:
// several records share the 'monitor' surface, so a surface scan would grab
// whichever was last seen. Everything else (Y70 / Q-series / simulators) takes
// the most recently active record for its surface (/panel/devices is sorted by
// lastSeenAt desc). Display-bound records are excluded from the surface match:
// they are per-physical-monitor and only their own row (panelRecordId) may edit
// them - a simulated monitor otherwise binds a real display's record, PATCHes
// its layout, and inherits its canvas instead of the preset's. A simulator binds
// only the record it allocated for itself, never one found by surface.
function matchPanelRecord(
  records: PanelDeviceRecord[] | undefined,
  panelRecordId: string | undefined,
  surface: PanelSurface,
  simulated = false,
): PanelDeviceRecord | undefined {
  if (simulated) return panelRecordId ? records?.find(d => d.id === panelRecordId) : undefined;
  return panelRecordId
    ? records?.find(d => d.id === panelRecordId)
    : records?.find(d => d.capabilities?.surface === surface && !d.displayId);
}

function d215SurfaceOf(record: PanelDeviceRecord | null | undefined): 'lcd-portrait' | 'lcd-wide' | undefined {
  const capabilities = record?.capabilities;
  if (capabilities?.family !== JUNGLE_LEOPARD_D215_FAMILY) return undefined;
  const { surface } = capabilities;
  return surface === 'lcd-portrait' || surface === 'lcd-wide' ? surface : undefined;
}

export function PanelDevicePage({ device, platform = '', onOpenFirmware, onSectionNavigate }: PanelDevicePageProps) {
  const { t, language } = useTranslation();
  // A simulated Q60 has no cooler or panel behind it, so no /qseries hardware read or write may fire for it.
  const isQSeries = device?.runtimeSurface === 'q60' && device.connectionKind !== 'simulated';
  const { items: firmwareItems, loaded: firmwareLoaded } = useFirmwareStatus(isQSeries);
  const [tab, setTab] = useState<Tab>('widgets');
  const [brightness, setBrightness] = useState(50);
  const [orientation, setOrientation] = useState<Y70Orientation>('PortraitFlipped');
  const [forceOrientation, setForceOrientation] = useState(true);
  const [compatibilityRendering, setCompatibilityRendering] = useState<CompatibilityRenderingResponse | null>(null);
  const [keepCursorOff, setKeepCursorOff] = useState<KeepCursorOffResponse | null>(null);
  const [screenOn, setScreenOn] = useState(true);
  const [autoLaunch, setAutoLaunch] = useState(true);
  const [reserveMonitor, setReserveMonitor] = useState(true);
  const [panelAlwaysOnTop, setPanelAlwaysOnTop] = useState<boolean | undefined>(undefined);
  const [qSeriesBrightness, setQSeriesBrightness] = useState(100);
  const [qSeriesScreenOff, setQSeriesScreenOff] = useState(false);
  const [qSeriesSleepWithHost, setQSeriesSleepWithHost] = useState(true);
  const [qSeriesSleepWhenLocked, setQSeriesSleepWhenLocked] = useState(true);
  const [recordSleepWhenLocked, setRecordSleepWhenLocked] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [homeSaving, setHomeSaving] = useState(false);
  const [pageReorderBusy, setPageReorderBusy] = useState(false);
  const [pageScopeEpoch, setPageScopeEpoch] = useState(0);
  const pageScopeEpochRef = useRef(0);
  const [pageScopeLoading, setPageScopeLoading] = useState(false);
  const pageScopeLoadingRef = useRef(false);
  const [pageScopeFailed, setPageScopeFailed] = useState(false);
  const pageScopeRetriesRef = useRef(0);
  const pageScopeRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const homeSaveGeneration = useRef(0);
  const [layout, setLayout] = useState<PanelLayout>(() => defaultLayoutForSurface('y70'));
  const [editingDeviceId, setEditingDeviceId] = useState<string | null>(null);
  // Live canvas size reported by the kiosk's SPA via capabilities. Overrides
  // the hardcoded profile (which assumes a single Y70 model) so the simulator
  // iframe matches whatever Y70 variant + Windows DPI scaling is actually
  // attached.
  const [liveCanvas, setLiveCanvas] = useState<{ width: number; height: number } | null>(null);
  const [liveDpr, setLiveDpr] = useState<number | null>(null);
  // Physical density from the record (capabilities.dpi, curated known
  // displays like the Xeneon Edge); null falls back to the surface default.
  const [liveDpi, setLiveDpi] = useState<number | null>(null);
  const [configuringWidgetId, setConfiguringWidgetId] = useState<string | null>(null);
  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(null);
  const d215Panels = useMemo(() => readD215Panels(layout.d215Panels), [layout.d215Panels]);
  const d215Widget = useMemo(() => readD215Widget(layout.d215Widget, d215Panels.enabled), [layout.d215Widget, d215Panels.enabled]);
  useEffect(() => { setSelectedPanelId(null); }, [device.id]);
  // Derived, never snapshotted: the on-device panel writes its own edits back
  // through the panel/device reverse sync below, so a copy of the widget goes
  // stale the moment its size or config changes anywhere but here. Resolving
  // to null when the id no longer exists also closes the pane when the widget
  // is removed on the device.
  const configuringWidget = configuringWidgetId ? findWidgetById(layout, configuringWidgetId) ?? null : null;
  // The display's widget menu Open item opened this page for it: its settings, and the right-clicked deck key, open first.
  const [linkedTarget, setLinkedTarget] = useState<PanelEditorTarget | null>(null);
  useEffect(() => {
    if (!editingDeviceId) return;
    const target = takePanelEditorTarget(editingDeviceId);
    if (!target) return;
    setLinkedTarget(target);
    setConfiguringWidgetId(target.widgetId);
  }, [editingDeviceId]);
  useEffect(() => {
    if (linkedTarget && configuringWidgetId !== linkedTarget.widgetId) setLinkedTarget(null);
  }, [configuringWidgetId, linkedTarget]);
  // Types already on this panel, across pages, for the single-instance gate.
  const placedTypes = useMemo(
    () => [...new Set(layout.pages.flatMap(p => p.widgets.map(w => w.type)))],
    [layout],
  );
  // Our own PATCHes echo back as panel/device broadcasts, and the reverse
  // sync below refetches on them. Applying that echo would revert a
  // controlled input to the value its round trip started with - the
  // monitoring label field and the deck URL field write per keystroke, so a
  // character typed inside the window would be lost.
  const pendingWritesRef = useRef(0);
  const writeSeqRef = useRef(0);
  // A broadcast skipped during a local write is DEFERRED, not dropped: the
  // service broadcasts before the PATCH response returns, so our own echo is
  // skipped too and no later frame would arrive to trigger a catch-up. A
  // genuine device edit inside the window would be lost until some unrelated
  // broadcast - the very bug this page is being fixed for.
  const missedBroadcastRef = useRef(false);
  // The first edit on a record-less surface allocates; the service broadcasts
  // that record before the POST returns. The unbound topic branch must not
  // bind from the broadcast, or a second edit persists ahead of the first.
  const allocatingRef = useRef(false);
  const embedFrameRef = useRef<PanelEmbedFrameHandle | null>(null);
  const [screenshotBusy, setScreenshotBusy] = useState(false);
  const [resetPersonalizationConfirmOpen, setResetPersonalizationConfirmOpen] = useState(false);
  const [resettingPersonalization, setResettingPersonalization] = useState(false);
  const [resetHardwareConfirmOpen, setResetHardwareConfirmOpen] = useState(false);
  const [resettingHardware, setResettingHardware] = useState(false);
  const [rebootPanelConfirmOpen, setRebootPanelConfirmOpen] = useState(false);
  const [rebootingPanel, setRebootingPanel] = useState(false);
  // Epoch of the in-flight reboot request; null when none. Compared against the
  // record's lastSeenAt to decide the panel is back.
  const rebootRequestedAtRef = useRef<number | null>(null);
  const [factoryResetConfirmOpen, setFactoryResetConfirmOpen] = useState(false);
  const [factoryResettingPanel, setFactoryResettingPanel] = useState(false);
  // Bumped after a hardware reset so the settings-load effect AND the Xeneon
  // DDC fetch effect re-read the now-defaulted state from the service; their
  // completion is also what clears resettingHardware.
  const [settingsRefreshNonce, setSettingsRefreshNonce] = useState(0);
  const { push: pushToast } = useToastSafe();
  // One-shot flash request forwarded to the preview iframe when an edit is
  // rejected (a resize that can't fit). nonce re-fires repeat rejections.
  const [flashSignal, setFlashSignal] = useState<{ widgetId: string; nonce: number } | null>(null);
  // Per-panel persisted settings off the device record (promoted monitors).
  const [recordReserve, setRecordReserve] = useState(true);
  const [recordAlwaysOnTop, setRecordAlwaysOnTop] = useState(true);
  const [recordWidgetsLocked, setRecordWidgetsLocked] = useState(false);
  const [recordAutoOrient, setRecordAutoOrient] = useState(true);
  const [recordKeepCursorOff, setRecordKeepCursorOff] = useState(false);
  const [recordRestricted, setRecordRestricted] = useState(false);
  const [recordFlip180, setRecordFlip180] = useState(false);
  const [recordMirror, setRecordMirror] = useState(false);
  const [recordPortrait, setRecordPortrait] = useState(false);
  const [recordSupportsPortrait, setRecordSupportsPortrait] = useState(false);
  const [d215GlassSurface, setD215GlassSurface] = useState<ReturnType<typeof d215SurfaceOf>>();
  const latestD215Read = useRef(0);
  const [recordLcdBrightness, setRecordLcdBrightness] = useState(DEFAULT_LCD_BRIGHTNESS);
  const [recordTouch, setRecordTouch] = useState<boolean | undefined>(undefined);
  // Curated display family (capabilities.family, e.g. 'xeneon-edge') off the
  // matched record - drives which promoted-monitor-only settings apply.
  const [matchedFamily, setMatchedFamily] = useState<string | undefined>(undefined);
  // A simulator has no matched record family, so it takes the one of the device it stands in for.
  const recordFamily = matchedFamily ?? device?.family;
  const [recordWidgetSize, setRecordWidgetSize] = useState<PanelWidgetSizeMode | null>(null);
  const [pendingWidgetSize, setPendingWidgetSize] = useState<PanelWidgetSizeMode | null>(null);
  // The size slider's snapped stop while it is being dragged or typed, before it commits.
  const [widgetSizeDraft, setWidgetSizeDraft] = useState<PanelWidgetSizeMode | null>(null);
  // The glass drives hardware settings and record matching; `surface` is the one whose
  // layout rules the panel follows, which Widget size can swap.
  const deviceSurface = device?.runtimeSurface ?? 'y70';
  const glassSurface = d215GlassSurface ?? deviceSurface;
  const surface = panelLayoutSurface(glassSurface, recordFamily, recordWidgetSize);
  const widgetSizeOptions = panelWidgetSizeOptions(glassSurface, recordFamily);
  const widgetSizeMode = resolvePanelWidgetSize(glassSurface, recordFamily, recordWidgetSize);
  const isSimulated = device?.connectionKind === 'simulated';
  const simulatorId = isSimulated ? device?.sourceId : undefined;
  const boundRecordId = useCallback(
    () => (isSimulated
      ? (simulatorId ? getSimulatedPanelRecordId(simulatorId) : undefined)
      : device?.panelRecordId),
    [isSimulated, simulatorId, device?.panelRecordId],
  );
  // Simulated panels render a preview that never takes the focus hold.
  const backgroundHeldBy = useFocusStaticBackground(glassSurface, !isSimulated);
  const supportsDisplayControls = device?.capabilities.displayControls ?? glassSurface === 'y70';
  const supportsAutoLaunch = device?.capabilities.launchClose ?? glassSurface === 'y70';
  // Y70 connected as a monitor only (no USB serial channel): brightness and
  // screen power have no hardware path, but layout/theme/orientation still
  // work over the video connection.
  const usbDisconnected = device?.warning === 'usb-disconnected';
  // Serial/USB up but no video display attached: the panel has nothing to
  // render on, so prompt the user to connect the display cable.
  const displayDisconnected = device?.warning === 'display-disconnected';
  // Promoted monitor panels: bound to an OS display (per-panel reserve +
  // rotation live on the record / displays API).
  const isMonitorPanel = !!device?.displayId && !!device?.panelRecordId;
  // The record's touch flag is authoritative once loaded; the device entry's
  // UI capability seeds it for first paint. A glass laid out as another surface
  // keeps its own input.
  const glassTouch = recordTouch ?? device?.capabilities.touch;
  const deviceTouch = surface === glassSurface ? glassTouch : surfaceSupportsTouch(glassSurface, glassTouch);
  // The toggle is offered exactly where the see-through (desktop) background exists, the same gate as the backdrop picker.
  // The Linux kiosk host has no on-top support, so the toggle would do nothing there.
  const alwaysOnTopAvailable = supportsDesktopWallpaper(glassSurface, !!device?.displayId) && platform !== 'linux';
  const genericDisplay = isGenericDisplayPanel(glassSurface, recordFamily, isMonitorPanel);
  // Touch-capable panels with a bound record; the glassSurface clause excludes phone sessions.
  const restrictedToggleShown = !!editingDeviceId && glassSurface !== 'phone' && surfaceSupportsTouch(glassSurface, glassTouch);
  const pagesAllowed = surfaceAllowsPages(surface, deviceTouch, isMonitorPanel, genericDisplay);
  // A mouse-only generic display renders its first page only (as PanelApp does); later stored pages stay in the layout untouched.
  const genericOnePage = genericSinglePage(genericDisplay, surface, deviceTouch);
  const registryTouch = isMonitorPanel ? true : deviceTouch;
  const layoutDpi = panelLayoutDpi(glassSurface, recordFamily, recordWidgetSize, liveDpi, DEFAULT_SURFACE_DPI);
  // Physical px = canvas x dpr. liveCanvas and a real record's previewSize are CSS px
  // (scaled by the record dpr), except the Q-series, whose WebView reports physical px;
  // a simulated preset's previewSize is native px with no previewDpr (dpr 1).
  const canvasDpr = glassSurface === 'q60' ? 1 : ((liveCanvas ? liveDpr : device?.previewDpr) || 1);
  // Same canvas, ratio and density the editor's monitor grid uses (monitorGridCapacity).
  const editorCanvas = liveCanvas ?? device?.previewSize;
  const densitySlots = editorCanvas
    ? densityShortSideSlots(editorCanvas.width, editorCanvas.height, canvasDpr, layoutDpi ?? device?.previewDpi ?? DEFAULT_SURFACE_DPI.monitor)
    : undefined;
  const shortSideSlots = panelShortSideSlots(glassSurface, recordFamily, recordWidgetSize, densitySlots);
  const chromeGrid = useMemo(
    () => largeChromeGrid(glassSurface, recordFamily, liveDpi, DEFAULT_SURFACE_DPI, densitySlots),
    [glassSurface, recordFamily, liveDpi, densitySlots],
  );
  const previewGridDpi = liveCanvas && layoutDpi
    ? layoutDpi / canvasDpr
    : (surface === 'monitor' && (layoutDpi ?? device?.previewDpi)
      ? (layoutDpi ?? device?.previewDpi ?? DEFAULT_SURFACE_DPI.monitor) / canvasDpr
      : undefined);
  const previewChrome = useMemo(() => previewChromeGrid(chromeGrid, surface, previewGridDpi, canvasDpr), [chromeGrid, surface, previewGridDpi, canvasDpr]);
  const gridLandscape = isLandscapeCanvas(liveCanvas ?? device?.previewSize);
  const forcedGrid = useMemo(() => forcedGridOf(shortSideSlots, gridLandscape), [shortSideSlots, gridLandscape]);
  // The layout surface and input a fetched record implies, for normalizing its
  // layout before the record's widget size reaches state.
  const layoutSurfaceOf = useCallback((record: PanelDeviceRecord | null | undefined, touch: boolean | undefined) => {
    const caps = record?.capabilities;
    const family = caps?.family ?? device?.family;
    const glassSurface = d215SurfaceOf(record) ?? deviceSurface;
    const sizeOf = recordWidgetSizeOf(record, glassSurface);
    const laidOut = panelLayoutSurface(glassSurface, family, sizeOf);
    // Same canvas the editor grid reads: the record's own, else the device entry's.
    const recordCanvas = recordCanvasOf(record);
    const canvas = recordCanvas ? { width: recordCanvas.width, height: recordCanvas.height } : device?.previewSize;
    const dpi = panelLayoutDpi(glassSurface, family, sizeOf, caps?.dpi, DEFAULT_SURFACE_DPI)
      ?? device?.previewDpi ?? DEFAULT_SURFACE_DPI.monitor;
    const canvasDensitySlots = canvas
      ? densityShortSideSlots(canvas.width, canvas.height, glassSurface === 'q60' ? 1 : (recordCanvas ? recordCanvas.dpr : device?.previewDpr) || 1, dpi)
      : undefined;
    return {
      surface: laidOut,
      touch: record?.displayId ? true : laidOut === glassSurface ? touch : surfaceSupportsTouch(glassSurface, touch),
      forcedGrid: forcedGridOf(
        panelShortSideSlots(glassSurface, family, sizeOf, canvasDensitySlots),
        isLandscapeCanvas(canvas),
      ),
    };
  }, [deviceSurface, device?.family, device?.previewSize, device?.previewDpi, device?.previewDpr]);
  // Promoted monitors with a DDC/CI-capable display get a brightness-only
  // settings tab wired to the generic /displays brightness endpoint.
  const [ddcBrightness, setDdcBrightness] = useState<number | null>(null);
  const ddcDisplayId = device?.displayId ?? null;
  useEffect(() => {
    if (!ddcDisplayId) return;
    let cancelled = false;
    let timer: number | undefined;
    const deadline = Date.now() + DDC_PROBE_TIMEOUT_MS;
    const probe = () => {
      fetchDisplays().then(list => {
        if (cancelled) return;
        const display = list?.displays.find(d => d.id === ddcDisplayId);
        if (display?.brightnessControl.supported) {
          setDdcBrightness(display.brightnessControl.current ?? 50);
          return;
        }
        if (Date.now() < deadline) timer = window.setTimeout(probe, DDC_PROBE_MS);
      }).catch(() => {
        if (!cancelled && Date.now() < deadline) timer = window.setTimeout(probe, DDC_PROBE_MS);
      });
    };
    probe();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [ddcDisplayId]);
  const ddcSupported = ddcDisplayId !== null && ddcBrightness !== null;
  // Rotation and the monitor-reserve guard exist only on hosts that
  // implement them (rotation: Windows, macOS; reserve: Windows).
  const [hostCaps, setHostCaps] = useState<{ rotation: boolean; reserve: boolean; primary: boolean } | null>(null);
  useEffect(() => {
    if (!isMonitorPanel) return;
    let cancelled = false;
    fetchDisplayTopology().then(topo => {
      if (cancelled || !topo) return;
      setHostCaps({
        rotation: topo.rotationSupported,
        reserve: topo.reserveSupported,
        primary: topo.displays.find(d => d.id === device?.displayId)?.isPrimary === true,
      });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [isMonitorPanel, device?.displayId]);
  const monitorRotation = isMonitorPanel && hostCaps?.rotation === true;
  const monitorReserve = isMonitorPanel && hostCaps?.reserve === true;
  // The guards that keep windows or the mouse off a panel cannot apply to the display the desktop lives on.
  const monitorGuards = monitorReserve && hostCaps?.primary !== true;
  // Only the curated Xeneon Edge family carries a physical orientation
  // sensor; other promoted monitors keep the manual-only rotation picker.
  const monitorAutoOrient = monitorRotation && recordFamily === 'xeneon-edge';
  // Independent of host rotation support: the Xeneon Edge's native settings
  // tab (brightness/backlight/contrast/RGB) must stay reachable even when
  // this host implements neither DDC nor OS rotation.
  const isXeneonEdgePanel = isMonitorPanel && recordFamily === 'xeneon-edge';
  // The record's family arrives after the first paint; the streamed row claims the cooler's
  // device id, which is known at once, so the Kraken's tab never waits on the record.
  const isKrakenPanel = recordFamily === NZXT_KRAKEN_FAMILY || device?.sourceId === NZXT_KRAKEN_FAMILY;
  const isD215Panel = !isSimulated && recordFamily === JUNGLE_LEOPARD_D215_FAMILY;
  const supportsMountOrientation = !isD215Panel && surfaceSupportsMountOrientation(glassSurface, recordFamily) && !isKrakenPanel;
  // The iCUE LINK cooler's LCD: its screen module's own controls live in this tab, the
  // way the Kraken's cooler does. Other 'lcd-round' panels have no control channel.
  const isCorsairLinkLcdPanel = recordFamily === 'corsair-link-lcd' && !isSimulated;
  const isHydroShift2Panel = recordFamily === 'lianli-hydroshift2' && !isSimulated;
  const isHydroShift2CurvePanel = recordFamily === 'lianli-hydroshift2-curve' && !isSimulated;
  const isGlacialLcdPanel = recordFamily === 'asus-glacial-lcd' && !isSimulated;
  const curveScreen = useHydroShift2CurveScreen(isHydroShift2CurvePanel);
  // Cooler LCDs whose firmware takes a backlight command. The service decides
  // which those are and stamps the capability on the record, so a new dimmable
  // model needs no edit here. The setting lives on the record, so it rides the
  // same PATCH as the mounting toggles below rather than its own endpoint.
  const [recordSupportsBrightness, setRecordSupportsBrightness] = useState(false);
  const isDimmableLcdPanel = recordSupportsBrightness && !isSimulated && !isD215Panel;
  // Streamed cooler LCDs (e.g. the Aftershock Glacier Matrix) whose driver can
  // hand the screen to Windows as a virtual monitor. While on, the service
  // streams the desktop instead of Nexus content and the Widgets/Theme/
  // Background tabs are inert.
  const [recordSupportsSecondaryMonitor, setRecordSupportsSecondaryMonitor] = useState(false);
  const isSecondaryMonitorCapablePanel = recordSupportsSecondaryMonitor && !isSimulated;
  const [recordSecondaryMonitor, setRecordSecondaryMonitor] = useState(false);
  const [recordSupportsRenderScale, setRecordSupportsRenderScale] = useState(false);
  const isRenderScalablePanel = recordSupportsRenderScale && !isSimulated;
  const [recordHighResolution, setRecordHighResolution] = useState(false);
  // Streamed displays and display-bound kiosk panels take a frame rate cap; the list says which are streamed.
  const [recordStreamed, setRecordStreamed] = useState(false);
  const [recordDisplayBound, setRecordDisplayBound] = useState(false);
  const [recordFpsCap, setRecordFpsCap] = useState<number | null>(null);
  const frameCapRecordIdRef = useRef(device?.panelRecordId);
  useLayoutEffect(() => {
    frameCapRecordIdRef.current = device?.panelRecordId;
    return () => { frameCapRecordIdRef.current = undefined; };
  }, [device?.panelRecordId]);
  const hasFrameRateSetting = showsFrameRateSetting(recordStreamed, recordDisplayBound, isSimulated);
  const [recordSecondaryMonitorState, setRecordSecondaryMonitorState] =
    useState<PanelDeviceRecord['secondaryMonitorState']>(null);
  const [recordSecondaryMonitorHolder, setRecordSecondaryMonitorHolder] = useState<string | null>(null);
  // The Xeneon Edge's native settings block (msgid 0x0e read, ~1s on the
  // bench) - null hides the whole block until the read completes.
  const [xeneonSettings, setXeneonSettings] = useState<XeneonEdgeSettingsValues | null>(null);
  useEffect(() => {
    if (!isXeneonEdgePanel || !device?.displayId) return;
    let cancelled = false;
    fetchXeneonEdgeSettings(device.displayId).then(settings => {
      if (cancelled || !settings) return;
      setXeneonSettings({
        brightness: settings.brightness ?? XENEON_EDGE_DEFAULTS.brightness,
        backlight: settings.backlight ?? XENEON_EDGE_DEFAULTS.backlight,
        contrast: settings.contrast ?? XENEON_EDGE_DEFAULTS.contrast,
        red: settings.red ?? XENEON_EDGE_DEFAULTS.red,
        green: settings.green ?? XENEON_EDGE_DEFAULTS.green,
        blue: settings.blue ?? XENEON_EDGE_DEFAULTS.blue,
      });
    }).catch(() => {}).finally(() => {
      // A hardware reset holds its busy flag until this ~1s DDC re-read
      // lands, so the sliders can't take a drag on pre-reset values that
      // the refetch is about to stomp.
      setResettingHardware(false);
    });
    return () => { cancelled = true; };
  }, [isXeneonEdgePanel, device?.displayId, settingsRefreshNonce]);
  // Strip panels turned landscape (Y70 682x2560 = 3.75, Xeneon Edge
  // 2560x720 = 3.56) leave the canvas a sliver inside the tall side-by-side
  // preview column, so they stack instead: options above, canvas docked
  // below. Q-series (1.78) and ordinary monitors (16:9 = 1.78, 21:9 = 2.33)
  // stay side-by-side.
  //
  // Both halves of this read the SAME canvas the preview frame renders, so
  // the dock and the canvas flip in one state update. Deriving the landscape
  // test from `orientation` instead splits it across two writers a rotation
  // updates at different times - the auto-orient worker rewrites orientation
  // immediately, while cssWidth/cssHeight only land when
  // DisplayTopologyWatcher's 500ms debounce fires SyncPromotedPanelCapabilities
  // - so the layout would visibly restack half a second before the canvas.
  const STRIP_ASPECT_MIN = 2.5;
  const previewCanvas = liveCanvas ?? device?.previewSize;
  const isStripPanel = !!previewCanvas && previewCanvas.width > 0 && previewCanvas.height > 0
    && Math.max(previewCanvas.width, previewCanvas.height)
       / Math.min(previewCanvas.width, previewCanvas.height) >= STRIP_ASPECT_MIN;
  const dockPreview = isStripPanel && previewCanvas!.width > previewCanvas!.height && !keepsSidePreview(recordFamily);
  // The panel's live orientation, read from the same canvas the preview frame
  // renders, so the immersive-on-load toggle offers exactly the immersive views
  // the device can actually open.
  const previewLandscape = !!previewCanvas && previewCanvas.width > previewCanvas.height;
  const settingsAvailable = supportsDisplayControls || supportsAutoLaunch || ddcSupported
    || monitorRotation || monitorReserve || isMonitorPanel
    // The Xeneon Edge's native settings replace DDC brightness for this
    // family, so it must not depend on ddcSupported/monitorRotation.
    || isXeneonEdgePanel
    // Q60 carries an AIO cooler, so its settings tab hosts the cooler firmware options.
    || (glassSurface === 'q60' && !isSimulated)
    // Same for the Kraken: the glass is a panel, the cooler around it is the
    // settings tab. A simulated one has no cooler to talk to, so the tab would
    // open empty.
    || (isKrakenPanel && !isSimulated)
    // Cooler glass fed pushed frames, or any panel that mounts either way up:
    // the tab hosts its mount orientation.
    || ((supportsMountOrientation || recordSupportsPortrait) && !isSimulated)
    // A dimmable panel earns the tab on its own, so the capability does not
    // depend on the surface also being mount-orientable.
    || isDimmableLcdPanel
    || isD215Panel
    || isSecondaryMonitorCapablePanel
    || isRenderScalablePanel
    || hasFrameRateSetting
    || isGlacialLcdPanel;
  const activeTab: Tab = (tab === 'settings' && !settingsAvailable) || (tab === 'panels' && !isD215Panel) ? 'widgets' : tab;
  // Theme and layout read and write the panel record for simulators and hardware alike;
  // a simulator has no display or cooler, so its hardware controls are off.
  const panelRecord = usePanelRecord(editingDeviceId);
  const panelTheme = usePanelTheme(panelRecord, editingDeviceId);
  const theme = panelTheme.theme;
  const widgetSizeStops = useMemo(() => {
    const options = panelWidgetSizeOptions(glassSurface, recordFamily);
    return options ? widgetSizeStops_(options, densitySlots) : [];
  }, [glassSurface, recordFamily, densitySlots]);
  const widgetSizeTrack = useMemo(() => widgetSizeTrackStops(widgetSizeStops), [widgetSizeStops]);
  const widgetSizePercentOf = (mode: PanelWidgetSizeMode) => {
    const options = panelWidgetSizeOptions(glassSurface, recordFamily);
    return (options ? stopForWidgetSize(options, widgetSizeStops, mode, densitySlots)?.percent : undefined) ?? 100;
  };
  const syncedAppMode = syncedAppThemeMode(theme.appThemeMode, theme.appResolvedThemeMode);
  const effectiveThemeMode = theme.themeSyncWithDesktop ? syncedAppMode : theme.themeMode;
  const resolvedPanelThemeMode = useResolvedPanelThemeMode(effectiveThemeMode);
  // The monitoring settings pane edits the panel's gauge gradient in place; the
  // simulator iframe repaints from the same theme via the postMessage sync.
  const gaugeAccent = panelAccentColor(theme);
  const gaugeGradientValue = useMemo<PanelGaugeGradientValue>(() => ({
    stops: resolveGaugeGradient(theme.gaugeGradient, gaugeAccent),
    source: theme.gaugeGradient,
    accent: gaugeAccent,
    mode: resolvedPanelThemeMode,
    preview: panelTheme.previewGaugeGradient,
    commit: panelTheme.commitGaugeGradient,
  }), [theme.gaugeGradient, gaugeAccent, resolvedPanelThemeMode, panelTheme.previewGaugeGradient, panelTheme.commitGaugeGradient]);
  // Desktop resolved mode from the app theme (concrete dark/light, not 'system').
  // Used for the widget preview in InlineWidgetSettings so it inherits the
  // desktop chrome's active theme instead of the panel theme.
  const desktopResolvedThemeMode = useResolvedPanelThemeMode(syncedAppMode);
  // The widget preview + add-widget catalog render inside the desktop chrome,
  // where --accent is the desktop app's, not this panel's. Inject the panel's
  // accent vars (at the preview's own resolved mode) so previews highlight in
  // the panel's hue instead of the desktop default.
  const panelPreviewThemeStyle = buildPanelThemeVars(theme, desktopResolvedThemeMode);

  const retryPanelScope = useCallback(() => {
    if (!pageScopeLoadingRef.current || pageScopeRetryTimerRef.current !== null) return;
    const delay = PANEL_SCOPE_RETRY_MS[pageScopeRetriesRef.current++];
    if (delay === undefined) { setPageScopeFailed(true); return; }
    pageScopeRetryTimerRef.current = setTimeout(() => {
      pageScopeRetryTimerRef.current = null;
      setSettingsRefreshNonce(value => value + 1);
    }, delay);
  }, []);
  const reloadPanelScope = useCallback(() => {
    if (pageScopeRetryTimerRef.current !== null) clearTimeout(pageScopeRetryTimerRef.current);
    pageScopeRetryTimerRef.current = null;
    pageScopeRetriesRef.current = 0;
    pageScopeEpochRef.current += 1;
    homeSaveGeneration.current += 1;
    pageScopeLoadingRef.current = true;
    setPageScopeEpoch(pageScopeEpochRef.current);
    setPageScopeLoading(true);
    setPageScopeFailed(false);
    setSettingsRefreshNonce(value => value + 1);
  }, []);
  useEffect(() => () => {
    if (pageScopeRetryTimerRef.current !== null) clearTimeout(pageScopeRetryTimerRef.current);
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    Promise.all([
      supportsDisplayControls ? fetchService<BrightnessResponse>('/y70/brightness') : Promise.resolve(null),
      supportsDisplayControls ? fetchService<RotationParams>('/y70/rotation') : Promise.resolve(null),
      supportsDisplayControls ? fetchService<ToggleResponse>('/y70/toggle') : Promise.resolve(null),
      isQSeries ? getQSeriesRotation() : Promise.resolve(null),
      isQSeries ? getQSeriesDisplay() : Promise.resolve(null),
      fetchPreferences(),
      fetchPanelDevices(),
      // Tolerates a service that predates the route (relay to an older host).
      supportsDisplayControls ? fetchService<CompatibilityRenderingResponse>('/y70/compatibility-rendering').catch(() => null) : Promise.resolve(null),
      supportsDisplayControls ? fetchService<KeepCursorOffResponse>('/y70/keep-cursor-off').catch(() => null) : Promise.resolve(null),
    ]).then(([b, r, tog, qRotation, qDisplay, prefs, devices, compat, cursorOff]) => {
      if (cancelled) return;
      const match = matchPanelRecord(devices?.devices, boundRecordId(), deviceSurface, isSimulated);
      if (pageScopeLoadingRef.current && (!devices || !match)) { retryPanelScope(); return; }
      if (b) setBrightness(b.brightness);
      setCompatibilityRendering(compat);
      setKeepCursorOff(cursorOff);
      if (r) {
        setOrientation(normalizeOrientation(r.orientation));
        setForceOrientation(r.forceOrientation ?? true);
      }
      if (qRotation) setOrientation(normalizeOrientation(qRotation.orientation));
      if (qDisplay) {
        setQSeriesBrightness(qDisplay.brightness);
        setQSeriesScreenOff(qDisplay.screenOff);
        setQSeriesSleepWithHost(qDisplay.sleepWithHost);
        setQSeriesSleepWhenLocked(qDisplay.sleepWhenLocked);
      }
      // /y70/toggle returns the persisted ScreenOff value, not "screen on".
      if (tog) setScreenOn(!tog.toggle);
      const d215Surface = d215SurfaceOf(match);
      setD215GlassSurface(d215Surface);
      setEditingDeviceId(match?.id ?? null);
      const canvas = recordCanvasOf(match);
      setLiveCanvas(canvas ? { width: canvas.width, height: canvas.height } : null);
      setLiveDpr(canvas?.dpr ?? null);
      setLiveDpi(match?.capabilities?.dpi ?? null);
      // Per-panel persisted settings (promoted monitors).
      setRecordReserve(match?.reserveMonitor ?? true);
      setRecordAlwaysOnTop(match?.alwaysOnTop ?? true);
      setRecordWidgetsLocked(resolveWidgetsLocked(match?.widgetsLocked, match?.layout?.pages.flatMap(p => p.widgets) ?? []));
      setRecordAutoOrient(match?.autoOrient ?? true);
      setRecordKeepCursorOff(match?.keepCursorOff ?? false);
      setRecordRestricted(match?.restrictedMode ?? false);
      setRecordFlip180(match?.flip180 ?? false);
      setRecordMirror(match?.mirror ?? false);
      setRecordPortrait(match?.portrait ?? (d215Surface === 'lcd-portrait'));
      setRecordSupportsPortrait(match?.capabilities?.supportsPortrait ?? false);
      setRecordLcdBrightness(match?.lcdBrightness ?? DEFAULT_LCD_BRIGHTNESS);
      setRecordSleepWhenLocked(match?.sleepWhenLocked ?? true);
      setRecordSupportsBrightness(match?.capabilities?.supportsBrightness ?? false);
      setRecordSupportsSecondaryMonitor(match?.capabilities?.supportsSecondaryMonitor ?? false);
      setRecordSecondaryMonitor(match?.secondaryMonitor ?? false);
      setRecordSecondaryMonitorState(match?.secondaryMonitorState ?? null);
      setRecordSecondaryMonitorHolder(match?.secondaryMonitorHolder ?? null);
      setRecordSupportsRenderScale(match?.capabilities?.supportsRenderScale ?? false);
      setRecordHighResolution(match?.highResolution ?? false);
      setRecordStreamed(match?.streamed === true);
      setRecordDisplayBound(!!match?.displayId);
      setRecordFpsCap(match?.fpsCap ?? null);
      setMatchedFamily(match?.capabilities?.family);
      setRecordWidgetSize(recordWidgetSizeOf(match, d215Surface ?? deviceSurface) ?? null);
      if (match?.capabilities?.orientation) setOrientation(normalizeOrientation(match.capabilities.orientation));
      setRecordTouch(match?.capabilities?.touch);
      const loaded = layoutSurfaceOf(match, match?.capabilities?.touch ?? device?.capabilities.touch);
      const savedLayout = match?.layout ?? defaultLayoutForSurface(loaded.surface);
      setLayout(normalizePanelLayout(savedLayout, loaded.surface, loaded.touch, loaded.forcedGrid, !!match?.displayId));
      pageScopeLoadingRef.current = false;
      setPageScopeLoading(false);
      setPageScopeFailed(false);
      pageScopeRetriesRef.current = 0;
      if (prefs) {
        setAutoLaunch(prefs.panel?.autoLaunch ?? true);
        setReserveMonitor(prefs.panel?.reserveMonitor ?? true);
        setPanelAlwaysOnTop(prefs.panel?.alwaysOnTop);
      }
      setLoaded(true);
      // Non-Xeneon panels re-enable the hardware-reset button once these
      // reads land; Xeneon waits for its slower DDC re-read above.
      if (!isXeneonEdgePanel) setResettingHardware(false);
    }).catch(() => {
      if (cancelled) return;
      if (pageScopeLoadingRef.current) { retryPanelScope(); return; }
      setLoaded(true); setResettingHardware(false);
    });
    return () => { cancelled = true; };
  }, [deviceSurface, layoutSurfaceOf, supportsDisplayControls, isQSeries, isXeneonEdgePanel, boundRecordId, isSimulated, device?.capabilities.touch, settingsRefreshNonce, retryPanelScope]);

  const pushBrightness = (value: number) => {
    setBrightness(value);
    if (!supportsDisplayControls) return;
    postService('/y70/brightness', { brightness: value }).catch(() => {});
  };

  // Live preview only - no HID write. Keeps the slider silky during drag; the
  // write fires once from previewXeneonControl's callers on commit.
  const previewXeneonControl = (key: XeneonEdgeControlKey, value: number) => {
    setXeneonSettings(prev => (prev ? { ...prev, [key]: value } : prev));
  };

  const commitXeneonControl = (key: XeneonEdgeControlKey, value: number) => {
    previewXeneonControl(key, value);
    if (!device?.displayId) return;
    // The response carries what the panel actually applied, which is not
    // always what was asked: the service clamps to the control's range, and a
    // write can fail. Show the panel's value, not the requested one.
    void setXeneonEdgeSettings(device.displayId, xeneonEdgePatchFor(key, value))
      .then(applied => {
        const echoed = applied?.[key];
        if (typeof echoed !== 'number') return;
        setXeneonSettings(prev => (prev ? { ...prev, [key]: echoed } : prev));
      })
      .catch(() => {});
  };

  // Editor capacity must match the runtime grid, or placements the editor
  // allows get clamped on the device (and canvas the device offers stays
  // unreachable here). Promoted monitors derive it from the same capacity
  // math the kiosk runs, on the record's physical canvas (css x dpr) and
  // density; simulated phone presets derive it from the preset canvas via
  // the shared simulator viewport math; the remaining surfaces have fixed
  // per-surface grids.
  const editorCapacity = useMemo(() => {
    // A single-widget surface (Q-series, the Kraken's round glass) is exactly
    // its one tile; the multi-page fallback below would offer canvas that does
    // not exist and let the editor place widgets the device cannot show. Same
    // span the runtime derives its grid from, so the two cannot diverge.
    const singleSize = singleWidgetSurfaceSize(surface);
    if (singleSize) {
      const span = sizeToSpan(singleSize);
      return { gridCols: span.cols, pageRows: span.rows };
    }
    // Row counts on gap-derived surfaces (below) must resolve against the
    // same ratio the live grid renders with, or the editor allows placements
    // the device can't actually fit (or clamps ones it could).
    const paddingRatio = panelWidgetPaddingRatio(normalizePanelWidgetPadding(theme.widgetPadding));
    const monitorCanvas = surface === 'monitor' ? (liveCanvas ?? device?.previewSize) : undefined;
    if (surface === 'monitor' && monitorCanvas) {
      return monitorGridCapacity(monitorCanvas, canvasDpr, layoutDpi ?? device?.previewDpi ?? DEFAULT_SURFACE_DPI.monitor, paddingRatio, shortSideSlots);
    }
    if (surface === 'monitor') return { gridCols: 8, pageRows: 6 };
    if (surface === 'y70') {
      // The runtime transposes the fixed Y70 grid in landscape (grid.ts
      // y70Landscape); conforming against the portrait grid there would fight
      // the kiosk's own repagination. Canvas facts arrive via the kiosk's
      // capability report; run them through the same capacity math the kiosk
      // does (density + sizing knob included) so the counts cannot diverge.
      // Without canvas facts assume portrait (the forced default).
      const y70Canvas = liveCanvas ?? device?.previewSize;
      if (y70Canvas) {
        const dpr = (liveCanvas ? liveDpr : device?.previewDpr) || 1;
        const capacity = panelGridCapacityForCanvas(
          Math.max(1, Math.round(y70Canvas.width * dpr)),
          Math.max(1, Math.round(y70Canvas.height * dpr)),
          {
            surface,
            dpi: liveDpi ?? device?.previewDpi ?? DEFAULT_SURFACE_DPI.y70,
            sizing: getPanelGridSizingSettings(),
            shortSideSlots,
            paddingRatio,
          },
        );
        return { gridCols: capacity.columns, pageRows: capacity.rows };
      }
      return { gridCols: PANEL_GRID_COLS, pageRows: PANEL_Y70_LONG_AXIS_CELLS };
    }
    // Phone-surface rows here are simulated presets only (real phones are
    // self-managed and never open this editor), so the preset's native canvas
    // + density derive the true runtime grid - shared CSS-space math with the
    // simulator iframe. Without preset facts, fall back to the fixed phone
    // grid.
    if (surface === 'phone' && device?.previewSize && device?.previewDpi) {
      return simulatedPanelEditorCapacity(
        surface,
        device.previewSize.width,
        device.previewSize.height,
        device.previewDpi,
        paddingRatio,
      );
    }
    return { gridCols: 4, pageRows: 16 };
  }, [surface, shortSideSlots, liveCanvas, liveDpr, canvasDpr, liveDpi, layoutDpi, device?.previewSize, device?.previewDpi, device?.previewDpr, theme.widgetPadding]);

  // True when editorCapacity reflects the device's real grid rather than a
  // fallback guess. Single-widget and y70 fixed grids ARE the runtime grid; monitor is
  // derived whenever canvas facts exist; phone-sim derives from preset facts
  // and its 4x16 fallback matches the runtime's fixed phone editor default.
  // Only the monitor 8x6 fallback (record with no canvas facts) is a guess -
  // geometry must never be conformed against it, or an edit repacks and
  // persists placements of widgets the user never touched at a capacity the
  // device may not have.
  const editorCapacityDerived = surface !== 'monitor' || !!(liveCanvas ?? device?.previewSize);

  // Conform editor state to the editor grid whenever the layout or the
  // capacity resolves (initial record load, reverse sync, a late-arriving
  // liveCanvas). Loop-safe: repaginatePanelLayout returns the same reference
  // when nothing changes. Render-only until the next user edit persists -
  // opening the editor must not write to the device record.
  useEffect(() => {
    if (!editorCapacityDerived) return;
    const conformed = repaginatePanelLayout(layout, editorCapacity);
    if (conformed !== layout) setLayout(conformed);
  }, [layout, editorCapacity, editorCapacityDerived]);

  // Reads the record back into page state. Called from the panel/device
  // broadcast, and from a local write's settle when a broadcast arrived while
  // that write was in flight.
  const refetchDeviceRecord = useCallback(() => {
    if (!editingDeviceId) return;
    const scopeEpoch = pageScopeEpochRef.current;
    // Ignore a result a newer local write overtook while it was in flight.
    const seq = writeSeqRef.current;
    const d215Read = ++latestD215Read.current;
    fetchPanelDevice(editingDeviceId).then(record => {
      if (!record || scopeEpoch !== pageScopeEpochRef.current || pageScopeLoadingRef.current
        || (isD215Panel && d215Read !== latestD215Read.current)) return;
      const d215Surface = d215SurfaceOf(record);
      setD215GlassSurface(d215Surface);
      const canvas = recordCanvasOf(record);
      setLiveCanvas(canvas ? { width: canvas.width, height: canvas.height } : null);
      setLiveDpr(canvas?.dpr ?? null);
      setLiveDpi(record.capabilities?.dpi ?? null);
      // A physical rotation (Xeneon Edge auto-orient) rewrites the record's
      // orientation and broadcasts here. Without this the page keeps its
      // mount-time value, so the rotation picker and the landscape preview
      // dock never track a panel the user turns in their hands.
      if (record.capabilities?.orientation) setOrientation(normalizeOrientation(record.capabilities.orientation));
      // secondaryMonitor/secondaryMonitorState can change from another client
      // or a hardware-settings reset, not just a write from this page, so both
      // must track every broadcast rather than only the initial load.
      setRecordSecondaryMonitor(record.secondaryMonitor ?? false);
      setRecordSecondaryMonitorState(record.secondaryMonitorState ?? null);
      setRecordSecondaryMonitorHolder(record.secondaryMonitorHolder ?? null);
      setRecordPortrait(record.portrait ?? (d215Surface === 'lcd-portrait'));
      if (d215Surface) setRecordFlip180(record.flip180 ?? false);
      setRecordHighResolution(record.highResolution ?? false);
      // A broadcast carries no maxFps (it is computed on the list), so only the cap follows it.
      setRecordFpsCap(record.fpsCap ?? null);
      setRecordRestricted(record.restrictedMode ?? false);
      // Only the LAYOUT can be stale here: a local layout write cannot age a
      // canvas or orientation fact, and those setters have no other source
      // after mount - discarding them strands a rotation until remount, and a
      // stale liveCanvas feeds editorCapacity, which the next edit conforms
      // and persists against.
      if (writeSeqRef.current !== seq) return;
      // Widget size is written with the layout, so it goes stale the same way.
      setRecordWidgetSize(recordWidgetSizeOf(record, d215Surface ?? deviceSurface) ?? null);
      const synced = layoutSurfaceOf(record, record.capabilities?.touch ?? glassTouch);
      setLayout(normalizePanelLayout(record.layout ?? defaultLayoutForSurface(synced.surface), synced.surface, synced.touch, synced.forcedGrid, !!record.displayId));
    }).catch(() => {});
  }, [editingDeviceId, deviceSurface, glassTouch, isD215Panel, layoutSurfaceOf]);

  // Refresh saved D215 controls when reopening Settings even if a service
  // broadcast was missed while its stream assignment was being replaced.
  useEffect(() => {
    if (activeTab === 'settings' && isD215Panel) refetchDeviceRecord();
  }, [activeTab, isD215Panel, refetchDeviceRecord]);

  // Every broadcast-driven read goes through this. A write of ours in flight
  // must defer rather than apply, or the echo reverts a controlled field
  // mid-edit; the write's settle runs the deferred read.
  const syncRecordFromBroadcast = useCallback(() => {
    if (pendingWritesRef.current > 0) {
      missedBroadcastRef.current = true;
      return;
    }
    refetchDeviceRecord();
  }, [refetchDeviceRecord]);

  useAppsChangedSync(syncRecordFromBroadcast);
  useMarketplaceRegistryRefresh();

  // A write of ours in flight defers broadcast refetches, or the echo reverts a
  // controlled field mid-edit; the last write to settle runs the deferred read.
  // One toast per failure burst: a failing service makes every write fail.
  const lastWriteFailToastRef = useRef(0);
  const reportWriteFailed = useCallback(() => {
    const now = Date.now();
    if (now - lastWriteFailToastRef.current < WRITE_FAIL_TOAST_GAP_MS) return;
    lastWriteFailToastRef.current = now;
    pushToast({ title: t('devices.panels.saveFailedTitle'), body: t('devices.panels.saveFailedBody') });
  }, [pushToast, t]);

  const changePanelPortrait = (portrait: boolean) => {
    const id = device?.panelRecordId;
    setRecordPortrait(portrait);
    if (id) void patchPanelDevice(id, { portrait }).catch(() => {});
  };

  const writeOrderedLayout = usePanelLayoutWriter(editingDeviceId ? `${editingDeviceId}:${pageScopeEpoch}` : null,
    (id, patch) => patchPanelDevice(id, patch).then(saved => saved !== null));
  const writeRecordPatch = useCallback((id: string, patch: PanelDevicePatch) => {
    pendingWritesRef.current += 1;
    writeSeqRef.current += 1;
    return writeOrderedLayout(id, patch)
      .then(ok => {
        broadcastLayoutChanged();
        if (!ok) reportWriteFailed();
        return ok;
      })
      .catch(() => { reportWriteFailed(); return false; })
      .finally(() => {
        pendingWritesRef.current -= 1;
        if (pendingWritesRef.current === 0 && missedBroadcastRef.current) {
          missedBroadcastRef.current = false;
          refetchDeviceRecord();
        }
      });
  }, [refetchDeviceRecord, reportWriteFailed, writeOrderedLayout]);

  useEffect(() => {
    setHomeSaving(false);
    return () => { homeSaveGeneration.current += 1; };
  }, [editingDeviceId, pageScopeEpoch]);

  const toggleRestricted = useCallback(() => {
    if (!editingDeviceId) return;
    const next = !recordRestricted;
    const revert = () => { setRecordRestricted(!next); reportWriteFailed(); };
    setRecordRestricted(next);
    pendingWritesRef.current += 1;
    writeSeqRef.current += 1;
    patchPanelDevice(editingDeviceId, { restrictedMode: next })
      .then(saved => { if (saved === null) revert(); })
      .catch(revert)
      .finally(() => {
        pendingWritesRef.current -= 1;
        if (pendingWritesRef.current === 0 && missedBroadcastRef.current) {
          missedBroadcastRef.current = false;
          refetchDeviceRecord();
        }
      });
  }, [editingDeviceId, recordRestricted, refetchDeviceRecord, reportWriteFailed]);

  const updateLayout = useCallback((next: PanelLayout) => {
    if (pageScopeLoadingRef.current) return;
    // Normalize is geometry-neutral (registry reconcile + size snap only), so
    // conform the geometry to the editor grid before persisting - the stored
    // bytes must be a fixed point of the capacity repair or the preview and
    // the persisted placement diverge. Skipped while the capacity is a
    // fallback guess: the bytes stay un-conformed and every render path
    // re-fits them at its own capacity.
    const normalized = editorCapacityDerived
      ? repaginatePanelLayout(normalizePanelLayout(next, surface, registryTouch, forcedGrid, isMonitorPanel), editorCapacity)
      : normalizePanelLayout(next, surface, registryTouch, forcedGrid, isMonitorPanel);
    // Held pages ride along untouched; only the active page is pinned to the first.
    const stored = genericOnePage && normalized.pages[0] && normalized.activePageId !== normalized.pages[0].id
      ? { ...normalized, activePageId: normalized.pages[0].id }
      : normalized;
    setLayout(stored);
    // Per-device editing path. If no device for this surface is registered
    // yet (no panel of this kind has ever connected), allocate one on first
    // edit so the user's changes persist.
    const persist = (id: string) => writeRecordPatch(id, { layout: stored });
    if (editingDeviceId) {
      void persist(editingDeviceId);
      return;
    }
    allocatingRef.current = true;
    const allocated = simulatorId
      ? ensureSimulatedPanelRecord(simulatorId).then(id => (id ? { id } : null))
      : allocatePanelDevice({ surface: glassSurface }, `${glassSurface} panel`);
    void allocated.then(record => {
      if (record?.id) {
        setEditingDeviceId(record.id);
        return persist(record.id);
      }
    }).finally(() => { allocatingRef.current = false; });
  }, [editingDeviceId, simulatorId, surface, glassSurface, registryTouch, forcedGrid, isMonitorPanel, editorCapacity, editorCapacityDerived, genericOnePage, writeRecordPatch]);

  // A profile switch publishes prefs even when shared pages retain their IDs.
  // Retire captured/queued edits immediately, then load the new scope afresh.
  useTopicCallback('prefs', glassSurface === 'y70', reloadPanelScope);

  // Reverse sync: when the physical panel (or another editor) saves a layout,
  // the service broadcasts panel/device with the changed id. Refetch this
  // device's record so the preview tracks on-device edits, not just edits made
  // here. PanelEmbedFrame's structural echo-guard makes the refetch from our
  // own writes a no-op. Mirrors usePanelLayout's panel/device subscription.
  useTopicCallback('panel/device', true, (raw) => {
    const frame = raw as { deviceId?: string } | null;
    // No record bound yet: the frame may be the panel's first page load
    // creating one. Bind it so the record-bound controls arm, and complete a
    // pending reboot the panel has come back from. Only the id is taken: the
    // full settings load would re-apply a server snapshot over an edit whose
    // PATCH has not been issued yet. Our own allocate binds on its response.
    if (!editingDeviceId) {
      if (allocatingRef.current) return;
      void fetchPanelDevices().then(list => {
        const match = matchPanelRecord(list?.devices, boundRecordId(), glassSurface, isSimulated);
        if (!match) return;
        setEditingDeviceId(match.id);
        // A capability, not a user edit: a family-less page offers the plain-monitor Widget size.
        setMatchedFamily(match.capabilities?.family);
        const since = rebootRequestedAtRef.current;
        if (since !== null && (match.lastSeenAt ?? 0) > since) {
          rebootRequestedAtRef.current = null;
          setRebootingPanel(false);
        }
      }).catch(() => {});
      return;
    }
    if (frame?.deviceId !== editingDeviceId) return;
    // The frame carries no payload and fires for this client's own writes too,
    // so its arrival cannot end a reboot on its own. lastSeenAt advancing past
    // the request is what proves the panel came back; checked ahead of the
    // pending-write guard because it reads the record without applying it.
    if (rebootRequestedAtRef.current !== null) {
      void fetchPanelDevice(editingDeviceId).then(record => {
        const since = rebootRequestedAtRef.current;
        if (since === null || !record) return;
        if ((record.lastSeenAt ?? 0) > since) {
          rebootRequestedAtRef.current = null;
          setRebootingPanel(false);
        }
      }).catch(() => {});
    }
    syncRecordFromBroadcast();
  });

  const singleWidget = isSingleWidgetSurface(surface);
  // The page ids the arrows step through: the pages, then the blank page while
  // the last page has content. Adding a widget on the blank page creates it.
  const lastLayoutPage = layout.pages[layout.pages.length - 1];
  const blankPageAvailable = !singleWidget
    && pagesAllowed
    && !genericOnePage
    && layout.pages.length < MAX_PANEL_PAGES
    && (lastLayoutPage?.widgets.length ?? 0) > 0;
  const pageSlots = useMemo(
    () => (genericOnePage
      ? layout.pages.slice(0, 1).map(p => p.id)
      : [...layout.pages.map(p => p.id), ...(blankPageAvailable ? [BLANK_PAGE_ID] : [])]),
    [layout.pages, blankPageAvailable, genericOnePage],
  );
  // A stored blank page with none available reads as the last page, as on the panel.
  const currentSlot = Math.max(0, layout.activePageId === BLANK_PAGE_ID
    ? pageSlots.length - 1
    : pageSlots.indexOf(layout.activePageId ?? ''));
  const showingBlankPage = pageSlots[currentSlot] === BLANK_PAGE_ID;
  const currentSingleWidget: PanelWidget | undefined = singleWidget
    ? layout.pages[0]?.widgets[0]
    : undefined;
  const widgetPlaylist = singleWidget ? widgetPlaylistOf(layout) : null;
  const playlistMode = widgetPlaylist?.enabled === true;
  const remotePanel = isRemotePanel(device?.connectionKind);
  // What the preview's rotation shows, reported by the simulator iframe.
  const [previewPlaylist, setPreviewPlaylist] = useState<{ type: string | null; at: number }>({ type: null, at: 0 });
  const handlePlaylistShown = useCallback((type: string | null) => setPreviewPlaylist({ type, at: Date.now() }), []);
  const playingTypes = useMemo(
    () => (playlistMode ? playingPlaylistTypes(layout, surface, registryTouch) ?? [] : []),
    [registryTouch, layout, playlistMode, surface],
  );
  const stepPlaylist = useCallback((delta: 1 | -1) => {
    // A jump the preview has not reported yet is the newer position.
    const cursor = widgetPlaylistOf(layout).cursor;
    const from = cursor && cursor.at > previewPlaylist.at ? cursor.type : previewPlaylist.type;
    const type = stepPlaylistType(playingTypes, from, delta);
    if (type) updateLayout(updateWidgetPlaylist(layout, { cursor: { type, at: Date.now() } }));
  }, [layout, playingTypes, previewPlaylist, updateLayout]);
  const showPlaylistArrows = playlistMode && !configuringWidget && playingTypes.length > 1 && (!isD215Panel || d215Widget.enabled);
  // SDK manifests can arrive after the saved layout without changing its items.
  const d215WidgetConflicts: Record<string, string> = Object.fromEntries(isD215Panel ? d215Panels.items.flatMap(item => {
    const app = lookupApp(item.type);
    return app?.meta.singleInstance ? [[app.meta.type, t('devices.jungle-leopard-d215.widgets.singleInstanceInPanels', { name: t(app.meta.i18nKey) })]] : [];
  }) : []);
  const changeD215WidgetVisibility = (enabled: boolean) => {
    if (enabled && currentSingleWidget && d215WidgetConflicts[currentSingleWidget.type]) return;
    const next = setD215WidgetEnabled(layout, enabled);
    updateLayout(enabled && next.widgetPlaylist?.enabled ? updateWidgetPlaylist(next, {
      types: widgetPlaylistOf(next).types.filter(type => !d215WidgetConflicts[type]),
    }) : next);
  };

  // A playlist entry is edited as the shown widget: swapping to it restores
  // its remembered config, so the settings pane edits the entry in place.
  const editSingleWidgetType = useCallback((type: string) => {
    if (d215WidgetConflicts[type]) return;
    const current = layout.pages[0]?.widgets[0];
    if (current?.type === type) {
      setConfiguringWidgetId(current.id);
      return;
    }
    const size = singleWidgetSurfaceSize(surface);
    if (!size) return;
    const next: PanelWidget = { id: createUuid(), type, size, col: 0, row: 0 };
    updateLayout(swapSingleWidget(layout, next));
    setConfiguringWidgetId(next.id);
  }, [d215WidgetConflicts, layout, surface, updateLayout]);

  // Returns the id of the widget that landed so the catalog can offer
  // "click to edit" on the card that was just clicked.
  const handleAddWidget = useCallback((type: string, size: PanelWidgetSize): string | undefined => {
    if (d215WidgetConflicts[type]) return undefined;
    if (singleWidget) {
      // Single-widget surface (q-series): one widget at a time, fixed 2x4.
      // Clicking the catalog tile already on the device is a no-op.
      const current = layout.pages[0]?.widgets[0];
      // Already the widget on the device: nothing lands, so report no add (the
      // catalog would otherwise confirm a widget it never placed).
      if (current && current.type === type) return undefined;
      // swapSingleWidget preserves each type's config on the layout, so
      // switching widgets restores prior settings (persisted like multi-widget
      // panels' configs, not reset on every swap).
      const next: PanelWidget = { id: createUuid(), type, size, col: 0, row: 0 };
      updateLayout(swapSingleWidget(layout, next));
      return next.id;
    }
    const next: PanelWidget = {
      id: createUuid(),
      type,
      size,
      col: 0,
      row: 0,
    };
    const blankPage = showingBlankPage ? { id: createUuid(), widgets: [] } : null;
    const base = blankPage ? { ...layout, pages: [...layout.pages, blankPage] } : layout;
    // Prefer the page the preview is showing; appendWidget falls back to
    // the first page with room.
    // A one-page display places on page one only; held pages are re-attached untouched.
    const appendedView = appendWidget(genericOnePage ? firstPageView(base) : base, next, editorCapacity, {
      singlePage: !pagesAllowed,
      preferredPageId: blankPage?.id ?? pageSlots[currentSlot],
    });
    const appended = genericOnePage ? withHeldPages(appendedView, heldPages(layout)) : appendedView;
    // Jump the preview to the page the widget landed on - appendWidget spills
    // to a later page when the active one is full, so the new tile would
    // otherwise appear off-screen.
    const landingPage = appended.pages.find(p => p.widgets.some(w => w.id === next.id));
    const placed = landingPage ? { ...appended, activePageId: landingPage.id } : appended;
    updateLayout(blankPage ? pruneEmptyPages(placed) : placed);
    // appendWidget refuses a full grid; only report an id the layout kept.
    return landingPage ? next.id : undefined;
  }, [currentSlot, d215WidgetConflicts, editorCapacity, genericOnePage, layout, pagesAllowed, pageSlots, showingBlankPage, singleWidget, updateLayout]);

  const handleRemoveWidget = useCallback((widgetId: string) => {
    updateLayout(removeWidgetById(layout, widgetId, editorCapacity));
    // The derived lookup already closes the pane, but a swallowed PATCH
    // failure could let a later refetch re-supply the widget and reopen it.
    setConfiguringWidgetId(prev => prev === widgetId ? null : prev);
  }, [editorCapacity, layout, updateLayout]);

  // The preview's "Edit background" menu, opened at the click point.
  const [backgroundMenu, setBackgroundMenu] = useState<{ x: number; y: number } | null>(null);
  const quickImportRef = useRef<BackgroundQuickImportHandle | null>(null);
  const [backgroundCovered, setBackgroundCovered] = useState(false);
  const mediaNotice = useMediaChangeNotice(backgroundCovered && singleWidget);
  const previewNoticeVisible = mediaNotice.visible;
  useEffect(() => (editingDeviceId ? onBackgroundMediaCommitted(editingDeviceId, mediaNotice.notify) : undefined), [editingDeviceId, mediaNotice.notify]);
  const previewPaneRef = useRef<HTMLDivElement | null>(null);
  const previewNoticeRef = useRef<HTMLDivElement | null>(null);
  const [noticeBelow, setNoticeBelow] = useState(true);
  // The notice is out of flow so the preview keeps its size; it sits in the slack under the pane when that fits, else over the pane bottom.
  useLayoutEffect(() => {
    const pane = previewPaneRef.current;
    const notice = previewNoticeRef.current;
    const host = pane?.parentElement;
    if (!previewNoticeVisible || !pane || !notice || !host) return;
    const measure = () => setNoticeBelow(host.getBoundingClientRect().bottom - pane.getBoundingClientRect().bottom >= notice.offsetHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    observer.observe(notice);
    return () => observer.disconnect();
  }, [previewNoticeVisible]);
  // The menu's own outside-click listener never sees a click inside the preview iframe: focus leaving the window and the iframe's click messages close it instead.
  const backgroundMenuOpen = backgroundMenu !== null;
  useEffect(() => {
    if (!backgroundMenuOpen) return;
    const close = () => setBackgroundMenu(null);
    const onMessage = (event: MessageEvent) => {
      const type = (event.data as { type?: unknown } | null)?.type;
      if (type === 'simulator/widget-clicked' || type === 'simulator/background-clicked') close();
    };
    window.addEventListener('blur', close);
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('blur', close);
      window.removeEventListener('message', onMessage);
    };
  }, [backgroundMenuOpen]);
  const openBackgroundOptions = useCallback(() => {
    setConfiguringWidgetId(null);
    setTab('background');
  }, []);

  const handleConfigureWidget = useCallback((widget: PanelWidget) => {
    if (isD215Panel && d215Panels.items.some(item => item.id === widget.id)) {
      setSelectedPanelId(widget.id);
      setConfiguringWidgetId(null);
      setTab('panels');
      return;
    }
    // The preview shows a render-only stand-in for a playlist entry that is
    // not the stored widget.
    if (singleWidget && widget.id !== currentSingleWidget?.id) {
      editSingleWidgetType(widget.type);
      return;
    }
    setConfiguringWidgetId(widget.id);
  }, [currentSingleWidget?.id, d215Panels.items, editSingleWidgetType, isD215Panel, singleWidget]);

  const handleUpdateWidgetConfig = useCallback((widgetId: string, config: Record<string, PanelConfigValue>) => {
    updateLayout(patchWidgetById(layout, widgetId, w => ({ ...w, config }), editorCapacity));
  }, [editorCapacity, layout, updateLayout]);

  const handleImmersiveOnLoad = useCallback((widgetId: string, on: boolean) => {
    updateLayout(setImmersiveOnLoadWidgetId(layout, on ? widgetId : null));
  }, [layout, updateLayout]);

  const handleResizeWidget = useCallback((widgetId: string, size: PanelWidgetSize) => {
    // Cascade siblings across pages (creating pages up to MAX_PANEL_PAGES), the
    // same engine op the on-device runtime uses. An in-place grow on a full
    // page over-fills it, and over-capacity pages render clamped with widgets
    // stacked - so a grow MUST paginate, never overflow a page in place.
    // null = the size can't fit anywhere; reject it.
    const next = tryResizeWidget(layout, widgetId, size, editorCapacity, pagesAllowed ? MAX_PANEL_PAGES : 1);
    if (!next) {
      // Doesn't fit even after cascading across pages: flash the tile in the
      // preview rather than swallow the click silently.
      setFlashSignal(prev => ({ widgetId, nonce: (prev?.nonce ?? 0) + 1 }));
      return;
    }
    if (next === layout) return;
    updateLayout(next);
  }, [editorCapacity, layout, pagesAllowed, updateLayout]);

  // A single-page panel has no page to spill onto: the catalog dims what will not fit.
  const canAddSize = useMemo(() => {
    if (pagesAllowed || singleWidget) return undefined;
    const view = genericOnePage ? firstPageView(layout) : layout;
    return (size: PanelWidgetSize) => canAppendWidget(view, size, editorCapacity, {
      singlePage: true,
      preferredPageId: pageSlots[currentSlot],
    });
  }, [currentSlot, editorCapacity, genericOnePage, layout, pageSlots, pagesAllowed, singleWidget]);

  // Widget size swaps the layout surface, so the stored layout is refitted in the
  // same write; widgets the new size cannot show are named before they go.
  const planWidgetSize = useCallback((mode: PanelWidgetSizeMode) => {
    if (!widgetSizeOptions) return { layout, removed: [] as PanelWidget[] };
    const target = widgetSizeOptions.layoutSurface[mode] ?? glassSurface;
    const targetTouch = isMonitorPanel ? true : target === glassSurface ? glassTouch : surfaceSupportsTouch(glassSurface, glassTouch);
    const targetSlots = widgetSizeShortSideSlots(widgetSizeOptions, mode, densitySlots);
    const normalized = normalizePanelLayout(layout, target, targetTouch, forcedGridOf(targetSlots, isLandscapeCanvas(liveCanvas ?? device?.previewSize)), isMonitorPanel);
    const kept = new Set(normalized.pages.flatMap(p => p.widgets.map(w => w.id)));
    const removed = layout.pages.flatMap(p => p.widgets).filter(w => !kept.has(w.id));
    // A size can leave widgets without room, forced grid or not (Large returns to the fixed grid):
    // they move to new pages where the panel can swipe, else they go.
    const canvas = liveCanvas ?? device?.previewSize;
    if (!canvas) return { layout: normalized, removed };
    const paddingRatio = panelWidgetPaddingRatio(normalizePanelWidgetPadding(theme.widgetPadding));
    const dpi = target === 'y70' ? liveDpi ?? device?.previewDpi ?? DEFAULT_SURFACE_DPI.y70 : layoutDpi ?? device?.previewDpi ?? DEFAULT_SURFACE_DPI.monitor;
    const capacity = widgetSizeCapacity(target, canvas, canvasDpr, dpi, paddingRatio, targetSlots);
    if (!capacity) return { layout: normalized, removed };
    const fitMode = surfaceAllowsPages(target, targetTouch, isMonitorPanel, genericDisplay) && !genericSinglePage(genericDisplay, glassSurface, glassTouch) ? 'pages' : 'single';
    const fit = fitLayoutForWidgetSize(normalized, capacity, fitMode, MAX_PANEL_PAGES);
    return { layout: fit.layout, removed: [...removed, ...fit.dropped] };
  }, [canvasDpr, densitySlots, device?.previewDpi, device?.previewSize, glassSurface, glassTouch, genericDisplay, isMonitorPanel, layout, layoutDpi, liveCanvas, liveDpi, theme.widgetPadding, widgetSizeOptions]);
  const widgetsRemovedBy = useCallback((mode: PanelWidgetSizeMode) => planWidgetSize(mode).removed, [planWidgetSize]);
  const applyWidgetSize = useCallback((mode: PanelWidgetSizeMode) => {
    setPendingWidgetSize(null);
    if (!editingDeviceId) return;
    const next = planWidgetSize(mode).layout;
    setRecordWidgetSize(mode);
    setConfiguringWidgetId(null);
    setLayout(next);
    void writeRecordPatch(editingDeviceId, { widgetSize: mode, layout: next });
  }, [editingDeviceId, planWidgetSize, writeRecordPatch]);
  const requestWidgetSize = useCallback((key: string) => {
    const mode = PANEL_WIDGET_SIZE_MODES.find(m => m === key);
    if (!mode || mode === widgetSizeMode) return;
    if (widgetsRemovedBy(mode).length > 0) setPendingWidgetSize(mode);
    else applyWidgetSize(mode);
  }, [applyWidgetSize, widgetSizeMode, widgetsRemovedBy]);
  const pendingWidgetSizeRemovals = useMemo(
    () => (pendingWidgetSize ? widgetsRemovedBy(pendingWidgetSize) : []),
    [pendingWidgetSize, widgetsRemovedBy],
  );

  // Page navigation. The active page rides in layout.activePageId; writing it
  // moves the preview iframe (via set-layout) and the on-device panel (via the
  // panel/device refetch), keeping both in step. PanelContent maps the id back
  // to a page index on each surface.
  const goToPage = useCallback((delta: number) => {
    const next = Math.min(pageSlots.length - 1, Math.max(0, currentSlot + delta));
    if (next === currentSlot) return;
    updateLayout({ ...layout, activePageId: pageSlots[next] });
  }, [currentSlot, layout, pageSlots, updateLayout]);

  const saveCurrentPageAsHome = useCallback(() => {
    if (!loaded || !editingDeviceId || homeSaving || pageReorderBusy || pageScopeLoadingRef.current) return;
    const pageId = pageSlots[currentSlot];
    const next = setHomePage(layout, pageId);
    if (next === layout) return;
    const generation = ++homeSaveGeneration.current;
    const previousHome = layout.homePageId;
    const sequence = writeSeqRef.current + 1;
    setHomeSaving(true);
    setLayout(next);
    void writeRecordPatch(editingDeviceId, { layout: next }).then(ok => {
      if (generation !== homeSaveGeneration.current) return;
      // Restore only this failed preference, never a later page/widget edit.
      if (!ok && writeSeqRef.current === sequence) setLayout(current => (
        current.homePageId === pageId ? { ...current, homePageId: previousHome } : current
      ));
      setHomeSaving(false);
    });
  }, [currentSlot, editingDeviceId, homeSaving, layout, loaded, pageSlots, pageReorderBusy, writeRecordPatch]);

  const commitPageOrder = useCallback(async (pageId: string, to: number, originalOrder: readonly string[]) => {
    if (!loaded || !editingDeviceId || pageScopeLoadingRef.current || pageScopeEpochRef.current !== pageScopeEpoch) return false;
    const next = movePanelPage(layout, pageId, to, originalOrder);
    if (next === layout) return false;
    const generation = homeSaveGeneration.current;
    const ok = await writeRecordPatch(editingDeviceId, { layout: next });
    if (!ok || generation !== homeSaveGeneration.current) return false;
    // Do not repack or overwrite later widget/settings edits for a pure move.
    // A rejected save leaves the original order in place throughout.
    setLayout(current => movePanelPage(current, pageId, to, originalOrder));
    return true;
  }, [editingDeviceId, layout, loaded, pageScopeEpoch, writeRecordPatch]);

  // Captures the preview iframe at the device's physical resolution, so the
  // saved image matches the glass pixel-for-pixel in the current orientation.
  const takeScreenshot = useCallback(async () => {
    const frame = embedFrameRef.current;
    if (!frame) {
      pushToast({ title: t('devices.panels.screenshotError') });
      return;
    }
    setScreenshotBusy(true);
    try {
      const native = resolvePanelNativeCanvas({
        surface: glassSurface,
        liveCanvas,
        liveDpr,
        previewSize: device?.previewSize,
        previewDpr: device?.previewDpr,
      });
      const blob = await frame.capture({ width: native.nativeWidth, height: native.nativeHeight });
      const now = new Date();
      const pad = (v: number) => String(v).padStart(2, '0');
      const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
      const name = `${sanitizeFileName(device?.name ?? t('devices.y70.title'))}-${stamp}.png`;
      await saveBlobToFile(blob, name, [
        { description: t('devices.panels.screenshotPngType'), accept: { 'image/png': ['.png'] } },
      ]);
    } catch (err) {
      console.error('[panel-screenshot] capture failed', err);
      pushToast({ title: t('devices.panels.screenshotError') });
    } finally {
      setScreenshotBusy(false);
    }
  }, [glassSurface, liveCanvas, liveDpr, device?.previewSize, device?.previewDpr, device?.name, pushToast, t]);

  // Personalization reset: the service clears the record's layout / theme /
  // widget state and deletes its uploaded media; the panel/device broadcast
  // refetches the layout and theme everywhere (the media library list
  // refetches on its next mount).
  const resetPersonalization = useCallback(async () => {
    if (!editingDeviceId) return;
    setResetPersonalizationConfirmOpen(false);
    setResettingPersonalization(true);
    try {
      await resetPanelDevice(editingDeviceId);
      broadcastLayoutChanged();
      pushToast({ title: t('devices.panels.resetPersonalization.done') });
    } catch {
      pushToast({ title: t('devices.panels.resetPersonalization.error') });
    } finally {
      setResettingPersonalization(false);
    }
  }, [editingDeviceId, pushToast, t]);

  // Hardware-settings reset: the service restores the Settings-tab defaults
  // and applies them to the hardware (brightness/orientation/screen, Xeneon
  // DDC picture values, monitor behavior). The broadcast lets the kiosk pick
  // up the change; THIS page re-reads via the nonce, and the busy flag stays
  // up until those re-reads land (the settings effects clear it) so no
  // control takes input on pre-reset values.
  const resetHardware = useCallback(async () => {
    if (!editingDeviceId) return;
    setResetHardwareConfirmOpen(false);
    setResettingHardware(true);
    try {
      await resetPanelDeviceHardware(editingDeviceId);
      broadcastLayoutChanged();
      setSettingsRefreshNonce(n => n + 1);
      pushToast({ title: t('devices.panels.resetHardware.done') });
    } catch {
      pushToast({ title: t('devices.panels.resetHardware.error') });
      setResettingHardware(false);
    }
  }, [editingDeviceId, pushToast, t]);

  // Both actions return once QUEUED, so the busy flag is cleared by the signal
  // that the work finished, not by this call: the panel/device topic firing
  // again for a reboot (the panel re-contacted the service), and the shared
  // flash status leaving its active phases for a factory reset. A null result
  // is a rejected request (no panel, or an install holds the transport).
  const rebootPanel = useCallback(async () => {
    setRebootPanelConfirmOpen(false);
    rebootRequestedAtRef.current = Date.now();
    setRebootingPanel(true);
    const ok = await rebootQSeriesPanel();
    pushToast({
      title: ok ? t('devices.q60.rebootPanel.started') : t('devices.q60.rebootPanel.error'),
    });
    if (!ok) { rebootRequestedAtRef.current = null; setRebootingPanel(false); }
  }, [pushToast, t]);

  // A panel whose USB gadget wedges never re-registers (recovery is a physical
  // replug), so the completion signal above can never arrive. Release the
  // control after a bound well past the ~2 min cold qshell bootstrap rather
  // than leaving the row dead until the page remounts.
  useEffect(() => {
    if (!rebootingPanel) return;
    const timer = window.setTimeout(() => {
      rebootRequestedAtRef.current = null;
      setRebootingPanel(false);
      pushToast({ title: t('devices.q60.rebootPanel.timeout') });
    }, REBOOT_COMPLETION_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [rebootingPanel, pushToast, t]);

  const { status: flashStatus } = useFlashStatus(factoryResettingPanel);
  useEffect(() => {
    if (!factoryResettingPanel || !flashStatus) return;
    if (flashStatus.phase === 'done' || flashStatus.phase === 'failed') {
      setFactoryResettingPanel(false);
      pushToast({
        title: flashStatus.success
          ? t('devices.q60.factoryResetPanel.done')
          : t('devices.q60.factoryResetPanel.error'),
      });
    }
  }, [factoryResettingPanel, flashStatus, pushToast, t]);

  const factoryResetPanel = useCallback(async () => {
    if (!editingDeviceId) return;
    setFactoryResetConfirmOpen(false);
    setFactoryResettingPanel(true);
    const ok = await factoryResetPanelDevice(editingDeviceId);
    // The service already wiped the record; re-read so this page stops showing
    // the pre-reset layout and hardware values.
    if (ok) { broadcastLayoutChanged(); setSettingsRefreshNonce(n => n + 1); }
    pushToast({
      title: ok ? t('devices.q60.factoryResetPanel.started') : t('devices.q60.factoryResetPanel.error'),
    });
    if (!ok) setFactoryResettingPanel(false);
  }, [editingDeviceId, pushToast, t]);

  const tabs: { key: Tab; label: string; icon: ReactNode }[] = [
    { key: 'widgets', label: t('devices.y70.tab.widgets'), icon: <LayoutDashboard size={14} /> },
    ...(isD215Panel ? [{ key: 'panels' as const, label: t('devices.jungle-leopard-d215.panels.title'), icon: <PanelsTopLeft size={14} /> }] : []),
    { key: 'theme', label: t('devices.y70.tab.theme'), icon: <Palette size={14} /> },
    { key: 'background', label: t('devices.y70.theme.background'), icon: <Wallpaper size={14} /> },
    ...(settingsAvailable
      ? [{ key: 'settings' as const, label: t('devices.y70.tab.settings'), icon: <Settings size={14} /> }]
      : []),
  ];

  // Page title appends the localized "(Simulated)" suffix when the
  // device is a simulator. usePanelDevices keeps device.name bare
  // (so the sidebar entry stays compact: "Q60" / "Y70"), and the
  // suffix is applied here uniformly for every simulated panel.
  const baseTitle = device?.name ?? t('devices.y70.title');
  const pageTitle = isSimulated ? `${baseTitle}${t('devices.panels.simulatedSuffix')}` : baseTitle;

  const showPageArrows = !singleWidget && pageSlots.length > 1;

  // Decide only after both the layout and the firmware status load, so the gate
  // resolves once instead of flashing block-then-content.
  // The firmware route emits the qseries-app item whenever the panel is
  // reachable over adb; currentVersion === '' means reachable with qshell not
  // installed (the install gate case). No item at all means the panel's USB
  // is not attached - that is a disconnected panel, not a missing app.
  const panelAppItem = firmwareItems.find(item => item.deviceType === 'qseries-app');
  const panelReachable = !!panelAppItem;
  const panelAppInstalled = !!panelAppItem && panelAppItem.currentVersion !== '';
  const fwGateReady = loaded && (!isQSeries || firmwareLoaded);
  // Both operations take the panel off adb, and the factory reset spends a
  // window with it back but qshell absent. Without this the page swaps the tab
  // for the disconnected state or an "install the panel app" CTA mid-operation,
  // hiding the progress and inviting a flash the flash gate would reject.
  const panelOperationInFlight = rebootingPanel || factoryResettingPanel;
  const showFwGate = isQSeries && !isSimulated && fwGateReady && panelReachable && !panelAppInstalled && !panelOperationInFlight;
  const showDisconnected = isQSeries && !isSimulated && fwGateReady && !panelReachable && !panelOperationInFlight;

  // Distinguishes why a Q-series panel isn't reachable: unplugged, USB
  // enumerated but adb wedged, or Windows holding a deferred USB reset that
  // only a host restart clears. Null (endpoint failed, or not yet fetched)
  // reads the same as usbPresent=false - the unplugged copy.
  const [qseriesLinkState, setQseriesLinkState] = useState<QSeriesLinkState | null>(null);
  const [repairingQseriesLink, setRepairingQseriesLink] = useState(false);
  const qseriesLinkMountedRef = useRef(true);
  useEffect(() => () => { qseriesLinkMountedRef.current = false; }, []);
  // The background poll and a repair poll loop both call getQSeriesLinkState;
  // only the response to the most recently issued call is applied, so a slow
  // background tick can never overwrite a fresher repair result out of order.
  const qseriesLinkRequestIdRef = useRef(0);
  // Bumped on every repair click. A loop compares its own token each tick and
  // stops touching state once superseded, so a panel-state flap that resets
  // repairingQseriesLink and lets the user re-click can't leave two loops
  // fighting over the same spinner.
  const qseriesLinkRepairTokenRef = useRef(0);

  useEffect(() => {
    if (!showDisconnected) {
      setQseriesLinkState(null);
      setRepairingQseriesLink(false);
      qseriesLinkRepairTokenRef.current += 1;
      return;
    }
    let cancelled = false;
    const refresh = async () => {
      const requestId = ++qseriesLinkRequestIdRef.current;
      const state = await getQSeriesLinkState();
      if (cancelled || requestId !== qseriesLinkRequestIdRef.current) return;
      setQseriesLinkState(state);
    };
    void refresh();
    const intervalId = window.setInterval(() => { void refresh(); }, QSERIES_LINK_POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [showDisconnected]);

  // Fire-and-forget repair: the response carries no outcome, so poll the link
  // state until adb comes back or the bound expires, driving the button's
  // spinner off either result.
  const repairQseriesLinkNow = useCallback(async () => {
    const myToken = ++qseriesLinkRepairTokenRef.current;
    setRepairingQseriesLink(true);
    await repairQSeriesLink();
    const deadline = Date.now() + QSERIES_LINK_REPAIR_POLL_TIMEOUT_MS;
    const poll = async () => {
      const requestId = ++qseriesLinkRequestIdRef.current;
      const state = await getQSeriesLinkState();
      if (!qseriesLinkMountedRef.current || myToken !== qseriesLinkRepairTokenRef.current) return;
      if (requestId === qseriesLinkRequestIdRef.current) setQseriesLinkState(state);
      if (state?.adbOnline || Date.now() >= deadline) {
        setRepairingQseriesLink(false);
        return;
      }
      window.setTimeout(() => { void poll(); }, QSERIES_LINK_REPAIR_POLL_INTERVAL_MS);
    };
    void poll();
  }, []);

  const showQseriesUnresponsive = showDisconnected
    && !!qseriesLinkState?.usbPresent && !qseriesLinkState.adbOnline && !qseriesLinkState.hostRebootPending;
  const showQseriesNeedsHostReboot = showDisconnected
    && !!qseriesLinkState?.usbPresent && !qseriesLinkState.adbOnline && qseriesLinkState.hostRebootPending;

  const showPreviewTroubleshoot = device?.runtimeSurface === 'q60';
  const qseriesTroubleshootLink = (label: string) => (
    <TroubleshootLink label={label} href={troubleshootingUrl('q-series-panels', language)} />
  );

  return (
    <section className={styles.page}>
      <ViewHeader
        title={pageTitle}
        tabs={showFwGate || showDisconnected ? undefined : tabs}
        activeTab={activeTab}
        onTabChange={(k) => { setConfiguringWidgetId(null); setSelectedPanelId(null); setTab(k as Tab); }}
        // Only where there is a panel to capture: the firmware-gate and
        // disconnected states render no embed frame, so the button could do
        // nothing but report an error.
        tabActions={showFwGate || showDisconnected ? undefined : (
          <>
            {editingDeviceId && <PanelPresetToolbar key={editingDeviceId} deviceId={editingDeviceId} />}
            <Button
              size="sm"
              tone="ghost"
              className={styles.headerAction}
              icon={<Camera size={14} />}
              title={t('devices.panels.screenshot')}
              aria-label={t('devices.panels.screenshot')}
              loading={screenshotBusy}
              onClick={() => { void takeScreenshot(); }}
            />
          </>
        )}
      />
      <div className={`${styles.pageBody} pageBody`}>
      {pageScopeFailed && <Notice tone="warning" role="alert" actions={
        <Button size="sm" onClick={reloadPanelScope}>{t('common.retry')}</Button>
      }>{t('devices.panels.scopeLoadFailed')}</Notice>}
      {!fwGateReady ? (
        <div style={{ color: 'var(--text-dim)', padding: 20 }}>{t('devices.loading')}</div>
      ) : showQseriesUnresponsive ? (
        <EmptyState
          icon={<Unplug size={48} />}
          title={t('devices.qseries.unresponsive.title')}
          hint={t('devices.qseries.unresponsive.hint')}
          action={
            <div className={styles.emptyActions}>
              <Button type="button" tone="accent" loading={repairingQseriesLink} onClick={() => { void repairQseriesLinkNow(); }}>
                {t('devices.qseries.unresponsive.cta')}
              </Button>
              {qseriesTroubleshootLink(t('devices.qseries.troubleshoot.connection'))}
            </div>
          }
        />
      ) : showQseriesNeedsHostReboot ? (
        <EmptyState
          icon={<Unplug size={48} />}
          title={t('devices.qseries.needsHostReboot.title')}
          hint={t('devices.qseries.needsHostReboot.hint')}
          action={qseriesTroubleshootLink(t('devices.qseries.troubleshoot.connection'))}
        />
      ) : showDisconnected ? (
        <EmptyState
          icon={<Unplug size={48} />}
          title={t('devices.qseries.disconnected.title')}
          hint={t('devices.qseries.disconnected.hint')}
          action={qseriesTroubleshootLink(t('devices.qseries.troubleshoot.connection'))}
        />
      ) : showFwGate ? (
        <EmptyState
          icon={<Download size={48} />}
          title={t('devices.qseries.fwGate.title')}
          hint={t('devices.qseries.fwGate.hint')}
          action={
            <div className={styles.emptyActions}>
              <Button type="button" tone="accent" onClick={onOpenFirmware}>
                {t('devices.qseries.fwGate.cta')}
              </Button>
              {qseriesTroubleshootLink(t('devices.qseries.troubleshoot.connection'))}
            </div>
          }
        />
      ) : (
        <div className={styles.splitLayout} data-panel-editor-layout data-layout={dockPreview ? 'stacked' : 'columns'} data-reordering={pageReorderBusy || undefined}>
          {/* Options pane on the left; live preview on the right. Landscape
              strip panels stack instead: options above, canvas docked below. */}
          <div className={styles.leftPane} inert={pageReorderBusy || pageScopeLoading}>
            {configuringWidget ? (
              <PanelGaugeGradientProvider value={gaugeGradientValue}>
              <PanelGlassSurfaceProvider value={glassSurface}>
              <InlineWidgetSettings
                key={configuringWidget.id}
                widget={configuringWidget}
                initialDeckKey={linkedTarget?.widgetId === configuringWidget.id ? linkedTarget.deckKey : undefined}
                surface={surface}
                deviceTouch={registryTouch}
                forcedGrid={forcedGrid}
                themeMode={desktopResolvedThemeMode}
                themeStyle={panelPreviewThemeStyle}
                docked={dockPreview}
                onBack={() => setConfiguringWidgetId(null)}
                onUpdate={handleUpdateWidgetConfig}
                onResize={handleResizeWidget}
                onRemove={handleRemoveWidget}
                immersiveOnLoadAvailable={
                  canMarkImmersiveOnLoad(layout, configuringWidget, surface, previewLandscape, deviceTouch)
                }
                immersiveOnLoad={isImmersiveOnLoadWidget(layout, configuringWidget.id)}
                onImmersiveOnLoadChange={handleImmersiveOnLoad}
                onSectionNavigate={onSectionNavigate}
              />
              </PanelGlassSurfaceProvider>
              </PanelGaugeGradientProvider>
            ) : (
              <>
                <div className={`${styles.tabContent}${activeTab === 'widgets' ? ` ${styles.tabContentCatalog}` : ''}`}>
                  {activeTab === 'widgets' && (
                    <>
                      <div className={styles.catalogHost}>
                        {widgetPlaylist && (
                          <Card compact className={styles.playlistPanel}>
                            {isD215Panel && <>
                              <SettingToggle label={t('devices.jungle-leopard-d215.widgets.enabled')}
                                description={d215WidgetConflicts[currentSingleWidget?.type ?? ''] ?? t('devices.jungle-leopard-d215.widgets.enabledHint')}
                                disabled={!d215Widget.enabled && Boolean(d215WidgetConflicts[currentSingleWidget?.type ?? ''])}
                                checked={d215Widget.enabled} onChange={changeD215WidgetVisibility} />
                              {d215Widget.enabled && <p>{t('devices.jungle-leopard-d215.widgets.hint')}</p>}
                            </>}
                            {widgetPlaylist && (
                              <SettingToggle
                                label={t('panel.playlist.playlist')}
                                checked={playlistMode}
                                onChange={on => {
                                  const next = setWidgetPlaylistEnabled(layout, on,
                                    catalogEntriesFor(surface, { remote: remotePanel, deviceTouch: registryTouch, displayBound: isMonitorPanel, genericDisplay })
                                      .map(([type]) => type).filter(type => !d215WidgetConflicts[type]));
                                  updateLayout(isD215Panel && on ? updateWidgetPlaylist(next, {
                                    types: widgetPlaylistOf(next).types.filter(type => !d215WidgetConflicts[type]),
                                  }) : next);
                                }}
                              />
                            )}
                            {widgetPlaylist && playlistMode && (
                              <WidgetPlaylistEditor
                                playlist={widgetPlaylist}
                                onChange={patch => updateLayout(updateWidgetPlaylist(layout, patch))}
                              />
                            )}
                          </Card>
                        )}
                        <PanelWidgetCatalog
                          surface={surface}
                          deviceTouch={registryTouch}
                          displayBound={isMonitorPanel}
                          genericDisplay={genericDisplay}
                          forcedGrid={forcedGrid}
                          glassAspect={editorCanvas ? editorCanvas.width / editorCanvas.height : undefined}
                          onAdd={handleAddWidget}
                          canAddSize={canAddSize}
                          onEditWidget={setConfiguringWidgetId}
                          placedTypes={placedTypes}
                          blockedTypeHints={d215WidgetConflicts}
                          variant="desktop-modal"
                          remote={remotePanel}
                          className={styles.catalog}
                          selectedWidgetType={currentSingleWidget?.type}
                          playlist={playlistMode && widgetPlaylist ? {
                            order: widgetPlaylist.order,
                            enabled: widgetPlaylist.types,
                            onChange: next => updateLayout(updateWidgetPlaylist(layout, {
                              ...next, types: next.types.filter(type => !d215WidgetConflicts[type]),
                            })),
                          } : undefined}
                          themeMode={desktopResolvedThemeMode}
                          themeStyle={panelPreviewThemeStyle}
                        />
                      </div>
                    </>
                  )}
                  {activeTab === 'panels' && isD215Panel && (
                    <PanelGaugeGradientProvider value={gaugeGradientValue}>
                      <D215PanelsEditor layout={layout} canvas={editorCanvas ?? { width: 1680, height: 756 }}
                        selectedId={selectedPanelId} onSelect={setSelectedPanelId} onChange={updateLayout}
                        themeStyle={panelPreviewThemeStyle} themeMode={desktopResolvedThemeMode} backgroundThemeMode={resolvedPanelThemeMode} deviceId={editingDeviceId ?? undefined} />
                    </PanelGaugeGradientProvider>
                  )}
                  {(activeTab === 'theme' || activeTab === 'background') && (() => {
                    // Aspect from live CSS viewport (DPR cancels); bake target =
                    // the device's physical resolution. Shared with the
                    // screenshot export above.
                    const native = resolvePanelNativeCanvas({
                      surface: glassSurface,
                      liveCanvas,
                      liveDpr,
                      previewSize: device?.previewSize,
                      previewDpr: device?.previewDpr,
                    });
                    const devAspect = native.cssWidth / native.cssHeight;
                    const nativeW = native.nativeWidth;
                    const nativeH = native.nativeHeight;
                    return (
                      <>
                        <div>
                          <PanelThemeSettings
                            theme={theme}
                            deviceId={editingDeviceId}
                            showEffectSearch
                            resolvedThemeMode={resolvedPanelThemeMode}
                            onThemeSyncCommit={panelTheme.commitThemeSync}
                            onThemeModeCommit={panelTheme.commitThemeMode}
                            onAccentSyncCommit={panelTheme.commitAccentSync}
                            onAccentPreview={panelTheme.previewAccent}
                            onAccentCommit={panelTheme.commitAccent}
                            onBackgroundPreview={panelTheme.previewBackground}
                            onBackgroundCommit={panelTheme.commitBackground}
                            onBackgroundModeCommit={panelTheme.commitBackgroundMode}
                            onBackdropCommit={panelTheme.commitBackdrop}
                            showBackdropSelector={supportsDesktopWallpaper(glassSurface, !!device?.displayId)}
                            onBackgroundEffectCommit={panelTheme.commitBackgroundEffect}
                            onBackgroundTemplateCommit={panelTheme.commitBackgroundTemplate}
                            onBackgroundEffectStatePreview={panelTheme.previewBackgroundEffectState}
                            onBackgroundEffectStateCommit={panelTheme.commitBackgroundEffectState}
                            onBackgroundOpacityPreview={panelTheme.previewBackgroundOpacity}
                            onBackgroundOpacityCommit={panelTheme.commitBackgroundOpacity}
                            onBackgroundMediaCommit={panelTheme.commitBackgroundMedia}
                            onBackgroundSlideshowCommit={panelTheme.commitBackgroundSlideshow}
                            onBackgroundAudioTriggerCommit={panelTheme.commitBackgroundAudioTrigger}
                            onBackgroundTransitionsCommit={panelTheme.commitBackgroundTransitions}
                            onBackgroundAudioTriggerBeatTransitionCommit={panelTheme.commitBackgroundAudioTriggerBeatTransition}
                            onBackgroundMediaOrderCommit={panelTheme.commitBackgroundMediaOrder}
                            onBackgroundFrostPreview={panelTheme.previewBackgroundFrost}
                            onBackgroundFrostCommit={panelTheme.commitBackgroundFrost}
                            onImmersiveBackdropCommit={panelTheme.commitImmersiveBackdrop}
                            onWidgetOpacityPreview={panelTheme.previewWidgetOpacity}
                            onWidgetOpacityCommit={panelTheme.commitWidgetOpacity}
                            onWidgetLabelsCommit={panelTheme.commitWidgetLabels}
                            onWidgetPaddingPreview={panelTheme.previewWidgetPadding}
                            onWidgetPaddingCommit={panelTheme.commitWidgetPadding}
                            onTextColorModeCommit={panelTheme.commitTextColorMode}
                            onTextColorPreview={panelTheme.previewTextColor}
                            onTextColorCommit={panelTheme.commitTextColor}
                            onFontCommit={panelTheme.commitFont}
                            showMediaTab={surface !== 'desktop'}
                            showSystemFonts={isSimulated ? isLocalPanelClient() : panelSystemFontsAvailable(glassSurface)}
                            backgroundHeldBy={backgroundHeldBy}
                            audioReactive={panelAudioReactiveAllowed(device?.runtimeSurface, isLocalPanelClient())}
                            deviceAspect={devAspect}
                            roundDisplay={surfaceDisplayShape(surface) === 'round'}
                            deviceW={nativeW}
                            deviceH={nativeH}
                            hideWidgetLabelsToggle={singleWidget}
                            hideWidgetChromeControls={singleWidget}
                            widgetScaleRow={
                              widgetSizeOptions && widgetSizeMode && widgetSizeStops.length > 1 ? (
                                <SettingSlider
                                  editable
                                  trackFill
                                  label={t('devices.panels.widgetSize.label')}
                                  description={t('devices.panels.widgetSize.description')}
                                  descriptionBelow
                                  value={trackIndexOfPercent(widgetSizeTrack, widgetSizePercentOf(widgetSizeDraft ?? widgetSizeMode))}
                                  min={0}
                                  max={widgetSizeTrack.length - 1}
                                  step={1}
                                  formatValue={i => `${percentAtTrackIndex(widgetSizeTrack, i)}%`}
                                  valueText={`${percentAtTrackIndex(widgetSizeTrack, trackIndexOfPercent(widgetSizeTrack, widgetSizePercentOf(widgetSizeDraft ?? widgetSizeMode)))}%`}
                                  entryMap={{
                                    toEntry: i => percentAtTrackIndex(widgetSizeTrack, i),
                                    fromEntry: typed => trackIndexOfPercent(widgetSizeTrack, typed),
                                  }}
                                  disabled={!editingDeviceId}
                                  onChange={i => setWidgetSizeDraft(widgetSizeTrack[Math.round(i)]?.mode ?? null)}
                                  onCommit={i => {
                                    setWidgetSizeDraft(null);
                                    const stop = widgetSizeTrack[Math.round(i)];
                                    if (stop) requestWidgetSize(stop.mode);
                                  }}
                                />
                              ) : null
                            }
                            showImmersiveBackdrop={surfaceSupportsTouch(surface, deviceTouch)}
                            sections={activeTab}
                          />
                        </div>
                      </>
                    );
                  })()}
                  {activeTab === 'settings' && (isMonitorPanel || ddcSupported) && !supportsDisplayControls && !supportsAutoLaunch && (
                    <MonitorSettingsPanel
                      brightness={ddcSupported ? (ddcBrightness ?? 50) : null}
                      onBrightness={(value) => {
                        setDdcBrightness(value);
                        if (ddcDisplayId) void setDisplayBrightness(ddcDisplayId, value).catch(() => {});
                      }}
                      orientation={monitorRotation ? orientation : null}
                      onOrientation={(next) => {
                        setOrientation(next);
                        if (device?.displayId) void rotateDisplay(device.displayId, next).catch(() => {});
                      }}
                      orientationOptions={Y70_ORIENTATIONS}
                      screenOff={null}
                      onScreenOffToggle={() => {}}
                      sleepWithHost={null}
                      onSleepWithHostToggle={() => {}}
                      sleepWhenLocked={null}
                      onSleepWhenLockedToggle={() => {}}
                      autoOrient={monitorAutoOrient ? recordAutoOrient : null}
                      onAutoOrientToggle={() => {
                        const next = !recordAutoOrient;
                        setRecordAutoOrient(next);
                        if (device?.panelRecordId) void patchPanelDevice(device.panelRecordId, { autoOrient: next }).catch(() => {});
                      }}
                      alwaysOnTop={isMonitorPanel && alwaysOnTopAvailable ? (genericDisplay ? recordAlwaysOnTop && theme.backdrop === 'desktop' : recordAlwaysOnTop) : null}
                      alwaysOnTopDisabled={genericDisplay && theme.backdrop !== 'desktop'}
                      onAlwaysOnTopToggle={() => {
                        if (genericDisplay && theme.backdrop !== 'desktop') return;
                        const next = !recordAlwaysOnTop;
                        setRecordAlwaysOnTop(next);
                        if (device?.panelRecordId) void patchPanelDevice(device.panelRecordId, { alwaysOnTop: next }).catch(() => {});
                      }}
                      restrictedMode={restrictedToggleShown ? recordRestricted : null}
                      onRestrictedModeToggle={toggleRestricted}
                      widgetsLocked={genericDisplay ? recordWidgetsLocked : null}
                      onWidgetsLockedToggle={() => {
                        const next = !recordWidgetsLocked;
                        setRecordWidgetsLocked(next);
                        if (device?.panelRecordId) void patchPanelDevice(device.panelRecordId, { widgetsLocked: next }).catch(() => {});
                      }}
                      reserveMonitor={monitorGuards ? recordReserve : null}
                      onReserveMonitorToggle={() => {
                        const next = !recordReserve;
                        setRecordReserve(next);
                        if (device?.panelRecordId) void patchPanelDevice(device.panelRecordId, { reserveMonitor: next }).catch(() => {});
                      }}
                      keepCursorOff={monitorGuards ? recordKeepCursorOff : null}
                      onKeepCursorOffToggle={() => {
                        const next = !recordKeepCursorOff;
                        setRecordKeepCursorOff(next);
                        if (device?.panelRecordId) void patchPanelDevice(device.panelRecordId, { keepCursorOff: next }).catch(() => {});
                      }}
                      xeneonSettings={isXeneonEdgePanel ? xeneonSettings : null}
                      onXeneonChange={previewXeneonControl}
                      onXeneonCommit={commitXeneonControl}
                      hardwareResetBusy={resettingHardware}
                      touchPermissionNeeded={device?.warning === 'touch-permission'}
                      onOpenTouchPermission={() => { void openTouchPermissionSettings().catch(() => {}); }}
                    />
                  )}
                  {activeTab === 'settings' && (supportsDisplayControls || supportsAutoLaunch) && (
                    <SettingsPanel
                      brightness={brightness}
                      onBrightness={pushBrightness}
                      orientation={orientation}
                      onOrientation={(next) => {
                        setOrientation(next);
                        if (!supportsDisplayControls) return;
                        postService('/y70/rotation', { orientation: next }).catch(() => {});
                      }}
                      orientationOptions={Y70_ORIENTATIONS}
                      forceOrientation={forceOrientation}
                      onForceOrientationToggle={() => {
                        const next = !forceOrientation;
                        setForceOrientation(next);
                        if (!supportsDisplayControls) return;
                        postService('/y70/rotation', { forceOrientation: next }).catch(() => {});
                      }}
                      compatibilityRendering={compatibilityRendering?.supported ? compatibilityRendering.enabled : undefined}
                      onCompatibilityRenderingToggle={() => {
                        if (!compatibilityRendering) return;
                        const next = !compatibilityRendering.enabled;
                        setCompatibilityRendering({ ...compatibilityRendering, enabled: next });
                        postService('/y70/compatibility-rendering', { enabled: next }).catch(() => {});
                      }}
                      keepCursorOff={keepCursorOff?.supported ? keepCursorOff.enabled : undefined}
                      onKeepCursorOffToggle={() => {
                        if (!keepCursorOff) return;
                        const next = !keepCursorOff.enabled;
                        setKeepCursorOff({ ...keepCursorOff, enabled: next });
                        postService('/y70/keep-cursor-off', { enabled: next }).catch(() => {});
                      }}
                      screenOn={screenOn}
                      onScreenToggle={() => {
                        const next = !screenOn;
                        setScreenOn(next);
                        if (!supportsDisplayControls) return;
                        postService('/y70/toggle', { toggle: !next }).catch(() => {});
                      }}
                      autoLaunch={autoLaunch}
                      onAutoLaunchToggle={() => {
                        const next = !autoLaunch;
                        setAutoLaunch(next);
                        if (!supportsAutoLaunch) return;
                        savePreferences({ panel: { autoLaunch: next } }).catch(() => {});
                      }}
                      reserveMonitor={reserveMonitor}
                      onReserveMonitorToggle={() => {
                        const next = !reserveMonitor;
                        setReserveMonitor(next);
                        if (!supportsAutoLaunch) return;
                        savePreferences({ panel: { reserveMonitor: next } }).catch(() => {});
                      }}
                      alwaysOnTop={alwaysOnTopAvailable ? panelAlwaysOnTop : undefined}
                      onAlwaysOnTopToggle={() => {
                        if (panelAlwaysOnTop === undefined) return;
                        const next = !panelAlwaysOnTop;
                        setPanelAlwaysOnTop(next);
                        if (!supportsAutoLaunch) return;
                        savePreferences({ panel: { alwaysOnTop: next } }).catch(() => {});
                      }}
                      restrictedMode={restrictedToggleShown ? recordRestricted : undefined}
                      onRestrictedModeToggle={toggleRestricted}
                      showDisplayControls={supportsDisplayControls}
                      showAutoLaunch={supportsAutoLaunch}
                      usbDisconnected={usbDisconnected}
                      displayDisconnected={displayDisconnected}
                      // The handler reports the plain id until the serial
                      // controller identifies the variant; showing that
                      // fallback would read as an identified base model.
                      variant={device?.firmwareType !== device?.sourceId ? device?.firmwareType : undefined}
                    />
                  )}
                  {activeTab === 'settings' && glassSurface === 'q60' && !isSimulated && (
                    <div className={styles.settingsContent}>
                      <MonitorSettingsPanel
                        brightness={qSeriesBrightness}
                        onBrightness={(value) => {
                          setQSeriesBrightness(value);
                          void setQSeriesDisplay({ brightness: value }).catch(() => {});
                        }}
                        orientation={orientation}
                        onOrientation={(next) => {
                          setOrientation(next);
                          void setQSeriesRotation(next as QSeriesOrientation).catch(() => {});
                        }}
                        orientationOptions={QSERIES_ORIENTATIONS}
                        screenOff={qSeriesScreenOff}
                        onScreenOffToggle={() => {
                          const next = !qSeriesScreenOff;
                          setQSeriesScreenOff(next);
                          void setQSeriesDisplay({ screenOff: next }).catch(() => {});
                        }}
                        sleepWithHost={qSeriesSleepWithHost}
                        onSleepWithHostToggle={() => {
                          const next = !qSeriesSleepWithHost;
                          setQSeriesSleepWithHost(next);
                          void setQSeriesDisplay({ sleepWithHost: next }).catch(() => {});
                        }}
                        sleepWhenLocked={qSeriesSleepWhenLocked}
                        onSleepWhenLockedToggle={() => {
                          const next = !qSeriesSleepWhenLocked;
                          setQSeriesSleepWhenLocked(next);
                          void setQSeriesDisplay({ sleepWhenLocked: next }).catch(() => {});
                        }}
                        alwaysOnTop={null}
                        onAlwaysOnTopToggle={() => {}}
                        widgetsLocked={null}
                        onWidgetsLockedToggle={() => {}}
                        reserveMonitor={null}
                        onReserveMonitorToggle={() => {}}
                        keepCursorOff={null}
                        onKeepCursorOffToggle={() => {}}
                        // Q-series has no orientation sensor and no vendor
                        // settings channel: null hides both blocks, leaving the
                        // manual picker unconditional.
                        autoOrient={null}
                        onAutoOrientToggle={() => {}}
                        xeneonSettings={null}
                        onXeneonChange={() => {}}
                        onXeneonCommit={() => {}}
                        hardwareResetBusy={resettingHardware}
                      />
                      <QSeriesCoolerSettings />
                      <SettingsSection boxClassName={styles.deviceSettingsBox}>
                        <TroubleshootingRow page="q-series-panels" />
                      </SettingsSection>
                    </div>
                  )}
                  {activeTab === 'settings' && isD215Panel && device?.panelRecordId && (
                    <D215BrightnessSettings key={device.panelRecordId} recordId={device.panelRecordId} />
                  )}
                  {activeTab === 'settings' && isDimmableLcdPanel && (
                    <MonitorSettingsPanel
                      brightness={recordLcdBrightness}
                      onBrightnessPreview={setRecordLcdBrightness}
                      onBrightness={(value) => {
                        setRecordLcdBrightness(value);
                        if (device?.panelRecordId) void patchPanelDevice(device.panelRecordId, { lcdBrightness: value }).catch(() => {});
                      }}
                      // Backlight is the only hardware control this panel family
                      // exposes; mounting lives in its own section below.
                      orientation={null}
                      onOrientation={() => {}}
                      orientationOptions={[]}
                      screenOff={null}
                      onScreenOffToggle={() => {}}
                      sleepWithHost={null}
                      onSleepWithHostToggle={() => {}}
                      sleepWhenLocked={recordSleepWhenLocked}
                      onSleepWhenLockedToggle={() => {
                        const next = !recordSleepWhenLocked;
                        setRecordSleepWhenLocked(next);
                        const id = device?.panelRecordId;
                        if (!id) return;
                        void patchPanelDevice(id, { sleepWhenLocked: next })
                          .then(r => { if (!r) setRecordSleepWhenLocked(!next); })
                          .catch(() => setRecordSleepWhenLocked(!next));
                      }}
                      autoOrient={null}
                      onAutoOrientToggle={() => {}}
                      alwaysOnTop={null}
                      onAlwaysOnTopToggle={() => {}}
                      widgetsLocked={null}
                      onWidgetsLockedToggle={() => {}}
                      reserveMonitor={null}
                      onReserveMonitorToggle={() => {}}
                      keepCursorOff={null}
                      onKeepCursorOffToggle={() => {}}
                      xeneonSettings={null}
                      onXeneonChange={() => {}}
                      onXeneonCommit={() => {}}
                      hardwareResetBusy={resettingHardware}
                    />
                  )}
                  {activeTab === 'settings' && (isRenderScalablePanel || hasFrameRateSetting) && (
                    <div className={styles.settingsContent}>
                      <SettingsSection title={t('devices.lcd.rendering')} boxClassName={styles.deviceSettingsBox}>
                        {isRenderScalablePanel && (
                          <SettingSelect
                            label={t('devices.lcd.renderMode')}
                            description={t('devices.lcd.renderModeHint')}
                            value={RENDER_MODES[recordHighResolution ? 1 : 0]}
                            options={RENDER_MODES.map(mode => ({ value: mode, label: t(`devices.lcd.renderMode.${mode}`) }))}
                            onChange={(value) => {
                              const next = value === RENDER_MODES[1];
                              setRecordHighResolution(next);
                              if (device?.panelRecordId) void patchPanelDevice(device.panelRecordId, { highResolution: next }).catch(() => {});
                            }}
                          />
                        )}
                        {hasFrameRateSetting && <FrameRateSetting
                          key={device?.panelRecordId}
                          recordId={device?.panelRecordId ?? null}
                          cap={recordFpsCap}
                          onSaved={isD215Panel ? (id, cap) => {
                            if (frameCapRecordIdRef.current !== id) return;
                            refetchDeviceRecord();
                            setRecordFpsCap(cap);
                          } : undefined}
                        />}
                      </SettingsSection>
                    </div>
                  )}
                  {/* The iCUE LINK LCD rotates in firmware across all four quarter turns
                      (its own section below), so the software flip would double-apply. */}
                  {activeTab === 'settings' && isD215Panel && (
                    <div className={styles.settingsContent}>
                      <D215RotationSettings
                        key={device?.panelRecordId}
                        recordId={device?.panelRecordId}
                        portrait={recordPortrait}
                        flip180={recordFlip180}
                        onSaved={mount => {
                          // Supersede pre-save reads and catch a geometry broadcast
                          // that arrived while the setting was being persisted.
                          refetchDeviceRecord();
                          setRecordPortrait(mount.portrait);
                          setRecordFlip180(mount.flip180);
                        }}
                        onSaveFailed={reportWriteFailed}
                      />
                      {device?.panelRecordId && <D215RestartSettings recordId={device.panelRecordId} />}
                    </div>
                  )}
                  {activeTab === 'settings' && !isD215Panel && (supportsMountOrientation || recordSupportsPortrait)
                    && !isSimulated && !isCorsairLinkLcdPanel && (
                    <div className={styles.settingsContent}>
                      <SettingsSection title={t('devices.lcd.mounting')} boxClassName={styles.deviceSettingsBox}>
                        {recordSupportsPortrait && (
                          <SettingToggle
                            label={t('devices.lcd.portrait')}
                            description={t('devices.lcd.portraitHint')}
                            checked={recordPortrait}
                            onChange={changePanelPortrait}
                          />
                        )}
                        {!isD215Panel && (
                          <>
                            <SettingToggle
                              label={t('devices.lcd.flip180')}
                              checked={recordFlip180}
                              onChange={() => {
                                const next = !recordFlip180;
                                setRecordFlip180(next);
                                if (device?.panelRecordId) void patchPanelDevice(device.panelRecordId, { flip180: next }).catch(() => {});
                              }}
                            />
                            <SettingToggle
                              label={t('devices.lcd.mirror')}
                              checked={recordMirror}
                              onChange={() => {
                                const next = !recordMirror;
                                setRecordMirror(next);
                                if (device?.panelRecordId) void patchPanelDevice(device.panelRecordId, { mirror: next }).catch(() => {});
                              }}
                            />
                          </>
                        )}
                      </SettingsSection>
                    </div>
                  )}
                  {activeTab === 'settings' && isSecondaryMonitorCapablePanel && (
                    <div className={styles.settingsContent}>
                      <SettingsSection title={t('devices.lcd.secondaryMonitorSection')} boxClassName={styles.deviceSettingsBox}>
                        <SettingToggle
                          label={t('devices.lcd.secondaryMonitor')}
                          description={t('devices.lcd.secondaryMonitorHint')}
                          checked={recordSecondaryMonitor}
                          onChange={() => {
                            const next = !recordSecondaryMonitor;
                            setRecordSecondaryMonitor(next);
                            if (!next) setRecordSecondaryMonitorState(null);
                            if (device?.panelRecordId) void patchPanelDevice(device.panelRecordId, { secondaryMonitor: next }).catch(() => {});
                          }}
                        />
                        {recordSecondaryMonitor && recordSecondaryMonitorState === 'driver-missing' && (
                          <Notice tone="warning" role="status">{t('devices.lcd.secondaryMonitorDriverMissing')}</Notice>
                        )}
                        {recordSecondaryMonitor && recordSecondaryMonitorState === 'in-use' && (
                          <Notice tone="warning" role="status">
                            {recordSecondaryMonitorHolder
                              ? t('devices.lcd.secondaryMonitorInUse', { name: recordSecondaryMonitorHolder })
                              : t('devices.lcd.secondaryMonitorInUseUnnamed')}
                          </Notice>
                        )}
                        {recordSecondaryMonitor && recordSecondaryMonitorState === 'failed' && (
                          <Notice tone="critical" role="status">{t('devices.lcd.secondaryMonitorFailed')}</Notice>
                        )}
                        {recordSecondaryMonitor && recordSecondaryMonitorState === 'starting' && (
                          <SettingRow label={t('devices.lcd.secondaryMonitorStarting')} />
                        )}
                      </SettingsSection>
                    </div>
                  )}
                  {activeTab === 'settings' && isCorsairLinkLcdPanel && (
                    <div className={styles.settingsContent}>
                      <CorsairLcdSettings />
                    </div>
                  )}
                  {activeTab === 'settings' && isHydroShift2Panel && (
                    <div className={styles.settingsContent}>
                      <HydroShift2RingSettings onSectionNavigate={onSectionNavigate} />
                    </div>
                  )}
                  {activeTab === 'settings' && isHydroShift2CurvePanel && (
                    <div className={styles.settingsContent}>
                      <HydroShift2CurveHeadSettings />
                      <HydroShift2CurveSettings screen={curveScreen} />
                    </div>
                  )}
                  {activeTab === 'settings' && isGlacialLcdPanel && (
                    <div className={styles.settingsContent}>
                      <AsusGlacialLcdControls />
                    </div>
                  )}
                  {activeTab === 'settings' && isKrakenPanel && !isSimulated && (
                    <div className={styles.settingsContent}>
                      <KrakenCoolerSettings onSectionNavigate={onSectionNavigate} screenStreamed />
                    </div>
                  )}
                  {/* Panel devices with a settings tab (Y70 / Q-series /
                      promoted monitors) get the per-device resets below the
                      surface-specific settings: personalization (the Widgets +
                      Theme tabs) and hardware settings (this tab). Gated on the
                      device, not its panel record: the record is created by the
                      panel page's first load, Reboot panel takes no record id,
                      and the record-bound resets disable until one binds. */}
                  {activeTab === 'settings' && !isSimulated && (
                    <div className={styles.settingsContent}>
                      {/* eslint-disable-next-line i18next/no-literal-string -- CSS variable token */}
                      <SettingsSection title={t('settings.dangerZone')} titleStyle={{ color: 'var(--bad)' }}>
                        <SettingRow
                          label={t('devices.panels.resetPersonalization.label')}
                          description={t('devices.panels.resetPersonalization.description')}
                        >
                          <Button
                            type="button"
                            tone="danger"
                            size="sm"
                            onClick={() => setResetPersonalizationConfirmOpen(true)}
                            disabled={resettingPersonalization || !editingDeviceId}
                          >
                            {t('devices.panels.resetPersonalization.button')}
                          </Button>
                        </SettingRow>
                        {!isD215Panel && (
                          <SettingRow
                            label={t('devices.panels.resetHardware.label')}
                            description={t(isQSeries
                              ? 'devices.panels.resetHardware.descriptionQSeries'
                              : 'devices.panels.resetHardware.description')}
                          >
                            <Button
                              type="button"
                              tone="danger"
                              size="sm"
                              onClick={() => setResetHardwareConfirmOpen(true)}
                              disabled={resettingHardware || !editingDeviceId}
                            >
                              {t('devices.panels.resetHardware.button')}
                            </Button>
                          </SettingRow>
                        )}
                        {isQSeries && (
                          <>
                            <SettingRow
                              label={t('devices.q60.rebootPanel.label')}
                              description={t('devices.q60.rebootPanel.description')}
                            >
                              <Button
                                type="button"
                                tone="danger"
                                size="sm"
                                onClick={() => setRebootPanelConfirmOpen(true)}
                                disabled={rebootingPanel || factoryResettingPanel}
                              >
                                {rebootingPanel
                                  ? t('devices.q60.rebootPanel.busy')
                                  : t('devices.q60.rebootPanel.button')}
                              </Button>
                            </SettingRow>
                            <SettingRow
                              label={t('devices.q60.factoryResetPanel.label')}
                              description={t('devices.q60.factoryResetPanel.description')}
                            >
                              <Button
                                type="button"
                                tone="danger"
                                size="sm"
                                onClick={() => setFactoryResetConfirmOpen(true)}
                                disabled={factoryResettingPanel || rebootingPanel || !editingDeviceId}
                              >
                                {factoryResettingPanel
                                  ? t('devices.q60.factoryResetPanel.busy')
                                  : t('devices.q60.factoryResetPanel.button')}
                              </Button>
                            </SettingRow>
                          </>
                        )}
                      </SettingsSection>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          <div
            className={styles.previewPane}
            data-surface={glassSurface}
            data-family={recordFamily}
            data-troubleshoot={showPreviewTroubleshoot || undefined}
            ref={previewPaneRef}
          >
            {isMonoFamily(recordFamily) && <MonoPreviewFilter />}
            <div className={styles.previewStage}>
              <>
              {glassSurface === 'y70' && (
                <Button
                  tone="ghost"
                  className={styles.homeButton}
                  aria-label={t('devices.panels.setHome')}
                  aria-pressed={!showingBlankPage && pageSlots[currentSlot] === resolveHomePage(layout)?.id}
                  title={t('devices.panels.setHome.hint')}
                  disabled={!loaded || !editingDeviceId || showingBlankPage || pageReorderBusy || pageScopeLoading}
                  loading={homeSaving}
                  onClick={saveCurrentPageAsHome}
                  icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m2 11 9.2-8.6a1.2 1.2 0 0 1 1.6 0L22 11M4 9.2V21a1 1 0 0 0 1 1h4V16a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v6h4a1 1 0 0 0 1-1V9.2" />
                  </svg>}
                />
              )}
              {showPageArrows && (
                <PanelArrowButton
                  side="prev"
                  className={styles.pageArrow}
                  disabled={currentSlot <= 0 || pageReorderBusy || pageScopeLoading}
                  onClick={() => goToPage(-1)}
                  ariaLabel={t('devices.panels.prevPage')}
                />
              )}
              {showPageArrows && (
                <PanelArrowButton
                  side="next"
                  className={styles.pageArrow}
                  disabled={currentSlot >= pageSlots.length - 1 || pageReorderBusy || pageScopeLoading}
                  onClick={() => goToPage(1)}
                  ariaLabel={t('devices.panels.nextPage')}
                />
              )}
              {showPlaylistArrows && (
                <PanelArrowButton
                  side="prev"
                  className={styles.pageArrow}
                  onClick={() => stepPlaylist(-1)}
                  ariaLabel={t('panel.playlist.prev')}
                />
              )}
              {showPlaylistArrows && (
                <PanelArrowButton
                  side="next"
                  className={styles.pageArrow}
                  onClick={() => stepPlaylist(1)}
                  ariaLabel={t('panel.playlist.next')}
                />
              )}
              <Y70PageReorder enabled={glassSurface === 'y70' && loaded && !!editingDeviceId && !homeSaving && !pageScopeLoading}
                ownerKey={`${editingDeviceId ?? device.id}:${pageScopeEpoch}`} layout={layout} pageId={pageSlots[currentSlot] ?? ''}
                onCommit={commitPageOrder} onBusyChange={setPageReorderBusy}>
              <PanelEmbedFrame
                // The simulator takes its surface once, at init: a Widget size change remounts it.
                key={isD215Panel ? `${editingDeviceId ?? device.id}:${surface}` : surface}
                surface={surface}
                captureRef={embedFrameRef}
                deviceFamily={recordFamily ?? undefined}
                panelsEditing={isD215Panel && activeTab === 'panels'}
                widgetEditing={isD215Panel && activeTab === 'widgets'}
                layout={layout}
                theme={theme}
                themeMode={resolvedPanelThemeMode}
                selectedWidgetId={selectedPanelId ?? configuringWidget?.id ?? null}
                flashSignal={flashSignal}
                onLayoutChange={updateLayout}
                onWidgetClicked={handleConfigureWidget}
                onBackgroundClicked={() => { setConfiguringWidgetId(null); setSelectedPanelId(null); }}
                onBackgroundMenu={setBackgroundMenu}
                onBackgroundCovered={setBackgroundCovered}
                canvasSize={liveCanvas ?? device?.previewSize}
                canvasDpi={device?.previewDpi}
                // Hosted-monitor previewSize is CSS px (record cssWidth/
                // cssHeight), so it must skip the native->CSS /DPR even before
                // the record fetch fills liveCanvas.
                canvasIsCssPixels={!!liveCanvas || isMonitorPanel}
                gridDpi={previewGridDpi}
                brightness={supportsDisplayControls ? brightness : 100}
                screenOn={supportsDisplayControls ? screenOn : true}
                showPanel={supportsAutoLaunch ? autoLaunch : true}
                deviceId={editingDeviceId ?? undefined}
                deviceTouch={deviceTouch}
                shortSideSlots={shortSideSlots}
                chromeGrid={previewChrome}
                displayBound={!!device?.displayId}
                genericDisplay={genericDisplay}
                monoFilterId={isMonoFamily(recordFamily) ? MONO_FILTER_ID : undefined}
                onPlaylistShown={handlePlaylistShown}
              />
              </Y70PageReorder>
              {isHydroShift2CurvePanel && curveScreen.playingClip && (
                <video
                  key={curveScreen.playingClip}
                  className={styles.curveVideoPreview}
                  src={hydroShift2CurveMediaPreviewUrl(curveScreen.playingClip)}
                  autoPlay
                  loop
                  muted
                  playsInline
                  aria-hidden="true"
                />
              )}
              </>
            </div>
            {previewNoticeVisible && (
              <div className={styles.previewNotice} data-below={noticeBelow ? 'true' : 'false'} ref={previewNoticeRef}>
                <Notice tone="info" role="status" onDismiss={mediaNotice.dismiss} dismissLabel={t('app.window.close')}>
                  {t('devices.panels.backgroundCovered')}
                </Notice>
              </div>
            )}
            {showPreviewTroubleshoot && qseriesTroubleshootLink(t('devices.qseries.troubleshoot.mismatch'))}
          </div>
        </div>
      )}
      </div>
      {backgroundMenu && (
        <WidgetContextMenu
          x={backgroundMenu.x}
          y={backgroundMenu.y}
          title={t('panel.background.options')}
          // The menu lives in the dashboard, not the panel: the panel surface would apply its chrome scale.
          // eslint-disable-next-line i18next/no-literal-string -- surface id
          surface="desktop"
          themeMode={desktopResolvedThemeMode}
          themeStyle={panelPreviewThemeStyle}
          onOpen={openBackgroundOptions}
          items={[
            // eslint-disable-next-line i18next/no-literal-string -- menu item id
            { key: 'import', label: t('panel.background.importMedia'), icon: Upload, onSelect: () => quickImportRef.current?.openFiles() },
            // eslint-disable-next-line i18next/no-literal-string -- menu item id
            { key: 'gifs', label: t('lighting.controls.klipyBrowse'), icon: Sparkles, onSelect: () => quickImportRef.current?.openGifs() },
          ]}
          onClose={() => setBackgroundMenu(null)}
        />
      )}
      {editingDeviceId && (() => {
        const native = resolvePanelNativeCanvas({
          surface: glassSurface,
          liveCanvas,
          liveDpr,
          previewSize: device?.previewSize,
          previewDpr: device?.previewDpr,
        });
        return (
          <BackgroundQuickImport
            ref={quickImportRef}
            deviceId={editingDeviceId}
            deviceAspect={native.cssWidth / native.cssHeight}
            round={surfaceDisplayShape(surface) === 'round'}
            deviceW={native.nativeWidth}
            deviceH={native.nativeHeight}
            onSelect={panelTheme.commitBackgroundMedia}
            slideshow={{
              enabled: theme.backgroundSlideshow,
              interval: theme.backgroundSlideshowInterval,
              shuffle: theme.backgroundSlideshowShuffle,
              finishVideos: theme.backgroundSlideshowFinishVideos,
            }}
            onSlideshowChange={panelTheme.commitBackgroundSlideshow}
          />
        );
      })()}
      <ConfirmModal
        open={pendingWidgetSize !== null}
        title={t('devices.panels.widgetSize.confirmTitle')}
        message={t('devices.panels.widgetSize.confirmMessage')}
        bullets={pendingWidgetSizeRemovals.map(w => {
          const def = lookupApp(w.type);
          return def ? (t(def.meta.i18nKey) || w.type) : w.type;
        })}
        // eslint-disable-next-line i18next/no-literal-string -- bullet tone enum value
        bulletTone="warning"
        confirmLabel={t('devices.panels.widgetSize.confirm')}
        destructive
        onConfirm={() => { if (pendingWidgetSize) applyWidgetSize(pendingWidgetSize); }}
        onCancel={() => setPendingWidgetSize(null)}
      />
      <ConfirmModal
        open={resetPersonalizationConfirmOpen}
        title={t('devices.panels.resetPersonalization.confirmTitle')}
        message={t('devices.panels.resetPersonalization.confirmMessage')}
        bullets={t('devices.panels.resetPersonalization.wipeList').split('\n')}
        note={t('settings.factoryReset.confirmNote')}
        // eslint-disable-next-line i18next/no-literal-string -- note tone enum value
        noteTone="warning"
        confirmLabel={t('devices.panels.resetPersonalization.confirmButton')}
        destructive
        onConfirm={() => void resetPersonalization()}
        onCancel={() => setResetPersonalizationConfirmOpen(false)}
      />
      <ConfirmModal
        open={resetHardwareConfirmOpen}
        title={t('devices.panels.resetHardware.confirmTitle')}
        message={t('devices.panels.resetHardware.confirmMessage')}
        bullets={t(isQSeries
          ? 'devices.panels.resetHardware.wipeListQSeries'
          : 'devices.panels.resetHardware.wipeList').split('\n')}
        note={t('devices.panels.resetHardware.confirmNote')}
        confirmLabel={t('devices.panels.resetHardware.confirmButton')}
        destructive
        onConfirm={() => void resetHardware()}
        onCancel={() => setResetHardwareConfirmOpen(false)}
      />
      <ConfirmModal
        open={rebootPanelConfirmOpen}
        title={t('devices.q60.rebootPanel.confirmTitle')}
        message={t('devices.q60.rebootPanel.confirmMessage')}
        note={t('devices.q60.rebootPanel.confirmNote')}
        confirmLabel={t('devices.q60.rebootPanel.confirmButton')}
        onConfirm={() => void rebootPanel()}
        onCancel={() => setRebootPanelConfirmOpen(false)}
      />
      <ConfirmModal
        open={factoryResetConfirmOpen}
        title={t('devices.q60.factoryResetPanel.confirmTitle')}
        message={t('devices.q60.factoryResetPanel.confirmMessage')}
        bullets={t('devices.q60.factoryResetPanel.wipeList').split('\n')}
        note={t('devices.q60.factoryResetPanel.confirmNote')}
        // eslint-disable-next-line i18next/no-literal-string -- note tone enum value
        noteTone="warning"
        confirmLabel={t('devices.q60.factoryResetPanel.confirmButton')}
        destructive
        onConfirm={() => void factoryResetPanel()}
        onCancel={() => setFactoryResetConfirmOpen(false)}
      />
    </section>
  );
}

// --- Inline Widget Settings (replaces left pane when editing a widget) ---

interface InlineWidgetSettingsProps {
  widget: PanelWidget;
  surface: PanelSurface;
  deviceTouch?: boolean;
  forcedGrid?: ForcedGrid;
  themeMode?: 'dark' | 'light';
  // Panel accent vars injected onto the preview root so the widget preview
  // highlights in the panel's accent, not the desktop chrome's.
  themeStyle?: CSSProperties;
  // Set when the canvas is docked below (landscape strips), which gives this
  // block the full page width.
  docked?: boolean;
  onBack: () => void;
  onUpdate: (widgetId: string, config: Record<string, PanelConfigValue>) => void;
  onResize: (widgetId: string, size: PanelWidgetSize) => void;
  onRemove: (widgetId: string) => void;
  initialDeckKey?: PanelEditorTarget['deckKey'];
  // Whether this widget can be marked immersive-on-load: a first-page widget
  // with an immersive view in the panel's current orientation.
  immersiveOnLoadAvailable?: boolean;
  immersiveOnLoad?: boolean;
  onImmersiveOnLoadChange?: (widgetId: string, on: boolean) => void;
  onSectionNavigate?: (section: string) => void;
}

function InlineWidgetSettings({ widget, surface, deviceTouch, forcedGrid, themeMode = 'dark', themeStyle, docked, onBack, onUpdate, onResize, onRemove, initialDeckKey, immersiveOnLoadAvailable = false, immersiveOnLoad = false, onImmersiveOnLoadChange, onSectionNavigate }: InlineWidgetSettingsProps) {
  const { t } = useTranslation();
  const def = lookupApp(widget.type);
  const widgetLabel = def ? (t(def.meta.i18nKey) || widget.type) : widget.type;
  const sizes = def ? sizesForSurface(def.meta, surface, deviceTouch, forcedGrid) : [];
  const Settings = def?.Settings;
  const isMonitoringWidget = widget.type === 'monitoring';
  // Slot selection (clicking a sub-cell in the live preview to edit it) is a
  // manifest capability shared by monitoring and the deck, NOT a monitoring
  // type check. Gate the interactive preview + slot wiring on this flag.
  const usesSlotSelection = !!def?.meta.usesSlotSelection;
  const slotLayoutOptions = isMonitoringWidget ? slotLayoutOptionsForSize(widget.size) : [];
  const slotLayout = resolvedSlotLayout(widget.size, widget.config);
  const [selectedMonitoringSlot, setSelectedMonitoringSlot] = useState(initialDeckKey?.slot ?? 0);
  const [deckEditView, setDeckEditView] = useState<DeckEditView>({ page: initialDeckKey?.page ?? 0, folderPath: initialDeckKey?.folderPath ?? [] });

  // The preview tile (draggable in edit mode) and DeckSettings below it both
  // bind to this same instance; sharing one useDeckInstance call through
  // DeckInstanceProvider keeps a tile drag and an inspector edit from racing
  // each other's independent auto-saves (see useDeckInstance.ts).
  const isDeckWidget = widget.type === 'deck';
  const deckInstanceId = isDeckWidget ? `widget:${widget.id}` : null;
  const deckInstanceGrid = isDeckWidget ? innerGridForSize(widget.size) : { cols: 0, rows: 0 };
  const sharedDeckInstance = useDeckInstance(deckInstanceId, 'widget', deckInstanceGrid, true);

  const handleConfigUpdate = (config: Record<string, PanelConfigValue>) => {
    onUpdate(widget.id, { ...widget.config, ...config });
  };

  const handleResize = (size: PanelWidgetSize) => {
    setSelectedMonitoringSlot(slot => Math.min(slot, resolvedSlotLayout(size, widget.config).count - 1));
    onResize(widget.id, size);
  };

  const handleSlotLayout = (layout: SlotLayout) => {
    setSelectedMonitoringSlot(slot => Math.min(slot, layout.count - 1));
    handleConfigUpdate(slotLayoutPatch(layout));
  };

  const Icon = def?.meta.icon;

  return (
    <DeckInstanceProvider value={isDeckWidget ? { instanceId: deckInstanceId!, value: sharedDeckInstance } : null}>
    <div className={styles.inlineSettings} data-docked={docked ? 'true' : undefined}>
      <div className={styles.inlineSettingsHeader}>
        <button type="button" className={styles.backBtn} onClick={onBack} aria-label={t('devices.panels.widgetSettings.back')}>
          <ArrowLeft size={16} />
        </button>
        <div className={styles.inlineSettingsTitle}>
          {Icon && <Icon size={16} />}
          <span>{widgetLabel}</span>
        </div>
        <div className={styles.inlineSettingsActions}>
          <button
            type="button"
            className={styles.inlineRemoveBtn}
            onClick={() => onRemove(widget.id)}
            aria-label={t('devices.panels.widgetSettings.remove')}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {def && (
        <div className={styles.inlineSettingsPreview}>
          {(() => {
            const Comp = def.Widget;
            const span = sizeToSpan(widget.size);
            const fit = previewFit(span.cols, span.rows);
            const previewW = fit.width;
            const previewH = fit.height;
            // The round fit scale sits on a wrapper, as on the canvas .cellScaler,
            // so the widget root keeps its own transform.
            const previewBody = (
              <ErrorBoundary label={widget.type}>
                <Comp
                  widget={widget}
                  // The preview mirrors the target surface's interactivity.
                  surface={surface}
                  deviceTouch={deviceTouch}
                  selectedSlot={usesSlotSelection ? selectedMonitoringSlot : undefined}
                  onSelectSlot={usesSlotSelection ? setSelectedMonitoringSlot : undefined}
                  editView={usesSlotSelection ? deckEditView : undefined}
                  onEditViewChange={usesSlotSelection ? setDeckEditView : undefined}
                  // Same semantics as the canvas tile: this preview shows the
                  // same nav arrows, so pressing one has to mean the same
                  // thing rather than moving a throwaway view.
                  onUpdate={def.meta.persistsFromTile ? handleConfigUpdate : undefined}
                  editorPreview={def.meta.persistsFromTile ? true : undefined}
                />
              </ErrorBoundary>
            );
            const root = (
              <div
                className={`panel-root ${usesSlotSelection ? styles.inlineSettingsPreviewRootInteractive : styles.inlineSettingsPreviewRoot}`}
                data-theme={themeMode}
                style={{ ...themeStyle, width: previewW, height: previewH, ...(fit.scale < 1 ? { transform: `scale(${fit.scale})`, transformOrigin: 'top left' } : {}) }}
              >
                <div className={`panel-card ${styles.inlineSettingsPreviewCard}`} data-size={widget.size} data-widget-type={widget.type}>
                  {widget.size === '2x2round'
                    ? <div className={styles.inlineSettingsPreviewFit}>{previewBody}</div>
                    : previewBody}
                </div>
              </div>
            );
            // A scaled box keeps its full layout size, so the wrapper reserves the scaled one.
            return fit.scale < 1
              ? <div style={{ width: previewW * fit.scale, height: previewH * fit.scale }}>{root}</div>
              : root;
          })()}
        </div>
      )}

      <div className={styles.inlineSettingsBody}>
        {(sizes.length > 1 || slotLayoutOptions.length > 1) && (
          <div className={styles.inlineControlsRow}>
            {sizes.length > 1 && (
              <WidgetControlGroup title={isMonitoringWidget ? t('devices.panels.widgetSettings.layout') : t('devices.panels.widgetSettings.size')}>
                {sizes.map(s => {
                  const SizeIcon = SIZE_ICONS[s];
                  return (
                    <IconLabelButton
                      key={s}
                      className={styles.inlineIconButton}
                      active={s === widget.size}
                      icon={SizeIcon ? <SizeIcon aria-hidden="true" /> : undefined}
                      ariaLabel={`${isMonitoringWidget ? t('devices.panels.widgetSettings.layout') : t('devices.panels.widgetSettings.size')} ${s}`}
                      onPress={() => handleResize(s)}
                      title={s}
                    />
                  );
                })}
              </WidgetControlGroup>
            )}
            {isMonitoringWidget && slotLayoutOptions.length > 0 && (
              <WidgetControlGroup title={t('devices.panels.widgetSettings.slots')}>
                {slotLayoutOptions.map(option => {
                  const named = slotLayoutLabelKey(widget.size, option);
                  const slotLabel = named
                    ? t(`devices.panels.widgetSettings.${named}`)
                    : t('devices.panels.widgetSettings.slotCount', { count: option.count });
                  return (
                    <IconLabelButton
                      key={slotLayoutKey(option)}
                      className={styles.inlineIconButton}
                      active={slotLayoutKey(option) === slotLayoutKey(slotLayout)}
                      icon={<SlotLayoutIcon layout={option} size={widget.size} aria-hidden="true" />}
                      ariaLabel={slotLabel}
                      title={slotLabel}
                      onPress={() => handleSlotLayout(option)}
                    />
                  );
                })}
              </WidgetControlGroup>
            )}
          </div>
        )}

        {Settings ? (
          <Settings
            widget={widget}
            surface={surface}
            desktopEditor
            onUpdate={handleConfigUpdate}
            onResize={handleResize}
            selectedSlot={usesSlotSelection ? selectedMonitoringSlot : undefined}
            onSelectedSlotChange={usesSlotSelection ? setSelectedMonitoringSlot : undefined}
            editView={usesSlotSelection ? deckEditView : undefined}
            onEditViewChange={usesSlotSelection ? setDeckEditView : undefined}
            onSectionNavigate={onSectionNavigate}
          />
        ) : immersiveOnLoadAvailable ? null : (
          <div className={styles.inlineSettingsEmpty}>
            {t('peripheral.noCapabilities') || t('devices.panels.widgetSettings.noConfigurableSettings')}
          </div>
        )}

        {immersiveOnLoadAvailable && onImmersiveOnLoadChange && (
          <SettingsSection title={t('devices.panels.widgetSettings.immersiveOnLoad.title')}>
            <SettingToggle
              label={t('devices.panels.widgetSettings.immersiveOnLoad')}
              description={t('devices.panels.widgetSettings.immersiveOnLoad.hint')}
              checked={immersiveOnLoad}
              onChange={on => onImmersiveOnLoadChange(widget.id, on)}
            />
          </SettingsSection>
        )}
      </div>
    </div>
    </DeckInstanceProvider>
  );
}

// --- Orientation select row ---
//
// Shared by the Y70, monitor, and Q-series display settings panels below;
// only the option list and the commit handler differ per surface.

interface OrientationSelectRowProps {
  value: Y70Orientation;
  onChange: (value: Y70Orientation) => void;
  options: readonly Y70Orientation[];
}

function OrientationSelectRow({ value, onChange, options }: OrientationSelectRowProps) {
  const { t } = useTranslation();
  return (
    <SettingSelect
      label={t('devices.y70.orientation')}
      value={value}
      onChange={(v) => onChange(v as Y70Orientation)}
      options={options.map(o => ({
        value: o,
        label: t(`devices.y70.orientation.${o}`),
      }))}
    />
  );
}

// --- Monitor (promoted display) settings ---
//
// Per-panel persisted settings for display-bound panels: DDC/CI brightness
// (when the monitor exposes it), OS rotation, and the per-record
// "keep panel clear of other windows" reserve. Null props hide a row - also
// reused for the Q-series hub, which only ever supplies orientation.

interface MonitorSettingsPanelProps {
  brightness: number | null;
  onBrightness: (v: number) => void;
  // Live value during a drag. Given one, the row persists on commit only - a
  // consumer whose brightness is a panel-record field cannot afford a write per
  // tick. Without one every change persists, which is what the DDC and
  // Q-series rows have always done.
  onBrightnessPreview?: (v: number) => void;
  orientation: Y70Orientation | null;
  onOrientation: (v: Y70Orientation) => void;
  orientationOptions: readonly Y70Orientation[];
  screenOff: boolean | null;
  onScreenOffToggle: () => void;
  sleepWithHost: boolean | null;
  onSleepWithHostToggle: () => void;
  sleepWhenLocked: boolean | null;
  onSleepWhenLockedToggle: () => void;
  // Null hides the row (no orientation sensor on this panel family).
  autoOrient: boolean | null;
  onAutoOrientToggle: () => void;
  alwaysOnTop: boolean | null;
  // A generic display allows it only with the see-through background: the row shows off and disabled.
  alwaysOnTopDisabled?: boolean;
  onAlwaysOnTopToggle: () => void;
  widgetsLocked: boolean | null;
  onWidgetsLockedToggle: () => void;
  // Null hides the row (not a touch panel).
  restrictedMode?: boolean | null;
  onRestrictedModeToggle?: () => void;
  reserveMonitor: boolean | null;
  onReserveMonitorToggle: () => void;
  keepCursorOff: boolean | null;
  onKeepCursorOffToggle: () => void;
  // Short-axis cell count of the grid; null hides the slider.
  // Corsair Xeneon Edge native settings (brightness/backlight/contrast/RGB).
  // Null hides the whole block: not this panel family, or the ~1s HID read
  // hasn't resolved yet.
  xeneonSettings: XeneonEdgeSettingsValues | null;
  // Live preview during drag - no HID write.
  onXeneonChange: (key: XeneonEdgeControlKey, value: number) => void;
  // Fires the HID write; called once per drag gesture or typed edit.
  onXeneonCommit: (key: XeneonEdgeControlKey, value: number) => void;
  // True while the danger-zone hardware reset is rewriting the controls.
  hardwareResetBusy: boolean;
  // macOS has not granted the touch router: touches land on the main display.
  touchPermissionNeeded?: boolean;
  onOpenTouchPermission?: () => void;
}

function MonitorSettingsPanel({
  brightness, onBrightness, onBrightnessPreview,
  orientation, onOrientation, orientationOptions,
  screenOff, onScreenOffToggle,
  sleepWithHost, onSleepWithHostToggle,
  sleepWhenLocked, onSleepWhenLockedToggle,
  autoOrient, onAutoOrientToggle,
  alwaysOnTop, alwaysOnTopDisabled, onAlwaysOnTopToggle, widgetsLocked, onWidgetsLockedToggle,
  restrictedMode = null, onRestrictedModeToggle,
  reserveMonitor, onReserveMonitorToggle,
  keepCursorOff, onKeepCursorOffToggle,
  xeneonSettings, onXeneonChange, onXeneonCommit,
  hardwareResetBusy,
  touchPermissionNeeded, onOpenTouchPermission,
}: MonitorSettingsPanelProps) {
  const { t } = useTranslation();
  return (
    <div className={styles.settingsContent}>
      <SettingsSection title={t('devices.y70.display')} boxClassName={styles.deviceSettingsBox}>
      {touchPermissionNeeded && (
        <Notice
          tone="warning"
          role="status"
          actions={onOpenTouchPermission && (
            <Button type="button" size="sm" onClick={onOpenTouchPermission}>
              {t('devices.panels.touchPermission.button')}
            </Button>
          )}
        >
          {t('devices.panels.touchPermission.notice')}
        </Notice>
      )}
      {brightness !== null && (
        <SettingSlider
          editable
          trackFill
          label={t('devices.y70.brightness')}
          value={brightness}
          min={0}
          max={100}
          // A reset that owns this value rewrites it, so the row must not take
          // input while one is in flight.
          disabled={hardwareResetBusy}
          onChange={(value) => {
            // With a preview handler every write comes from onCommit, which the
            // slider fires for a drag, a keyboard step and a typed edit alike.
            // Persisting here too would write a typed edit twice.
            if (onBrightnessPreview) onBrightnessPreview(value);
            else onBrightness(value);
          }}
          onCommit={onBrightness}
        />
      )}
      {xeneonSettings !== null && XENEON_EDGE_CONTROLS.map(({ key, labelKey, min, max }) => (
        <SettingSlider
          key={key}
          editable
          trackFill
          label={t(labelKey)}
          value={xeneonSettings[key]}
          min={min}
          max={max}
          // A hardware reset is a serialized HID round-trip per control (no
          // server-side coalescing) and rewrites all six, so block a
          // concurrent drag on any field it is about to overwrite.
          disabled={hardwareResetBusy}
          onChange={(value, commit) => {
            onXeneonChange(key, value);
            if (commit) onXeneonCommit(key, value);
          }}
          onCommit={(value) => onXeneonCommit(key, value)}
        />
      ))}
      {autoOrient !== null && (
        <SettingToggle
          label={t('devices.xeneonEdge.autoOrient')}
          description={t('devices.xeneonEdge.autoOrientHint')}
          checked={autoOrient}
          onChange={onAutoOrientToggle}
        />
      )}
      {/* Auto-orient on means the sensor owns the orientation, so the manual
          picker only shows when it is off. Null autoOrient = a panel family
          with no sensor, which keeps the picker unconditionally. */}
      {orientation !== null && (autoOrient === null || !autoOrient) && (
        <OrientationSelectRow value={orientation} onChange={onOrientation} options={orientationOptions} />
      )}
      {screenOff !== null && (
        <SettingToggle
          label={t('devices.qseries.screen')}
          checked={!screenOff}
          onChange={onScreenOffToggle}
        />
      )}
      {sleepWithHost !== null && (
        <SettingToggle
          label={t('devices.qseries.sleepWithHost')}
          checked={sleepWithHost}
          onChange={onSleepWithHostToggle}
        />
      )}
      {sleepWhenLocked !== null && (
        <SettingToggle
          label={t('devices.lcd.sleepWhenLocked')}
          checked={sleepWhenLocked}
          onChange={onSleepWhenLockedToggle}
        />
      )}
      {alwaysOnTop !== null && (
        <SettingToggle
          label={t('devices.y70.panelAlwaysOnTop')}
          description={t('devices.y70.panelAlwaysOnTopHint')}
          checked={alwaysOnTop}
          disabled={alwaysOnTopDisabled}
          onChange={onAlwaysOnTopToggle}
        />
      )}
      {widgetsLocked !== null && (
        <SettingToggle
          label={t('panel.widget.menu.lockWidgets')}
          checked={widgetsLocked}
          onChange={onWidgetsLockedToggle}
        />
      )}
      {reserveMonitor !== null && (
        <SettingToggle
          label={t('devices.y70.reserveMonitor')}
          description={t('devices.y70.reserveMonitorHint')}
          checked={reserveMonitor}
          onChange={onReserveMonitorToggle}
        />
      )}
      {keepCursorOff !== null && (
        <SettingToggle
          label={t('devices.y70.keepCursorOff')}
          description={t('devices.y70.keepCursorOffHint')}
          checked={keepCursorOff}
          onChange={onKeepCursorOffToggle}
        />
      )}
      {restrictedMode !== null && onRestrictedModeToggle && (
        <SettingToggle
          label={t('devices.y70.restrictedMode')}
          description={t('devices.y70.restrictedModeHint')}
          checked={restrictedMode}
          onChange={onRestrictedModeToggle}
        />
      )}
      </SettingsSection>
    </div>
  );
}

// --- Settings Panel ---

function TroubleshootingRow({ page }: { page: 'q-series-panels' | 'y70-touch' }) {
  const { t, language } = useTranslation();
  return (
    <SettingRow label={t('devices.panels.troubleshooting.label')}>
      <Button
        tone="neutral"
        size="sm"
        icon={<ExternalLink size={14} />}
        href={troubleshootingUrl(page, language)}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t('devices.panels.troubleshooting.open')}
      </Button>
    </SettingRow>
  );
}

interface SettingsPanelProps {
  brightness: number;
  onBrightness: (v: number) => void;
  orientation: Y70Orientation;
  onOrientation: (v: Y70Orientation) => void;
  orientationOptions: readonly Y70Orientation[];
  forceOrientation: boolean;
  onForceOrientationToggle: () => void;
  // Undefined hides the toggle: the host's panel window does not support it.
  compatibilityRendering?: boolean;
  onCompatibilityRenderingToggle: () => void;
  // Undefined hides the toggle, as for compatibilityRendering.
  keepCursorOff?: boolean;
  onKeepCursorOffToggle: () => void;
  // Undefined hides the row (not a touch panel).
  restrictedMode?: boolean;
  onRestrictedModeToggle?: () => void;
  screenOn: boolean;
  onScreenToggle: () => void;
  autoLaunch: boolean;
  onAutoLaunchToggle: () => void;
  reserveMonitor: boolean;
  onReserveMonitorToggle: () => void;
  // Undefined hides the toggle: the host predates the setting.
  alwaysOnTop?: boolean;
  onAlwaysOnTopToggle: () => void;
  showDisplayControls: boolean;
  showAutoLaunch: boolean;
  // Y70 connected as a monitor only (no USB serial channel): brightness and
  // screen power have no hardware path to apply to.
  usbDisconnected: boolean;
  // Y70 serial/USB up but no video display attached: nothing to render on.
  displayDisconnected: boolean;
  // Firmware-catalog variant key (e.g. "y70-truly") for support diagnosis.
  variant?: string;
}

function SettingsPanel({
  brightness, onBrightness,
  orientation, onOrientation, orientationOptions,
  forceOrientation, onForceOrientationToggle,
  compatibilityRendering, onCompatibilityRenderingToggle,
  keepCursorOff, onKeepCursorOffToggle,
  restrictedMode, onRestrictedModeToggle,
  screenOn, onScreenToggle,
  autoLaunch, onAutoLaunchToggle,
  reserveMonitor, onReserveMonitorToggle,
  alwaysOnTop, onAlwaysOnTopToggle,
  showDisplayControls,
  showAutoLaunch,
  usbDisconnected,
  displayDisconnected,
  variant,
}: SettingsPanelProps) {
  const { t } = useTranslation();
  const { push } = useToast();
  const [touchRepairBusy, setTouchRepairBusy] = useState(false);
  const [touchWizardConfirmOpen, setTouchWizardConfirmOpen] = useState(false);

  const handleRepairTouchMapping = useCallback(async () => {
    setTouchRepairBusy(true);
    try {
      const result = await repairTouchMapping();
      const status = result?.status ?? 'failed';
      if (status === 'repaired') {
        push({ title: t('devices.y70.touchRepair.repaired') });
        return;
      }
      if (status === 'alreadyCorrect') {
        push({ title: t('devices.y70.touchRepair.alreadyCorrect') });
        return;
      }
      const errorStatus = toTouchRepairErrorStatus(status);
      push({ title: t(`devices.y70.touchRepair.error.${errorStatus}`) });
      if (errorStatus === 'failed') setTouchWizardConfirmOpen(true);
    } finally {
      setTouchRepairBusy(false);
    }
  }, [push, t]);

  const handleLaunchTouchWizard = useCallback(async () => {
    setTouchWizardConfirmOpen(false);
    let launched = false;
    try {
      launched = await launchTouchSetupWizard();
    } finally {
      push({ title: t(launched ? 'devices.y70.touchRepair.wizardLaunched' : 'devices.y70.touchRepair.wizardLaunchFailed') });
    }
  }, [push, t]);

  return (
    <div className={styles.settingsContent}>
      {showDisplayControls && (
        <SettingsSection title={t('devices.y70.display')} boxClassName={styles.deviceSettingsBox}>
          {usbDisconnected && (
            <Notice tone="warning" role="status">{t('devices.y70.usbDisconnectedNotice')}</Notice>
          )}

          {displayDisconnected && (
            <Notice tone="warning" role="status">{t('devices.y70.displayDisconnectedNotice')}</Notice>
          )}

          <SettingToggle
            label={t('devices.y70.screen')}
            checked={screenOn}
            onChange={onScreenToggle}
            disabled={usbDisconnected}
          />

          <SettingSlider
            editable
            trackFill
            label={t('devices.y70.brightness')}
            value={brightness}
            min={0}
            max={100}
            onChange={onBrightness}
            onCommit={onBrightness}
            disabled={usbDisconnected}
          />

          <SettingToggle
            label={t('devices.y70.forceOrientation')}
            description={t('devices.y70.forceOrientationHint')}
            checked={forceOrientation}
            onChange={onForceOrientationToggle}
          />

          {!forceOrientation && (
            <OrientationSelectRow value={orientation} onChange={onOrientation} options={orientationOptions} />
          )}

          {compatibilityRendering !== undefined && (
            <SettingToggle
              label={t('devices.y70.compatibilityRendering')}
              description={t('devices.y70.compatibilityRenderingHint')}
              checked={compatibilityRendering}
              onChange={onCompatibilityRenderingToggle}
            />
          )}

          <SettingRow
            label={t('devices.y70.touchRepair')}
            description={t('devices.y70.touchRepairHint')}
          >
            <Button
              type="button"
              tone="neutral"
              size="sm"
              loading={touchRepairBusy}
              disabled={usbDisconnected}
              onClick={() => void handleRepairTouchMapping()}
            >
              {t('devices.y70.touchRepairButton')}
            </Button>
          </SettingRow>

          <TroubleshootingRow page="y70-touch" />

          {!!variant && (
            <SettingRow label={t('devices.y70.variant')}>
              <span className={styles.variantValue}>{variant}</span>
            </SettingRow>
          )}
        </SettingsSection>
      )}

      {showAutoLaunch && (
        <SettingsSection title={t('devices.y70.panel')} boxClassName={styles.deviceSettingsBox}>
          <SettingToggle
            label={t('devices.y70.panelAutoLaunch')}
            description={t('devices.y70.panelAutoLaunchHint')}
            checked={autoLaunch}
            onChange={onAutoLaunchToggle}
          />

          {alwaysOnTop !== undefined && (
            <SettingToggle
              label={t('devices.y70.panelAlwaysOnTop')}
              description={t('devices.y70.panelAlwaysOnTopHint')}
              checked={alwaysOnTop}
              onChange={onAlwaysOnTopToggle}
            />
          )}

          <SettingToggle
            label={t('devices.y70.reserveMonitor')}
            description={t('devices.y70.reserveMonitorHint')}
            checked={reserveMonitor}
            onChange={onReserveMonitorToggle}
          />

          {restrictedMode !== undefined && onRestrictedModeToggle && (
            <SettingToggle
              label={t('devices.y70.restrictedMode')}
              description={t('devices.y70.restrictedModeHint')}
              checked={restrictedMode}
              onChange={onRestrictedModeToggle}
            />
          )}

          {keepCursorOff !== undefined && (
            <SettingToggle
              label={t('devices.y70.keepCursorOff')}
              description={t('devices.y70.keepCursorOffHint')}
              checked={keepCursorOff}
              onChange={onKeepCursorOffToggle}
            />
          )}
        </SettingsSection>
      )}

      <ConfirmModal
        open={touchWizardConfirmOpen}
        title={t('devices.y70.touchRepair.wizardConfirmTitle')}
        message={t('devices.y70.touchRepair.wizardConfirmMessage')}
        confirmLabel={t('devices.y70.touchRepair.wizardConfirmButton')}
        destructive={false}
        onConfirm={() => void handleLaunchTouchWizard()}
        onCancel={() => setTouchWizardConfirmOpen(false)}
      />
    </div>
  );
}
