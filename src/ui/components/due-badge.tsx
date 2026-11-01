import type { DueBadge as Due } from '@/domain/finance';
import { useT } from '@/shared/i18n';

import { Badge } from './badge';

/** The card due badge, one set everywhere (Flow 5 · Shared parts). Nothing when nothing is owed. */
export function DueBadge({ badge, daysLeft }: { badge: Due; daysLeft: number }) {
  const { t } = useT();
  switch (badge) {
    case 'due':
      return <Badge icon="clock" label={t('cards.badge.due', { count: daysLeft })} />;
    case 'soon':
      return (
        <Badge icon="clock" tone="warning" label={t('cards.badge.due', { count: daysLeft })} />
      );
    case 'today':
      return <Badge icon="circle-alert" tone="expense" label={t('cards.badge.today')} />;
    case 'overdue':
      return <Badge icon="circle-alert" tone="expense" label={t('cards.badge.overdue')} />;
    case 'paid':
      return <Badge icon="circle-check" tone="success" label={t('cards.badge.paid')} />;
    default:
      return null;
  }
}
