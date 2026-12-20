import type { NotificationItem } from '@dinevina/shared'
import { useT } from './i18n'

export function NotificationPanel({
  notifications,
  onClose,
  onReadOne,
  onReadAll,
}: {
  notifications: NotificationItem[]
  onClose: () => void
  onReadOne: (id: number) => void
  onReadAll: () => void
}) {
  const { t } = useT()

  return (
    <aside className="notification-panel" aria-label={t('notif.panelLabel')}>
      <div className="panel-heading">
        <div>
          <p className="eyebrow">{t('notif.eyebrow')}</p>
          <h3>{t('notif.title')}</h3>
        </div>
        <button type="button" aria-label={t('notif.close')} onClick={onClose}>×</button>
      </div>
      {notifications.map((item) => (
        <button type="button" className={item.read ? 'read' : ''} key={item.id} onClick={() => onReadOne(item.id)}>
          <b>{item.title}</b>
          <span>{item.message}</span>
        </button>
      ))}
      <button type="button" className="mark-all-button" onClick={onReadAll}>
        {t('notif.markAll')}
      </button>
    </aside>
  )
}
