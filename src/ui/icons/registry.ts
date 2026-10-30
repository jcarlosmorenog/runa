import type { LucideIcon } from 'lucide-react-native';
import ArrowDownLeft from 'lucide-react-native/icons/arrow-down-left';
import ArrowLeftRight from 'lucide-react-native/icons/arrow-left-right';
import ArrowUpDown from 'lucide-react-native/icons/arrow-up-down';
import ArrowUpRight from 'lucide-react-native/icons/arrow-up-right';
import Banknote from 'lucide-react-native/icons/banknote';
import Briefcase from 'lucide-react-native/icons/briefcase';
import CalendarX from 'lucide-react-native/icons/calendar-x';
import CarFront from 'lucide-react-native/icons/car-front';
import ChartColumn from 'lucide-react-native/icons/chart-column';
import Check from 'lucide-react-native/icons/check';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import CircleDollarSign from 'lucide-react-native/icons/circle-dollar-sign';
import CirclePlus from 'lucide-react-native/icons/circle-plus';
import CircleX from 'lucide-react-native/icons/circle-x';
import Clock from 'lucide-react-native/icons/clock';
import CreditCard from 'lucide-react-native/icons/credit-card';
import Globe from 'lucide-react-native/icons/globe';
import HandCoins from 'lucide-react-native/icons/hand-coins';
import House from 'lucide-react-native/icons/house';
import Info from 'lucide-react-native/icons/info';
import Landmark from 'lucide-react-native/icons/landmark';
import Leaf from 'lucide-react-native/icons/leaf';
import Pencil from 'lucide-react-native/icons/pencil';
import Percent from 'lucide-react-native/icons/percent';
import PiggyBank from 'lucide-react-native/icons/piggy-bank';
import Plus from 'lucide-react-native/icons/plus';
import ReceiptText from 'lucide-react-native/icons/receipt-text';
import RotateCcw from 'lucide-react-native/icons/rotate-ccw';
import Search from 'lucide-react-native/icons/search';
import Settings from 'lucide-react-native/icons/settings';
import Shirt from 'lucide-react-native/icons/shirt';
import ShoppingBag from 'lucide-react-native/icons/shopping-bag';
import ShoppingCart from 'lucide-react-native/icons/shopping-cart';
import SlidersHorizontal from 'lucide-react-native/icons/sliders-horizontal';
import Store from 'lucide-react-native/icons/store';
import Tag from 'lucide-react-native/icons/tag';
import TagX from 'lucide-react-native/icons/tag-x';
import TextAlignStart from 'lucide-react-native/icons/text-align-start';
import Trash from 'lucide-react-native/icons/trash';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import Undo2 from 'lucide-react-native/icons/undo-2';
import Utensils from 'lucide-react-native/icons/utensils';
import Wallet from 'lucide-react-native/icons/wallet';
import Wrench from 'lucide-react-native/icons/wrench';

// Every icon the app can draw, by Lucide name (ADR-0002). Per-icon imports keep the bundle to
// these files. The Flow 7 picker's ~80 icons get added here when that flow is built.
export const icons = {
  'arrow-down-left': ArrowDownLeft,
  'arrow-left-right': ArrowLeftRight,
  'arrow-up-down': ArrowUpDown,
  'arrow-up-right': ArrowUpRight,
  banknote: Banknote,
  briefcase: Briefcase,
  'calendar-x': CalendarX,
  'car-front': CarFront,
  'chart-column': ChartColumn,
  check: Check,
  'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'circle-alert': CircleAlert,
  'circle-check': CircleCheck,
  'circle-dollar-sign': CircleDollarSign,
  'circle-plus': CirclePlus,
  'circle-x': CircleX,
  clock: Clock,
  'credit-card': CreditCard,
  globe: Globe,
  'hand-coins': HandCoins,
  house: House,
  info: Info,
  landmark: Landmark,
  leaf: Leaf,
  pencil: Pencil,
  percent: Percent,
  'piggy-bank': PiggyBank,
  plus: Plus,
  'receipt-text': ReceiptText,
  'rotate-ccw': RotateCcw,
  search: Search,
  settings: Settings,
  shirt: Shirt,
  'shopping-bag': ShoppingBag,
  'shopping-cart': ShoppingCart,
  'sliders-horizontal': SlidersHorizontal,
  store: Store,
  tag: Tag,
  'tag-x': TagX,
  'text-align-start': TextAlignStart,
  trash: Trash,
  'triangle-alert': TriangleAlert,
  'undo-2': Undo2,
  utensils: Utensils,
  wallet: Wallet,
  wrench: Wrench,
} as const satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof icons;

export function isIconName(name: string): name is IconName {
  return Object.hasOwn(icons, name);
}
