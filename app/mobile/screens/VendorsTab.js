// Replaces the "Vendors" placeholder in MainDrawer (Mockup M10: Vendor Discovery).
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Image, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { fetchVendors, CITIES, GARMENTS, SORTS, theme, badgeColor, trustColor, notify } from '../vendorApi';

const Chip = ({ label, active, onPress, icon }) => (
  <TouchableOpacity onPress={onPress} style={[s.chip, active && s.chipOn]}>
    {icon ? <Ionicons name={icon} size={13} color={active ? '#fff' : theme.accent} style={{ marginRight: 4 }} /> : null}
    <Text style={[s.chipText, active && s.chipTextOn]}>{label}</Text>
  </TouchableOpacity>
);

export default function VendorsTab({ navigation }) {
  const [city, setCity] = useState('Islamabad');
  const [coords, setCoords] = useState(null);          // set when "Near me" is on
  const [garment, setGarment] = useState(null);
  const [sort, setSort] = useState('match');
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const data = await fetchVendors({
        city: coords ? undefined : city, lat: coords?.lat, lng: coords?.lng, garment, sort, limit: 30,
      });
      setVendors(data.vendors);
    } catch (e) {
      setError(e.message || 'Could not load vendors. Is the backend running?');
    } finally { setLoading(false); }
  }, [city, coords, garment, sort]);

  useEffect(() => { load(); }, [load]);

  const nearMe = async () => {
    if (coords) { setCoords(null); return; }
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {                                   // FR10.4: fall back to the chosen city
      notify('Location off', 'Showing vendors for the selected city instead.');
      return;
    }
    const p = await Location.getCurrentPositionAsync({});
    setCoords({ lat: p.coords.latitude, lng: p.coords.longitude });
  };

  const renderItem = ({ item: v }) => (
    <TouchableOpacity style={s.card} onPress={() => navigation.navigate('VendorDetail', { id: v.id, garment })}>
      {v.shop_photo_url ? (
        <Image source={{ uri: v.shop_photo_url }} style={s.shopPhoto} />
      ) : (
        <View style={s.shopPhotoPlaceholder}>
          <Ionicons name="storefront-outline" size={28} color={theme.muted} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={s.name} numberOfLines={1}>{v.name}</Text>
        <Text style={s.sub}>{v.vendor_type} | {v.city}{v.distance_km != null ? ` | ${v.distance_km} km` : ''}</Text>
        <Text style={s.sub} numberOfLines={1}>{(v.specialization || []).join(', ')}</Text>
        <Text style={s.price}>PKR {v.price_min} - {v.price_max}</Text>
        <View style={[s.badge, { backgroundColor: badgeColor(v.trust_badge) }]}>
          <Text style={s.badgeText}>{v.trust_badge}</Text>
        </View>
      </View>
      <View style={s.right}>
        <Text style={[s.trust, { color: trustColor(v.trust_score || 0) }]}>{v.trust_score ?? '-'}</Text>
        <Text style={s.trustLbl}>TRUST</Text>
        <Text style={s.rating}>★ {v.avg_rating} ({v.review_count})</Text>
        <Text style={s.match}>{v.match_score}% match</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={s.container}>
      <View style={s.headRow}>
        <View>
          <Text style={s.title}>Vendors</Text>
          <Text style={s.caption}>Curated artisans for your perfect fit.</Text>
        </View>
        <TouchableOpacity style={s.mapBtn} onPress={() => navigation.navigate('VendorMap', { city: coords ? null : city })}>
          <Ionicons name="map" size={16} color="#fff" /><Text style={s.mapBtnText}> Map</Text>
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.row}>
        <Chip label="Near me" icon="locate" active={!!coords} onPress={nearMe} />
        {CITIES.map((c) => <Chip key={c} label={c} active={!coords && city === c} onPress={() => { setCoords(null); setCity(c); }} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.row}>
        {GARMENTS.map((g) => <Chip key={g} label={g} active={garment === g} onPress={() => setGarment(garment === g ? null : g)} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.row}>
        {SORTS.map((o) => <Chip key={o.key} label={o.label} active={sort === o.key} onPress={() => setSort(o.key)} />)}
      </ScrollView>

      {loading ? <ActivityIndicator color={theme.accent} style={{ marginTop: 30 }} />
        : error ? (
          <View style={s.center}><Text style={s.err}>{error}</Text>
            <TouchableOpacity onPress={load}><Text style={s.retry}>Try again</Text></TouchableOpacity></View>
        ) : (
          <FlatList data={vendors} keyExtractor={(v) => String(v.id)} renderItem={renderItem}
            contentContainerStyle={{ paddingBottom: 30 }}
            ListEmptyComponent={<Text style={s.empty}>No vendors found. Try another city or garment.</Text>} />
        )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg, paddingHorizontal: 16, paddingTop: 12 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  title: { fontSize: 24, fontWeight: '700', color: theme.ink },
  caption: { fontSize: 12, color: theme.muted },
  mapBtn: { flexDirection: 'row', backgroundColor: theme.accent, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, alignItems: 'center' },
  mapBtnText: { color: '#fff', fontWeight: '600' },
  row: { flexGrow: 0, marginBottom: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.card, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6, marginRight: 8, borderWidth: 1, borderColor: theme.line },
  chipOn: { backgroundColor: theme.accent, borderColor: theme.accent },
  chipText: { color: theme.accent, fontSize: 12, fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  card: { flexDirection: 'row', backgroundColor: theme.card, borderRadius: 14, padding: 14, marginTop: 10, borderWidth: 1, borderColor: theme.line },
  shopPhoto: {
  width: 82,
  height: 90,
  borderRadius: 10,
  marginRight: 12,
  backgroundColor: theme.line,
},
shopPhotoPlaceholder: {
  width: 82,
  height: 90,
  borderRadius: 10,
  marginRight: 12,
  backgroundColor: theme.bg,
  borderWidth: 1,
  borderColor: theme.line,
  alignItems: 'center',
  justifyContent: 'center',
},
  name: { fontSize: 16, fontWeight: '700', color: theme.ink },
  sub: { fontSize: 12, color: theme.muted, marginTop: 2 },
  price: { fontSize: 12, color: theme.gold, fontWeight: '600', marginTop: 4 },
  badge: { alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, marginTop: 6 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  right: { alignItems: 'flex-end', justifyContent: 'center', minWidth: 90 },
  trust: { fontSize: 28, fontWeight: '800' },
  trustLbl: { fontSize: 9, color: theme.muted, letterSpacing: 1 },
  rating: { fontSize: 12, color: theme.ink, marginTop: 4 },
  match: { fontSize: 11, color: theme.gold, marginTop: 2, fontWeight: '600' },
  center: { alignItems: 'center', marginTop: 40 }, err: { color: '#C0392B', textAlign: 'center' },
  retry: { color: theme.accent, fontWeight: '700', marginTop: 10 },
  empty: { textAlign: 'center', color: theme.muted, marginTop: 40 },
});
