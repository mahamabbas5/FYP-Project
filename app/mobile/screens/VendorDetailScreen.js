// Mockup M11: Vendor Detail (customer view). Profile, trust score, about, work gallery, reviews,
// Send Design / Inquiry (+ optional measurement sharing) and Write a Review.
// UI redesign only: data loading (fetchVendor), reviews (postReview), design requests (postContact),
// call / WhatsApp handling and the route params ({ id, garment }) all work exactly as before.
import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, ActivityIndicator,
  Linking, Image, Modal, KeyboardAvoidingView, Platform, useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchVendor, postReview, postContact, theme, badgeColor, trustColor, notify } from '../vendorApi';

const GREEN = '#2E7D5B';
const RED = '#C0392B';
const STAR = '#E0A526';
const SURFACE = '#FDF8F4';
const WIDE_BREAKPOINT = 700;          // tablets / Expo web: About section becomes two columns
const REVIEWS_PREVIEW = 3;
const PHOTOS_PREVIEW = 5;

// ---------- helpers ----------
const cap = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
const pct = (x) => (x == null ? '—' : `${Math.round(Number(x) * 100)}%`);
const when = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const fmtTime = (t) => {                                   // "09:00:00" -> "9:00 AM"
  if (!t) return '';
  const [h, m] = String(t).slice(0, 5).split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return String(t);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};
const getWhatsAppNumber = (phone) => {
  let number = String(phone || '').replace(/\D/g, '');
  if (number.startsWith('0')) number = '92' + number.slice(1);
  else if (number.startsWith('3') && number.length === 10) number = '92' + number;
  return number;
};
// iOS cannot show an Alert while a Modal is still sliding away, so wait a moment after closing the sheet.
const afterSheetCloses = (fn) => setTimeout(fn, Platform.OS === 'ios' ? 450 : 0);

// ---------- small building blocks ----------
const Header = ({ onBack, topInset }) => (
  <View style={[s.appBar, { paddingTop: topInset + 8 }]}>
    <View style={s.appBarSide}>
      <TouchableOpacity style={s.backBtn} onPress={onBack} hitSlop={10} accessibilityRole="button" accessibilityLabel="Go back">
        <Ionicons name="arrow-back" size={22} color={theme.ink} />
        <Text style={s.backText}>Back</Text>
      </TouchableOpacity>
    </View>
    <Text style={s.appBarTitle}>Tailor Details</Text>
    <View style={s.appBarSide} />
  </View>
);

const Stat = ({ icon, label, value }) => (
  <View style={s.stat}>
    <View style={s.statTop}>
      {icon ? <Ionicons name={icon} size={16} color={STAR} style={{ marginRight: 4 }} /> : null}
      <Text style={s.statVal}>{value}</Text>
    </View>
    <Text style={s.statLbl}>{label}</Text>
  </View>
);

const Stars = ({ value, size = 16 }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Ionicons key={n} name={n <= value ? 'star' : 'star-outline'} size={size} color={STAR} />
    ))}
  </View>
);

// inline = label and value on one line (tablet / web); otherwise the label sits above the value (phones).
const InfoRow = ({ icon, label, value, onPress, inline }) => {
  const val = onPress
    ? <TouchableOpacity onPress={onPress} accessibilityRole="link"><Text style={s.infoLink}>{value}</Text></TouchableOpacity>
    : <Text style={[s.infoValue, inline && s.infoValueInline]}>{value}</Text>;
  return (
    <View style={s.infoRow}>
      <Ionicons name={icon} size={20} color={theme.accent} style={s.infoIcon} />
      {inline ? (
        <>
          <Text style={s.infoLabelInline}>{label}</Text>
          <View style={{ flex: 1 }}>{val}</View>
        </>
      ) : (
        <View style={{ flex: 1 }}>
          <Text style={s.infoLabel}>{label}</Text>
          {val}
        </View>
      )}
    </View>
  );
};

const Section = ({ title, children }) => (
  <View style={s.section}>
    <Text style={s.h}>{title}</Text>
    {children}
  </View>
);

