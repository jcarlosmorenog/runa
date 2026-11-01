import { router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { BASE_CURRENCY } from '@/domain/finance';
import { type CurrencyCode, currency, money } from '@/domain/money';
import { type SetupAccount, type SetupAccountKind, setupAccountIcon } from '@/domain/setup';
import { amountInputText, parseAmountInput } from '@/shared/format';
import { useT } from '@/shared/i18n';
import {
  AmountInput,
  Button,
  CategoryIcon,
  ColorSwatches,
  DayPickerField,
  FieldError,
  HeaderButton,
  KeyboardDoneBar,
  SegmentedControl,
  TextField,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { useSetup } from '../hooks/use-setup';

const USD = currency('USD');
const LAST4 = /^\d{4}$/;

type Params = { kind?: SetupAccountKind; id?: string };

/** Flow 1 step "Accounts": the Cash & Bank and Credit card sheets (add or edit before Finish). */
export function SetupAccountSheet() {
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  const params = useLocalSearchParams<Params>();
  const { progress, update } = useSetup();
  const existing = progress?.accounts.find((a) => a.id === params.id);
  const kind: SetupAccountKind = existing?.kind ?? params.kind ?? 'cash_bank';
  const isCard = kind === 'credit_card';

  const [name, setName] = useState(existing?.name ?? '');
  const [institution, setInstitution] = useState(existing?.institution ?? '');
  const [code, setCode] = useState<CurrencyCode>(existing?.currency ?? BASE_CURRENCY);
  const [balanceText, setBalanceText] = useState(
    existing && existing.balance.amountMinor !== 0 ? amountInputText(existing.balance) : '',
  );
  const [color, setColor] = useState(existing?.color ?? (isCard ? 'purple' : 'blue'));
  const terms = existing?.cardTerms;
  const [last4, setLast4] = useState(terms?.last4 ?? '');
  const [limitText, setLimitText] = useState(
    terms?.creditLimit ? amountInputText(terms.creditLimit) : '',
  );
  const [statementDay, setStatementDay] = useState<number | null>(terms?.statementDay ?? null);
  const [dueDay, setDueDay] = useState<number | null>(terms?.dueDay ?? null);
  const [statementText, setStatementText] = useState(
    terms?.statementOverride ? amountInputText(terms.statementOverride) : '',
  );
  const [tried, setTried] = useState(false);

  const errors = {
    name: name.trim() ? null : t('setup.account.nameRequired'),
    days:
      isCard && (statementDay === null || dueDay === null) ? t('setup.account.dayRequired') : null,
    last4: isCard && last4 && !LAST4.test(last4) ? t('setup.account.last4Digits') : null,
  };
  const valid = !errors.name && !errors.days && !errors.last4;

  function save() {
    setTried(true);
    if (!valid || !progress) return;
    const amount = (text: string) => parseAmountInput(text, code);
    const account: SetupAccount = {
      id: existing?.id ?? services.newId(),
      openingId: existing?.openingId ?? services.newId(),
      kind,
      name: name.trim(),
      institution: isCard ? null : institution.trim() || null,
      currency: code,
      balance: amount(balanceText) ?? money(0, code),
      color,
      cardTerms: isCard
        ? {
            creditLimit: amount(limitText),
            statementDay: statementDay!,
            dueDay: dueDay!,
            last4: last4 || null,
            statementOverride: amount(statementText),
          }
        : null,
    };
    update({
      accounts: existing
        ? progress.accounts.map((a) => (a.id === account.id ? account : a))
        : [...progress.accounts, account],
    });
    router.back();
  }

  function remove() {
    if (!progress || !existing) return;
    update({ accounts: progress.accounts.filter((a) => a.id !== existing.id) });
    router.back();
  }

  const currencies = [
    { value: BASE_CURRENCY, label: BASE_CURRENCY },
    { value: USD, label: USD },
  ];

  return (
    <>
      <View style={[styles.header, { backgroundColor: colors.surface }]}>
        <HeaderButton
          label={t('edit.cancel')}
          onPress={() => router.back()}
          testID="account-cancel"
        />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
          {t(isCard ? 'setup.account.card' : 'setup.account.cashBank')}
        </Text>
        <HeaderButton
          label={t(existing ? 'setup.account.save' : 'setup.account.add')}
          bold
          disabled={!name.trim()}
          onPress={save}
          testID="account-save"
        />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: colors.surface }}
        contentContainerStyle={styles.content}
        testID="setup-account-form"
      >
        <View style={styles.pair}>
          <Field label={t('setup.account.name')} flex={2}>
            <TextField
              value={name}
              onChangeText={setName}
              placeholder={t('setup.account.name')}
              maxLength={40}
              testID="account-name"
            />
          </Field>
          {isCard && (
            <Field label={t('setup.account.last4')}>
              <TextField
                value={last4}
                onChangeText={(text) => setLast4(text.replace(/\D/g, ''))}
                placeholder="0000"
                maxLength={4}
                keyboardType="number-pad"
                testID="account-last4"
              />
            </Field>
          )}
        </View>
        {tried && errors.name && <FieldError text={errors.name} testID="account-name-error" />}
        {tried && errors.last4 && <FieldError text={errors.last4} />}

        {!isCard && (
          <Field label={t('setup.account.bank')} hint={t('setup.account.optional')}>
            <TextField
              value={institution}
              onChangeText={setInstitution}
              placeholder={t('setup.account.bank')}
              maxLength={40}
              testID="account-bank"
            />
          </Field>
        )}

        <View style={styles.pair}>
          <Field label={t('setup.account.currency')}>
            <SegmentedControl
              options={currencies}
              value={code}
              onChange={setCode}
              testID="account-currency"
            />
          </Field>
          {isCard && (
            <Field label={t('setup.account.limit')}>
              <AmountInput
                value={limitText}
                onChangeText={setLimitText}
                currency={code}
                accessibilityLabel={t('setup.account.limit')}
                compact
                testID="account-limit"
              />
            </Field>
          )}
        </View>

        {isCard && (
          <>
            <View style={styles.pair}>
              <DayPickerField
                label={t('setup.account.cutDay')}
                placeholder="—"
                value={statementDay}
                onChange={setStatementDay}
                testID="account-cut-day"
              />
              <DayPickerField
                label={t('setup.account.dueDay')}
                placeholder="—"
                value={dueDay}
                onChange={setDueDay}
                testID="account-due-day"
              />
            </View>
            {tried && errors.days && <FieldError text={errors.days} testID="account-days-error" />}
          </>
        )}

        <Field label={t(isCard ? 'setup.account.owed' : 'setup.account.balance')}>
          <AmountInput
            value={balanceText}
            onChangeText={setBalanceText}
            currency={code}
            accessibilityLabel={t(isCard ? 'setup.account.owed' : 'setup.account.balance')}
            testID="account-balance"
          />
        </Field>

        {isCard ? (
          <Field label={t('setup.account.statement')} hint={t('setup.account.optional')}>
            <AmountInput
              value={statementText}
              onChangeText={setStatementText}
              currency={code}
              accessibilityLabel={t('setup.account.statement')}
              compact
              testID="account-statement"
            />
          </Field>
        ) : (
          <Field label={t('setup.account.iconColor')}>
            <View style={styles.look}>
              <CategoryIcon icon={setupAccountIcon({ kind, institution })} color={color} />
              <View style={styles.flex}>
                <ColorSwatches value={color} onChange={setColor} />
              </View>
            </View>
          </Field>
        )}

        <View style={styles.actions}>
          <Button
            label={t(existing ? 'setup.account.save' : 'setup.account.addAccount')}
            icon={existing ? 'check' : 'plus'}
            onPress={save}
            testID="account-add"
          />
          {existing && (
            <Button
              label={t('setup.account.deleteAccount')}
              icon="trash"
              variant="danger"
              onPress={remove}
              testID="account-delete"
            />
          )}
        </View>
      </ScrollView>
      <KeyboardDoneBar label={t('pickers.done')} />
    </>
  );
}

type FieldProps = { label: string; hint?: string; flex?: number; children: ReactNode };

function Field({ label, hint, flex = 1, children }: FieldProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.field, { flex }]}>
      <View style={styles.fieldLabel}>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>{label}</Text>
        {hint && <Text style={[typography.subhead, { color: colors.textTertiary }]}>{hint}</Text>}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: spacing.gutter,
  },
  title: {
    ...typography.headline,
  },
  content: {
    gap: spacing.xl + 4,
    padding: spacing.gutter + 4,
    paddingBottom: 48,
  },
  flex: {
    flex: 1,
  },
  pair: {
    flexDirection: 'row',
    gap: spacing.xl,
  },
  field: {
    gap: spacing.sm,
  },
  fieldLabel: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  look: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  actions: {
    gap: spacing.md,
    marginTop: spacing.xl,
  },
});
