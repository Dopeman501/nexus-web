import { useLayoutEffect, useRef, useState } from 'react';
import { isLocalPanelClient } from '../../background/panelAudio';
import { panelHostIsWindows, requestMonitorsOff } from '../../device/panelHostBridge';
import { usePanelRestricted } from '../../engine/PanelRestrictedContext';
import { isLivePanelPage } from '../../webview/webViewProtocol';
import { usePanelGlassSurface } from '../common/PanelGlassSurfaceContext';
import { usePanelPreview } from '../common/PanelPreviewContext';
import type { WidgetProps } from '../types';

export function useMonitorsOff({ surface, deviceId, editorPreview }: Pick<WidgetProps, 'surface' | 'deviceId' | 'editorPreview'>) {
  const preview = usePanelPreview();
  const restricted = usePanelRestricted();
  const glass = usePanelGlassSurface(surface);
  const enabled = surface === 'y70' && glass === 'y70' && !!deviceId
    && !preview && !editorPreview && !restricted
    && panelHostIsWindows() && isLocalPanelClient() && isLivePanelPage();
  const [status, setStatus] = useState<'ready' | 'pending' | 'failed'>('ready');
  const cancel = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    setStatus('ready');
    return () => {
      cancel.current?.();
      cancel.current = null;
    };
  }, [deviceId, enabled]);

  function turnOff() {
    if (!enabled || status === 'pending' || cancel.current) return;
    setStatus('pending');
    let settled = false;
    const stop = requestMonitorsOff(accepted => {
      settled = true;
      cancel.current = null;
      setStatus(accepted ? 'ready' : 'failed');
    });
    if (!settled) cancel.current = stop;
  }

  return { enabled, status, turnOff };
}
