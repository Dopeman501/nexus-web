import { MonitorOff } from 'lucide-react';
import { useTranslation } from '../../../lib/i18n';
import type { WidgetProps } from '../types';
import { useMonitorsOff } from './useMonitorsOff';
import styles from './MonitorsOffWidget.module.scss';

export function MonitorsOffWidget({ surface, deviceId, editorPreview, widget }: WidgetProps) {
  const { t } = useTranslation();
  const { enabled, status, turnOff } = useMonitorsOff({ surface, deviceId, editorPreview });
  const label = t('panel.widget.monitors-off.action');
  return (
    <div className={styles.tile}>
      <button type="button" className={styles.button} data-wide={widget.size === '4x2'} data-compact={widget.size === '1x1'}
        disabled={!enabled || status === 'pending'} aria-busy={status === 'pending'}
        aria-label={label} onClick={turnOff}>
        <MonitorOff aria-hidden />
        {status === 'failed'
          ? <span role="alert">{t('common.retry')}</span>
          : widget.size !== '1x1' && <span>{t('panel.widget.monitors-off')}</span>}
      </button>
    </div>
  );
}
