import { MonitorOff } from 'lucide-react';
import type { AppManifest } from '../types';
import { MonitorsOffWidget } from './MonitorsOffWidget';

export const monitorsOffApp: AppManifest = {
  meta: {
    type: 'monitors-off', i18nKey: 'panel.widget.monitors-off', icon: MonitorOff,
    y70Compact: true,
    sizes: ['2x2', '4x2'], defaultSize: '2x2',
    supportsImmersive: { portrait: false, landscape: false },
    hasConfig: false, touch: true, localOnly: true, surfaces: ['y70'],
  },
  Widget: MonitorsOffWidget,
};
