import React from 'react';
import { Image } from 'react-native';
const icons = { heart: require('../assets/ui/heart.png'), repost: require('../assets/ui/repost.png'), share: require('../assets/ui/share.png'), home: require('../assets/ui/home.png'), users: require('../assets/ui/users.png'), tasks: require('../assets/ui/tasks.png'), profile: require('../assets/ui/profile.png'), message: require('../assets/ui/message.png'), bell: require('../assets/ui/bell.png'), play: require('../assets/ui/play.png'), filter: require('../assets/ui/filter.png'), more: require('../assets/ui/more.png'), plus: require('../assets/ui/plus.png'), chevron: require('../assets/ui/chevron.png') };
export type AppIconName = keyof typeof icons;
export default function AppIcon({ name, color = '#1C2028', size = 24 }: { name: AppIconName; color?: string; size?: number }) {
  return <Image accessible={false} source={icons[name]} style={{ width: size, height: size, tintColor: color }} />;
}
