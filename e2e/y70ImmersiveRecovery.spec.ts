import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { homeSeed, Y70HomeHost } from './y70HomeFixture';

test.use({ hasTouch: true, serviceWorkers: 'block' });

const close = (page: Page) => page.getByRole('button', { name: 'Close immersive view' });
const tile = (page: Page, id: string) => page.locator(`[data-panel-widget-id="${id}"]`);

async function verifyHome(page: Page, host: Y70HomeHost) {
  await expect(close(page)).toHaveCount(0);
  await expect(page.locator('[data-panel-page-id="home"]')).toHaveAttribute('aria-hidden', 'false');
  await expect.poll(() => host.record.layout?.activePageId).toBe('home');
  await tile(page, 'clock-home').tap();
  await expect(close(page)).toBeVisible();
  await expect(page.locator('[role="dialog"][data-entered="true"]').filter({ has: close(page) })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(close(page)).toHaveCount(0);
  await host.check();
}

for (const prune of [false, true]) {
  test(`setup deletes an open widget and ${prune ? 'prunes' : 'retains'} its page`, async ({ page, context }) => {
    const seed = homeSeed();
    if (!prune) seed.layout!.pages[2].widgets.push({ id: 'sibling', type: 'clock', size: '4x2', col: 0, row: 2 });
    const host = new Y70HomeHost(seed);
    const kiosk = await host.attach(page);
    await host.kiosk(page);
    host.navigate('away');
    await expect(page.locator('[data-panel-page-id="away"]')).toHaveAttribute('aria-hidden', 'false');
    await tile(page, 'clock-away').tap();
    await expect(close(page)).toBeVisible();

    const setup = await context.newPage();
    await setup.setViewportSize({ width: 1600, height: 1050 });
    await host.attach(setup);
    await host.editor(setup);
    const simulator = setup.frameLocator('iframe[title="Panel simulator"]');
    await simulator.locator('[data-panel-widget-id="clock-away"]').click();
    await setup.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect.poll(() => host.record.layout?.pages.flatMap(p => p.widgets).some(w => w.id === 'clock-away')).toBe(false);
    expect(host.record.layout?.pages.some(p => p.id === 'away')).toBe(!prune);
    kiosk.changed();
    await verifyHome(page, host);
    expect(host.record.layout?.pages.flatMap(p => p.widgets).map(w => w.id)).toEqual(
      prune ? ['clock-first', 'clock-home'] : ['clock-first', 'clock-home', 'sibling']);
  });
}

for (const signal of ['prefs', 'reconnect'] as const) {
  test(`an immersive-on-load widget removed during ${signal} releases the kiosk`, async ({ page }) => {
    const seed = homeSeed();
    seed.layout!.immersiveOnLoadWidgetId = 'clock-home';
    const host = new Y70HomeHost(seed);
    const kiosk = await host.attach(page);
    await host.kiosk(page);
    await expect(close(page)).toBeVisible();
    if (signal === 'reconnect') kiosk.disconnect();
    host.state.record = { ...host.record, layout: {
      ...host.record.layout!, activePageId: 'away', immersiveOnLoadWidgetId: undefined,
      pages: seed.layout!.pages.map(p => p.id === 'home'
        ? { ...p, widgets: [{ ...p.widgets[0], id: 'new-clock' }] } : p),
    } };
    if (signal === 'prefs') host.bus.send('prefs', { revision: 2 });
    await expect(close(page)).toHaveCount(0, { timeout: 12000 });
    await expect.poll(() => host.record.layout?.activePageId).toBe('home');
    await tile(page, 'new-clock').tap();
    await expect(close(page)).toBeVisible();
    await host.check();
  });
}

for (const order of ['registry', 'layout'] as const) {
  test(`a ${order}-first SDK uninstall releases the Y70 and preserves the pruned layout`, async ({ page }) => {
    const seed = homeSeed();
    const listing = { id: 'example.immersive', name: 'Fixture', version: '1.0.0', surfaces: ['y70'],
      runtime: 'sdk', sizes: ['4x2'], defaultSize: '4x2', capabilities: {}, source: 'user', immersive: true };
    seed.layout!.pages[2].widgets = [{ ...seed.layout!.pages[2].widgets[0], type: 'app:' + listing.id }];
    const host = new Y70HomeHost(seed);
    const kiosk = await host.attach(page);
    let installed = true;
    await page.route('http://localhost:9400/apps-api/installed', route =>
      route.fulfill({ json: { apps: installed ? [listing] : [] } }));
    await page.route('http://localhost:9400/apps-api/installed/example.immersive/code-session', route =>
      route.fulfill({ json: { baseUrl: '/apps-api/code/fixture', expiresInSeconds: 60 } }));
    await page.route('http://localhost:9400/apps-api/instance/clock-away/used', route =>
      route.fulfill({ json: { ok: true } }));
    await page.route('http://localhost:9400/apps-api/code/fixture/widget.mjs', route =>
      route.fulfill({ path: resolve('e2e-sandbox/fixtures/com.hellonexus.timer/widget.mjs'), contentType: 'text/javascript' }));
    await host.kiosk(page);
    host.navigate('away');
    await expect(page.locator('[data-panel-page-id="away"]')).toHaveAttribute('aria-hidden', 'false');
    await tile(page, 'clock-away').tap();
    await expect(close(page)).toBeVisible();
    const uninstall = () => {
      installed = false;
      host.bus.send('apps/changed', { revision: 2 });
    };
    if (order === 'registry') {
      uninstall();
      await expect(close(page)).toHaveCount(0);
      await expect(page.locator('[data-panel-page-id="home"]')).toHaveAttribute('aria-hidden', 'false');
      expect(host.record.layout?.activePageId).toBe('away');
    }
    host.state.record = { ...host.record, layout: { ...host.record.layout!, pages: seed.layout!.pages.slice(0, 2) } };
    kiosk.changed();
    if (order === 'layout') {
      await expect(close(page)).toHaveCount(0);
      uninstall();
    }
    await verifyHome(page, host);
    expect(host.record.layout?.pages).toEqual(seed.layout!.pages.slice(0, 2));
  });
}
