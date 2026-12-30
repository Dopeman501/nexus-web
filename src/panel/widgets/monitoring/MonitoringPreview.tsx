import { useMemo } from 'react';
import { widgetLayoutSize } from '../../types';
import type { WidgetProps } from '../types';
import { GAUGE_DESIGNS } from './gauges';
import type { GaugeDesignKey, GaugeProps } from './gauges';
import { defaultSlotDesign, designFillsRoundFrame } from './perfSlots';
import type { DeviceKey } from './perfSlots';
import { prefixedSensorLabel } from './sensorNames';
import { getPanelSensorHist } from '../../../lib/monitoringStore';
import { PERF_HISTORY_SAMPLES } from '../common/panelHistoryConfig';
import styles from './MonitoringWidget.module.scss';

interface PreviewSlot {
  device: DeviceKey;
  // Summary sensor id, keyed to the live panel history buffer
  // (`${device}::${id}`) so the preview reuses real telemetry when present.
  sensor: string;
  // Gauge label (the summary sensor's display name).
  label: string;
  // Center value the synthetic walk hovers around (percent) and its swing
  // amplitude.
  base: number;
  swing: number;
  // Per-sample chance of a sharp transient spike, so a CPU line reads busy
  // instead of a gentle sine. 0 = smooth mean-reverting walk.
  spike?: number;
}

// CPU usage and memory usage in their default designs - the two side-by-side
// gauges that fill the 4x2 picker tile.
const PREVIEW_SLOTS: PreviewSlot[] = [
  { device: 'quick', sensor: 'summary/cpu-usage',    label: 'CPU Usage',    base: 40, swing: 22, spike: 0.24 },
  { device: 'quick', sensor: 'summary/memory-usage', label: 'Memory Usage', base: 63, swing: 3 },
];

// Frozen, mean-reverting wiggle around `base` (so the line looks organic but
// the value stays near a believable percentage). Generated once per mount, so
// the preview never moves.
function synthHistory(base: number, swing: number, spike = 0): number[] {
  const out: number[] = [];
  let v = base;
  for (let i = 0; i < PERF_HISTORY_SAMPLES; i++) {
    v += (base - v) * 0.16 + (Math.random() - 0.5) * swing;
    // Occasional sharp transient (mostly upward) that the mean-reversion then
    // pulls back down over the next few samples, giving a spiky CPU profile.
    if (spike && Math.random() < spike) {
      v += Math.random() * 46 - 10;
    }
    v = Math.max(4, Math.min(98, v));
    out.push(Math.round(v));
  }
  return out;
}

function buildGauge(slot: PreviewSlot, design: GaugeDesignKey) {
  // Reuse the last ~30 s of real telemetry the live panel buffered, falling
  // back to a synthetic walk when the catalog opens before enough samples exist.
  const live = getPanelSensorHist(`${slot.device}::${slot.sensor}`);
  const history = live.length >= 30
    ? live.slice(-PERF_HISTORY_SAMPLES).map(v => Math.round(v))
    : synthHistory(slot.base, slot.swing, slot.spike);
  const percent = Math.max(0, Math.min(100, history[history.length - 1] ?? slot.base));
  const props: GaugeProps = {
    value: percent,
    rawValue: percent,
    formatted: `${Math.round(percent)}%`,
    label: prefixedSensorLabel(slot.device, slot.label),
    history,
    maxValue: 100,
    historyDomain: [0, 100],
  };
  return { key: `${slot.device}-${slot.sensor}`, design, props };
}

// Static, non-animated monitoring tile for the add-widget catalog. Builds its
// gauge data once on mount (no live sensor subscription) so the preview stays
// frozen and looks populated.
export function MonitoringPreview({ widget }: WidgetProps) {
  const size = widgetLayoutSize(widget.size);
  // A 2x2 defaults to one gauge (two sensors there need a picked split), so the
  // catalog shows one sensor. Larger tiles keep the CPU+memory pair.
  const solo = size === '2x2' || size === '1x1';
  const slots = useMemo(
    () => (solo ? PREVIEW_SLOTS.slice(0, 1) : PREVIEW_SLOTS)
      .map((slot, i) => buildGauge(slot, defaultSlotDesign(widget.size, i))),
    [solo, widget.size],
  );
  const layoutClass = solo
    ? styles.solo
    : size === '4x4' || size === '2x4'
      ? styles.grid2row
      : styles.grid2col;
  const fullBleed = slots.length === 1
    && designFillsRoundFrame(widget.size, slots[0].design);

  return (
    <div className={`${styles.performance} ${layoutClass}${fullBleed ? ` ${styles.fullBleed}` : ''}`}>
      {slots.map(({ key, design, props }) => {
        const Gauge = size === '1x1' ? GAUGE_DESIGNS.text : GAUGE_DESIGNS[design] ?? GAUGE_DESIGNS.sparkline;
        return (
          <div className={styles.slot} data-compact={size === '1x1'} key={key}>
            <Gauge {...props} />
          </div>
        );
      })}
    </div>
  );
}
