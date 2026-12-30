import { describe, it, expect } from 'vitest';
import { autoIconName, deckCategory, DECK_ICONS, slotAppId, slotSiteUrl } from './deckIcons';
import { fitToGrid } from './deckLayout';
import type { DeckAction } from './types';

describe('a one-key Deck preserves the action and its identifying glyph', () => {
  const cases: [DeckAction, string, string][] = [
    [{ type: 'monitorsOff' }, 'power', 'MonitorOff'],
    [{ type: 'power', action: 'lock' }, 'power', 'Lock'],
    [{ type: 'power', action: 'sleep' }, 'power', 'Moon'],
    [{ type: 'power', action: 'shutdown' }, 'power', 'Power'],
    [{ type: 'power', action: 'restart' }, 'power', 'RotateCcw'],
    [{ type: 'power', action: 'logout' }, 'power', 'LogOut'],
    [{ type: 'nexus', action: { op: 'y70Power' } }, 'nexus', 'Monitor'],
    [{ type: 'nexus', action: { op: 'y70Brightness' } }, 'nexus', 'Monitor'],
    [{ type: 'nexus', action: { op: 'y70Rotation' } }, 'nexus', 'Monitor'],
    [{ type: 'nexus', action: { op: 'fanProfile' } }, 'nexus', 'Fan'],
    [{ type: 'nexus', action: { op: 'lightingBrightness' } }, 'nexus', 'Lightbulb'],
    [{ type: 'nexus', action: { op: 'rgbEffect' } }, 'nexus', 'Palette'],
    [{ type: 'system', action: { op: 'volumeUp' } }, 'volume', 'Volume2'],
    [{ type: 'system', action: { op: 'volumeDown' } }, 'volume', 'Volume1'],
    [{ type: 'system', action: { op: 'volumeSet' } }, 'volume', 'Volume2'],
    [{ type: 'system', action: { op: 'muteToggle' } }, 'volume', 'VolumeX'],
    [{ type: 'system', action: { op: 'mediaPlayPause' } }, 'media', 'Play'],
    [{ type: 'system', action: { op: 'mediaNext' } }, 'media', 'SkipForward'],
    [{ type: 'system', action: { op: 'mediaPrev' } }, 'media', 'SkipBack'],
    [{ type: 'system', action: { op: 'brightnessUp' } }, 'brightness', 'Sun'],
    [{ type: 'system', action: { op: 'brightnessDown' } }, 'brightness', 'SunDim'],
    [{ type: 'system', action: { op: 'brightnessSet' } }, 'brightness', 'Sun'],
    [{ type: 'system', action: { op: 'openSettings' } }, 'open', 'Settings'],
    [{ type: 'system', action: { op: 'screenshot' } }, 'open', 'Camera'],
    [{ type: 'system', action: { op: 'screenRecord' } }, 'open', 'Video'],
    [{ type: 'system', action: { op: 'taskManager' } }, 'open', 'Activity'],
    [{ type: 'text', text: 'test' }, 'text', 'Type'],
    [{ type: 'hotkey', keys: 'ctrl+a' }, 'keyboard', 'Keyboard'],
    [{ type: 'hotkeySwitch', keysA: 'a', keysB: 'b' }, 'keyboard', 'RefreshCw'],
    [{ type: 'audioOutput', deviceId: 'a' }, 'audio', 'Headphones'],
    [{ type: 'audioInput', deviceId: 'b' }, 'audio', 'Mic'],
    [{ type: 'weather' }, 'weather', 'CloudSun'],
    [{ type: 'monitoring', category: 'cpu', sensor: 'x', style: 'number' }, 'monitoring', 'Activity'],
    [{ type: 'openUrl', url: 'https://example.com' }, 'open', 'Globe'],
    [{ type: 'openFile', path: 'file.txt' }, 'open', 'FileText'],
    [{ type: 'openFolder', path: 'folder' }, 'open', 'FolderOpen'],
  ];
  it.each(cases)('uses %j as %s with %s', (action, category, glyph) => {
    const deck = { pages: [{ slots: [{ action }, { label: 'hidden' }] }] };
    const compact = fitToGrid({ cols: 2, rows: 2, deck }, { cols: 1, rows: 1, kind: 'widget' });
    expect(compact.pages).toEqual([{ slots: [{ action }] }]);
    expect(deck.pages[0].slots).toHaveLength(2);
    expect(deckCategory(action)).toBe(category);
    expect(autoIconName(action)).toBe(glyph);
    expect(DECK_ICONS[glyph]).toBeDefined();
  });
});

describe('slotAppId', () => {
  it('takes a launchApp binding', () => {
    expect(slotAppId(undefined, { type: 'launchApp', appId: 'Steam' })).toBe('Steam');
  });

  it('takes an openFile path only when it points at an executable', () => {
    const exe: DeckAction = { type: 'openFile', path: 'C:\\Games\\Hades\\Hades.exe' };
    expect(slotAppId(undefined, exe)).toBe('C:\\Games\\Hades\\Hades.exe');
    expect(slotAppId(undefined, { type: 'openFile', path: 'C:\\docs\\notes.txt' })).toBeUndefined();
  });

  it('keeps the action ahead of an explicit app icon, as the inline expression did', () => {
    expect(slotAppId({ kind: 'app', value: 'Discord' }, { type: 'launchApp', appId: 'Steam' })).toBe('Steam');
    expect(slotAppId({ kind: 'app', value: 'Discord' }, undefined)).toBe('Discord');
  });

  it('has no target for an unbound app or a non-file action', () => {
    expect(slotAppId(undefined, { type: 'launchApp', appId: '' })).toBeUndefined();
    expect(slotAppId(undefined, { type: 'openUrl', url: 'https://example.com' })).toBeUndefined();
    expect(slotAppId(undefined, undefined)).toBeUndefined();
  });
});

describe('slotSiteUrl', () => {
  it('takes an openUrl action', () => {
    expect(slotSiteUrl({ type: 'openUrl', url: 'https://example.com' })).toBe('https://example.com');
  });

  it('has no url for a blank or non-url action', () => {
    expect(slotSiteUrl({ type: 'openUrl', url: '  ' })).toBeUndefined();
    expect(slotSiteUrl({ type: 'launchApp', appId: 'Steam' })).toBeUndefined();
    expect(slotSiteUrl(undefined)).toBeUndefined();
  });

  it('rejects a half-typed url so the inspector cannot fetch per keystroke', () => {
    for (const partial of ['h', 'http', 'https:/', 'example', 'example.com']) {
      expect(slotSiteUrl({ type: 'openUrl', url: partial })).toBeUndefined();
    }
  });

  it('rejects a non-http scheme', () => {
    expect(slotSiteUrl({ type: 'openUrl', url: 'steam://rungameid/440' })).toBeUndefined();
    expect(slotSiteUrl({ type: 'openUrl', url: 'file:///c:/x.html' })).toBeUndefined();
  });

  it('trims surrounding whitespace off the url it returns', () => {
    expect(slotSiteUrl({ type: 'openUrl', url: '  https://example.com  ' })).toBe('https://example.com');
  });
});
