// Tailor registration: shown right after a TAILOR account logs in for the first time (replaces ProfileSetup),
// and again from "My Shop > Edit profile". Saving creates/updates the tailor profile AND the Module 8 vendor record.
import React, { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { signOut } from 'firebase/auth';
import * as Location from 'expo-location';
import { auth } from '../firebaseConfig';
import { useAuthStatus } from '../AuthContext';
import { CITIES, CITY_CENTERS, SPECIALIZATIONS, fetchMyTailor, saveTailorProfile } from '../vendorApi';

const PHONE_REGEX = /^(?:\+92|0092|92|0)?3\d{9}$/;

const Chip = ({ label, active, onPress }) => (
  <TouchableOpacity onPress={onPress} style={[styles.chip, active && styles.chipOn]}>
    <Text style={[styles.chipText, active && styles.chipTextOn]}>{label}</Text>
  </TouchableOpacity>
);

export default function TailorProfileSetupScreen({ navigation }) {
  const { markProfileComplete } = useAuthStatus();
  const [loadingExisting, setLoadingExisting] = useState(true);
  const [isEdit, setIsEdit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});

  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState(null);
  const [specs, setSpecs] = useState([]);
  const [years, setYears] = useState('');
  const [priceMin, setPriceMin] = useState('');
  const [priceMax, setPriceMax] = useState('');
  const [openingTime, setOpeningTime] = useState('');
  const [closingTime, setClosingTime] = useState('');
  const [weeklyClosedDay, setWeeklyClosedDay] = useState('');
  const [about, setAbout] = useState('');

  // Pre-fill when a tailor opens this screen again to edit
  useEffect(() => {
    (async () => {
      try {
        const p = await fetchMyTailor();
        if (p) {
          setIsEdit(true);
          setBusinessName(p.business_name || ''); setPhone(p.phone || ''); setCity(p.city || '');
          setAddress(p.address || ''); setCoords({ lat: p.lat, lng: p.lng }); setSpecs(p.specialization || []);
          setYears(String(p.years_experience ?? '')); setPriceMin(String(p.price_min ?? '')); setPriceMax(String(p.price_max ?? ''));
          setOpeningTime(p.opening_time || '');
          setClosingTime(p.closing_time || '');
          setWeeklyClosedDay(p.weekly_closed_day || '');
          setAbout(p.about || '');
        }
      } catch (e) { /* new tailor or offline: start with an empty form */ }
      setLoadingExisting(false);
    })();
  }, []);

  const clear = (k) => errors[k] && setErrors((prev) => ({ ...prev, [k]: '' }));

  const useMyLocation = async () => {
    setLocating(true); clear('location');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setErrors((prev) => ({ ...prev, location: 'Location permission denied. Use "City centre" instead, or allow location.' }));
      } else {
        const pos = await Location.getCurrentPositionAsync({});
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      }
    } catch (e) {
      setErrors((prev) => ({ ...prev, location: 'Could not get your location. Use "City centre" instead.' }));
    }
    setLocating(false);
  };

  const useCityCentre = () => {
    if (!city) { setErrors((prev) => ({ ...prev, location: 'Choose your city first.' })); return; }
    const [lat, lng] = CITY_CENTERS[city];
    setCoords({ lat, lng }); clear('location');
  };

  const toggleSpec = (s) => {
    clear('specs');
    setSpecs((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : prev.length < 4 ? [...prev, s] : prev));
  };

  const validate = () => {
    const e = {};

    if (businessName.trim().length < 2) {
      e.businessName = 'Enter your shop name (at least 2 characters).';
    }

    if (!PHONE_REGEX.test(phone.replace(/[\s-]/g, ''))) {
      e.phone = 'Enter a valid mobile number, e.g. 0300 1234567.';
    }

    if (!city) e.city = 'Choose your city.';
    if (!coords) e.location = 'Set your shop location.';
    if (specs.length < 1) e.specs = 'Choose 1 to 4 specializations.';

    const y = parseInt(years, 10);
    if (!(y >= 0 && y <= 60)) {
      e.years = 'Enter years of experience (0-60).';
    }

    const lo = parseInt(priceMin, 10);
    const hi = parseInt(priceMax, 10);

    if (!(lo >= 0) || !(hi >= 0)) {
      e.price = 'Enter your usual price range in PKR.';
    } else if (lo > hi) {
      e.price = 'Minimum price cannot be higher than maximum.';
    }

    const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

    if (openingTime.trim() && !timeRegex.test(openingTime.trim())) {
      e.openingTime = 'Use 24-hour time, e.g. 09:00.';
    }

    if (closingTime.trim() && !timeRegex.test(closingTime.trim())) {
      e.closingTime = 'Use 24-hour time, e.g. 20:00.';
    }

    if (!!openingTime.trim() !== !!closingTime.trim()) {
      e.hours = 'Please enter both opening and closing times.';
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async () => {
    setError('');
    if (!validate()) return;
    setSaving(true);
    try {
      await saveTailorProfile({
        business_name: businessName.trim(), 
        phone: phone.trim(), 
        city, 
        address: address.trim(),
        lat: coords.lat, 
        lng: coords.lng, 
        specialization: specs, 
        years_experience: parseInt(years, 10),
        price_min: parseInt(priceMin, 10), 
        price_max: parseInt(priceMax, 10), 
        opening_hours: '',
        opening_time: openingTime.trim(),
        closing_time: closingTime.trim(),
        weekly_closed_day: weeklyClosedDay,
        about: about.trim(),
      });
      setSaving(false);
      markProfileComplete();                                   // first time: the navigator swaps to the app
      if (navigation && navigation.canGoBack && navigation.canGoBack()) navigation.goBack();   // editing: return
    } catch (e) {
      setSaving(false);
      setError(e.message || 'Could not save your profile. Please try again.');
    }
  };

  if (loadingExisting) {
    return <View style={styles.center}><ActivityIndicator color="#5C4A42" /></View>;
  }

  const err = (k) => (errors[k] ? <Text style={styles.fieldError}>{errors[k]}</Text> : null);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#FBF1EA' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.brand}>FitCheck</Text>
        <Text style={styles.title}>{isEdit ? 'Edit your shop' : 'Set up your shop'}</Text>
        <Text style={styles.subtitle}>Customers will find you in the Vendors tab once this is saved.</Text>

        {!!error && <View style={styles.errorBox}><Text style={styles.errorBoxText}>{error}</Text></View>}

        <Text style={styles.label}>Shop / boutique name <Text style={styles.req}>*</Text></Text>
        <TextInput style={[styles.input, errors.businessName && styles.inputError]} placeholder="e.g. Noor Bridal House"
          placeholderTextColor="#999" value={businessName} maxLength={60}
          onChangeText={(t) => { setBusinessName(t); clear('businessName'); }} />
        {err('businessName')}

        <Text style={styles.label}>Phone number <Text style={styles.req}>*</Text></Text>
        <TextInput style={[styles.input, errors.phone && styles.inputError]} placeholder="0300 1234567" placeholderTextColor="#999"
          value={phone} keyboardType="phone-pad" maxLength={16} onChangeText={(t) => { setPhone(t); clear('phone'); }} />
        {err('phone')}

        <Text style={styles.label}>City <Text style={styles.req}>*</Text></Text>
        <View style={styles.wrap}>{CITIES.map((c) => <Chip key={c} label={c} active={city === c} onPress={() => { setCity(c); clear('city'); }} />)}</View>
        {err('city')}

        <Text style={styles.label}>Area / address</Text>
        <TextInput style={styles.input} placeholder="e.g. F-7 Markaz, Shop 12" placeholderTextColor="#999"
          value={address} maxLength={120} onChangeText={setAddress} />

        <Text style={styles.label}>Shop location <Text style={styles.req}>*</Text></Text>
        <View style={styles.wrap}>
          <TouchableOpacity style={styles.smallBtn} onPress={useMyLocation} disabled={locating}>
            {locating ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.smallBtnText}>Use my current location</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={[styles.smallBtn, styles.smallBtnLight]} onPress={useCityCentre}>
            <Text style={[styles.smallBtnText, { color: '#5C4A42' }]}>City centre</Text>
          </TouchableOpacity>
        </View>
        {coords && <Text style={styles.okText}>Location set: {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}</Text>}
        {err('location')}
        <Text style={styles.hint}>Stand inside your shop when you tap "current location" so customers get an accurate distance.</Text>

        <Text style={styles.label}>Specialization (choose up to 4) <Text style={styles.req}>*</Text></Text>
        <View style={styles.wrap}>{SPECIALIZATIONS.map((s) => <Chip key={s} label={s} active={specs.includes(s)} onPress={() => toggleSpec(s)} />)}</View>
        {err('specs')}

        <Text style={styles.label}>Years of experience <Text style={styles.req}>*</Text></Text>
        <TextInput style={[styles.input, errors.years && styles.inputError]} placeholder="e.g. 8" placeholderTextColor="#999"
          value={years} keyboardType="number-pad" maxLength={2} onChangeText={(t) => { setYears(t); clear('years'); }} />
        {err('years')}

        <Text style={styles.label}>Usual price per suit (PKR) <Text style={styles.req}>*</Text></Text>
        <View style={{ flexDirection: 'row' }}>
          <TextInput style={[styles.input, { flex: 1, marginRight: 8 }, errors.price && styles.inputError]} placeholder="From, e.g. 3000"
            placeholderTextColor="#999" value={priceMin} keyboardType="number-pad" maxLength={7} onChangeText={(t) => { setPriceMin(t); clear('price'); }} />
          <TextInput style={[styles.input, { flex: 1 }, errors.price && styles.inputError]} placeholder="To, e.g. 12000"
            placeholderTextColor="#999" value={priceMax} keyboardType="number-pad" maxLength={7} onChangeText={(t) => { setPriceMax(t); clear('price'); }} />
        </View>
        {err('price')}

        <Text style={styles.label}>Opening time</Text>
        <TextInput
          style={[styles.input, errors.openingTime && styles.inputError]}
          placeholder="e.g. 09:00 (9 AM)"
          placeholderTextColor="#999"
          value={openingTime}
          onChangeText={(value) => {
            setOpeningTime(value);
            clear('openingTime');
            clear('hours');
          }}
          maxLength={5}
        />
        {err('openingTime')}

        <Text style={styles.label}>Closing time</Text>
        <TextInput
          style={[styles.input, errors.closingTime && styles.inputError]}
          placeholder="e.g. 20:00 (8 PM)"
          placeholderTextColor="#999"
          value={closingTime}
          onChangeText={(value) => {
            setClosingTime(value);
            clear('closingTime');
            clear('hours');
          }}
          maxLength={5}
        />
        {err('closingTime')}
        {err('hours')}

        <Text style={styles.label}>Weekly day off</Text>
        <View style={styles.wrap}>
          {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day) => (
            <Chip
              key={day}
              label={day}
              active={weeklyClosedDay === day}
              onPress={() => setWeeklyClosedDay(
                weeklyClosedDay === day ? '' : day
              )}
            />
          ))}
        </View>

        <Text style={styles.label}>About your shop</Text>
        <TextInput style={[styles.input, { minHeight: 70, borderRadius: 16, textAlignVertical: 'top' }]} placeholder="A short introduction for customers"
          placeholderTextColor="#999" value={about} multiline maxLength={300} onChangeText={setAbout} />

        <TouchableOpacity style={styles.button} onPress={save} disabled={saving}>
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{isEdit ? 'Save changes' : 'Save and list my shop'}</Text>}
        </TouchableOpacity>

        {isEdit
          ? <TouchableOpacity onPress={() => navigation.goBack()}><Text style={styles.link}>Cancel</Text></TouchableOpacity>
          : <TouchableOpacity onPress={() => signOut(auth)}><Text style={styles.link}>Log out</Text></TouchableOpacity>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: '#FBF1EA', justifyContent: 'center', alignItems: 'center' },
  container: { padding: 24, paddingTop: 48, paddingBottom: 48 },
  brand: { fontSize: 20, fontWeight: '600', textAlign: 'center', marginBottom: 12, color: '#3A2E2A' },
  title: { fontSize: 24, fontWeight: '700', textAlign: 'center', color: '#3A2E2A' },
  subtitle: { fontSize: 13, textAlign: 'center', color: '#7A6F6A', marginBottom: 18 },
  errorBox: { backgroundColor: '#FBE4E4', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, marginBottom: 12 },
  errorBoxText: { color: '#A23B3B', fontSize: 13, textAlign: 'center' },
  label: { fontSize: 13, color: '#3A2E2A', marginBottom: 6, marginTop: 14 },
  req: { color: '#C0392B' },
  input: { backgroundColor: '#F3E7DE', borderRadius: 24, paddingHorizontal: 16, paddingVertical: 12, fontSize: 15, color: '#3A2E2A' },
  inputError: { borderWidth: 1, borderColor: '#D97575' },
  fieldError: { color: '#A23B3B', fontSize: 12, marginTop: 4, marginLeft: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: { backgroundColor: '#F3E7DE', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7, marginRight: 8, marginBottom: 8, borderWidth: 1, borderColor: '#E4D2C4' },
  chipOn: { backgroundColor: '#5C4A42', borderColor: '#5C4A42' },
  chipText: { color: '#5C4A42', fontSize: 12, fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  smallBtn: { backgroundColor: '#5C4A42', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9, marginRight: 8, marginBottom: 8 },
  smallBtnLight: { backgroundColor: '#F3E7DE', borderWidth: 1, borderColor: '#E4D2C4' },
  smallBtnText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  okText: { color: '#2E7D5B', fontSize: 12, fontWeight: '600', marginTop: 2 },
  hint: { color: '#7A6F6A', fontSize: 11, marginTop: 4 },
  button: { backgroundColor: '#5C4A42', borderRadius: 24, paddingVertical: 14, marginTop: 28, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  link: { marginTop: 16, textAlign: 'center', color: '#7A6F6A', fontSize: 13 },
});
