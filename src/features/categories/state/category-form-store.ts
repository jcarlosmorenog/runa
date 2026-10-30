import { create } from 'zustand';

import type { Category, CategoryType } from '@/domain/categories';

type FormFields = {
  /** null = New category. */
  id: string | null;
  name: string;
  type: CategoryType;
  parentId: string | null;
  icon: string;
  color: string;
};

type CategoryFormState = FormFields & {
  initial: string;
  /** Errors show only after a Save attempt. */
  triedSave: boolean;
  /** Set when Save hit a duplicate name: the existing category's name and type. */
  duplicate: { name: string; type: CategoryType } | null;
  load(fields: FormFields): void;
  set(fields: Partial<Pick<FormFields, 'name' | 'type' | 'parentId' | 'icon' | 'color'>>): void;
  trySave(): void;
  setDuplicate(duplicate: CategoryFormState['duplicate']): void;
};

export function formSnapshot(f: FormFields): string {
  return JSON.stringify([f.name.trim(), f.type, f.parentId, f.icon, f.color]);
}

export function fieldsOf(category: Category): FormFields {
  const { id, name, type, parentId, icon, color } = category;
  return { id, name, type, parentId, icon, color };
}

/** The New / Edit category form (Flow 7 B). The full icon sheet writes the icon here. */
export const useCategoryForm = create<CategoryFormState>()((set) => ({
  id: null,
  name: '',
  type: 'expense',
  parentId: null,
  icon: 'tag',
  color: 'orange',
  initial: '',
  triedSave: false,
  duplicate: null,
  load: (fields) =>
    set({ ...fields, initial: formSnapshot(fields), triedSave: false, duplicate: null }),
  set: (fields) => set({ ...fields, duplicate: null }),
  trySave: () => set({ triedSave: true }),
  setDuplicate: (duplicate) => set({ duplicate }),
}));

/** The list's tab, remembered while the app runs (Flow 7 A). */
export const useCategoriesTab = create<{ tab: CategoryType; setTab(tab: CategoryType): void }>()(
  (set) => ({ tab: 'expense', setTab: (tab) => set({ tab }) }),
);
