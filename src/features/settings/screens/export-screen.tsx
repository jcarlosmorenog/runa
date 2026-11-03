import { type ReactNode, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { ExportInput, ExportPreview, ExportRange } from '@/application/export';
import { useServices } from '@/di';
import { CSV_COLUMNS, type CsvColumn } from '@/domain/export';
import { type LocalDate, localDate } from '@/domain/time';
import { authPrompt } from '@/shared/auth-prompt';
import { dateOfDay, dayOfDate, formatMonthYear } from '@/shared/format';
import { useT } from '@/shared/i18n';
import {
  Badge,
  Button,
  CategoryIcon,
  DateTimeField,
  DetailRow,
  Icon,
  type IconName,
  ListDivider,
  MIN_TOUCH_TARGET,
  SectionLabel,
  Surface,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

type Format = ExportInput['format'];
type RangeKind = ExportRange['kind'];

/** Flow 9 I · Export: CSV (entries) or JSON (everything), a range, Face ID, the share sheet. */
export function ExportScreen() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const today = services.calendar.today();
  const [format, setFormat] = useState<Format>('csv');
  const [rangeKind, setRangeKind] = useState<RangeKind>('all');
  const [from, setFrom] = useState<LocalDate>(localDate(`${today.slice(0, 4)}-01-01`));
  const [to, setTo] = useState<LocalDate>(today);
  const [preview, setPreview] = useState<ExportPreview | null>(null);
  const [busy, setBusy] = useState(false);

  // Custom is CSV only: JSON falls back to All time.
  const kind: RangeKind = format === 'json' && rangeKind === 'custom' ? 'all' : rangeKind;
  const range: ExportRange = kind === 'custom' ? { kind, from, to } : { kind };

  useEffect(() => {
    let active = true;
    void services
      .exportPreview(format, kind === 'custom' ? { kind, from, to } : { kind })
      .then((next) => active && setPreview(next));
    return () => {
      active = false;
    };
  }, [services, format, kind, from, to]);

  async function run() {
    setBusy(true);
    const titles = Object.fromEntries(
      CSV_COLUMNS.map((column) => [column, t(`export.col_${column}`)]),
    ) as Record<CsvColumn, string>;
    const input: ExportInput =
      format === 'csv'
        ? {
            format,
            range,
            copy: {
              titles,
              type: (entry) => t(`export.kind_${entry.kind}`),
              status: (entry) => t(`export.status_${entry.status}`),
            },
          }
        : { format, range: kind === 'custom' ? { kind: 'all' } : { kind } };
    try {
      await services.exportData(input, authPrompt(t, t('export.prompt')));
    } finally {
      setBusy(false);
    }
  }

  const entries = preview ? t('export.entries', { count: preview.entries }) : '';
  const summary = !preview
    ? ''
    : format === 'json'
      ? t('export.jsonSummary', { entries })
      : [entries, t('export.accounts', { count: preview.accounts }), preview.currencies.join(' & ')]
          .filter(Boolean)
          .join(' · ');

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="export"
    >
      <SectionLabel>{t('export.format')}</SectionLabel>
      <Surface padded={false}>
        <Option
          leading={<CategoryIcon icon="file-spreadsheet" color="green" size="small" />}
          title={t('export.csv')}
          hint={t('export.csvHint')}
          selected={format === 'csv'}
          onPress={() => setFormat('csv')}
          testID="export-csv"
        />
        <ListDivider inset={spacing.gutter + 40} />
        <Option
          leading={<CategoryIcon icon="braces" color="slate" size="small" />}
          title={t('export.json')}
          hint={t('export.jsonHint')}
          selected={format === 'json'}
          onPress={() => setFormat('json')}
          testID="export-json"
        />
      </Surface>

      <SectionLabel>{t('export.range')}</SectionLabel>
      <Surface padded={false}>
        <Option
          title={t('export.all')}
          value={
            preview?.firstDay
              ? t('export.since', { month: formatMonthYear(preview.firstDay, language) })
              : undefined
          }
          selected={kind === 'all'}
          onPress={() => setRangeKind('all')}
          testID="export-all"
        />
        <ListDivider inset={spacing.gutter} />
        <Option
          title={t('export.year')}
          value={today.slice(0, 4)}
          selected={kind === 'year'}
          onPress={() => setRangeKind('year')}
          testID="export-year"
        />
        <ListDivider inset={spacing.gutter} />
        <Option
          title={t('export.custom')}
          trailing={<Badge label={t('export.csvOnly')} />}
          selected={kind === 'custom'}
          disabled={format === 'json'}
          onPress={() => setRangeKind('custom')}
          testID="export-custom"
        />
        {kind === 'custom' && (
          <>
            <ListDivider inset={spacing.gutter} />
            <DetailRow icon="calendar-range" label={t('export.from')}>
              <DateTimeField
                mode="date"
                value={dateOfDay(from)}
                label={t('export.from')}
                onChange={(value) => setFrom(dayOfDate(value))}
                testID="export-from"
              />
            </DetailRow>
            <DetailRow icon="calendar-range" label={t('export.to')}>
              <DateTimeField
                mode="date"
                value={dateOfDay(to)}
                label={t('export.to')}
                onChange={(value) => setTo(dayOfDate(value))}
                testID="export-to"
              />
            </DetailRow>
          </>
        )}
      </Surface>

      {preview && (
        <Surface>
          <View style={styles.file} testID="export-preview">
            <View style={[styles.fileTag, { backgroundColor: colors.accentSoft }]}>
              <Text style={[typography.code, { color: colors.accent }]}>
                {format.toUpperCase()}
              </Text>
            </View>
            <View style={styles.flex}>
              <Text style={[typography.codeLarge, { color: colors.textPrimary }]}>
                {preview.name}
              </Text>
              <Text style={[typography.subhead, { color: colors.textSecondary }]}>{summary}</Text>
            </View>
          </View>
        </Surface>
      )}

      <View style={styles.notes}>
        <Note icon="lock" text={t('export.notEncrypted')} />
        <Note icon="cloud-off" text={t('export.offline')} />
        <Note icon="eye" text={t('export.realAmounts')} />
      </View>

      <Button
        label={t('export.button')}
        icon="share"
        disabled={busy}
        onPress={() => void run()}
        testID="export-button"
      />
    </ScrollView>
  );
}

type OptionProps = {
  title: string;
  hint?: string;
  value?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  testID?: string;
};

function Option({
  title,
  hint,
  value,
  leading,
  trailing,
  selected,
  disabled,
  onPress,
  testID,
}: OptionProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        disabled && styles.disabled,
        pressed && { backgroundColor: colors.fieldBg },
      ]}
      testID={testID}
    >
      {leading}
      <View style={styles.flex}>
        <Text style={[typography.body, { color: colors.textPrimary }]}>{title}</Text>
        {hint && <Text style={[typography.subhead, { color: colors.textSecondary }]}>{hint}</Text>}
      </View>
      {value && <Text style={[typography.field, { color: colors.textSecondary }]}>{value}</Text>}
      {trailing}
      {selected && <Icon name="check" size={18} color={colors.accent} />}
    </Pressable>
  );
}

function Note({ icon, text }: { icon: IconName; text: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.note}>
      <Icon name={icon} size={14} color={colors.textSecondary} />
      <Text style={[typography.subhead, styles.flex, { color: colors.textSecondary }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.sm,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.lg,
    paddingBottom: spacing.gutter * 4,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TOUCH_TARGET + 6,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.md,
  },
  disabled: {
    opacity: 0.4,
  },
  file: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  fileTag: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 40,
    height: 40,
    borderRadius: radius.field,
  },
  notes: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
});
