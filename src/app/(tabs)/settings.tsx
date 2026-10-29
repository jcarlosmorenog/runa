import { useT } from '@/shared/i18n';
import { PlaceholderScreen } from '@/ui';

export default function SettingsTab() {
  const { t } = useT();
  return (
    <PlaceholderScreen icon="settings" title={t('tabs.settings')} message={t('tabs.comingSoon')} />
  );
}
