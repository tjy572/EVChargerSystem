import { router, usePathname } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const green = '#168451';
const items = [
  { path: '/payments', label: 'Process' },
  { path: '/payment-transactions', label: 'Transactions' },
  { path: '/refunds', label: 'Refunds' },
  { path: '/payment-history', label: 'History' },
  { path: '/revenue-report', label: 'Revenue' },
] as const;

export function PaymentNavigation() {
  const pathname = usePathname();
  return (
    <View style={styles.container}>
      {items.map((item) => {
        const selected = pathname === item.path;
        return (
          <Pressable
            key={item.path}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => router.push(item.path)}
            style={[styles.item, selected && styles.itemSelected]}>
            <Text style={[styles.label, selected && styles.labelSelected]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 13, marginBottom: 3 },
  item: { borderWidth: 1, borderColor: '#D7E4DB', backgroundColor: '#FFFFFF', borderRadius: 9, paddingVertical: 7, paddingHorizontal: 9 },
  itemSelected: { borderColor: green, backgroundColor: '#EAF7EF' },
  label: { color: '#718078', fontSize: 9, fontWeight: '600' },
  labelSelected: { color: green, fontWeight: '800' },
});
