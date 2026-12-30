import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SnakeWidget } from '../snake/SnakeWidget';
import { BlocksWidget } from '../blocks/BlocksWidget';
import { BenchmarkWidget } from './BenchmarkWidget';
import type { WidgetProps } from '../types';
import { PanelGenericDisplayProvider } from '../common/PanelDisplayBoundContext';
import { useIsLandscape } from '../../device/panelPhone';

const history = vi.hoisted(() => vi.fn((): { latest: object | null } => ({ latest: null })));
vi.mock('../../../hooks/useBenchmarkHistory', () => ({ useBenchmarkHistory: history }));
vi.mock('./BenchmarkChip', () => ({ BenchmarkChip: () => null }));
vi.mock('../../../lib/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../../device/panelPhone', () => ({ useIsLandscape: vi.fn(() => false) }));

describe('Compact launch tiles', () => {
  it('shows the latest score at all sizes and retains the larger breakdown', () => {
    const latest = { composite: 123.5, timestamp: Date.now() - 120000, cpu: 40, gpu: 20, ram: 30, storage: 10 };
    history.mockReturnValue({ latest });
    const widget: WidgetProps['widget'] = { id: 'tile', type: 'benchmark', size: '1x1', col: 0, row: 0 };
    const view = render(<BenchmarkWidget widget={widget} />);
    expect(screen.getByText('124')).toBeInTheDocument();
    expect(screen.queryByText('40')).toBeNull();
    view.rerender(<BenchmarkWidget widget={{ ...widget, size: '4x2' }} />);
    expect(screen.getByText('40')).toBeInTheDocument();
    history.mockReset();
  });

  it.each([
    { type: 'snake', Component: SnakeWidget },
    { type: 'blocks', Component: BlocksWidget },
  ])('preserves orientation and display restrictions for $type', ({ type, Component }) => {
    const widget: WidgetProps['widget'] = { id: 'tile', type, size: '1x1', col: 0, row: 0 };
    vi.mocked(useIsLandscape).mockReturnValueOnce(true);
    const view = render(<Component widget={widget} surface="y70" />);
    expect(screen.getByRole('status')).toHaveTextContent(`panel.widget.${type}.rotatePrompt`);
    view.rerender(<PanelGenericDisplayProvider value><Component widget={widget} surface="monitor" /></PanelGenericDisplayProvider>);
    expect(screen.getByRole('status')).toHaveTextContent('panel.widget.unavailableOnDisplay');
  });

  it.each([
    { type: 'snake', Component: SnakeWidget, name: 'panel.widget.snake' },
    { type: 'blocks', Component: BlocksWidget, name: 'panel.widget.blocks' },
    { type: 'benchmark', Component: BenchmarkWidget, name: 'benchmark.start' },
  ])('leaves $type launch to the tile gesture', ({ type, Component, name }) => {
    const widget: WidgetProps['widget'] = { id: 'tile', type, size: '1x1', col: 0, row: 0 };
    const open = vi.fn();
    render(<Component widget={widget} surface="y70" onEnterImmersive={open} />);
    expect(screen.getByRole('img', { name })).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });

  it.each([
    { type: 'snake', Component: SnakeWidget },
    { type: 'blocks', Component: BlocksWidget },
  ])('keeps the larger $type play label', ({ type, Component }) => {
    const widget: WidgetProps['widget'] = { id: 'tile', type, size: '2x2', col: 0, row: 0 };
    render(<Component widget={widget} />);
    expect(screen.getByText(`panel.widget.${type}.play`)).toBeInTheDocument();
  });
});
