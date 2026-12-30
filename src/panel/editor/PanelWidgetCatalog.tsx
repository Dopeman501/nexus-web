import { useEffect, useLayoutEffect, useReducer, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { restrictToParentElement } from '@dnd-kit/modifiers';
import { CSS } from '@dnd-kit/utilities';
import { Notice } from '../../components/common/Notice/Notice';
import { ChipGroup } from '../../components/common/ChipGroup/ChipGroup';
import { SearchInput } from '../../components/common/SearchInput/SearchInput';
import { usePersistentState } from '../../hooks/usePersistentState';
import { useTranslation } from '../../lib/i18n';
import { hostedDisplayKeyboard, singleWidgetSurfaceSize, surfaceSupportsTextInput, type ForcedGrid, type PanelLayout, type PanelSurface, type PanelWidget, type PanelWidgetSize } from '../types';
import { sizeToSpan } from '../engine/grid';
import { catalogRowSizeForGlass } from './catalogTileAspect';
import { PHONE_WIDGET_REFERENCE_CELL } from '../engine/panelGrid';
import { appendWidget } from '../engine/panelLayoutOps';
import { getCatalogEntries, pickerSizeFor, sizesForSurface, appAvailableForSurface } from '../widgets/registry';
import {
  isMarketplaceRegistryStale,
  loadMarketplaceApps,
  subscribeMarketplaceRegistry,
} from '../../widgets/marketplaceRegistry';
import { DEV_TOOLS } from '../../lib/devTools';
import { PanelCatalogCell, type CatalogCellDrag } from '../dnd/PanelDragCells';
import { playlistDisplayOrder } from '../engine/widgetPlaylist';
import { SIZE_ICONS } from '../widgets/common/SizeIcons';
import panelStyles from '../PanelApp.module.scss';
import styles from './PanelWidgetCatalog.module.scss';

// The catalog IS a panel grid. The column count is a multiple of 4 sized so
// each cell lands near this target, then widgets pack row-major via the panel's
// appendWidget and render through the panel's own cell (PanelCatalogCell) - same
// scaling, label sizing, and fill as the live panel. Tune for tile size: a
// narrow add-widget sheet lands on 4 columns (like the phone panel); wider
// device-page panes step up to 8 / 12.
const CATALOG_TARGET_CELL = 100;

// Separation between catalog tiles, on both axes. Wider than the live panel's
// grid gap - the catalog is a browsing surface - but a single value, so spans
// stay additive: a 4x4 tile covers exactly what two stacked 2x2s do.
const CATALOG_GRID_GAP = 12;

// Browse-size preference: which of the common 2x2/4x2 pair the catalog
// previews (and inserts) when the widget supports it on the surface.
// Widgets without the preferred size keep their own shape.
const CATALOG_SIZE_KEY = 'nexus.catalog.preferredSize';
type CatalogPreferredSize = '1x1' | '2x2' | '4x2';
const OneByOneIcon = SIZE_ICONS['1x1'];

const TwoByTwoIcon = SIZE_ICONS['2x2'];
const FourByTwoIcon = SIZE_ICONS['4x2'];

// Icon-only chips; the size tokens ride as aria-labels, identical across
// locales. The shared glyphs draw inside a square viewBox, which visually
// shrinks the 4x2's wide footprint at chip scale - the viewBox overrides
// crop each glyph to its drawn bounds so the 4x2 renders wider than tall.
const SIZE_PREF_ICONS = {
  '1x1': <OneByOneIcon width={12} height={12} aria-hidden="true" />,
  '2x2': <TwoByTwoIcon width={16} height={16} viewBox="2 2 28 28" aria-hidden="true" />,
  '4x2': <FourByTwoIcon width={21} height={16} viewBox="0 4 32 24" aria-hidden="true" />,
} as const;

const SIZE_PREF_KEYS: readonly CatalogPreferredSize[] = ['1x1', '2x2', '4x2'];

type CatalogEntry = ReturnType<typeof getCatalogEntries>[number];

// On beta/prod `meta.listed === false` delists an app (built-in delisted
// inline, SDK app derived from the marketplace allowlist). DEV_TOOLS builds
// bypass the curation so every installed widget is browseable for testing.
export function catalogEntriesFor(
  surface: PanelSurface,
  opts: { remote?: boolean; deviceTouch?: boolean; forcedGrid?: ForcedGrid; displayBound?: boolean; genericDisplay?: boolean } = {},
): CatalogEntry[] {
  return getCatalogEntries().filter(([, def]) => {
    if (!appAvailableForSurface(def.meta, surface, opts)) return false;
    return DEV_TOOLS || def.meta.listed !== false;
  });
}

function SortableCatalogCell({ id, children }: { id: string; children: (drag: CatalogCellDrag) => ReactNode }) {
  const { setNodeRef, transform, transition, listeners, isDragging } = useSortable({ id });
  return <>{children({
    ref: setNodeRef,
    transform: CSS.Transform.toString(transform) ?? undefined,
    transition,
    listeners: listeners as Record<string, unknown> | undefined,
    dragging: isDragging,
  })}</>;
}

// How long the checkmark holds before the overlay switches to "click to edit".
const ADDED_BEAT_MS = 900;

export interface PanelWidgetCatalogProps {
  surface: PanelSurface;
  // Returns the id of the widget that landed, when the host can report one -
  // the desktop catalog uses it to offer "click to edit" right after the add.
  onAdd: (type: string, size: PanelWidgetSize) => string | void;
  // Opens the just-added widget's settings. Desktop catalog only; without it
  // the post-add overlay is not shown.
  onEditWidget?: (widgetId: string) => void;
  // Whether the target grid still has a free slot for a widget of a given
  // size. Cards that would not fit are dimmed and unclickable, with a notice
  // naming the reason. Omitted on surfaces that can spill onto a new page:
  // they are never full, so nothing is dimmed.
  canAddSize?: (size: PanelWidgetSize) => boolean;
  /** The host's capacity reason when its limit is a count rather than grid space. */
  fullHint?: string;
  /** Host-owned conflicts that prevent adding or enabling a widget type. */
  blockedTypeHints?: Readonly<Record<string, string>>;
  // Widget types already on this panel. A type whose meta sets singleInstance
  // is dimmed once one is placed; every other type ignores this.
  placedTypes?: readonly string[];
  searchable?: boolean;
  variant?: 'panel-sheet' | 'desktop-modal';
  // The target panel connects over the network (paired phone/browser/app), so
  // local-only widgets are hidden.
  remote?: boolean;
  themeMode?: 'dark' | 'light';
  // Inline panel-theme CSS vars (--panel-accent + the --accent family from
  // buildPanelThemeVars). Inside desktop chrome (e.g. the device-management
  // modal) the surrounding stylesheet sets --accent to the desktop's accent;
  // without this prop the search input + previews highlight in the wrong hue.
  themeStyle?: CSSProperties;
  className?: string;
  // Highlight the card matching this widget type. Used by single-widget
  // surfaces (q-series) to mark the device's active widget.
  selectedWidgetType?: string;
  // Single-widget playlist: the library is the playlist. Cards sit in `order`,
  // `enabled` ones are highlighted, a click toggles one and a drag reorders.
  // Replaces onAdd and selectedWidgetType while set.
  playlist?: {
    order: readonly string[];
    enabled: readonly string[];
    onChange: (next: { order: string[]; types: string[] }) => void;
  };
  // Per-device touch capability (promoted monitors): touch-requiring widgets
  // are listed only when the device's display actually has a digitizer.
  deviceTouch?: boolean;
  displayBound?: boolean;
  genericDisplay?: boolean;
  // Forced short-axis slot count of the target grid, which narrows the offered sizes.
  forcedGrid?: ForcedGrid;
  // Target glass width / height. A single-widget surface's tile takes this
  // shape instead of the grid's square cells.
  glassAspect?: number;
}

export function PanelWidgetCatalog({
  surface,
  onAdd,
  onEditWidget,
  canAddSize,
  fullHint,
  blockedTypeHints,
  placedTypes,
  searchable = true,
  variant = 'panel-sheet',
  remote = false,
  themeMode,
  themeStyle,
  className,
  selectedWidgetType,
  playlist,
  deviceTouch,
  displayBound,
  genericDisplay,
  forcedGrid,
  glassAspect,
}: PanelWidgetCatalogProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  // Post-add confirmation on the card that was just clicked (desktop catalog
  // only): a checkmark beat, then a "click to edit" beat that opens the placed
  // widget. It holds until the pointer leaves the card - leaving and coming
  // back is what re-arms adding a second instance of the same widget.
  const [added, setAdded] = useState<{ type: string; widgetId: string; stage: 'added' | 'edit' } | null>(null);
  useEffect(() => {
    if (!added || added.stage !== 'added') return;
    const id = setTimeout(() => setAdded(prev => (prev && prev.stage === 'added' ? { ...prev, stage: 'edit' } : prev)), ADDED_BEAT_MS);
    return () => clearTimeout(id);
  }, [added]);
  useEffect(() => {
    if (added && blockedTypeHints?.[added.type] !== undefined) setAdded(null);
  }, [added, blockedTypeHints]);
  const [storedSize, setPreferredSize] = usePersistentState<CatalogPreferredSize>(CATALOG_SIZE_KEY, '2x2');
  const choices = surface === 'y70' ? SIZE_PREF_KEYS : SIZE_PREF_KEYS.slice(1);
  const preferredSize = choices.includes(storedSize) ? storedSize : '2x2';
  const changePreferredSize = (key: string) => setPreferredSize(choices.find(size => size === key) ?? '2x2');
  const sizePrefOptions = choices.map(size => ({
    key: size,
    label: SIZE_PREF_ICONS[size],
    ariaLabel: size,
    tooltip: t('panel.add.preferSize', { size }),
  }));
  // Force re-render on marketplace registry refresh - the catalog reads a
  // module-level cache React can't observe without an explicit subscription.
  const forceRender = useReducer((r: number) => r + 1, 0)[1];
  const normalised = query.trim().toLowerCase();

  useEffect(() => {
    if (isMarketplaceRegistryStale()) {
      void loadMarketplaceApps();
    }
    return subscribeMarketplaceRegistry(forceRender);
  }, [forceRender]);

  // Already-placed instances always render via lookupApp; listed apps
  // co-mingle in one grid - no separate section.
  const catalogEntries = catalogEntriesFor(surface, { remote, deviceTouch, forcedGrid, displayBound, genericDisplay });
  const playlistOrder = playlist
    ? playlistDisplayOrder(playlist.order, catalogEntries.map(([type]) => type))
    : null;
  const entryByType = new Map(catalogEntries);
  const entries: CatalogEntry[] = playlistOrder
    ? playlistOrder.map(type => [type, entryByType.get(type)!] as CatalogEntry)
    : catalogEntries;
  const matchesSearch = (type: string, def: { meta: { i18nKey: string } }) => {
    if (!normalised) return true;
    const label = (t(def.meta.i18nKey) || type).toLowerCase();
    return label.includes(normalised) || type.toLowerCase().includes(normalised);
  };
  const visible = entries.filter(([type, def]) => matchesSearch(type, def));
  const visibleCount = visible.length;


  // No search field on a keyboard-less surface (Y70 kiosk, Q-series): it
  // can't be typed into on-device. A desktop modal editing such a panel
  // keeps it: the operator types on their own keyboard, not the target
  // surface's. The size chips are tap-driven so they stay; single-widget
  // surfaces are locked to one size and get no chips.
  const showSearch = searchable && (variant === 'desktop-modal' || surfaceSupportsTextInput(surface));
  const showSizeChips = singleWidgetSurfaceSize(surface) === undefined;

  // Measure the available width, then pick a multiple-of-4 column count sized so
  // each cell sits near the target. Cell size drives the panel grid vars below.
  const measureRef = useRef<HTMLDivElement | null>(null);
  const [gridWidth, setGridWidth] = useState(0);
  // Layout effect so the first paint already has the measured column count -
  // avoids a one-frame flash from the fallback 4 columns to the real count.
  useLayoutEffect(() => {
    const el = measureRef.current;
    if (!el) return;
    const update = () => setGridWidth(el.clientWidth);
    update();
    // jsdom (vitest) has no ResizeObserver; fall back to the one-shot measure.
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const gap = CATALOG_GRID_GAP;
  const cols = gridWidth > 0
    ? Math.max(4, Math.ceil(gridWidth / (CATALOG_TARGET_CELL + gap) / 4) * 4)
    : 4;
  const cellSize = gridWidth > 0 ? (gridWidth - (cols - 1) * gap) / cols : CATALOG_TARGET_CELL;

  // Panel grid CSS vars on the catalog root so the reused .grid +
  // PanelCatalogCell render through the panel's own path for content scale and
  // label-strip sizing. Columns, cell size, and gap are the catalog's own, so
  // browse tiles size for reading rather than matching the target surface.
  // Always set (cols/cellSize fall back before the first measure) so
  // `--panel-columns` is never undefined, which would collapse the grid.
  const rowSize = catalogRowSizeForGlass(surface, glassAspect, cellSize, gap) ?? cellSize;
  const nonSquareTile = Math.abs(rowSize - cellSize) > 0.5;
  const panelGridVars: CSSProperties = {
    '--panel-columns': cols,
    '--panel-cell-size': `${cellSize}px`,
    '--panel-row-size': `${rowSize}px`,
    '--panel-content-scale': `${Math.min(cellSize, rowSize)}px`,
    // Plain-number scale (cell / 90px design base). The default token derives
    // this via CSS trig (`tan(atan2(...))`), which `scale()` reads but the cell
    // scaler's `width: calc(inner / scale)` division does NOT evaluate -
    // leaving widget content scaled down without compensation. A number fills.
    '--panel-scale': Math.min(cellSize, rowSize) / PHONE_WIDGET_REFERENCE_CELL,
    '--panel-gap': `${gap}px`,
  } as CSSProperties;

  // Pack an ordered entry list into `cols` columns the way the panel does:
  // row-major first-free-rect on a single page (no implicit new pages). 1x1
  // widgets are held back and laid out left-to-right on fresh rows BELOW
  // everything else, so the smallest tiles always group at the bottom of the
  // grid instead of back-filling gaps higher up.
  // Picker size for a widget: the user's preferred browse size when the
  // widget supports it on this surface, else the widget's own picker size
  // (sole-size widgets and single-widget surfaces keep their shape).
  const pickSize = (meta: CatalogEntry[1]['meta']): PanelWidgetSize => {
    if (sizesForSurface(meta, surface, deviceTouch, forcedGrid).includes(preferredSize)) {
      return preferredSize;
    }
    return pickerSizeFor(meta, surface, deviceTouch, forcedGrid);
  };

  const packEntries = (items: CatalogEntry[]): PanelWidget[] => {
    const sized = items.map(([type, def]) => ({ type, size: pickSize(def.meta) }));
    let acc: PanelLayout = {
      layoutSchemaVersion: 1,
      surface,
      pages: [{ id: 'catalog', widgets: [] }],
    };
    for (const { type, size } of sized.filter(w => w.size !== '1x1')) {
      acc = appendWidget(acc, { id: type, type, size, col: 0, row: 0 }, { gridCols: cols, pageRows: 10_000 }, { singlePage: true });
    }
    const placed = acc.pages[0]?.widgets ?? [];
    const baseRow = placed.reduce((max, w) => Math.max(max, w.row + sizeToSpan(w.size).rows), 0);
    const ones = sized
      .filter(w => w.size === '1x1')
      .map((w, i): PanelWidget => ({
        id: w.type, type: w.type, size: w.size,
        col: i % cols, row: baseRow + Math.floor(i / cols),
      }));
    return [...placed, ...ones];
  };

  const defByType = new Map(entries);
  // Each probe is a full placement scan, and only a handful of distinct sizes
  // ever reach it; cache per render so a search keystroke does not rescan.
  const fitCache = new Map<PanelWidgetSize, boolean>();
  const fits = (size: PanelWidgetSize) => {
    if (!canAddSize) return true;
    const cached = fitCache.get(size);
    if (cached !== undefined) return cached;
    const value = canAddSize(size);
    fitCache.set(size, value);
    return value;
  };
  const commitPlaylist = (order: string[], enabled: ReadonlySet<string>) => {
    if (!playlist) return;
    playlist.onChange({ order, types: order.filter(type => enabled.has(type)
      && (blockedTypeHints?.[type] === undefined || playlist.enabled.includes(type))) });
  };
  const togglePlaylistType = (type: string) => {
    if (!playlist || !playlistOrder) return;
    const enabled = new Set(playlist.enabled);
    if (enabled.has(type)) enabled.delete(type);
    else if (blockedTypeHints?.[type] === undefined) enabled.add(type);
    else return;
    commitPlaylist(playlistOrder, enabled);
  };
  // The dragged card sits under the pointer at release, so the drag's own
  // pointerup fires a click on it: consumed there, and cleared by the next
  // pointerdown in case the release landed elsewhere.
  const suppressClickRef = useRef(false);
  const onPlaylistDragEnd = (event: DragEndEvent) => {
    const over = event.over ? String(event.over.id) : null;
    const active = String(event.active.id);
    if (!playlist || !playlistOrder || !over || over === active) return;
    const moved = arrayMove(playlistOrder, playlistOrder.indexOf(active), playlistOrder.indexOf(over));
    commitPlaylist(moved, new Set(playlist.enabled));
  };
  const sortSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const renderPacked = (items: CatalogEntry[]) =>
    packEntries(items).map(w => {
      const def = defByType.get(w.type);
      const alreadyPlaced = !!def?.meta.singleInstance && !!placedTypes?.includes(w.type);
      const addable = fits(w.size) && !alreadyPlaced;
      const blockedHint = blockedTypeHints?.[w.type];
      const blocked = blockedHint !== undefined;
      const disabled = playlist ? blocked && !playlist.enabled.includes(w.type) : blocked || !addable;
      const isAdded = !blocked && !playlist && added?.type === w.type;
      const cell = (drag?: CatalogCellDrag) => (
        <PanelCatalogCell
          key={w.id}
          widget={w}
          surface={surface}
          deviceTouch={deviceTouch}
          label={def ? t(def.meta.i18nKey) || w.type : w.type}
          selected={playlist ? playlist.enabled.includes(w.type) : selectedWidgetType === w.type}
          // Existing conflicting playlist types remain clickable so they can be switched off.
          disabled={disabled}
          disabledHint={blockedHint ?? (!playlist && !addable && !alreadyPlaced && !gridFull ? t('panel.add.someTooLarge') : undefined)}
          drag={drag}
          onClick={() => {
            if (playlist) {
              if (suppressClickRef.current) suppressClickRef.current = false;
              else togglePlaylistType(w.type);
              return;
            }
            if (blocked) return;
            const widgetId = onAdd(w.type, w.size);
            if (variant === 'desktop-modal' && onEditWidget && typeof widgetId === 'string') {
              setAdded({ type: w.type, widgetId, stage: 'added' });
            }
          }}
          addedStage={isAdded ? added.stage : null}
          onEditAdded={isAdded ? () => onEditWidget?.(added.widgetId) : undefined}
          onPointerLeave={added?.type === w.type ? () => setAdded(null) : undefined}
        />
      );
      return playlist
        ? <SortableCatalogCell key={w.id} id={w.type}>{cell}</SortableCatalogCell>
        : cell();
    });

  // Fullness is a property of the grid, not of what is on screen: search and
  // the size chips both narrow `visible` to sets that can all miss while the
  // grid still has a hole. Probe the smallest size instead - nothing fitting
  // 1x1 is the only state the user cannot resolve from inside the catalog.
  const gridFull = canAddSize ? !fits('1x1') : false;

  // The widget browser always renders cards opaque; the device's widget-opacity
  // setting applies only on-device and in the device preview, not while browsing.
  const catalogStyle = {
    ...themeStyle,
    ...panelGridVars,
    '--panel-card-bg-opacity': '100%',
  } as CSSProperties;

  const rootClass = [
    'panel-root',
    styles.root,
    variant === 'desktop-modal' ? styles.desktop : '',
    nonSquareTile ? panelStyles.glassTile : '',
    className ?? '',
  ].filter(Boolean).join(' ');

  return (
    <div
      className={rootClass}
      data-theme={themeMode}
      data-surface={surface}
      style={catalogStyle}
    >
      {(showSearch || showSizeChips) && (
        <div className={styles.search}>
          {showSearch && (
            <SearchInput
              className={styles.searchInput}
              value={query}
              onChange={setQuery}
              placeholder={t('panel.add.searchPlaceholder')}
              // Autofocus only where a keyboard is present and focus is wanted:
              // the desktop modal and the desktop dashboard's add-widget sheet.
              // The phone renders the field but stays unfocused so the on-screen
              // keyboard doesn't pop up.
              autoFocus={variant === 'desktop-modal' || surface === 'desktop' || hostedDisplayKeyboard(surface)}
            />
          )}
          {showSizeChips && (
            <ChipGroup
              className={styles.sizeChips}
              ariaLabel={t('panel.add.sizePreference')}
              options={sizePrefOptions}
              activeKey={preferredSize}
              onChange={changePreferredSize}
            />
          )}
        </div>
      )}
      {/* Mounted empty and filled on change: a live region inserted with its
          text already in place is not reliably announced. A card that only
          needs a smaller size says so on hover instead. */}
      <div className={styles.noticeRegion} role="status">
        {gridFull && (
          <div className={styles.notice}>
            <Notice tone="info">{fullHint ?? t('panel.add.full')}</Notice>
          </div>
        )}
      </div>
      <div className={styles.scroller}>
        <div ref={measureRef} className={styles.propWrap}>
          {playlist ? (
            <DndContext
              sensors={sortSensors}
              collisionDetection={closestCenter}
              modifiers={[restrictToParentElement]}
              onDragStart={() => { suppressClickRef.current = true; }}
              onDragEnd={onPlaylistDragEnd}
              onDragCancel={() => { suppressClickRef.current = false; }}
            >
              <SortableContext items={visible.map(([type]) => type)} strategy={rectSortingStrategy}>
                <div
                  className={panelStyles.grid}
                  onPointerDownCapture={() => { suppressClickRef.current = false; }}
                >
                  {renderPacked(visible)}
                </div>
              </SortableContext>
            </DndContext>
          ) : (
            <div className={panelStyles.grid}>{renderPacked(visible)}</div>
          )}
          {visibleCount === 0 && <div className={styles.empty}>{t('panel.add.noMatches')}</div>}
        </div>
      </div>
    </div>
  );
}
