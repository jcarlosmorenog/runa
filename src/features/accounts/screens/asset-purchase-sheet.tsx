import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ASSET_KIND_ICON } from '@/application/assets';
import { useServices } from '@/di';
import { formatAmount } from '@/shared/format';
import { useT } from '@/shared/i18n';
import {
  Button,
  CategoryIcon,
  HeaderButton,
  KeyboardDoneBar,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

import {
  CoveredBar,
  FeesStep,
  HowStep,
  LoanStep,
  ReviewStep,
  WhatStep,
} from '../components/purchase-steps';
import { type PurchaseStep, useAssetPurchaseForm } from '../hooks/use-asset-purchase-form';

const TITLES = {
  what: 'purchase.stepWhat',
  how: 'purchase.stepHow',
  loan: 'purchase.stepLoan',
  fees: 'purchase.stepFees',
  review: 'purchase.stepReview',
} as const satisfies Record<PurchaseStep, string>;

/**
 * Flow 6 · Asset purchase: one guided sheet (what you bought → how you paid → loan → review) that
 * saves the asset, its loan and scheduled payments, and the purchase entry in one go.
 */
export function AssetPurchaseSheet() {
  const { colors } = useTheme();
  const { t } = useT();
  const toast = useToast();
  const services = useServices();
  const form = useAssetPurchaseForm();
  const [saving, setSaving] = useState(false);
  const { step, steps, index } = form;

  function cancel() {
    if (!form.dirty) return router.back();
    Alert.alert(t('purchase.discardTitle'), t('purchase.discardMessage'), [
      { text: t('purchase.keepEditing'), style: 'cancel' },
      { text: t('purchase.discard'), style: 'destructive', onPress: () => router.back() },
    ]);
  }

  async function save() {
    const draft = form.draft();
    if (!draft || saving) return;
    setSaving(true);
    try {
      const receipt = await services.recordAssetPurchase(draft);
      router.back();
      router.push({ pathname: '/accounts/[id]', params: { id: receipt.assetId } });
      toast.show({
        message: t('purchase.saved'),
        icon: 'check',
        action: {
          label: t('quickAdd.undo'),
          onPress: () => {
            void services.undoAssetPurchase(receipt).then(() => {
              router.navigate('/accounts');
              toast.show({ message: t('purchase.removed'), icon: 'trash' });
            });
          },
        },
      });
    } finally {
      setSaving(false);
    }
  }

  const price = form.what.price;
  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        {index > 0 ? (
          <HeaderButton label={t('purchase.back')} onPress={form.back} testID="purchase-back" />
        ) : (
          <HeaderButton label={t('edit.cancel')} onPress={cancel} testID="purchase-cancel" />
        )}
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {t('purchase.title')}
        </Text>
        {index > 0 ? (
          <HeaderButton label={t('edit.cancel')} onPress={cancel} testID="purchase-cancel" />
        ) : (
          <View style={styles.spacer} />
        )}
      </View>
      <View
        style={styles.progress}
        accessible
        accessibilityLabel={t('purchase.stepOf', { step: index + 1, total: steps.length })}
      >
        {steps.map((s, i) => (
          <View
            key={s}
            style={[
              styles.segment,
              { backgroundColor: i <= index ? colors.accent : colors.border },
            ]}
          />
        ))}
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={styles.flex}
        contentContainerStyle={styles.content}
        testID={`purchase-step-${step}`}
      >
        <View style={styles.titleRow}>
          <Text style={[typography.largeTitle, styles.flex, { color: colors.textPrimary }]}>
            {t(TITLES[step])}
          </Text>
          <Text style={[typography.code, { color: colors.textSecondary }]}>
            {t('purchase.stepOf', { step: index + 1, total: steps.length })}
          </Text>
        </View>
        {index > 0 && price && (
          <Pressable
            accessibilityRole="button"
            onPress={() => form.edit('what')}
            style={[styles.chip, { backgroundColor: colors.fieldBg }]}
            testID="purchase-chip"
          >
            <CategoryIcon icon={ASSET_KIND_ICON[form.what.kind]} color="gray" size="small" />
            <Text style={[typography.codeLarge, { color: colors.textPrimary }]}>
              {form.what.name.trim()} · {price.currency} {formatAmount(price, 'negativeOnly')}
            </Text>
          </Pressable>
        )}
        {step === 'what' && <WhatStep form={form} />}
        {step === 'how' && <HowStep form={form} />}
        {step === 'loan' && <LoanStep form={form} />}
        {step === 'fees' && <FeesStep form={form} />}
        {step === 'review' && <ReviewStep form={form} />}
      </ScrollView>
      <View style={[styles.footer, { borderTopColor: colors.border }]}>
        {step === 'how' && <CoveredBar form={form} />}
        {step === 'review' ? (
          <Button
            label={t('purchase.save')}
            icon="check"
            disabled={saving}
            onPress={() => void save()}
            testID="purchase-save"
          />
        ) : (
          <Button
            // Fees are optional: Skip until one is added (Flow 6 E).
            label={t(
              step === 'fees' && form.fees.rows.length === 0 ? 'purchase.skip' : 'purchase.next',
            )}
            disabled={!form.valid[step]}
            onPress={form.next}
            testID="purchase-next"
          />
        )}
      </View>
      <KeyboardDoneBar label={t('pickers.done')} testID="keyboard-done-sheet" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: spacing.gutter,
  },
  spacer: {
    width: 56,
  },
  progress: {
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: spacing.gutter + 4,
  },
  segment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  content: {
    gap: spacing.xl,
    padding: spacing.gutter + 4,
    paddingBottom: 48,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.md,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: 18,
  },
  footer: {
    gap: spacing.md,
    paddingHorizontal: spacing.gutter + 4,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