const ActionButton = ({ icon, label, color, onPress, dim }) => (
  <TouchableOpacity
    style={[s.actionBtn, { borderColor: color }, dim && s.dim]}
    onPress={onPress} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={label}
  >
    <Ionicons name={icon} size={16} color={color} />
    <Text style={[s.actionText, { color }]} numberOfLines={1}>{label}</Text>
  </TouchableOpacity>
);

const YesNo = ({ value, onChange, style }) => (
  <View style={[s.yesNoRow, style]}>
    <TouchableOpacity
      onPress={() => onChange(true)} accessibilityRole="button" accessibilityState={{ selected: value === true }}
      style={[s.yesNoBtn, { borderColor: GREEN }, value === true && { backgroundColor: GREEN }]}
    >
      <Text style={[s.yesNoText, { color: value === true ? '#fff' : GREEN }]}>Yes</Text>
    </TouchableOpacity>
    <TouchableOpacity
      onPress={() => onChange(false)} accessibilityRole="button" accessibilityState={{ selected: value === false }}
      style={[s.yesNoBtn, { borderColor: RED }, value === false && { backgroundColor: RED }]}
    >
      <Text style={[s.yesNoText, { color: value === false ? '#fff' : RED }]}>No</Text>
    </TouchableOpacity>
  </View>
);

