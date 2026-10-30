import type { IconName } from './registry';

/** Flow 7 B: the two-row grid in the form (the 16th cell opens the full sheet). */
export const CURATED_ICONS: readonly IconName[] = [
  'utensils',
  'shopping-cart',
  'store',
  'car-front',
  'house',
  'wrench',
  'shirt',
  'shopping-bag',
  'coffee',
  'dumbbell',
  'paw-print',
  'graduation-cap',
  'plane',
  'stethoscope',
  'banknote',
];

export type IconGroup =
  'food' | 'home' | 'transport' | 'money' | 'health' | 'leisure' | 'people' | 'services' | 'other';

/** The full icon sheet (~80 Lucide icons, ADR-0002), grouped. */
export const ICON_GROUPS: readonly { group: IconGroup; icons: readonly IconName[] }[] = [
  {
    group: 'food',
    icons: [
      'utensils',
      'coffee',
      'pizza',
      'sandwich',
      'apple',
      'wine',
      'beer',
      'ice-cream-cone',
      'cake-slice',
      'shopping-cart',
      'store',
      'leaf',
    ],
  },
  {
    group: 'home',
    icons: [
      'house',
      'sofa',
      'lamp',
      'bed',
      'bath',
      'key-round',
      'wrench',
      'hammer',
      'lightbulb',
      'droplets',
      'flame',
      'wifi',
    ],
  },
  {
    group: 'transport',
    icons: [
      'car-front',
      'bus',
      'train-front',
      'plane',
      'bike',
      'fuel',
      'circle-parking',
      'ship',
      'car-taxi-front',
      'map-pin',
    ],
  },
  {
    group: 'money',
    icons: [
      'banknote',
      'wallet',
      'credit-card',
      'piggy-bank',
      'hand-coins',
      'landmark',
      'receipt-text',
      'percent',
      'coins',
      'chart-line',
      'briefcase',
      'circle-dollar-sign',
    ],
  },
  {
    group: 'health',
    icons: ['stethoscope', 'pill', 'heart-pulse', 'dumbbell', 'hospital', 'glasses'],
  },
  {
    group: 'leisure',
    icons: [
      'film',
      'headphones',
      'gamepad-2',
      'book-open',
      'tv',
      'ticket',
      'palette',
      'camera',
      'party-popper',
    ],
  },
  {
    group: 'people',
    icons: [
      'shirt',
      'shopping-bag',
      'gift',
      'scissors',
      'sparkles',
      'watch',
      'gem',
      'paw-print',
      'baby',
      'graduation-cap',
      'school',
      'users',
      'heart',
    ],
  },
  {
    group: 'services',
    icons: ['phone', 'smartphone', 'zap', 'cloud', 'shield', 'file-text', 'building'],
  },
  {
    group: 'other',
    icons: ['tag', 'star', 'rotate-ccw', 'arrow-left-right', 'sliders-horizontal'],
  },
];
