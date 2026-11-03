import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SETUP_STEPS } from '@/domain/setup';
import { useTheme } from '@/ui';

import { AccountsStep } from '../components/accounts-step';
import { AllSetStep } from '../components/all-set-step';
import { CategoriesStep } from '../components/categories-step';
import { CurrencyStep } from '../components/currency-step';
import { FaceIdStep } from '../components/face-id-step';
import { StepHeader } from '../components/step-header';
import { useSetup } from '../hooks/use-setup';

const PAGES = {
  face_id: FaceIdStep,
  currency: CurrencyStep,
  categories: CategoriesStep,
  accounts: AccountsStep,
};
// "done" is All set, after the numbered steps.
const NUMBERED = SETUP_STEPS.length - 1;

/**
 * Flow 1 local setup, one decision per page: Face ID → Base currency → Categories → Accounts → All
 * set.
 */
export function SetupScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { progress, update } = useSetup();
  const step = progress?.step;
  const index = step ? SETUP_STEPS.indexOf(step) : 0;
  const Page = step && step !== 'done' ? PAGES[step] : null;

  return (
    <View style={[styles.screen, { paddingTop: insets.top, backgroundColor: colors.surface }]}>
      {step === 'done' && <AllSetStep />}
      {Page && (
        <>
          <StepHeader
            current={index + 1}
            total={NUMBERED}
            onBack={index > 0 ? () => update({ step: SETUP_STEPS[index - 1] }) : undefined}
          />
          <Page />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
});
