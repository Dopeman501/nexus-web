import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { _resetMarketplaceRegistryForTests, _seedMarketplaceRegistryForTests } from '../../widgets/marketplaceRegistry';
import type { PanelLayout } from '../types';
import { useImmersiveRecovery } from './useImmersiveRecovery';

const target = { id: 'open', type: 'app:example.immersive', deviceId: 'y70' };
const stored: PanelLayout = {
  surface: 'y70', layoutSchemaVersion: 2, activePageId: 'p', pages: [
    { id: 'p', widgets: [{ id: target.id, type: target.type, col: 0, row: 0, size: '4x2' }] },
    { id: 'other', widgets: [{ id: 'next', type: 'clock', col: 0, row: 0, size: '2x2' }] },
  ],
};
const removed = { ...stored, pages: stored.pages.slice(1) };

function mount() {
  const props: Parameters<typeof useImmersiveRecovery>[0] = {
    enabled: true, ready: true, target, layout: stored, stored, deviceId: 'y70',
    refetch: vi.fn(), exit: vi.fn(), goHome: vi.fn(),
  };
  const { rerender } = renderHook(useImmersiveRecovery, { initialProps: props });
  return { props, rerender };
}

afterEach(() => _resetMarketplaceRegistryForTests());

describe('immersive uninstall ordering', () => {
  it('keeps the open session while loading, goes Home locally on uninstall, and waits for the source to catch up', () => {
    const { props, rerender } = mount();
    expect(props.exit).not.toHaveBeenCalled();
    _seedMarketplaceRegistryForTests([]);
    rerender({ ...props });
    expect(props.exit).toHaveBeenCalledTimes(1);
    expect(props.refetch).toHaveBeenCalledTimes(1);
    expect(props.goHome).toHaveBeenCalledExactlyOnceWith(false);
    rerender({ ...props, target: null, layout: removed });
    expect(props.goHome).toHaveBeenCalledTimes(1);
    rerender({ ...props, target: null, layout: removed, stored: removed });
    expect(props.goHome).toHaveBeenLastCalledWith();
    expect(props.goHome).toHaveBeenCalledTimes(2);
    expect(props.exit).toHaveBeenCalledTimes(1);
  });

  it('does not interrupt a new session when an older uninstall finishes', () => {
    _seedMarketplaceRegistryForTests([]);
    const { props, rerender } = mount();
    const next = { ...target, id: 'next', type: 'clock' };
    rerender({ ...props, target: next });
    rerender({ ...props, target: next, layout: removed, stored: removed });
    expect(props.goHome).toHaveBeenCalledExactlyOnceWith(false);
    expect(props.exit).toHaveBeenCalledTimes(1);
  });

  it('leaves non-Y70 surfaces alone', () => {
    const { props, rerender } = mount();
    rerender({ ...props, enabled: false, layout: removed, stored: removed });
    expect(props.exit).not.toHaveBeenCalled();
    expect(props.goHome).not.toHaveBeenCalled();
  });

  it('retires a delayed registry-first navigation when the device changes', () => {
    _seedMarketplaceRegistryForTests([]);
    const { props, rerender } = mount();
    rerender({ ...props, target: null, deviceId: 'other', layout: removed, stored: removed });
    expect(props.goHome).toHaveBeenCalledExactlyOnceWith(false);
    expect(props.exit).toHaveBeenCalledTimes(1);
  });

  it('discards the delayed Home if the app is reinstalled before its removal arrives', () => {
    _seedMarketplaceRegistryForTests([]);
    const { props, rerender } = mount();
    _seedMarketplaceRegistryForTests([{
      id: 'example.immersive', name: 'Example', version: '2.0.0', surfaces: ['y70'], source: 'user',
      runtime: 'sdk', immersive: true, sizes: ['4x2'], defaultSize: '4x2',
      capabilities: { 'sensors.read': [], 'rgb.read': false, 'rgb.write': false, 'net.fetch': [], config: false },
    }]);
    rerender({ ...props, target: null, layout: { ...stored } });
    rerender({ ...props, target: null, layout: removed, stored: removed });
    expect(props.goHome).toHaveBeenCalledExactlyOnceWith(false);
  });
});
