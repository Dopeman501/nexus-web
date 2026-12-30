import { expect, test } from '@playwright/test';
import { backgroundPoint, homeSeed, Y70HomeHost } from './y70HomeFixture';

test.use({ hasTouch: true, serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const requests: number[] = [];
    const webview = Object.assign(new EventTarget(), {
      postMessage(message: { type: string; requestId: number }) {
        if (message.type !== 'nexus.panel.monitorsOff') return;
        requests.push(message.requestId);
        const data = { type: 'nexus.panel.monitorsOffResult', requestId: message.requestId, accepted: true };
        webview.dispatchEvent(new MessageEvent('message', { data }));
      },
    });
    Object.assign(window, { monitorRequests: requests, chrome: { webview } });
  });
});

test('Y70 adds Monitors Off and sends one request only on a tap', async ({ page }, info) => {
  const host = new Y70HomeHost(homeSeed());
  await host.attach(page);
  const requests = () => page.evaluate(() => Reflect.get(window, 'monitorRequests') as number[]);
  await host.kiosk(page);
  const point = await backgroundPoint(page, 'home');
  await page.mouse.click(point.x, point.y, { button: 'right' });
  await page.getByRole('button', { name: 'Add widget', exact: true }).tap();
  const preview = page.locator('[data-panel-catalog][data-panel-widget-id="monitors-off"]');
  await expect(preview.locator('button')).toBeDisabled();
  await preview.tap();
  await expect(preview).toHaveCount(0);
  const button = page.locator('[data-panel-page-id="home"]').getByRole('button', { name: 'Turn off all monitors', exact: true });
  await expect(button).toBeEnabled();
  await expect.poll(() => host.record.layout?.pages[1].widgets.some(w => w.type === 'monitors-off')).toBe(true);
  expect(await requests()).toEqual([]);

  const bounds = await button.boundingBox();
  expect(bounds!.width).toBeGreaterThanOrEqual(44);
  expect(bounds!.height).toBeGreaterThanOrEqual(44);
  await button.screenshot({ path: info.outputPath('monitors-off.png') });
  await button.tap();
  await expect.poll(requests).toHaveLength(1);
  await expect(button).toBeEnabled();

  const client = await page.context().newCDPSession(page);
  const center = { x: bounds!.x + bounds!.width / 2, y: bounds!.y + bounds!.height / 2 };
  try {
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [center] });
    await expect(page.getByRole('button', { name: 'Remove', exact: true })).toBeVisible();
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await client.detach();
  }
  expect(await requests()).toHaveLength(1);
  await host.check();
});

test('the wide tile fits on the Y70 and is inactive in the dashboard simulator', async ({ page }, info) => {
  const record = homeSeed();
  record.layout!.pages[1].widgets = [{ id: 'wide', type: 'monitors-off', size: '4x2', col: 0, row: 0 }];
  const host = new Y70HomeHost(record);
  await host.attach(page);
  await host.kiosk(page);
  const button = page.getByRole('button', { name: 'Turn off all monitors', exact: true });
  await expect(button).toBeEnabled();
  await expect(button).toHaveCSS('color', 'rgb(245, 245, 245)');
  await button.screenshot({ path: info.outputPath('monitors-off-wide.png') });
  const bounds = await button.boundingBox();
  expect(bounds!.width).toBeGreaterThan(bounds!.height);
  await page.setViewportSize({ width: 1600, height: 1050 });
  await host.editor(page);
  const simulator = page.frameLocator('iframe[title="Panel simulator"]');
  await expect(simulator.getByRole('button', { name: 'Turn off all monitors', exact: true })).toBeDisabled();
  await host.check();
});
