import { expect, test } from '@playwright/test';
import { homeSeed, Y70HomeHost } from './y70HomeFixture';

test.use({ hasTouch: true, serviceWorkers: 'block' });

test('Y70 edits one Deck key under System, persists it, and sends only a direct kiosk tap', async ({ page }, info) => {
  const seed = homeSeed();
  seed.layout!.activePageId = 'home';
  seed.layout!.pages[1].widgets = [{ id: 'single', type: 'deck', size: '1x1', col: 0, row: 0 }];
  const host = new Y70HomeHost(seed);
  const writes: unknown[] = [];
  const requests: number[] = [];
  await page.exposeFunction('recordMonitorPress', (id: number) => requests.push(id));
  await page.addInitScript(() => {
    const webview = Object.assign(new EventTarget(), {
      postMessage(message: { type: string; requestId: number }) {
        if (message.type !== 'nexus.panel.monitorsOff') return;
        void Reflect.get(window, 'recordMonitorPress')(message.requestId);
        const data = { type: 'nexus.panel.monitorsOffResult', requestId: message.requestId, accepted: true };
        webview.dispatchEvent(new MessageEvent('message', { data }));
      },
    });
    Object.assign(window, { chrome: { webview } });
  });
  await host.attach(page);
  await page.route('**/deck/instances/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    expect(decodeURIComponent(url.pathname)).toBe('/deck/instances/widget:single');
    if (request.method() === 'PUT') writes.push(request.postDataJSON());
    else {
      expect(url.searchParams.get('cols')).toBe('1');
      expect(url.searchParams.get('rows')).toBe('1');
    }
    const instance = { mode: 'custom', ...(writes.at(-1) ?? {}) };
    await route.fulfill({ json: { instance } });
  });
  await page.setViewportSize({ width: 1600, height: 1050 });
  await host.editor(page);
  const simulator = page.frameLocator('iframe[title="Panel simulator"]');
  await simulator.locator('[data-panel-widget-id="single"]').click();
  const off = page.getByRole('option', { name: 'Monitors Off', exact: true });
  await expect(off).toBeVisible();
  await expect(page.getByRole('option', { name: 'Power', exact: true })).toBeVisible();
  expect(writes).toHaveLength(0);
  await off.click();
  await expect.poll(() => writes).toEqual([{ singleKey: { action: { type: 'monitorsOff' } } }]);
  await page.locator('[data-widget-type="deck"] [data-deck-slot-index="0"]').first().click();
  expect(requests).toHaveLength(0);

  await host.kiosk(page);
  const cell = page.locator('[data-panel-page-id="home"] [data-deck-slot-index]');
  await expect(cell).toHaveCount(1);
  await expect(cell).toHaveAccessibleName('Monitors Off');
  await expect(cell).toBeEnabled();
  await cell.screenshot({ path: info.outputPath('deck-single-monitors-off.png') });
  await cell.tap();
  await expect.poll(() => requests).toHaveLength(1);
  await expect(cell).toBeEnabled();
  expect(writes).toHaveLength(1);
  await host.check();
});
