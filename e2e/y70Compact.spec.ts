import { expect, test } from '@playwright/test';
import { backgroundPoint, homeSeed, Y70HomeHost } from './y70HomeFixture';

test.use({ hasTouch: true, serviceWorkers: 'block' });

const types = ['audio-trigger', 'monitors-off', 'benchmark', 'snake', 'blocks', 'stopwatch',
  'timer', 'diagnostics', 'deck', 'monitoring'] as const;

test('Y70 picker offers all ten one-cell previews and persists the selected metric tile', async ({ page }, info) => {
  const host = new Y70HomeHost();
  await host.attach(page);
  await host.kiosk(page);
  const point = await backgroundPoint(page, 'home');
  await page.mouse.click(point.x, point.y, { button: 'right' });
  await page.getByRole('button', { name: 'Add widget', exact: true }).tap();
  await page.getByLabel('1x1', { exact: true }).tap();
  const preview = (type: string) => page.locator(`[data-panel-catalog][data-panel-widget-id="${type}"]`);
  for (const type of types) {
    await expect(preview(type).locator('.panel-card[data-size="1x1"]')).toHaveCount(1);
  }
  await expect(preview('monitors-off').locator('button')).toBeDisabled();
  await expect(preview('deck').locator('[data-deck-slot-index]')).toHaveCount(1);
  await expect(preview('monitoring').getByText(/CPU Usage/i)).toHaveCount(1);
  const gauge = preview('monitoring').locator('[data-compact="true"]');
  await preview('monitoring').scrollIntoViewIfNeeded();
  await expect(gauge.getByText(/CPU Usage/i)).toBeInViewport();
  await expect(gauge.getByRole('img', { name: /%/ })).toBeInViewport();
  await expect(preview('monitoring').getByText(/Memory Usage/i)).toHaveCount(0);
  await preview('monitoring').screenshot({ path: info.outputPath('monitoring-preview.png') });
  await preview('monitoring').tap();
  await expect.poll(() => host.record.layout?.pages[1].widgets.find(w => w.type === 'monitoring')?.size).toBe('1x1');
  const metric = page.locator('[data-panel-page-id="home"] [data-widget-type="monitoring"]');
  await expect(metric.locator('[data-monitoring-slot-index]')).toHaveCount(1);
  await page.reload();
  await expect(metric.locator('[data-monitoring-slot-index="0"]')).toBeVisible();
  await expect(metric).toHaveAttribute('data-size', '1x1');
  await host.check();
});

test('compact live tiles fit the Y70 grid and time controls respond to touch', async ({ page }, info) => {
  const record = homeSeed();
  record.layout!.pages[1].widgets = types.filter(type => type !== 'deck').map((type, i) => ({
    id: type, type, size: '1x1', col: i % 4, row: Math.floor(i / 4),
    config: type === 'monitoring' ? { slot0_labelMode: 'custom', slot0_label: 'CPU Usage' } : undefined,
  }));
  const host = new Y70HomeHost(record);
  await host.attach(page);
  await host.kiosk(page);
  await page.setViewportSize({ width: 682, height: 2560 });
  const tile = (type: string) => page.locator(`[data-panel-page-id="home"] [data-widget-type="${type}"]`);
  for (const widget of record.layout!.pages[1].widgets) {
    const cell = tile(widget.type);
    await expect(cell).toBeVisible();
    await expect(cell).toHaveAttribute('data-size', '1x1');
    const overflow = await cell.evaluate(element => Array.from(element.querySelectorAll('button, [role="status"], [role="timer"]'))
      .filter(child => {
        const box = child.getBoundingClientRect();
        const parent = element.getBoundingClientRect();
        return box.right > parent.right + 1 || box.left < parent.left - 1 ||
          box.top < parent.top - 1 || box.bottom > parent.bottom + 1;
      }).map(child => ({ child: child.getBoundingClientRect().toJSON(), parent: element.getBoundingClientRect().toJSON() })));
    expect(overflow, widget.type).toEqual([]);
  }
  await expect(tile('monitoring').locator('[data-monitoring-slot-index]')).toHaveCount(1);
  await expect(tile('monitoring').locator('[data-monitoring-slot-index]').getByText(/cpu.usage/i)).toBeInViewport();
  await page.screenshot({ path: info.outputPath('compact.png'), clip: { x: 0, y: 0, width: 682, height: 550 } });
  await tile('timer').getByRole('button', { name: 'S 00' }).tap();
  await tile('timer').getByRole('button', { name: 'Increase S' }).tap();
  await expect(tile('timer').getByRole('button', { name: 'S 01' })).toBeVisible();
  await tile('timer').getByRole('button', { name: 'Start' }).tap();
  await expect(tile('timer').getByRole('button', { name: 'Pause' })).toBeVisible();
  await tile('timer').getByRole('button', { name: 'Stop' }).tap();
  await tile('stopwatch').getByRole('button', { name: 'Start' }).tap();
  await tile('stopwatch').getByRole('button', { name: 'Pause' }).tap();
  await expect(tile('stopwatch').getByRole('button', { name: 'Reset' })).toBeEnabled();
  await host.check();
});
