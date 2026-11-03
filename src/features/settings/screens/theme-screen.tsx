import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { ThemePreference } from '@/domain/ports';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { Icon, Surface, radius, spacing, themeColors, typography, useTheme } from '@/ui';

const THEMES: readonly ThemePreference[] = ['system', 'light', 'dark'];

/** Flow 9 G · Theme: System · Light · Dark previews; the whole app switches at once. */
export function ThemeScreen() {
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  const theme = useObservable(services.settings.setting('theme')) ?? 'system';

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="theme"
    >
      <Surface>
        <View style={styles.row} accessibilityRole="radiogroup">
          {THEMES.map((option) => {
            const selected = theme === option;
            return (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={t(`settings.theme_${option}`)}
                onPress={() => void services.setTheme(option)}
                style={styles.option}
                testID={`theme-${option}`}
              >
                <Preview kind={option} selected={selected} />
                <Text style={[typography.field, { color: colors.textPrimary }]}>
                  {t(`settings.theme_${option}`)}
                </Text>
                <View
                  style={[
                    styles.radio,
                    { borderColor: selected ? colors.accent : colors.textTertiary },
                    selected && { backgroundColor: colors.accent },
                  ]}
                >
                  {selected && <Icon name="check" size={12} color={colors.onColor} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Surface>
      <Text style={[typography.subhead, styles.caption, { color: colors.textSecondary }]}>
        {t('settings.themeCaption')}
      </Text>
    </ScrollView>
  );
}

/** A tiny phone: light, dark, or split for System. */
function Preview({ kind, selected }: { kind: ThemePreference; selected: boolean }) {
  const { colors } = useTheme();
  const halves = kind === 'system' ? (['light', 'dark'] as const) : [kind];
  return (
    <View style={[styles.phone, { borderColor: selected ? colors.accent : colors.border }]}>
      {halves.map((scheme) => {
        const palette = themeColors[scheme];
        return (
          <View key={scheme} style={[styles.half, { backgroundColor: palette.screenBg }]}>
            {[0.7, 0.45, 0.6, 0.5].map((width, index) => (
              <View
                key={index}
                style={[
                  styles.bar,
                  { width: `${width * 100}%`, backgroundColor: palette.textPrimary },
                  index === 0 && { backgroundColor: palette.accent },
                ]}
              />
            ))}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.sm,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  option: {
    alignItems: 'center',
    gap: spacing.sm,
    minWidth: 80,
  },
  phone: {
    flexDirection: 'row',
    width: 64,
    height: 112,
    overflow: 'hidden',
    borderWidth: 2,
    borderRadius: radius.field,
  },
  half: {
    flex: 1,
    gap: 6,
    paddingHorizontal: 6,
    paddingTop: 12,
  },
  bar: {
    height: 4,
    borderRadius: 2,
    opacity: 0.85,
  },
  radio: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  caption: {
    paddingHorizontal: spacing.md,
  },
});
