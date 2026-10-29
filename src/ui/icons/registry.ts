import type { LucideIcon } from 'lucide-react-native';
import ArrowDownLeft from 'lucide-react-native/icons/arrow-down-left';
import ArrowLeftRight from 'lucide-react-native/icons/arrow-left-right';
import ArrowUpRight from 'lucide-react-native/icons/arrow-up-right';
import Banknote from 'lucide-react-native/icons/banknote';
import Briefcase from 'lucide-react-native/icons/briefcase';
import CarFront from 'lucide-react-native/icons/car-front';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import CircleDollarSign from 'lucide-react-native/icons/circle-dollar-sign';
import Clock from 'lucide-react-native/icons/clock';
import CreditCard from 'lucide-react-native/icons/credit-card';
import HandCoins from 'lucide-react-native/icons/hand-coins';
import House from 'lucide-react-native/icons/house';
import Leaf from 'lucide-react-native/icons/leaf';
import Percent from 'lucide-react-native/icons/percent';
import PiggyBank from 'lucide-react-native/icons/piggy-bank';
import ReceiptText from 'lucide-react-native/icons/receipt-text';
import RotateCcw from 'lucide-react-native/icons/rotate-ccw';
import Shirt from 'lucide-react-native/icons/shirt';
import ShoppingBag from 'lucide-react-native/icons/shopping-bag';
import ShoppingCart from 'lucide-react-native/icons/shopping-cart';
import SlidersHorizontal from 'lucide-react-native/icons/sliders-horizontal';
import Store from 'lucide-react-native/icons/store';
import Tag from 'lucide-react-native/icons/tag';
import TagX from 'lucide-react-native/icons/tag-x';
import Utensils from 'lucide-react-native/icons/utensils';
import Wrench from 'lucide-react-native/icons/wrench';

// Every icon the app can draw, by Lucide name (ADR-0002). Per-icon imports keep the bundle to
// these files. The Flow 7 picker's ~80 icons get added here when that flow is built.
export const icons = {
  'arrow-down-left': ArrowDownLeft,
  'arrow-left-right': ArrowLeftRight,
  'arrow-up-right': ArrowUpRight,
  banknote: Banknote,
  briefcase: Briefcase,
  'car-front': CarFront,
  'chevron-right': ChevronRight,
  'circle-check': CircleCheck,
  'circle-dollar-sign': CircleDollarSign,
  clock: Clock,
  'credit-card': CreditCard,
  'hand-coins': HandCoins,
  house: House,
  leaf: Leaf,
  percent: Percent,
  'piggy-bank': PiggyBank,
  'receipt-text': ReceiptText,
  'rotate-ccw': RotateCcw,
  shirt: Shirt,
  'shopping-bag': ShoppingBag,
  'shopping-cart': ShoppingCart,
  'sliders-horizontal': SlidersHorizontal,
  store: Store,
  tag: Tag,
  'tag-x': TagX,
  utensils: Utensils,
  wrench: Wrench,
} as const satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof icons;

export function isIconName(name: string): name is IconName {
  return Object.hasOwn(icons, name);
}
