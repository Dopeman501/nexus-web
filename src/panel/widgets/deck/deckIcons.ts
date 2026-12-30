import {
  AppWindow, Globe, FileText, Folder, FolderOpen, Volume2, VolumeX, Volume1,
  Play, Pause, SkipForward, SkipBack, Sun, SunDim, Keyboard, Type, Power, Lock,
  Moon, RotateCcw, LogOut, Headphones, Mic, MicOff, Lightbulb, Palette, Fan,
  Monitor, MonitorOff, Gamepad2, ChevronRight, ChevronLeft, Undo2, Layers, ListOrdered, ToggleLeft,
  Plus, Zap, Music, Wifi, Bluetooth, Camera, Image, Mail, MessageSquare,
  Calendar, Clock, Settings, Terminal, Search, Star, Heart, Home, Trash2,
  Download, Upload, Link, Bell, Sliders, Cpu, RefreshCw, Disc, Video, Tv, Speaker,
  ArrowUp, ArrowDown, Command, MousePointer, Clipboard, Save, Copy, Eye,
  Sparkles, Flame, Snowflake, Wind, Battery, Plug, Rocket, Coffee, Briefcase,
  Activity, CloudSun,
  type LucideIcon,
} from 'lucide-react';
import type { DeckAction, DeckIcon, DeckSlot } from './types';

/** Curated stock icon set - the IconPicker source and the auto-icon source. */
export const DECK_ICONS: Record<string, LucideIcon> = {
  AppWindow, Globe, FileText, Folder, FolderOpen, Volume2, VolumeX, Volume1,
  Play, Pause, SkipForward, SkipBack, Sun, SunDim, Keyboard, Type, Power, Lock,
  Moon, RotateCcw, LogOut, Headphones, Mic, MicOff, Lightbulb, Palette, Fan,
  Monitor, MonitorOff, Gamepad2, ChevronRight, ChevronLeft, Undo2, Layers, ListOrdered, ToggleLeft,
  Plus, Zap, Music, Wifi, Bluetooth, Camera, Image, Mail, MessageSquare,
  Calendar, Clock, Settings, Terminal, Search, Star, Heart, Home, Trash2,
  Download, Upload, Link, Bell, Sliders, Cpu, RefreshCw, Disc, Video, Tv, Speaker,
  ArrowUp, ArrowDown, Command, MousePointer, Clipboard, Save, Copy, Eye,
  Sparkles, Flame, Snowflake, Wind, Battery, Plug, Rocket, Coffee, Briefcase,
  Activity, CloudSun,
};

export const DECK_ICON_NAMES: string[] = Object.keys(DECK_ICONS);

// A deck key bound to a game usually points at its exe rather than a Start-Menu
// entry, and /shortcuts/icon takes either a targetId or an executable path.
const EXECUTABLE_PATH = /\.(?:exe|lnk|app)$/i;

/** The /shortcuts/icon target a slot's icon comes from: an explicit app icon, a launchApp's id, or an openFile path pointing at an executable. */
export function slotAppId(icon: DeckIcon | undefined, action: DeckAction | undefined): string | undefined {
  if (action?.type === 'launchApp') return action.appId || undefined;
  if (icon?.kind === 'app') return icon.value;
  if (action?.type === 'openFile' && EXECUTABLE_PATH.test(action.path)) return action.path;
  return undefined;
}

/**
 * The URL whose site icon a slot shows, or undefined when there is nothing
 * worth fetching. The inspector writes `url` on every keystroke with no
 * debounce, so anything short of a parseable absolute http(s) URL is rejected
 * here rather than spending a media-fetch permit on a half-typed host.
 */
export function slotSiteUrl(action: DeckAction | undefined): string | undefined {
  if (action?.type !== 'openUrl') return undefined;
  const url = action.url.trim();
  if (!url) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? url : undefined;
}

export type DeckCategory =
  | 'launch' | 'open' | 'volume' | 'media' | 'brightness' | 'keyboard' | 'text'
  | 'power' | 'audio' | 'nexus' | 'monitoring' | 'weather' | 'sequence' | 'toggle' | 'folder' | 'navigation'
  | 'streamdeck' | 'empty';

/** Maps an action to a visual category (drives the auto icon + color). */
export function deckCategory(action: DeckAction | undefined): DeckCategory {
  if (!action) return 'empty';
  switch (action.type) {
    case 'launchApp': return 'launch';
    case 'openFile':
    case 'openFolder':
    case 'openUrl': return 'open';
    case 'system':
      if (action.action.op === 'openSettings' || action.action.op === 'screenshot' || action.action.op === 'screenRecord' || action.action.op === 'taskManager') return 'open';
      if (action.action.op.startsWith('volume') || action.action.op === 'muteToggle') return 'volume';
      if (action.action.op.startsWith('media')) return 'media';
      return 'brightness';
    case 'hotkey':
    case 'hotkeySwitch': return 'keyboard';
    case 'text': return 'text';
    case 'monitorsOff':
    case 'power': return 'power';
    case 'audioOutput':
    case 'audioInput': return 'audio';
    case 'nexus': return 'nexus';
    case 'monitoring': return 'monitoring';
    case 'weather': return 'weather';
    case 'playAudio': return 'media';
    case 'sequence': return 'sequence';
    case 'toggle': return 'toggle';
    case 'page':
    case 'pageIndicator': return 'navigation';
    case 'deckBrightness':
    case 'deckSleep': return 'streamdeck';
    default: return 'empty';
  }
}

