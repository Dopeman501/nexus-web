import { useLayoutEffect, useRef } from 'react';
import { hasMarketplaceLoadedOnce, isMarketplaceRegistryExpired, isMarketplaceType } from '../../widgets/marketplaceRegistry';
import type { PanelLayout } from '../types';
import { lookupApp } from '../widgets/registry';
import { findWidgetById } from './panelLayoutHelpers';

export interface ImmersiveTarget {
  id: string;
  type: string;
  deviceId?: string;
}

interface RecoveryOptions {
  enabled: boolean;
  ready: boolean;
  deviceId?: string;
  target: ImmersiveTarget | null;
  layout: PanelLayout;
  stored?: PanelLayout;
  exit: () => void;
  goHome: (persist?: boolean) => void;
  refetch: () => void;
}

// The portal can disappear independently of its owner. Retire the owner's
// interaction lock before paint even when no swipe or close can reach it.
export function useImmersiveRecovery({
  enabled, ready, deviceId, target, layout, stored, exit, goHome, refetch,
}: RecoveryOptions) {
  const pending = useRef<ImmersiveTarget | null>(null);
  // useMarketplaceRegistryRefresh re-renders the panel after each successful
  // read. A failed refresh leaves the last good listing and its Touch intact.
  const lostFacet = !!target && isMarketplaceType(target.type) && hasMarketplaceLoadedOnce()
    && !isMarketplaceRegistryExpired() && !lookupApp(target.type)?.Touch;

  useLayoutEffect(() => {
    if (target || !enabled) pending.current = null;
    const opened = target ?? pending.current;
    if (!enabled || !opened) return;
    if (opened.deviceId !== deviceId) {
      pending.current = null;
      if (target) exit();
      return;
    }
    if (!ready) return;
    const same = findWidgetById(layout, opened.id)?.type === opened.type;
    if (same && target && !lostFacet) return;
    if (!target && same && lookupApp(opened.type)?.Touch) {
      // A reinstall won the race against the deletion echo.
      pending.current = null;
      return;
    }
    if (target) exit();
    // normalizePanelLayout already filters a freshly unlisted app, even on
    // an older read. Its disappearance there alone cannot authorize a save.
    const stillStored = (lostFacet || !target) && stored && findWidgetById(stored, opened.id)?.type === opened.type;
    if (same || stillStored) {
      // Registry first. Do not write the obsolete placement back. Wait for
      // the accepted layout (including any page pruning) before saving Home.
      if (target) {
        pending.current = opened;
        goHome(false);
        refetch();
      }
      return;
    }
    pending.current = null;
    goHome();
  }, [enabled, ready, target, deviceId, layout, stored, lostFacet, exit, goHome, refetch]);
}
