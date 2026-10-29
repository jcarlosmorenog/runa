import { useT } from '@/shared/i18n';
import { PlaceholderScreen } from '@/ui';

export default function AccountsTab() {
  const { t } = useT();
  return (
    <PlaceholderScreen
      icon="credit-card"
      title={t('tabs.accounts')}
      message={t('tabs.comingSoon')}
    />
  );
}
