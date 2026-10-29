import { useT } from '@/shared/i18n';
import { PlaceholderScreen } from '@/ui';

export default function InsightsTab() {
  const { t } = useT();
  return (
    <PlaceholderScreen
      icon="chart-column"
      title={t('tabs.insights')}
      message={t('tabs.comingSoon')}
    />
  );
}
