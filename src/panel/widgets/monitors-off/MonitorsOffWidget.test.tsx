import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PanelRestrictedProvider } from '../../engine/PanelRestrictedContext';
import { PanelPreviewProvider } from '../common/PanelPreviewContext';
import { appAvailableForSurface, getCatalogEntries, lookupApp } from '../registry';
import type { WidgetProps } from '../types';
import { MonitorsOffWidget } from './MonitorsOffWidget';
import en from '../../../locales/en.json';

vi.mock('../../../lib/i18n', () => ({ useTranslation: () => ({ t: (key: string) => (en as Record<string, string>)[key] ?? key }) }));

const props: WidgetProps = {
  widget: { type: 'monitors-off', id: 'tile', size: '2x2', col: 0, row: 0 },
  surface: 'y70', deviceId: 'y70-record',
};
const button = () => screen.getByRole('button', { name: 'Turn off all monitors' });
const host = new EventTarget();
const post = vi.fn();
const reply = (requestId: number, accepted: boolean) => act(() => {
  host.dispatchEvent(new MessageEvent('message', { data: { type: 'nexus.panel.monitorsOffResult', requestId, accepted } }));
});

beforeEach(() => {
  vi.useFakeTimers();
  post.mockReset();
  window.history.replaceState(null, '', '/panel/y70-record?displayHz=60');
  vi.stubGlobal('chrome', { webview: Object.assign(host, { postMessage: post }) });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  window.history.replaceState(null, '', '/');
});

describe('Monitors Off', () => {
  it('uses a single labelled icon in a compact cell and shows retry on rejection', () => {
    render(<MonitorsOffWidget {...props} widget={{ ...props.widget, size: '1x1' }} />);
    expect(button().textContent).toBe('');
    fireEvent.click(button());
    expect(post).toHaveBeenCalledTimes(1);
    reply(post.mock.calls[0][0].requestId, false);
    expect(screen.getByRole('alert')).toHaveTextContent('Retry');
  });

  it('is offered only to the local Y70', () => {
    const app = lookupApp('monitors-off')!;
    expect(getCatalogEntries()).toContainEqual(['monitors-off', app]);
    expect(app.meta.sizes).toEqual(['2x2', '4x2']);
    expect(appAvailableForSurface(app.meta, 'y70')).toBe(true);
    expect(appAvailableForSurface(app.meta, 'y70', { remote: true })).toBe(false);
    for (const surface of ['desktop', 'phone', 'monitor', 'q60', 'lcd-round'] as const) {
      expect(appAvailableForSurface(app.meta, surface, { deviceTouch: true })).toBe(false);
    }
  });

  it('sends one request on activation and ignores unrelated acknowledgements', () => {
    render(<MonitorsOffWidget {...props} />);
    fireEvent.pointerDown(button());
    expect(post).not.toHaveBeenCalled();
    fireEvent.click(button());
    fireEvent.click(button());
    const { requestId } = post.mock.calls[0][0];
    expect(post).toHaveBeenCalledExactlyOnceWith({ type: 'nexus.panel.monitorsOff', requestId: expect.any(Number) });
    reply(requestId + 1, true);
    expect(button()).toBeDisabled();
    reply(requestId, true);
    expect(button()).toBeEnabled();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps previews, restricted panels, other surfaces and non-kiosk pages inert', () => {
    const view = render(<PanelPreviewProvider value><MonitorsOffWidget {...props} /></PanelPreviewProvider>);
    const check = () => {
      expect(button()).toBeDisabled();
      fireEvent.click(button());
      expect(post).not.toHaveBeenCalled();
    };
    check();
    view.rerender(<MonitorsOffWidget {...props} editorPreview />);
    check();
    view.rerender(<PanelRestrictedProvider value><MonitorsOffWidget {...props} /></PanelRestrictedProvider>);
    check();
    view.rerender(<MonitorsOffWidget {...props} surface="monitor" />);
    check();
    view.rerender(<MonitorsOffWidget {...props} deviceId={undefined} />);
    check();
    window.history.replaceState(null, '', '/panel?simulator=1');
    view.rerender(<MonitorsOffWidget {...props} />);
    check();
    window.history.replaceState(null, '', '/panel/y70-record');
    vi.stubGlobal('chrome', undefined);
    view.rerender(<MonitorsOffWidget {...props} />);
    check();
  });

  it('allows a fresh tap after rejection or a missing reply without retrying', () => {
    render(<MonitorsOffWidget {...props} />);
    fireEvent.click(button());
    reply(post.mock.calls[0][0].requestId, false);
    expect(screen.getByRole('alert')).toHaveTextContent('Retry');
    fireEvent.click(button());
    act(() => { vi.advanceTimersByTime(3000); });
    expect(post.mock.calls.filter(([msg]) => msg.type === 'nexus.panel.monitorsOff')).toHaveLength(2);
    expect(post).toHaveBeenLastCalledWith({ type: 'nexus.panel.cancelMonitorsOff', requestId: post.mock.calls[1][0].requestId });
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(button()).toBeEnabled();
  });

  it('recovers when WebView2 rejects the post before it reaches the kiosk', () => {
    post.mockImplementationOnce(() => { throw new Error('WebView2 closed'); });
    render(<MonitorsOffWidget {...props} />);
    fireEvent.click(button());
    expect(screen.getByRole('alert')).toHaveTextContent('Retry');
    expect(button()).toBeEnabled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('releases its listener and deadline when the tile disappears', () => {
    const remove = vi.spyOn(host, 'removeEventListener');
    const view = render(<MonitorsOffWidget {...props} />);
    fireEvent.click(button());
    view.unmount();
    expect(post).toHaveBeenLastCalledWith({ type: 'nexus.panel.cancelMonitorsOff', requestId: post.mock.calls[0][0].requestId });
    expect(remove).toHaveBeenCalledWith('message', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
    remove.mockRestore();
  });
});
