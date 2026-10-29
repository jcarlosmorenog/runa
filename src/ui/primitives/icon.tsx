import { type IconName, icons, isIconName } from '../icons/registry';

type IconProps = {
  /** Lucide name. Names stored in data (category icons) may be unknown; they draw `tag`. */
  name: IconName | (string & {});
  size: number;
  color: string;
  strokeWidth?: number;
};

/** A decorative Lucide icon: hidden from VoiceOver, the surrounding control carries the label. */
export function Icon({ name, size, color, strokeWidth = 2 }: IconProps) {
  const Glyph = icons[isIconName(name) ? name : 'tag'];
  return (
    <Glyph
      size={size}
      color={color}
      strokeWidth={strokeWidth}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
