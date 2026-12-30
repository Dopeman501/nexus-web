import { expect, test, type Page } from '@playwright/test';
import { homeSeed, Y70HomeHost } from './y70HomeFixture';

function seed() {
  const record = homeSeed();
  record.layout!.activePageId = 'home';
  record.layout!.pages[1].widgets.push(
    { id: 'a', type: 'stopwatch', size: '1x1', col: 0, row: 2 },
    { id: 'b', type: 'timer', size: '1x1', col: 2, row: 2 },
  );
  return new Y70HomeHost(record);
}

const position = (host: Y70HomeHost, id: string) => {
  const tile = host.record.layout!.pages[1].widgets.find(w => w.id === id)!;
  return [tile.col, tile.row, tile.size];
};

async function drag(page: Page, x: number, y: number, dx: number, dy: number) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 10 });
  await page.mouse.up();
}

test('Y70 setup moves a compact tile one cell down and stacks it below a sibling', async ({ page }) => {
  const host = seed();
  await host.attach(page);
  await host.editor(page);
  const frame = page.frameLocator('iframe[title="Panel simulator"]');
  const tile = frame.locator('[data-panel-widget-id="a"]');
  const second = frame.locator('[data-panel-widget-id="b"]');
  await expect(tile).toBeVisible();
  const firstBox = (await tile.boundingBox())!;
  const secondBox = (await second.boundingBox())!;
  const x = firstBox.x + firstBox.width / 2;
  const y = firstBox.y + firstBox.height / 2;
  await page.mouse.move(x, y);
  await expect(frame.locator('[data-freeform-widget="a"]')).toBeVisible();
  await page.mouse.down();
  await page.mouse.move(x + secondBox.x - firstBox.x, y + firstBox.height + 3, { steps: 10 });
  const grid = frame.locator('[data-panel-page-id="home"] [data-panel-grid]');
  await expect(grid).toHaveAttribute('data-compact-drag', 'true');
  await expect(grid.locator('[data-panel-drop-target="2:3"]')).toBeVisible();
  await page.mouse.up();
  await expect(grid).not.toHaveAttribute('data-compact-drag', 'true');
  await expect.poll(() => position(host, 'a')).toEqual([2, 3, '1x1']);
  expect(position(host, 'b')).toEqual([2, 2, '1x1']);
  await page.reload();
  await host.editor(page);
  await expect(tile).toHaveAttribute('data-panel-cell-row', '3');
  await expect(tile).toHaveAttribute('data-panel-cell-col', '2');
  await host.check();
});

test('Y70 kiosk moves the compact widget to an adjacent free cell', async ({ page }) => {
  const host = seed();
  await host.attach(page);
  await host.kiosk(page);
  const box = (await page.locator('[data-panel-widget-id="a"]').boundingBox())!;
  await drag(page, box.x + box.width / 2, box.y + box.height / 2, box.width + 8, 0);
  await expect.poll(() => position(host, 'a')).toEqual([1, 2, '1x1']);
  await expect(page.locator('[data-panel-widget-id="a"]')).toHaveAttribute('data-panel-cell-col', '1');
  await drag(page, box.x + 1.5 * box.width + 8, box.y + box.height / 2, 0, -box.height - 8);
  expect(position(host, 'a')).toEqual([1, 2, '1x1']);
  expect(position(host, 'clock-home')).toEqual([0, 0, '4x2']);
  await host.check();
});

test('Y70 compact corner still resizes by a deliberate corner drag', async ({ page }) => {
  const host = seed();
  await host.attach(page);
  await host.editor(page);
  const frame = page.frameLocator('iframe[title="Panel simulator"]');
  const tile = frame.locator('[data-panel-widget-id="a"]');
  await tile.hover();
  const corner = frame.locator('[data-freeform-widget="a"] [data-corner="br"]');
  await expect(corner).toHaveAttribute('data-room', 'true');
  const box = (await tile.boundingBox())!;
  const hit = (await corner.boundingBox())!;
  await drag(page, hit.x + hit.width / 2, hit.y + hit.height / 2, box.width + 3, box.height + 3);
  await expect.poll(() => position(host, 'a')).toEqual([0, 2, '2x2']);
  await host.check();
});

test.describe('Y70 touch', () => {
  test.use({ hasTouch: true });
  test('moves a compact tile after a hold without resizing it', async ({ page }) => {
    const host = seed();
    await host.attach(page);
    await host.kiosk(page);
    const tile = page.locator('[data-panel-widget-id="a"]');
    const box = (await tile.boundingBox())!;
    const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const client = await page.context().newCDPSession(page);
    try {
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      await expect(page.getByRole('button', { name: 'Resize', exact: true })).toBeVisible();
      for (let i = 1; i <= 8; i++) {
        const x = start.x + (box.width + 8) * i / 8;
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: start.y }] });
      }
      await expect(page.locator('[data-panel-drop-target="1:2"]')).toBeVisible();
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally {
      await client.detach();
    }
    await expect.poll(() => position(host, 'a')).toEqual([1, 2, '1x1']);
    await host.check();
  });
});
