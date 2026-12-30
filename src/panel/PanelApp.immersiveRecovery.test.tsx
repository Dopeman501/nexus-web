import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UiSettingsProvider } from '../hooks/useUiSettings';
import { PanelContent } from './PanelApp';
import type { PanelLayout, PanelWidget } from './types';

vi.mock('../hooks/useServiceStatus', async importOriginal => ({
  ...await importOriginal<typeof import('../hooks/useServiceStatus')>(),
  useServiceStatus: () => ({ state: 'online', ping: { platform: 'windows' } }),
}));

const clock = (id: string): PanelWidget => ({ id, type: 'clock', col: 0, row: 0, size: '4x2' });
const initial: PanelLayout = {
  surface: 'y70', layoutSchemaVersion: 2, homePageId: 'home', activePageId: 'home',
  immersiveOnLoadWidgetId: 'open',
  pages: ['first', 'home', 'away'].map(id => ({ id, widgets: [clock(id === 'home' ? 'open' : id)] })),
};
const close = () => screen.queryByLabelText('panel.immersive.close');

function mount() {
  const save = vi.fn();
  function view(layout: PanelLayout, hydrated = true, deviceId = 'panel') {
    return <UiSettingsProvider serviceOnline manageDom={false}>
      <PanelContent surface="y70" deviceId={deviceId} deviceTouch
        layoutState={{ layout, loaded: true, hydrated, setLayout: save }} />
    </UiSettingsProvider>;
  }
  const { rerender } = render(view(initial));
  expect(close()).toBeTruthy();
  const update = (...args: Parameters<typeof view>) => rerender(view(...args));
  const away = { ...initial, activePageId: 'away' };
  update(away);
  expect(close()).toBeTruthy();
  return { update, save, away };
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 550, 1920));
});
afterEach(async () => {
  await act(async () => {});
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Y70 immersive recovery', () => {
  it('releases the overlay and selects the actual Home after deletion during a close', () => {
    const { update, save, away } = mount();
    fireEvent.click(close()!);
    const deleted = { ...away, pages: away.pages.map(p => p.id === 'home' ? { ...p, widgets: [clock('sibling')] } : p) };
    update(deleted);
    expect(close()).toBeNull();
    expect(save).toHaveBeenCalledExactlyOnceWith({ ...deleted, activePageId: 'home' });
    update(initial);
    expect(close()).toBeNull();
  });

  it('keeps the open instance over moves, reordering, sibling removal and loading, then exits on replacement', () => {
    const { update, save, away } = mount();
    const moved = { ...away, pages: [{ id: 'away', widgets: [clock('open')] }, away.pages[0], { id: 'home', widgets: [] }] };
    update(moved);
    expect(close()).toBeTruthy();
    update({ ...away, pages: [] }, false);
    expect(save).not.toHaveBeenCalled();
    update(moved);
    expect(close()).toBeTruthy();
    const replaced = { ...moved, pages: [{ id: 'away', widgets: [{ ...clock('open'), type: 'calendar' }] }, ...moved.pages.slice(1)] };
    update(replaced);
    expect(close()).toBeNull();
    expect(save).toHaveBeenCalledExactlyOnceWith({ ...replaced, activePageId: 'home' });
  });

  it('uses the first real page when setup deletes Home with its open widget', () => {
    const { update, save, away } = mount();
    const pruned = { ...away, pages: away.pages.filter(p => p.id !== 'home') };
    update(pruned);
    expect(close()).toBeNull();
    expect(save).toHaveBeenCalledExactlyOnceWith({ ...pruned, activePageId: 'first' });
  });

  it('retires an old device even when its new namesake keeps the same widget id', () => {
    const { update, save, away } = mount();
    update(away, true, 'other');
    expect(close()).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });
});
