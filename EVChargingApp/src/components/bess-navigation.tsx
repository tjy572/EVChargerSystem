import { router, usePathname } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

const tabs = [
  { label: 'Batteries', path: '/battery-storage' },
  { label: 'Control', path: '/bess/control' },
  { label: 'Energy use', path: '/bess/energy-usage' },
  { label: 'Health', path: '/bess/health' },
  { label: 'Reports', path: '/bess/energy-report' },
] as const;

export function BessNavigation() {
  const pathname = usePathname();
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
    {tabs.map((tab) => {
      const selected = pathname === tab.path;
      return <Pressable key={tab.path} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => router.replace(tab.path)} style={[styles.tab, selected && styles.selected]}>
        <Text style={[styles.text, selected && styles.selectedText]}>{tab.label}</Text>
      </Pressable>;
    })}
  </ScrollView>;
}

const styles = StyleSheet.create({ row: { gap: 7, paddingVertical: 2, paddingBottom: 14 }, tab: { borderRadius: 10, borderWidth: 1, borderColor: '#D7E4DB', backgroundColor: '#FFFFFF', paddingHorizontal: 11, paddingVertical: 9 }, selected: { borderColor: '#168451', backgroundColor: '#EAF7EF' }, text: { color: '#52645A', fontSize: 10, fontWeight: '600' }, selectedText: { color: '#168451', fontWeight: '800' } });
