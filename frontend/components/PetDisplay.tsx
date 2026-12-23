import React from 'react';
import {
  View,
  Image,
  StyleSheet,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

export const petItemImages: Record<string, ImageSourcePropType> = {
  'Orange Bow': require('../assets/images/shop/item-previews/orange-bow.png'),
  'Pink Bow': require('../assets/images/shop/item-previews/pink-bow.png'),
  'Red Bow': require('../assets/images/shop/item-previews/red-bow.png'),
  'Brown Bow': require('../assets/images/shop/item-previews/brown-bow.png'),
  'Blue Bow': require('../assets/images/shop/item-previews/blue-bow.png'),
  'Green Bow': require('../assets/images/shop/item-previews/green-bow.png'),
};

type PetDisplayProps = {
  source: ImageSourcePropType;
  equippedItem?: string | null;
  variant?: 'head' | 'full';
  style?: StyleProp<ViewStyle>;
};

export default function PetDisplay({
  source,
  equippedItem,
  variant = 'full',
  style,
}: PetDisplayProps) {
  const accessory = equippedItem
    ? petItemImages[equippedItem]
    : undefined;

  return (
    <View style={[styles.container, style]}>
      <Image
        source={source}
        style={styles.goat}
        resizeMode="contain"
      />

      {accessory && (
        <Image
          source={accessory}
          style={[
            styles.accessory,
            variant === 'head'
              ? styles.headAccessory
              : styles.fullAccessory,
          ]}
          resizeMode="contain"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },

  goat: {
    width: '100%',
    height: '100%',
  },

  accessory: {
    position: 'absolute',
    zIndex: 2,
  },

  fullAccessory: {
    width: '30%',
    height: '30%',
    top: '0%',
    left: '50%',
  },

  headAccessory: {
    width: '34%',
    height: '34%',
    top: '9%',
    left: '46%',
  },
});