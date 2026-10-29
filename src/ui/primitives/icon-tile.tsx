import { StyleSheet, View } from 'react-native';

import type { IconName } from '../icons/registry';
import { radius, tileSize } from '../tokens';
import { Icon } from './icon';

export type TileSize = keyof typeof tileSize;

const GLYPH: Record<TileSize, number> = { micro: 12, tiny: 15, small: 17, medium: 19, large: 19 };
const RADIUS: Record<TileSize, number> = {
  micro: radius.badge,
  tiny: radius.tileTiny,
  small: radius.tileSmall,
  medium: radius.tileMedium,
  large: radius.tile,
};

type IconTileProps = {
  icon: IconName | (string & {});
  size?: TileSize;
  background: string;
  color: string;
};

/** Rounded square with a centered icon: category icons, direction arrows. Decorative. */
export function IconTile({ icon, size = 'large', background, color }: IconTileProps) {
  const side = tileSize[size];
  return (
    <View
      style={[
        styles.tile,
        { width: side, height: side, borderRadius: RADIUS[size], backgroundColor: background },
      ]}
    >
      <Icon name={icon} size={GLYPH[size]} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
