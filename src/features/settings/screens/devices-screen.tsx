import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { SignedInDevice } from '@/domain/ports';
import { dayOfDate, formatDay, formatMoment } from '@/shared/format';
import { useT } from '@/shared/i18n';
import {
  Badge,
  Button,
  CategoryIcon,
  ListDivider,
  ListRow,
  Notice,
  Surface,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

import { useDevices } from '../hooks/use-devices';

/**
 * Flow 9 J · Devices: every signed-in install, this one tagged; tap another → Sign out this device
 * (it is cleared the next time it opens). The list lives on the server, so offline says so.
 */
export function DevicesScreen() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const toast = useToast();
  const { calendar } = useServices();
  const { state, reload, signOut } = useDevices();
  const today = calendar.today();

  const confirm = (device: SignedInDevice) =>
    Alert.alert(
      t('devices.signOutTitle', { name: device.name }),
      t('devices.signOutBody', { name: device.name }),
      [
        { text: t('sync.cancel'), style: 'cancel' },
        {
          text: t('devices.signOut'),
          style: 'destructive',
          onPress: async () => {
            await signOut(device.id);
            toast.show({ message: t('devices.signedOut', { name: device.name }) });
          },
        },
      ],
    );

  const details = (device: SignedInDevice) =>
    [
      device.lastSyncedAt === null
        ? t('devices.neverSynced')
        : t('devices.lastSynced', { time: formatMoment(device.lastSyncedAt, today, language) }),
      t('devices.signedIn', {
        date: formatDay(dayOfDate(new Date(device.signedInAt)), language),
      }),
    ].join(' · ');

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="devices"
    >
      {state.status === 'loading' && <ActivityIndicator style={styles.loading} />}
      {(state.status === 'offline' || state.status === 'error') && (
        <View style={styles.problem}>
          <Notice
            text={t(state.status === 'offline' ? 'devices.offline' : 'devices.error')}
            tone="warning"
            testID="devices-problem"
          />
          <Button
            label={t('devices.retry')}
            variant="secondary"
            onPress={() => void reload()}
            testID="devices-retry"
          />
        </View>
      )}
      {state.status === 'ready' && (
        <View>
          <Surface padded={false}>
            {state.devices.map((device, index) => {
              const self = device.id === state.thisId;
              return (
                <View key={device.id}>
                  {index > 0 && <ListDivider inset={spacing.gutter + 40 + spacing.lg} />}
                  <ListRow
                    title={device.name}
                    subtitle={details(device)}
                    leading={
                      <CategoryIcon
                        icon={/ipad/i.test(device.name) ? 'tablet' : 'smartphone'}
                        color={self ? 'green' : 'slate'}
                        size="small"
                      />
                    }
                    badges={self ? <Badge label={t('devices.thisIphone')} tone="success" /> : null}
                    onPress={self ? undefined : () => confirm(device)}
                    accessibilityHint={self ? undefined : t('devices.signOut')}
                    testID={self ? 'device-this' : `device-${device.id}`}
                  />
                </View>
              );
            })}
          </Surface>
          <Text style={[typography.subhead, styles.caption, { color: colors.textSecondary }]}>
            {t('devices.caption')}
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.lg,
    paddingBottom: spacing.gutter * 4,
  },
  loading: {
    paddingTop: spacing.xl * 2,
  },
  problem: {
    gap: spacing.lg,
  },
  caption: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
});
