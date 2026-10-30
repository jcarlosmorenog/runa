import { router } from 'expo-router';
import { Fragment } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useT } from '@/shared/i18n';
import {
  CategoryIcon,
  Icon,
  LinkButton,
  ListDivider,
  ListRow,
  Surface,
  spacing,
  useTheme,
} from '@/ui';

import { useMovementLabels, useTransferForm } from '../hooks/use-transfer-form';
import { useSelectCreated } from '../hooks/use-select-created';
import { useDraftStore } from '../state/use-draft-store';

/** The transfer's Label: Transfer · Card payment · Currency exchange + custom movement categories. */
export function LabelPickerSheet() {
  const { colors } = useTheme();
  const labels = useMovementLabels();
  const { useDraft, isEdit } = useDraftStore();
  const quickAddLabel = useTransferForm().label;
  const editLabel = useDraft((s) => s.label);
  const label = isEdit ? editLabel : quickAddLabel;
  const setLabel = useDraft((s) => s.setLabel);
  const { t } = useT();
  useSelectCreated('movement', setLabel);

  return (
    <ScrollView
      // Starts below the sheet's header instead of under it.
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="label-picker"
    >
      <Surface padded={false}>
        {labels.map((item, index) => (
          <Fragment key={item.id}>
            {index > 0 && <ListDivider />}
            <ListRow
              title={item.name}
              leading={<CategoryIcon icon={item.icon} color={item.color} />}
              trailing={
                item.id === label?.id ? (
                  <Icon name="check" size={20} color={colors.accent} />
                ) : undefined
              }
              selected={item.id === label?.id}
              onPress={() => {
                setLabel({ id: item.id, name: item.name, icon: item.icon, color: item.color });
                router.back();
              }}
              testID={`label-${item.name}`}
            />
          </Fragment>
        ))}
      </Surface>
      <View style={styles.create}>
        <LinkButton
          icon="circle-plus"
          label={t('categories.newLabel')}
          onPress={() =>
            router.push({ pathname: '/category/new', params: { type: 'movement', from: 'picker' } })
          }
          testID="create-label"
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.gutter,
  },
  create: {
    paddingTop: spacing.lg,
  },
});
