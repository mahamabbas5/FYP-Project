// Map screen: Pins (colour = trust level) or Heatmap (tailoring hotspots).
import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import VendorMap from '../components/VendorMap';
import { fetchVendors, fetchHeatmap, theme } from '../vendorApi';

export default function VendorMapScreen({ navigation, route }) {
  const city = route.params?.city || null;
  const [mode, setMode] = useState('pins');
  const [vendors, setVendors] = useState([]);
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [v, h] = await Promise.all([fetchVendors({ city, limit: 100 }), fetchHeatmap(city)]);
        setVendors(v.vendors); setPoints(h);
      } catch (e) { setError(e.message); } finally { setLoading(false); }
    })();
  }, [city]);

  const open = useCallback((id) => navigation.navigate('VendorDetail', { id }), [navigation]);

  return (
    <View style={s.container}>
      <View style={s.bar}>
        <TouchableOpacity onPress={() => navigation.goBack()}><Text style={s.back}>‹ Back</Text></TouchableOpacity>
        <View style={s.toggle}>
          {['pins', 'heat'].map((m) => (
            <TouchableOpacity key={m} onPress={() => setMode(m)} style={[s.tab, mode === m && s.tabOn]}>
              <Text style={[s.tabText, mode === m && s.tabTextOn]}>{m === 'pins' ? 'Pins' : 'Hotspots'}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
      {mode === 'pins' && (
        <View style={s.legend}>
          <Text style={[s.dot, { color: '#2E7D5B' }]}>● Trust 75+</Text>
          <Text style={[s.dot, { color: '#C77D00' }]}>● 60-74</Text>
          <Text style={[s.dot, { color: '#C0392B' }]}>● below 60</Text>
        </View>
      )}
      {loading ? <ActivityIndicator color={theme.accent} style={{ marginTop: 40 }} />
        : error ? <Text style={s.err}>{error}</Text>
        : <VendorMap mode={mode} vendors={vendors} points={points} onOpenVendor={open} />}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, paddingTop: 44 },
  back: { color: theme.accent, fontWeight: '700', fontSize: 16 },
  toggle: { flexDirection: 'row', backgroundColor: theme.card, borderRadius: 18, borderWidth: 1, borderColor: theme.line },
  tab: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 18 }, tabOn: { backgroundColor: theme.accent },
  tabText: { color: theme.accent, fontWeight: '600' }, tabTextOn: { color: '#fff' },
  legend: { flexDirection: 'row', justifyContent: 'center', paddingBottom: 6 },
  dot: { fontSize: 12, marginHorizontal: 8, fontWeight: '600' },
  err: { color: '#C0392B', textAlign: 'center', marginTop: 40, padding: 20 },
});
