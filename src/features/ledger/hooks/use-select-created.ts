import { router } from 'expo-router';
import { useEffect } from 'react';

import type { CategoryType } from '@/domain/categories';
import { useCreatedCategory } from '@/shared/created-category';

import type { ChosenCategory } from '../state/draft';

/**
 * A picker sheet that opened "+ New category": when the form publishes the new category, select it
 * and close the picker too (Flow 7 B, from a picker).
 */
export function useSelectCreated(type: CategoryType, select: (category: ChosenCategory) => void) {
  const created = useCreatedCategory((s) => s.created);
  useEffect(() => {
    if (!created || created.type !== type) return;
    useCreatedCategory.getState().consume();
    select({ id: created.id, name: created.name, icon: created.icon, color: created.color });
    router.back();
  }, [created, type, select]);
}