// Pre-picked accent per category ("colors based on function"). Stock buttons
// render a subtle tint from this; the user can override per slot.
const CATEGORY_COLOR: Record<DeckCategory, string> = {
  launch: '#64748b',     // slate
  open: '#64748b',
  volume: '#06b6d4',     // cyan
  media: '#22c55e',      // green
  brightness: '#f59e0b', // amber
  keyboard: '#8b5cf6',   // violet
  text: '#a855f7',       // purple
  power: '#ef4444',      // red
  audio: '#3b82f6',      // blue
  nexus: '#f97316',      // orange
  monitoring: '#4da3ff', // accent blue - matches the tile's default graph accent
  weather: '#0ea5e9',    // sky
  sequence: '#eab308',   // yellow
  toggle: '#14b8a6',     // teal
  folder: '#94a3b8',     // neutral
  navigation: '#6366f1', // indigo
  streamdeck: '#f43f5e', // rose
  empty: '#475569',
};

export function categoryColor(category: DeckCategory): string {
  return CATEGORY_COLOR[category];
}

/**
 * Resolve a toggle slot's displayed icon/color for one branch (on/off),
 * falling back to the branch action's auto icon/category color when the slot
 * has no explicit override. Shared by the live widget tile (driven off actual
 * on/off state) and the physical-deck key renderer (which pre-renders both
 * states up front).
 */
export function toggleBranchSlot(slot: DeckSlot, action: Extract<DeckAction, { type: 'toggle' }>, on: boolean): DeckSlot {
  const branch = on ? action.on : action.off;
  return {
    ...slot,
    icon: slot.icon ?? { kind: 'lucide', value: autoIconName(branch) },
    color: slot.color ?? categoryColor(deckCategory(branch)),
  };
}

// Default lucide icon name (key into DECK_ICONS) per action when no explicit
// icon is set. Sub-op aware for system/nexus/power so a fresh slot is meaningful.
export function autoIconName(action: DeckAction | undefined, isFolder = false): string {
  if (isFolder) return 'Folder';
  if (!action) return 'Plus';
  switch (action.type) {
    case 'launchApp': return 'AppWindow';
    case 'openFile': return 'FileText';
    case 'openFolder': return 'FolderOpen';
    case 'openUrl': return 'Globe';
    case 'system':
      switch (action.action.op) {
        case 'volumeUp': return 'Volume2';
        case 'volumeDown': return 'Volume1';
        case 'volumeSet': return 'Volume2';
        case 'muteToggle': return 'VolumeX';
        case 'mediaPlayPause': return 'Play';
        case 'mediaNext': return 'SkipForward';
        case 'mediaPrev': return 'SkipBack';
        case 'brightnessUp': return 'Sun';
        case 'brightnessDown': return 'SunDim';
        case 'brightnessSet': return 'Sun';
        case 'openSettings': return 'Settings';
        case 'screenshot': return 'Camera';
        case 'screenRecord': return 'Video';
        case 'taskManager': return 'Activity';
        default: return 'Sliders';
      }
    case 'hotkey': return 'Keyboard';
    case 'hotkeySwitch': return 'RefreshCw';
    case 'text': return 'Type';
    case 'monitorsOff': return 'MonitorOff';
    case 'power':
      switch (action.action) {
        case 'lock': return 'Lock';
        case 'sleep': return 'Moon';
        case 'shutdown': return 'Power';
        case 'restart': return 'RotateCcw';
        case 'logout': return 'LogOut';
        default: return 'Power';
      }
    case 'audioOutput': return 'Headphones';
    case 'audioInput': return 'Mic';
    case 'nexus':
      switch (action.action.op) {
        case 'rgbEffect': return 'Palette';
        case 'toggleWindow': return 'AppWindow';
        case 'lightingBrightness':
        case 'lightingPowerToggle':
        case 'lightingBrightnessStep':
        case 'lightingPreset': return 'Lightbulb';
        case 'fanProfile':
        case 'coolingPreset': return 'Fan';
        case 'y70Power':
        case 'y70Brightness':
        case 'y70Rotation': return 'Monitor';
        default: return 'Zap';
      }
    case 'monitoring': return 'Activity';
    case 'weather': return 'CloudSun';
    case 'playAudio': return 'Music';
    case 'sequence': return 'ListOrdered';
    case 'toggle': return 'ToggleLeft';
    case 'page':
      switch (action.op) {
        case 'prev': return 'ChevronLeft';
        case 'next': return 'ChevronRight';
        case 'goto': return 'Layers';
        default: return 'Layers';
      }
    case 'pageIndicator': return 'Layers';
    case 'deckBrightness':
      return action.op === 'down' ? 'SunDim' : 'Sun';
    case 'deckSleep': return 'Moon';
    default: return 'Plus';
  }
}

/**
 * Resolves a pageIndicator slot's displayed label to "currentPage/total"
 * (1-based) for rendering. Only affects the returned copy used for
 * display (DeckGrid cells, hardware key bitmaps) - never the persisted
 * config, so a user-typed label on the slot is superseded at render time,
 * not overwritten in storage.
 */
export function withPageIndicatorDisplay(slots: readonly DeckSlot[], page: number, pageCount: number): DeckSlot[] {
  // The indicator always shows its N/M label, regardless of the per-key title
  // default (which is off), so force its title on for the display slot.
  return slots.map(s => (s.action?.type === 'pageIndicator'
    ? { ...s, label: `${page + 1}/${pageCount}`, title: { ...s.title, show: true } }
    : s));
}