// ---------- screen ----------
export default function VendorDetailScreen({ navigation, route }) {
  const { id, garment } = route.params;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_BREAKPOINT;

  const [v, setV] = useState(null);
  const [error, setError] = useState('');
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [onTime, setOnTime] = useState(null);          // null = not answered yet (must be chosen before submitting)
  const [altOk, setAltOk] = useState(null);
  const [busy, setBusy] = useState(false);
  const [brief, setBrief] = useState('');
  const [shareBody, setShareBody] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [showAllPhotos, setShowAllPhotos] = useState(false);
  const [preview, setPreview] = useState(null);

  // This screen draws its own header (back arrow + centred title) so the navigator's header is hidden here.
  useLayoutEffect(() => { navigation.setOptions({ headerShown: false }); }, [navigation]);

  const load = useCallback(async (silent = false) => {
    try {
      const data = await fetchVendor(id, garment);
      setV(data); setError('');
    } catch (e) {
      if (silent) notify('Could not refresh', e.message); else setError(e.message);
    }
  }, [id, garment]);
  useEffect(() => { load(); }, [load]);

  const goBack = () => { if (navigation.canGoBack()) navigation.goBack(); };

  const submitReview = async () => {
    if (!rating) return notify('Pick a rating', 'Tap the stars first.');
    if (onTime === null || altOk === null) {
      return notify('Two quick questions', 'Please answer whether delivery was on time and whether the fit was right.');
    }
    setBusy(true);
    try {
      await postReview(id, { rating, comment: comment.trim(), on_time: onTime, alteration_ok: altOk });
      setRating(0); setComment(''); setOnTime(null); setAltOk(null);
      await load(true);
      notify('Thanks!', "Your review updated this tailor's trust score.");
    } catch (e) { notify('Could not save review', e.message); } finally { setBusy(false); }
  };

  const callTailor = async () => {
    if (!v.phone) return notify('Phone unavailable', 'This tailor has no verified public phone number.');
    try { await Linking.openURL(`tel:${v.phone}`); } catch (e) { notify('Could not open phone', e.message); }
  };

  const whatsappTailor = async () => {
    if (!v.phone) return notify('Phone unavailable', 'This tailor has no verified public phone number.');
    try { await Linking.openURL(`https://wa.me/${getWhatsAppNumber(v.phone)}`); } catch (e) { notify('Could not open WhatsApp', e.message); }
  };

  const openMap = async () => {
    if (v.lat == null || v.lng == null) return notify('Location missing', 'This tailor has not shared a map location.');
    try { await Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${v.lat},${v.lng}`); }
    catch (e) { notify('Could not open Maps', e.message); }
  };

  const sendDesign = async () => {
    const text = brief.trim();
    if (!text) return notify('Add a description', 'Describe the design you want stitched.');
    setSending(true);
    try {
      const r = await postContact(id, {
        request_type: 'design', message: text, share_measurements: shareBody,
        design_brief: { description: text, garment: garment || null },   // Module 6 later: attach the generated sketch here
      });
      setBrief(''); setSheetOpen(false);
      afterSheetCloses(() => notify(
        'Design sent',
        r.shared_measurements ? 'Your measurements were shared too.'
          : shareBody ? 'No saved measurements were found, so none were shared.' : 'Sent without your measurements.',
      ));
    } catch (e) { notify('Could not send design', e.message); } finally { setSending(false); }
  };

  // ----- loading / error (header stays so the user can always go back) -----
  if (error) {
    return (
      <View style={s.container}>
        <Header onBack={goBack} topInset={insets.top} />
        <View style={s.center}>
          <Ionicons name="cloud-offline-outline" size={40} color={theme.muted} />
          <Text style={s.err}>{error}</Text>
          <TouchableOpacity style={[s.btnPrimary, { marginTop: 14 }]} onPress={() => { setError(''); setV(null); load(); }}>
            <Text style={s.btnPrimaryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }
  if (!v) {
    return (
      <View style={s.container}>
        <Header onBack={goBack} topInset={insets.top} />
        <View style={s.center}><ActivityIndicator color={theme.accent} /></View>
      </View>
    );
  }

  // ----- derived display values -----
  const specs = (v.specialization || []).map(cap).join(', ');
  const hours = v.opening_time && v.closing_time ? `${fmtTime(v.opening_time)} – ${fmtTime(v.closing_time)}` : v.opening_hours || 'Not listed';
  const years = v.years_experience != null ? `${v.years_experience} ${Number(v.years_experience) === 1 ? 'year' : 'years'}` : 'Not listed';
  const price = v.price_min != null && v.price_max != null ? `PKR ${v.price_min} – ${v.price_max}` : 'Not listed';
  const initials = (v.name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const ringColor = trustColor(v.trust_score || 0);
  const reviews = Array.isArray(v.reviews) ? v.reviews : [];
  const shownReviews = showAllReviews ? reviews : reviews.slice(0, REVIEWS_PREVIEW);
  const gallery = (Array.isArray(v.work_images) ? v.work_images : []).map((g) => (typeof g === 'string' ? g : g && g.url)).filter(Boolean);
  const shownPhotos = showAllPhotos ? gallery : gallery.slice(0, PHOTOS_PREVIEW);
  const hiddenPhotos = gallery.length - PHOTOS_PREVIEW;

  const leftRows = [
    { icon: 'ribbon-outline', label: 'Experience', value: years },
    { icon: 'cut-outline', label: 'Specialization', value: specs || 'Not listed' },
    { icon: 'time-outline', label: 'Timings', value: hours },
    { icon: 'calendar-outline', label: 'Closed day', value: v.weekly_closed_day || 'Not specified' },
    { icon: 'storefront-outline', label: 'Shop / Boutique name', value: v.name },
  ];
  const rightRows = [
    { icon: 'location-outline', label: 'Address', value: v.address || 'Not listed' },
    { icon: 'map-outline', label: 'Google Map location', value: 'Open in Google Maps', onPress: openMap },
    { icon: 'call-outline', label: 'Phone number', value: v.phone || 'Not shared' },
    { icon: 'pricetag-outline', label: 'Price range', value: price },
  ];
  const renderRows = (rows) => rows.map((r) => <InfoRow key={r.label} inline={wide} {...r} />);

  return (
    <View style={s.container}>
      <Header onBack={goBack} topInset={insets.top} />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: 48 + insets.bottom }}
      >
        <View style={s.page}>

          {/* ---------- Profile header ---------- */}
          <View style={s.card}>
            <View style={s.headerRow}>
              {v.shop_photo_url ? (
                <Image
                  source={{ uri: v.shop_photo_url }}
                  style={s.avatar}
                  resizeMode="cover"
                />
              ) : (
                <View style={s.avatar}>
                  <Text style={s.avatarText}>{initials}</Text>
                </View>
              )}
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={s.name} numberOfLines={2}>{v.name}</Text>
                {!!specs && <Text style={s.subtitle} numberOfLines={1}>{specs}</Text>}
                <View style={s.locRow}>
                  <Ionicons name="location-outline" size={14} color={theme.muted} />
                  <Text style={s.loc} numberOfLines={1}> {v.city}</Text>
                </View>
                <View style={[s.pill, { backgroundColor: badgeColor(v.trust_badge) }]}>
                  <Text style={s.pillText}>{v.trust_badge}</Text>
                </View>
              </View>
              <View style={[s.ring, { borderColor: ringColor }]} accessibilityLabel={`Trust score ${v.trust_score ?? 'not available'}`}>
                <Text style={[s.ringNum, { color: ringColor }]}>{v.trust_score ?? '—'}</Text>
                <Text style={s.ringLbl}>TRUST</Text>
              </View>
            </View>

            <View style={s.divider} />
            <View style={s.statsRow}>
              <Stat icon={v.review_count && v.avg_rating != null ? 'star' : null} label="Rating"
                value={v.review_count && v.avg_rating != null ? Number(v.avg_rating).toFixed(1) : 'New'} />
              <Stat label="Reviews" value={v.review_count ?? 0} />
              <Stat label="On-time" value={pct(v.on_time_rate)} />
              <Stat label="Alteration" value={pct(v.alteration_accuracy)} />
            </View>
            {v.source === 'demo' && <Text style={s.demo}>Demo vendor: ratings and reviews are simulated.</Text>}
          </View>

          {/* ---------- Contact actions ---------- */}
          <View style={s.actionsRow}>
            <ActionButton icon="call" label="Call Tailor" color={GREEN} onPress={callTailor} dim={!v.phone} />
            <ActionButton icon="logo-whatsapp" label="WhatsApp" color={GREEN} onPress={whatsappTailor} dim={!v.phone} />
            <ActionButton icon="location" label={width < 380 ? 'Map' : 'View on Map'} color={theme.ink} onPress={openMap} />
          </View>

          {/* ---------- About ---------- */}
          <Section title="About the Tailor">
            {!!v.insight && (
              <View style={s.insight}>
                <Ionicons name="sparkles-outline" size={18} color={theme.gold} style={{ marginRight: 8, marginTop: 1 }} />
                <Text style={s.insightText}>{v.insight}</Text>
              </View>
            )}
            <View style={s.card}>
              {wide ? (
                <View style={{ flexDirection: 'row', gap: 24 }}>
                  <View style={{ flex: 1 }}>{renderRows(leftRows)}</View>
                  <View style={{ flex: 1 }}>{renderRows(rightRows)}</View>
                </View>
              ) : renderRows([...leftRows, ...rightRows])}
              {!!v.about && <Text style={s.aboutText}>{v.about}</Text>}
            </View>
          </Section>

          {/* ---------- Work gallery ---------- */}
          <Section title="Tailor's Work">
            {gallery.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {shownPhotos.map((uri, i) => (
                  <TouchableOpacity key={`${uri}-${i}`} onPress={() => setPreview(uri)} activeOpacity={0.85}
                    accessibilityRole="imagebutton" accessibilityLabel={`Open work photo ${i + 1}`}>
                    <Image source={{ uri }} style={s.workImg} />
                  </TouchableOpacity>
                ))}
                {hiddenPhotos > 0 && (
                  <TouchableOpacity style={[s.workImg, s.moreTile]} onPress={() => setShowAllPhotos((x) => !x)}>
                    <Text style={s.moreNum}>{showAllPhotos ? 'Show' : `+${hiddenPhotos}`}</Text>
                    <Text style={s.moreLbl}>{showAllPhotos ? 'Less' : 'More'}</Text>
                  </TouchableOpacity>
                )}
              </ScrollView>
            ) : (
              <View style={s.emptyBox}>
                <Ionicons name="images-outline" size={26} color={theme.muted} />
                <Text style={s.emptyText}>This tailor hasn't added work photos yet.</Text>
              </View>
            )}
          </Section>

          {/* ---------- Reviews ---------- */}
          <Section title={`Reviews (${v.review_count ?? reviews.length})`}>
            {reviews.length === 0 && (
              <View style={s.emptyBox}>
                <Ionicons name="star-outline" size={26} color={theme.muted} />
                <Text style={s.emptyText}>No reviews yet. Be the first!</Text>
              </View>
            )}
            {shownReviews.map((r) => {
              const stars = Math.max(0, Math.min(5, Number(r.rating) || 0));
              return (
                <View key={r.id} style={s.reviewCard}>
                  <View style={s.reviewHeader}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Stars value={stars} />
                      <Text style={s.reviewScore}>{stars.toFixed(1)}</Text>
                    </View>
                    <Text style={s.reviewDate}>{when(r.created_at)}</Text>
                  </View>
                  <View style={s.checkRow}>
                    <Ionicons name={r.on_time ? 'checkmark-circle' : 'close-circle'} size={15} color={r.on_time ? GREEN : RED} />
                    <Text style={s.checkText}> {r.on_time ? 'On time' : 'Late delivery'}</Text>
                    <Ionicons name={r.alteration_ok ? 'checkmark-circle' : 'close-circle'} size={15}
                      color={r.alteration_ok ? GREEN : RED} style={{ marginLeft: 14 }} />
                    <Text style={s.checkText}> {r.alteration_ok ? 'Fit / Alteration OK' : 'Needs improvement'}</Text>
                  </View>
                  {!!r.comment && <Text style={s.reviewComment}>{r.comment}</Text>}
                </View>
              );
            })}
            {reviews.length > REVIEWS_PREVIEW && (
              <TouchableOpacity onPress={() => setShowAllReviews((x) => !x)} accessibilityRole="button">
                <Text style={s.linkText}>{showAllReviews ? 'Show fewer reviews' : `View all reviews (${reviews.length})`}</Text>
              </TouchableOpacity>
            )}
          </Section>

          {/* ---------- Send design / inquiry ---------- */}
          <View style={[s.cta, !wide && s.ctaStacked]}>
            <View style={{ flex: 1 }}>
              <Text style={s.ctaTitle}>Can't find what you want?</Text>
              <Text style={s.ctaText}>Describe your design and send it to the tailor. They'll contact you directly.</Text>
            </View>
            <TouchableOpacity style={[s.ctaBtn, !wide && { marginTop: 12, marginLeft: 0 }]} onPress={() => setSheetOpen(true)}
              accessibilityRole="button" accessibilityLabel="Send design or inquiry">
              <Text style={s.ctaBtnText}>Send Design / Inquiry</Text>
            </TouchableOpacity>
          </View>

          {/* ---------- Write a review ---------- */}
          <Section title="Write a Review">
            <Text style={s.fieldLabel}>Your Rating</Text>
            <View style={s.starPicker}>
              {[1, 2, 3, 4, 5].map((n) => (
                <TouchableOpacity key={n} onPress={() => setRating(n)} hitSlop={4} style={{ padding: 4 }}
                  accessibilityRole="button" accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`} accessibilityState={{ selected: n <= rating }}>
                  <Ionicons name={n <= rating ? 'star' : 'star-outline'} size={34} color={n <= rating ? STAR : '#B9AEA6'} />
                </TouchableOpacity>
              ))}
            </View>

            <View style={wide ? { flexDirection: 'row', gap: 24 } : null}>
              <View style={wide ? { flex: 1 } : null}>
                <Text style={s.fieldLabel}>Delivered on time?</Text>
                <YesNo value={onTime} onChange={setOnTime} />
              </View>
              <View style={wide ? { flex: 1 } : { marginTop: 14 }}>
                <Text style={s.fieldLabel}>Fit / alterations were right?</Text>
                <YesNo value={altOk} onChange={setAltOk} />
              </View>
            </View>

            <Text style={[s.fieldLabel, { marginTop: 16 }]}>Your Review (optional)</Text>
            <View style={s.reviewBox}>
              <TextInput style={s.reviewInput} placeholder="Share your experience (English or Urdu)…" placeholderTextColor={theme.muted}
                value={comment} onChangeText={setComment} multiline maxLength={500} />
              <View style={s.reviewBoxFoot}>
                <Text style={s.counter}>{comment.length}/500</Text>
                <TouchableOpacity style={[s.btnPrimary, busy && s.dim]} disabled={busy} onPress={submitReview}
                  accessibilityRole="button" accessibilityLabel="Submit review">
                  <Text style={s.btnPrimaryText}>{busy ? 'Saving…' : 'Submit Review'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Section>
        </View>
      </ScrollView>

      {/* ---------- Send design / inquiry sheet ---------- */}
      <Modal visible={sheetOpen} transparent animationType="slide" onRequestClose={() => !sending && setSheetOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.sheetWrap}>
          <TouchableOpacity activeOpacity={1} style={StyleSheet.absoluteFill} onPress={() => !sending && setSheetOpen(false)} />
          <View style={[s.sheet, { paddingBottom: 18 + insets.bottom }]}>
            <View style={s.sheetHead}>
              <Text style={s.sheetTitle}>Send Design / Inquiry</Text>
              <TouchableOpacity onPress={() => !sending && setSheetOpen(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
                <Ionicons name="close" size={24} color={theme.ink} />
              </TouchableOpacity>
            </View>
            <Text style={s.sheetSub}>To {v.name}{garment ? ` · ${cap(garment)}` : ''}</Text>
            <TextInput style={s.sheetInput} placeholder="Describe the design you want stitched…" placeholderTextColor={theme.muted}
              value={brief} onChangeText={setBrief} multiline maxLength={1000} />
            <View style={s.shareRow}>
              <Text style={s.shareText}>Share my body measurements with this tailor?</Text>
              <YesNo value={shareBody} onChange={setShareBody} style={{ width: 130 }} />
            </View>
            <TouchableOpacity style={[s.btnPrimary, { marginTop: 14 }, sending && s.dim]} disabled={sending} onPress={sendDesign}>
              <Text style={s.btnPrimaryText}>{sending ? 'Sending…' : 'Send to Tailor'}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ---------- Work photo viewer ---------- */}
      {preview ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setPreview(null)}>
          <TouchableOpacity activeOpacity={1} style={s.lightbox} onPress={() => setPreview(null)} accessibilityLabel="Close photo">
            <Image source={{ uri: preview }} style={s.lightboxImg} resizeMode="contain" />
          </TouchableOpacity>
        </Modal>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  page: { width: '100%', maxWidth: 880, alignSelf: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  err: { color: RED, textAlign: 'center', marginTop: 10 },
  dim: { opacity: 0.5 },

  appBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 10, backgroundColor: theme.bg, borderBottomWidth: 1, borderBottomColor: theme.line },
  appBarSide: { flex: 1, alignItems: 'flex-start' },
  appBarTitle: { fontSize: 18, fontWeight: '800', color: theme.ink, textAlign: 'center' },
  backBtn: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  backText: { fontSize: 16, fontWeight: '600', color: theme.ink, marginLeft: 6 },

  card: { backgroundColor: SURFACE, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: theme.line },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center', marginRight: 14, borderWidth: 2, borderColor: theme.line },
  avatarText: { color: '#fff', fontSize: 24, fontWeight: '800' },
  name: { fontSize: 20, fontWeight: '800', color: theme.ink },
  subtitle: { fontSize: 14, color: theme.ink, marginTop: 2 },
  locRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  loc: { fontSize: 13, color: theme.muted, flexShrink: 1 },
  pill: { alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3, marginTop: 8 },
  pillText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  ring: { width: 74, height: 74, borderRadius: 37, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  ringNum: { fontSize: 24, fontWeight: '800' },
  ringLbl: { fontSize: 9, color: theme.muted, letterSpacing: 1 },
  divider: { height: 1, backgroundColor: theme.line, marginVertical: 14 },
  statsRow: { flexDirection: 'row' },
  stat: { flex: 1, alignItems: 'center' },
  statTop: { flexDirection: 'row', alignItems: 'center' },
  statVal: { fontSize: 17, fontWeight: '800', color: theme.ink },
  statLbl: { fontSize: 11, color: theme.muted, marginTop: 2 },
  demo: { fontSize: 11, color: theme.gold, marginTop: 12, textAlign: 'center' },

  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 12, borderWidth: 1.5, backgroundColor: SURFACE },
  actionText: { fontSize: 12.5, fontWeight: '700', flexShrink: 1 },

  section: { marginTop: 22 },
  h: { fontSize: 17, fontWeight: '800', color: theme.ink, marginBottom: 10 },

  insight: { flexDirection: 'row', backgroundColor: theme.card, borderRadius: 12, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: theme.line },
  insightText: { flex: 1, fontSize: 13, color: theme.ink, lineHeight: 19 },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#F0EBE4' },
  infoIcon: { width: 28, marginTop: 1 },
  infoLabel: { fontSize: 12, color: theme.muted, fontWeight: '600', marginBottom: 2 },
  infoLabelInline: { width: 118, paddingRight: 8, fontSize: 14, color: theme.ink, fontWeight: '700' },
  infoValue: { fontSize: 14, color: theme.ink, fontWeight: '600' },
  infoValueInline: { fontWeight: '400' },
  infoLink: { fontSize: 14, color: '#1F5FA8', fontWeight: '600' },
  aboutText: { fontSize: 13, color: theme.ink, lineHeight: 19, marginTop: 12 },

  workImg: { width: 120, height: 140, borderRadius: 10, backgroundColor: theme.card },
  moreTile: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.line },
  moreNum: { fontSize: 17, fontWeight: '800', color: theme.ink },
  moreLbl: { fontSize: 13, fontWeight: '700', color: theme.ink, marginTop: 2 },
  emptyBox: { alignItems: 'center', backgroundColor: SURFACE, borderRadius: 12, borderWidth: 1, borderColor: theme.line, borderStyle: 'dashed', padding: 18 },
  emptyText: { color: theme.muted, fontSize: 13, textAlign: 'center', marginTop: 6 },

  reviewCard: { backgroundColor: theme.card, borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: theme.line },
  reviewHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reviewScore: { fontWeight: '800', color: theme.ink, marginLeft: 8 },
  reviewDate: { color: theme.muted, fontSize: 11 },
  checkRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 8 },
  checkText: { fontSize: 12, color: theme.ink },
  reviewComment: { color: theme.ink, fontSize: 13, lineHeight: 19, marginTop: 8 },
  linkText: { color: '#1F5FA8', fontWeight: '600', fontSize: 14, marginTop: 4, paddingVertical: 4 },

  cta: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.card, borderRadius: 14, padding: 16, marginTop: 24, borderWidth: 1, borderColor: theme.line },
  ctaStacked: { flexDirection: 'column', alignItems: 'stretch' },
  ctaTitle: { fontSize: 16, fontWeight: '800', color: theme.ink },
  ctaText: { fontSize: 13, color: theme.muted, marginTop: 4, lineHeight: 18 },
  ctaBtn: { backgroundColor: theme.accent, borderRadius: 10, paddingVertical: 13, paddingHorizontal: 18, alignItems: 'center', marginLeft: 12 },
  ctaBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },

  fieldLabel: { fontSize: 14, color: theme.ink, fontWeight: '600', marginBottom: 8 },
  starPicker: { flexDirection: 'row', marginLeft: -4, marginBottom: 14 },
  yesNoRow: { flexDirection: 'row', gap: 10 },
  yesNoBtn: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 1.5, backgroundColor: SURFACE },
  yesNoText: { fontWeight: '700', fontSize: 14 },
  reviewBox: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: theme.line, padding: 10 },
  reviewInput: { minHeight: 70, color: theme.ink, textAlignVertical: 'top', fontSize: 14 },
  reviewBoxFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  counter: { fontSize: 11, color: theme.muted },
  btnPrimary: { backgroundColor: theme.accent, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center' },
  btnPrimaryText: { color: '#fff', fontWeight: '700', fontSize: 14 },

  sheetWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(40,30,25,0.45)' },
  sheet: { width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: theme.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: theme.ink },
  sheetSub: { fontSize: 12, color: theme.muted, marginTop: 2, marginBottom: 12 },
  sheetInput: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: theme.line, padding: 12, minHeight: 110, color: theme.ink, textAlignVertical: 'top', fontSize: 14 },
  shareRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, gap: 12 },
  shareText: { flex: 1, fontSize: 13, color: theme.ink },

  lightbox: { flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', alignItems: 'center', justifyContent: 'center' },
  lightboxImg: { width: '100%', height: '80%' },
});
