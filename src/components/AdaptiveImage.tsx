import React from 'react';
import { Image, ImageStyle, StyleProp } from 'react-native';

// All feed media shares a 16:9 frame. Contain preserves the full original image.
export default function AdaptiveImage({ uri, style }: { uri: string; style?: StyleProp<ImageStyle> }) {
  return <Image source={{ uri }} style={[style, { width: '100%', height: undefined, aspectRatio: 16 / 9, backgroundColor: '#08090C' }]} resizeMode="contain" />;
}
