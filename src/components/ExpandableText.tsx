import React, { useState } from 'react';
import { View, Text, Pressable, StyleProp, TextStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

export default function ExpandableText({ text, style, enabled = true }: { text: string; style?: StyleProp<TextStyle>; enabled?: boolean }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [overflow, setOverflow] = useState(false);
  if (!text.trim()) return null;
  return <View>
    {enabled && <View pointerEvents="none" style={{ position: 'absolute', width: '100%', opacity: 0 }}>
      <Text accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={style} onTextLayout={e => setOverflow(e.nativeEvent.lines.length > 5)}>{text}</Text>
    </View>}
    <Text style={style} numberOfLines={enabled && !expanded ? 5 : undefined}>{text}</Text>
    {enabled && overflow && <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
      onPress={e => { e.stopPropagation(); setExpanded(value => !value); }}>
      <Text style={{ color: '#E50914', fontWeight: '600', paddingVertical: 8 }}>{expanded ? t('feed.post.showLess', 'Daha az göster') : t('feed.post.readMore', 'Devamını oku')}</Text>
    </Pressable>}
  </View>;
}
