import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StopwatchWidget } from '../stopwatch/StopwatchWidget';
import { TimerWidget } from './TimerWidget';
import type { WidgetProps } from '../types';

const alarm = vi.fn();
vi.mock('../../../lib/i18n', () => ({
  useTranslation: () => ({ t: (key: string, params?: { unit: string }) => params ? `${key} ${params.unit}` : key }),
}));

const widget = (type: string, size: '1x1' | '2x2' = '1x1'): WidgetProps['widget'] =>
  ({ id: 'clock', type, size, col: 0, row: 0 });
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => fireEvent.click(button(name));

beforeEach(() => {
  vi.useFakeTimers();
  alarm.mockClear();
  vi.stubGlobal('Audio', class {
    muted = false;
    play() {
      if (!this.muted) alarm();
      return Promise.resolve();
    }
    pause() {}
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Compact time controls', () => {
  it('preserves hour selection when resizing a running countdown', () => {
    const view = render(<TimerWidget widget={widget('timer')} />);
    press('H 00');
    press('panel.widget.timer.decrease H');
    expect(button('H 23')).toBeEnabled();
    press('panel.stopwatch.start');
    view.rerender(<TimerWidget widget={{ ...widget('timer'), size: '4x2' }} />);
    press('panel.widget.timer.stop');
    press('panel.widget.timer.increase H');
    press('panel.widget.timer.decrease M');
    view.rerender(<TimerWidget widget={widget('timer')} />);
    expect(button('H 00')).toBeEnabled();
    expect(button('M 04')).toBeEnabled();
  });

  it('prevents a zero countdown and stops a running timer without an alarm', () => {
    render(<TimerWidget widget={widget('timer')} />);
    for (let i = 0; i < 5; i++) press('panel.widget.timer.decrease M');
    expect(button('panel.stopwatch.start')).toBeDisabled();
    press('panel.widget.timer.increase M');
    press('panel.stopwatch.start');
    press('panel.widget.timer.stop');
    act(() => { vi.advanceTimersByTime(61000); });
    expect(alarm).not.toHaveBeenCalled();
    expect(button('M 01')).toBeEnabled();
  });

  it('adjusts each field, pauses, survives resize and finishes once', () => {
    const view = render(<TimerWidget widget={widget('timer')} />);
    press('H 00');
    press('panel.widget.timer.increase H');
    press('panel.widget.timer.decrease H');
    press('M 05');
    press('panel.widget.timer.decrease M');
    press('S 00');
    press('panel.widget.timer.increase S');
    press('panel.stopwatch.start');
    press('panel.stopwatch.pause');
    act(() => { vi.advanceTimersByTime(241000); });
    expect(alarm).not.toHaveBeenCalled();
    press('panel.widget.timer.resume');
    view.rerender(<TimerWidget widget={widget('timer', '2x2')} />);
    act(() => { vi.advanceTimersByTime(241000); });
    expect(alarm).toHaveBeenCalledTimes(1);
    press('panel.stopwatch.reset');
    expect(button('panel.stopwatch.start')).toBeEnabled();
  });

  it('keeps stopwatch time and controls across size changes', () => {
    const view = render(<StopwatchWidget widget={widget('stopwatch')} />);
    expect(screen.getByRole('timer')).toBeInTheDocument();
    press('panel.stopwatch.start');
    act(() => { vi.advanceTimersByTime(1000); });
    view.rerender(<StopwatchWidget widget={widget('stopwatch', '2x2')} />);
    press('panel.stopwatch.pause');
    expect(button('panel.stopwatch.reset')).toBeEnabled();
    press('panel.stopwatch.reset');
    expect(button('panel.stopwatch.reset')).toBeDisabled();
  });
});
