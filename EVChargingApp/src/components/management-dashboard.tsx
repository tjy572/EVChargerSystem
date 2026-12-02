import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { signOut } from '@/services/auth';
import { useDashboard } from '@/viewmodels/use-dashboard';

type ManagementDashboardProps = {
  role: 'super_admin' | 'operator';
  description: string;
};

export function ManagementDashboard({ role, description }: ManagementDashboardProps) {
  const dashboard = useDashboard();
  const roleLabel = role === 'super_admin' ? 'SUPER ADMIN' : 'WHITE LABEL OPERATOR';
  const metrics = [
    {
      label: role === 'super_admin' ? 'Charging stations' : 'My locations',
      value: dashboard.summary ? dashboard.summary.locations.toLocaleString() : '—',
      detail: role === 'super_admin' ? 'Across the network' : 'Assigned to your account',
    },
    {
      label: 'Available chargers',
      value: dashboard.summary ? dashboard.summary.available_chargers.toLocaleString() : '—',
      detail: 'Ready to use',
    },
    {
      label: 'Active sessions',
      value: dashboard.summary ? dashboard.summary.active_sessions.toLocaleString() : '—',
      detail: 'Charging right now',
    },
    {
      label: 'Energy today',
      value: dashboard.summary ? dashboard.summary.energy_today_kwh.toFixed(1) : '—',
      detail: 'kWh for sessions started today',
    },
  ];

  async function handleSignOut() {
    await signOut();
    router.replace('/');
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.brandMark}><Text style={styles.bolt}>ϟ</Text></View>
            <Text style={styles.brand}>EV CHARGE</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => { void handleSignOut(); }} style={styles.signOutButton}>
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
        </View>

        <View style={styles.headingBlock}>
          <Text style={styles.eyebrow}>{roleLabel} DASHBOARD</Text>
          <Text style={styles.title}>Welcome back</Text>
          <Text style={styles.description}>{description}</Text>
        </View>

        <Pressable accessibilityRole="button" onPress={() => router.push('/stations')} style={styles.stationsButton}>
          <View>
            <Text style={styles.stationsButtonTitle}>Charging stations</Text>
            <Text style={styles.stationsButtonDetail}>View and manage station details</Text>
          </View>
          <Text style={styles.stationsArrow}>→</Text>
        </Pressable>

        <Pressable accessibilityRole="button" onPress={() => router.push('/payment-transactions')} style={styles.paymentsButton}>
          <View>
            <Text style={styles.paymentsButtonTitle}>Open Payment System</Text>
            <Text style={styles.paymentsButtonDetail}>Transactions, refunds, history and revenue</Text>
          </View>
          <Text style={styles.stationsArrow}>→</Text>
        </Pressable>

        <Pressable accessibilityRole="button" onPress={() => router.push('/dlm')} style={styles.dlmButton}>
          <View>
            <Text style={styles.paymentsButtonTitle}>Dynamic Load Management</Text>
            <Text style={styles.paymentsButtonDetail}>Review chargers and set priority order</Text>
          </View>
          <Text style={styles.stationsArrow}>→</Text>
        </Pressable>

        <Pressable accessibilityRole="button" onPress={() => router.push('/battery-storage')} style={styles.bessButton}>
          <View>
            <Text style={styles.paymentsButtonTitle}>Battery Energy Storage System</Text>
            <Text style={styles.paymentsButtonDetail}>Battery status, energy use, health and reports</Text>
          </View>
          <Text style={styles.stationsArrow}>→</Text>
        </Pressable>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Overview</Text>
          <Pressable accessibilityRole="button" disabled={dashboard.isLoading} onPress={() => { void dashboard.refresh(); }} style={styles.refreshButton}>
            <Text style={[styles.refreshText, dashboard.isLoading && styles.refreshTextDisabled]}>
              {dashboard.isLoading ? 'Loading…' : 'Refresh'}
            </Text>
          </Pressable>
        </View>

        {dashboard.error ? <Text accessibilityRole="alert" style={styles.error}>{dashboard.error}</Text> : null}
        <View style={styles.dataNote}>
          <View style={styles.statusDot} />
          <Text style={styles.dataNoteText}>Counts are loaded from your database records.</Text>
        </View>

        <View style={styles.metricsGrid}>
          {metrics.map((metric) => (
            <View key={metric.label} style={styles.metricCard}>
              <Text style={styles.metricLabel}>{metric.label}</Text>
              <Text style={styles.metricValue}>{metric.value}</Text>
              <Text style={styles.metricDetail}>{metric.detail}</Text>
            </View>
          ))}
        </View>

        <Pressable accessibilityRole="button" onPress={() => router.push('/charging-sessions')} style={styles.nextCard}>
          <Text style={styles.nextEyebrow}>SESSION ACTIVITY</Text>
          <Text style={styles.nextTitle}>View charging sessions</Text>
          <Text style={styles.nextDescription}>Review active and completed charging activity from your network.</Text>
          <Text style={styles.sessionsLink}>Open sessions  →</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F4F7F4' },
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 22, paddingTop: 14, paddingBottom: 30 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandMark: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#168451' },
  bolt: { color: '#FFFFFF', fontSize: 23, fontWeight: '800' },
  brand: { color: '#17231D', fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },
  signOutButton: { borderRadius: 9, borderWidth: 1, borderColor: '#D7E4DB', paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#FFFFFF' },
  signOutText: { color: '#52645A', fontSize: 12, fontWeight: '700' },
  headingBlock: { marginTop: 34, marginBottom: 20 },
  eyebrow: { color: '#168451', fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: '#17231D', fontSize: 29, fontWeight: '800', marginTop: 7 },
  description: { color: '#718078', fontSize: 14, lineHeight: 21, marginTop: 7 },
  stationsButton: { minHeight: 68, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DCE9DF', paddingHorizontal: 16, marginBottom: 23 },
  stationsButtonTitle: { color: '#17231D', fontSize: 14, fontWeight: '700' },
  stationsButtonDetail: { color: '#718078', fontSize: 11, marginTop: 4 },
  stationsArrow: { color: '#168451', fontSize: 22, fontWeight: '600' },
  paymentsButton: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 14, backgroundColor: '#EAF7EF', borderWidth: 1, borderColor: '#CBE9D6', paddingHorizontal: 16, marginTop: -12, marginBottom: 23 },
  paymentsButtonTitle: { color: '#17231D', fontSize: 14, fontWeight: '700' },
  paymentsButtonDetail: { color: '#718078', fontSize: 11, marginTop: 4 },
  dlmButton: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DCE9DF', paddingHorizontal: 16, marginTop: -12, marginBottom: 23 },
  bessButton: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 14, backgroundColor: '#EAF7EF', borderWidth: 1, borderColor: '#CBE9D6', paddingHorizontal: 16, marginTop: -12, marginBottom: 23 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionTitle: { color: '#17231D', fontSize: 17, fontWeight: '700' },
  refreshButton: { paddingVertical: 6, paddingLeft: 12 },
  refreshText: { color: '#168451', fontSize: 12, fontWeight: '700' },
  refreshTextDisabled: { color: '#718078' },
  error: { color: '#C62828', backgroundColor: '#FFF1F0', borderRadius: 10, padding: 12, fontSize: 12, lineHeight: 17, marginBottom: 12 },
  dataNote: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, backgroundColor: '#EAF7EF', paddingHorizontal: 12, marginBottom: 14 },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#168451' },
  dataNoteText: { color: '#326849', fontSize: 11, fontWeight: '600' },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  metricCard: { width: '48%', minHeight: 132, flexGrow: 1, borderRadius: 16, borderWidth: 1, borderColor: '#E5ECE7', backgroundColor: '#FFFFFF', padding: 16 },
  metricLabel: { color: '#718078', fontSize: 12, fontWeight: '600' },
  metricValue: { color: '#17231D', fontSize: 27, fontWeight: '800', marginTop: 14 },
  metricDetail: { color: '#168451', fontSize: 11, marginTop: 4 },
  nextCard: { borderRadius: 16, backgroundColor: '#172E23', padding: 18, marginTop: 20 },
  nextEyebrow: { color: '#A9D9BC', fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  nextTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', marginTop: 8 },
  nextDescription: { color: '#D0DED5', fontSize: 12, lineHeight: 18, marginTop: 5 },
  sessionsLink: { color: '#A9D9BC', fontSize: 12, fontWeight: '700', marginTop: 13 },
});
