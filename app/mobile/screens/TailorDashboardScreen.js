// "My Shop" (tailor accounts only): shop profile, trust score, customer requests and reviews.
// UI redesign only: every state variable, API call and handler below is the same as before.
import React, { useCallback, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator,
  RefreshControl, TextInput, Image, Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { signOut } from 'firebase/auth';
import { auth } from '../firebaseConfig';
import * as ImagePicker from 'expo-image-picker';

import {
  fetchMyTailor, fetchTailorRequests, fetchTailorReviews, updateTailorRequest,
  uploadTailorShopPhoto,theme, badgeColor, trustColor, notify, fetchTailorPortfolioPhotos, uploadTailorPortfolioPhoto,
} from '../vendorApi';

const when = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const cap = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
const pct = (x) => (x == null ? '—' : `${Math.round(Number(x) * 100)}%`);
const fmtTime = (t) => {                                   // "09:00" -> "9:00 AM"
  if (!t) return '';
  const [h, m] = String(t).slice(0, 5).split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return String(t);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};
const M_LABELS = { height_cm: 'Height', shoulder_width_cm: 'Shoulder', hip_width_cm: 'Hip', bust_circumference_cm: 'Bust', waist_circumference_cm: 'Waist' };
const REQUEST_TABS = [
  { label: 'All', value: 'all' }, { label: 'Pending', value: 'pending' }, { label: 'Accepted', value: 'accepted' },
  { label: 'In Progress', value: 'in_progress' }, { label: 'Completed', value: 'completed' }, { label: 'Rejected', value: 'rejected' },
];
const STATUS = {
  pending: { bg: '#FFF0D6', fg: '#A66A12' }, accepted: { bg: '#E8E1F5', fg: '#70519A' },
  in_progress: { bg: '#E3ECFA', fg: '#315D9B' }, completed: { bg: '#DDF2E5', fg: '#247548' },
  rejected: { bg: '#FBE3E1', fg: '#B83227' },
};

const Stat = ({ icon, label, value }) => (
  <View style={s.stat}>
    <View style={s.statTop}>
      {icon ? <Ionicons name={icon} size={16} color="#E0A526" style={{ marginRight: 4 }} /> : null}
      <Text style={s.statVal}>{value}</Text>
    </View>
    <Text style={s.statLbl}>{label}</Text>
  </View>
);
const Kpi = ({ icon, color, label, value, onPress }) => (
  <TouchableOpacity style={s.kpi} onPress={onPress} activeOpacity={0.8}>
    <View style={[s.kpiIcon, { backgroundColor: color + '22' }]}><Ionicons name={icon} size={18} color={color} /></View>
    <Text style={s.kpiVal}>{value}</Text>
    <Text style={s.kpiLbl}>{label}</Text>
  </TouchableOpacity>
);
const InfoRow = ({ icon, label, value, onPress }) => (
  <View style={s.infoRow}>
    <Ionicons name={icon} size={20} color={theme.accent} style={s.infoIcon} />
    <View style={{ flex: 1 }}>
      <Text style={s.infoLabel}>{label}</Text>
      {onPress
        ? <TouchableOpacity onPress={onPress}><Text style={s.infoLink}>{value}</Text></TouchableOpacity>
        : <Text style={s.infoValue}>{value}</Text>}
    </View>
  </View>
);
const Section = ({ title, right, children }) => (
  <View style={s.section}>
    <View style={s.sectionHead}><Text style={s.h}>{title}</Text>{right}</View>
    {children}
  </View>
);

export default function TailorDashboardScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [shop, setShop] = useState(null);
  const [requests, setRequests] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [portfolioPhotos, setPortfolioPhotos] = useState([]);
  const [activeRequestTab, setActiveRequestTab] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [replyDrafts, setReplyDrafts] = useState({});
  const [openReplyId, setOpenReplyId] = useState(null);           // UI only: which request has its reply box open
  const [updatingRequestId, setUpdatingRequestId] = useState(null);
  const pickShopPhoto = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        notify('Permission needed', 'Please allow access to your photos to choose a shop picture.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (result.canceled || !result.assets?.length) return;

      const photo = result.assets[0];
      const fileName = photo.fileName || `shop-photo-${Date.now()}.jpg`;
      const mimeType = photo.mimeType || 'image/jpeg';

      await uploadTailorShopPhoto(photo.uri, fileName, mimeType, photo.file);

      notify('Success', 'Your shop photo has been uploaded.');

      await load();
    } catch (err) {
      notify('Could not select photo', err.message);
    }
  };

  const pickPortfolioPhoto = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        notify('Permission required', 'Please allow access to your photos.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.8,
      });

      if (result.canceled || !result.assets?.length) return;

      const photo = result.assets[0];
      const fileName = photo.fileName || `work-${Date.now()}.jpg`;
      const mimeType = photo.mimeType || 'image/jpeg';

      await uploadTailorPortfolioPhoto(
        photo.uri,
        fileName,
        mimeType,
        photo.file
      );

      notify('Submitted', 'Your work photo has been submitted for admin approval.');
      await load();
    } catch (e) {
      notify('Upload failed', e.message);
    }
  };
  const statusOf = (q) => q.status || 'pending';
  const filteredRequests = activeRequestTab === 'all' ? requests : requests.filter((q) => statusOf(q) === activeRequestTab);
  const counts = requests.reduce((a, q) => { const k = statusOf(q); a[k] = (a[k] || 0) + 1; return a; }, {});

  const handleLogout = async () => {
    try { await signOut(auth); } catch (err) { notify('Logout failed', err.message); }
  };

  const load = useCallback(async () => {
    setError('');
    try {
      const [p, r, reviewData, portfolioData] = await Promise.all([fetchMyTailor(),fetchTailorRequests(),fetchTailorReviews(),fetchTailorPortfolioPhotos()]);
      setShop(p); setRequests(r); setReviews(reviewData.reviews || []); setPortfolioPhotos(portfolioData.photos || []);
    } catch (e) { setError(e.message); }
    setLoading(false); setRefreshing(false);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));          // refresh every time the tab is opened

  const sendReply = async (requestId) => {
    const message = (replyDrafts[requestId] || '').trim();
    if (!message) { notify('Empty reply', 'Please write a reply before sending.'); return; }
    setUpdatingRequestId(requestId);
    try {
      await updateTailorRequest(requestId, { tailor_reply: message });
      setReplyDrafts((prev) => ({ ...prev, [requestId]: '' }));
      setOpenReplyId(null);
      await load();
      notify('Reply sent', 'Your response has been saved.');
    } catch (err) {
      notify('Could not send reply', err.message);
    } finally { setUpdatingRequestId(null); }
  };

  const updateRequestStatus = async (requestId, newStatus) => {
    setUpdatingRequestId(requestId);
    try {
      await updateTailorRequest(requestId, { status: newStatus });
      await load();
      notify('Status updated', `Request marked as ${newStatus.replace('_', ' ')}.`);
    } catch (err) {
      notify('Update failed', err.message);
    } finally { setUpdatingRequestId(null); }
  };

  const openMap = () => {
    if (shop?.lat == null || shop?.lng == null) return notify('Location missing', 'Add your shop location in Edit Profile.');
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${shop.lat},${shop.lng}`)
      .catch((e) => notify('Could not open Maps', e.message));
  };

  if (loading) return <View style={s.center}><ActivityIndicator color={theme.accent} /></View>;
  if (error) {
    return (
      <View style={s.center}>
        <Ionicons name="cloud-offline-outline" size={40} color={theme.muted} />
        <Text style={s.err}>{error}</Text>
        <TouchableOpacity style={[s.btnPrimary, { marginTop: 14 }]} onPress={() => { setLoading(true); load(); }}>
          <Text style={s.btnPrimaryText}>Try again</Text>
        </TouchableOpacity>
      </View>
    );
  }
  if (!shop) {
    return (
      <View style={s.center}>
        <Text style={s.title}>Your shop isn't set up yet</Text>
        <TouchableOpacity style={s.btnPrimary} onPress={() => navigation.navigate('TailorProfile')}>
          <Text style={s.btnPrimaryText}>Set up my shop</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const specs = (shop.specialization || []).map(cap).join(', ');
  const hours = shop.opening_time && shop.closing_time ? `${fmtTime(shop.opening_time)} – ${fmtTime(shop.closing_time)}` : 'Not added';

  const initials = (shop.business_name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const ringColor = trustColor(shop.trust_score || 0);

  return (
    <View style={s.container}>
      <View style={[s.appBar, { paddingTop: insets.top + 8 }]}>
        <Text style={s.appBarTitle}>My Shop</Text>
        <TouchableOpacity style={s.logout} onPress={handleLogout} hitSlop={8}>
          <Ionicons name="log-out-outline" size={20} color="#A94438" />
          <Text style={s.logoutText}>Log out</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 + insets.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>

        {/* ---------- Shop header ---------- */}
        <View style={s.card}>
          <View style={s.headerRow}>
            <TouchableOpacity onPress={pickShopPhoto} activeOpacity={0.8}>
              {shop.shop_photo_url ? (
                <Image source={{ uri: shop.shop_photo_url }} style={s.avatar} />
              ) : (
                <View style={s.avatar}>
                  <Text style={s.avatarText}>{initials}</Text>
                </View>
              )}
            </TouchableOpacity>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={s.name} numberOfLines={2}>{shop.business_name}</Text>
              {!!specs && <Text style={s.subtitle} numberOfLines={1}>{specs}</Text>}
              <View style={s.locRow}>
                <Ionicons name="location-outline" size={14} color={theme.muted} />
                <Text style={s.loc} numberOfLines={1}> {shop.city}</Text>
              </View>
              <View style={s.pillRow}>
                <View style={[s.pill, { backgroundColor: badgeColor(shop.trust_badge || 'New') }]}>
                  <Text style={s.pillText}>{shop.trust_badge || 'New Tailor'}</Text>
                </View>
                <View style={[s.pill, { backgroundColor: shop.listed ? '#2E7D5B' : '#C0392B' }]}>
                  <Text style={s.pillText}>{shop.listed ? 'Listed' : 'Not listed'}</Text>
                </View>
              </View>
            </View>
            <View style={[s.ring, { borderColor: ringColor }]}>
              <Text style={[s.ringNum, { color: ringColor }]}>{shop.trust_score ?? '—'}</Text>
              <Text style={s.ringLbl}>TRUST</Text>
            </View>
          </View>

          <View style={s.divider} />
          <View style={s.statsRow}>
            <Stat icon={shop.review_count ? 'star' : null} label="Rating"
              value={shop.review_count ? Number(shop.avg_rating).toFixed(1) : 'New'} />
            <Stat label="Reviews" value={shop.review_count ?? 0} />
            <Stat label="On-time" value={pct(shop.on_time_rate)} />
            <Stat label="Alteration" value={pct(shop.alteration_accuracy)} />
          </View>
        </View>

        {/* ---------- Quick actions ---------- */}
        <View style={s.actionsRow}>
          <TouchableOpacity style={[s.actionBtn, s.actionPrimary]} onPress={() => navigation.navigate('TailorProfile')}>
            <Ionicons name="create-outline" size={18} color="#fff" /><Text style={s.actionPrimaryText}>Edit Profile</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.actionBtn, s.actionOutline]} onPress={openMap}>
            <Ionicons name="location" size={18} color={theme.accent} /><Text style={s.actionOutlineText}>View on Map</Text>
          </TouchableOpacity>
        </View>

        {/* ---------- Request KPIs ---------- */}
        <View style={s.kpiRow}>
          <Kpi icon="time-outline" color="#C77D00" label="Pending" value={counts.pending || 0} onPress={() => setActiveRequestTab('pending')} />
          <Kpi icon="construct-outline" color="#315D9B" label="In progress" value={counts.in_progress || 0} onPress={() => setActiveRequestTab('in_progress')} />
          <Kpi icon="checkmark-circle-outline" color="#247548" label="Completed" value={counts.completed || 0} onPress={() => setActiveRequestTab('completed')} />
        </View>

        {/* ---------- About ---------- */}
        <Section title="About the Tailor">
          <View style={s.card}>
            <InfoRow icon="ribbon-outline" label="Experience" value={shop.years_experience != null ? `${shop.years_experience} years` : 'Not added'} />
            <InfoRow icon="cut-outline" label="Specialization" value={specs || 'Not added'} />
            <InfoRow icon="time-outline" label="Timings" value={hours} />
            <InfoRow icon="calendar-outline" label="Closed day" value={shop.weekly_closed_day || 'Not specified'} />
            <InfoRow icon="storefront-outline" label="Shop / Boutique name" value={shop.business_name} />
            <InfoRow icon="call-outline" label="Phone number" value={shop.phone || 'Not added'} />
            <InfoRow icon="location-outline" label="Address" value={shop.address || 'Not added'} />
            <InfoRow icon="map-outline" label="Google Map location" value="Open in Google Maps" onPress={openMap} />
            <InfoRow icon="pricetag-outline" label="Price range"
              value={shop.price_min != null && shop.price_max != null ? `PKR ${shop.price_min} – ${shop.price_max}` : 'Not added'} />
            {!!shop.about && <InfoRow icon="information-circle-outline" label="About" value={shop.about} />}
          </View>
        </Section>

        {/* ---------- Work gallery ---------- */}
        <Section
          title="Tailor's Work"
          right={
            <TouchableOpacity
              style={s.smallBtn}
              onPress={pickPortfolioPhoto}
            >
              <Ionicons name="cloud-upload-outline" size={15} color="#FFFFFF" />
              <Text style={s.smallBtnText}> Upload Photo</Text>
            </TouchableOpacity>
          }
        >
          {portfolioPhotos.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 10 }}
            >
              {portfolioPhotos.map((photo) => (
                <View key={photo.id} style={{ width: 120 }}>
                  {photo.url ? (
                    <Image
                      source={{ uri: photo.url }}
                      style={s.workImg}
                    />
                  ) : (
                    <View style={[s.workImg, s.emptyBox]}>
                      <Ionicons name="image-outline" size={24} color={theme.muted} />
                    </View>
                  )}

                  <Text style={s.emptyText}>
                    {photo.approval_status === 'approved'
                      ? 'Approved'
                      : photo.approval_status === 'rejected'
                      ? 'Rejected'
                      : 'Pending approval'}
                  </Text>
                </View>
              ))}
            </ScrollView>
          ) : (
            <View style={s.emptyBox}>
              <Ionicons name="images-outline" size={26} color={theme.muted} />
              <Text style={s.emptyText}>
                No work photos yet. Upload photos of your completed tailoring work.
              </Text>
            </View>
          )}
        </Section>

        {/* ---------- Customer requests ---------- */}
        <Section title={`Customer Requests (${filteredRequests.length})`}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.tabs} contentContainerStyle={{ paddingRight: 12, gap: 8 }}>
            {REQUEST_TABS.map((tab) => (
              <TouchableOpacity key={tab.value} style={[s.tab, activeRequestTab === tab.value && s.tabOn]}
                onPress={() => setActiveRequestTab(tab.value)}>
                <Text style={[s.tabText, activeRequestTab === tab.value && s.tabTextOn]}>{tab.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {filteredRequests.length === 0 && (
            <View style={s.emptyBox}>
              <Ionicons name="mail-open-outline" size={26} color={theme.muted} />
              <Text style={s.emptyText}>
                {activeRequestTab === 'all' ? 'No customer requests yet.' : `No ${activeRequestTab.replace('_', ' ')} requests.`}
              </Text>
            </View>
          )}

          {filteredRequests.map((q) => {
            const st = statusOf(q);
            const busy = updatingRequestId === q.id;
            const sc = STATUS[st] || STATUS.pending;
            return (
              <View key={q.id} style={s.req}>
                <View style={s.reqHead}>
                  <View style={s.reqAvatar}><Text style={s.reqAvatarText}>{(q.customer_name || 'C')[0].toUpperCase()}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.customerName}>{q.customer_name || 'A customer'}</Text>
                    <Text style={s.reqTop}>{q.request_type === 'design' ? 'Design brief' : 'Contact request'} • {when(q.created_at)}</Text>
                  </View>
                  <View style={[s.statusPill, { backgroundColor: sc.bg }]}>
                    <Text style={[s.statusText, { color: sc.fg }]}>{st.replace('_', ' ').toUpperCase()}</Text>
                  </View>
                </View>

                {!!q.message && <Text style={s.body}>{q.message}</Text>}
                {q.measurements_shared ? (
                  <Text style={s.meas}>
                    Measurements shared: {Object.entries(q.measurements_shared).filter(([, v]) => v != null)
                      .map(([k, v]) => `${M_LABELS[k] || k} ${Math.round(v)} cm`).join(', ')}
                  </Text>
                ) : null}

                <View style={s.reqActions}>
                  {st === 'pending' && (<>
                    <TouchableOpacity style={[s.smallBtn, busy && s.dim]} disabled={busy} onPress={() => updateRequestStatus(q.id, 'accepted')}>
                      <Text style={s.smallBtnText}>Accept</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[s.smallBtn, { backgroundColor: '#C0392B' }, busy && s.dim]} disabled={busy} onPress={() => updateRequestStatus(q.id, 'rejected')}>
                      <Text style={s.smallBtnText}>Reject</Text>
                    </TouchableOpacity>
                  </>)}
                  {st === 'accepted' && (
                    <TouchableOpacity style={[s.smallBtn, busy && s.dim]} disabled={busy} onPress={() => updateRequestStatus(q.id, 'in_progress')}>
                      <Text style={s.smallBtnText}>Start Work</Text>
                    </TouchableOpacity>
                  )}
                  {st === 'in_progress' && (
                    <TouchableOpacity style={[s.smallBtn, busy && s.dim]} disabled={busy} onPress={() => updateRequestStatus(q.id, 'completed')}>
                      <Text style={s.smallBtnText}>Mark Completed</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity style={[s.smallBtn, s.smallBtnOutline]} onPress={() => setOpenReplyId(openReplyId === q.id ? null : q.id)}>
                    <Ionicons name="chatbubble-ellipses-outline" size={14} color={theme.accent} />
                    <Text style={s.smallBtnOutlineText}> {openReplyId === q.id ? 'Close' : 'Reply'}</Text>
                  </TouchableOpacity>
                </View>

                {!!q.tailor_reply && <Text style={s.previousReply}>Your previous reply: {q.tailor_reply}</Text>}

                {openReplyId === q.id && (
                  <View>
                    <TextInput style={s.replyInput} placeholder="Write a reply to this customer..." placeholderTextColor={theme.muted}
                      value={replyDrafts[q.id] || ''} multiline maxLength={1000}
                      onChangeText={(value) => setReplyDrafts((prev) => ({ ...prev, [q.id]: value }))} />
                    <TouchableOpacity style={[s.btnPrimary, { marginTop: 8 }, busy && s.dim]} disabled={busy} onPress={() => sendReply(q.id)}>
                      <Text style={s.btnPrimaryText}>{busy ? 'Sending...' : 'Send Reply'}</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })}
        </Section>

        {/* ---------- Reviews ---------- */}
        <Section title={`Reviews (${reviews.length})`}>
          {reviews.length === 0 && (
            <View style={s.emptyBox}>
              <Ionicons name="star-outline" size={26} color={theme.muted} />
              <Text style={s.emptyText}>No customer reviews yet.</Text>
            </View>
          )}
          {reviews.map((review) => {
            const rating = Math.max(0, Math.min(5, Number(review.rating) || 0));
            return (
              <View key={review.id} style={s.reviewCard}>
                <View style={s.reviewHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Ionicons key={n} name={n <= rating ? 'star' : 'star-outline'} size={16} color="#E0A526" />
                    ))}
                    <Text style={s.reviewScore}>{rating.toFixed(1)}</Text>
                  </View>
                  <Text style={s.reviewDate}>{when(review.created_at)}</Text>
                </View>
                <View style={s.checkRow}>
                  <Ionicons name={review.on_time ? 'checkmark-circle' : 'close-circle'} size={15} color={review.on_time ? '#2E7D5B' : '#C0392B'} />
                  <Text style={s.checkText}> {review.on_time ? 'On time' : 'Late delivery'}</Text>
                  <Ionicons name={review.alteration_ok ? 'checkmark-circle' : 'close-circle'} size={15}
                    color={review.alteration_ok ? '#2E7D5B' : '#C0392B'} style={{ marginLeft: 14 }} />
                  <Text style={s.checkText}> {review.alteration_ok ? 'Fit / Alteration OK' : 'Needs improvement'}</Text>
                </View>
                {!!review.comment && <Text style={s.reviewComment}>{review.comment}</Text>}
              </View>
            );
          })}
        </Section>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.bg, padding: 24 },
  err: { color: '#C0392B', textAlign: 'center', marginTop: 10 },
  title: { fontSize: 18, fontWeight: '700', color: theme.ink, marginBottom: 14 },

  appBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 10, backgroundColor: theme.bg, borderBottomWidth: 1, borderBottomColor: theme.line },
  appBarTitle: { fontSize: 20, fontWeight: '800', color: theme.ink },
  logout: { flexDirection: 'row', alignItems: 'center' },
  logoutText: { color: '#A94438', fontWeight: '700', marginLeft: 4 },

  card: { backgroundColor: '#FDF8F4', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: theme.line },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center', marginRight: 12, borderWidth: 2, borderColor: theme.line, overflow: 'hidden' },
  avatarText: { color: '#fff', fontSize: 22, fontWeight: '800' },
  name: { fontSize: 18, fontWeight: '800', color: theme.ink },
  subtitle: { fontSize: 13, color: theme.ink, marginTop: 2 },
  locRow: { flexDirection: 'row', alignItems: 'center', marginTop: 3 },
  loc: { fontSize: 12, color: theme.muted },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  pill: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3 },
  pillText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  ring: { width: 70, height: 70, borderRadius: 35, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  ringNum: { fontSize: 22, fontWeight: '800' },
  ringLbl: { fontSize: 8, color: theme.muted, letterSpacing: 1 },
  divider: { height: 1, backgroundColor: theme.line, marginVertical: 14 },
  statsRow: { flexDirection: 'row' },
  stat: { flex: 1, alignItems: 'center' },
  statTop: { flexDirection: 'row', alignItems: 'center' },
  statVal: { fontSize: 17, fontWeight: '800', color: theme.ink },
  statLbl: { fontSize: 11, color: theme.muted, marginTop: 2 },

  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12, gap: 6 },
  actionPrimary: { backgroundColor: theme.accent },
  actionPrimaryText: { color: '#fff', fontWeight: '700' },
  actionOutline: { borderWidth: 1, borderColor: theme.accent, backgroundColor: '#FDF8F4' },
  actionOutlineText: { color: theme.accent, fontWeight: '700' },

  kpiRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  kpi: { flex: 1, backgroundColor: '#FDF8F4', borderRadius: 14, borderWidth: 1, borderColor: theme.line, padding: 12, alignItems: 'center' },
  kpiIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  kpiVal: { fontSize: 20, fontWeight: '800', color: theme.ink, marginTop: 6 },
  kpiLbl: { fontSize: 11, color: theme.muted },

  section: { marginTop: 22 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  h: { fontSize: 17, fontWeight: '800', color: theme.ink },
  body: { fontSize: 13, color: theme.ink, lineHeight: 19, marginTop: 8 },

  infoRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#F0EBE4' },
  infoIcon: { width: 28, marginTop: 2 },
  infoLabel: { fontSize: 12, color: theme.muted, marginBottom: 2 },
  infoValue: { fontSize: 14, color: theme.ink, fontWeight: '600' },
  infoLink: { fontSize: 14, color: '#1F5FA8', fontWeight: '600' },

  workImg: { width: 110, height: 140, borderRadius: 10, backgroundColor: theme.card },
  emptyBox: { alignItems: 'center', backgroundColor: '#FDF8F4', borderRadius: 12, borderWidth: 1, borderColor: theme.line, borderStyle: 'dashed', padding: 18 },
  emptyText: { color: theme.muted, fontSize: 13, textAlign: 'center', marginTop: 6 },

  tabs: { marginBottom: 12 },
  tab: { paddingVertical: 8, paddingHorizontal: 15, borderRadius: 20, borderWidth: 1, borderColor: '#D8CBB9', backgroundColor: '#FDF8F4' },
  tabOn: { backgroundColor: theme.accent, borderColor: theme.accent },
  tabText: { fontSize: 12, fontWeight: '600', color: theme.ink },
  tabTextOn: { color: '#fff', fontWeight: '700' },

  req: { backgroundColor: '#FDF8F4', borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: theme.line },
  reqHead: { flexDirection: 'row', alignItems: 'center' },
  reqAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: theme.card, alignItems: 'center', justifyContent: 'center', marginRight: 10, borderWidth: 1, borderColor: theme.line },
  reqAvatarText: { fontWeight: '800', color: theme.accent },
  customerName: { fontSize: 15, fontWeight: '800', color: theme.ink },
  reqTop: { fontSize: 11, color: theme.gold, fontWeight: '700', marginTop: 1 },
  statusPill: { paddingVertical: 4, paddingHorizontal: 9, borderRadius: 12 },
  statusText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  meas: { fontSize: 12, color: theme.muted, marginTop: 6 },
  reqActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  smallBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.accent, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 14 },
  smallBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  smallBtnOutline: { backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.accent },
  smallBtnOutlineText: { color: theme.accent, fontWeight: '700', fontSize: 13 },
  dim: { opacity: 0.5 },
  previousReply: { fontSize: 13, color: theme.ink, backgroundColor: theme.card, padding: 10, borderRadius: 8, marginTop: 10 },
  replyInput: { minHeight: 75, borderWidth: 1, borderColor: theme.line, borderRadius: 10, padding: 10, marginTop: 10, color: theme.ink, textAlignVertical: 'top', backgroundColor: '#fff' },
  btnPrimary: { backgroundColor: theme.accent, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center' },
  btnPrimaryText: { color: '#fff', fontWeight: '700' },

  reviewCard: { backgroundColor: theme.card, borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: theme.line },
  reviewHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reviewScore: { fontWeight: '800', color: theme.ink, marginLeft: 8 },
  reviewDate: { color: theme.muted, fontSize: 11 },
  checkRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 8 },
  checkText: { fontSize: 12, color: theme.ink },
  reviewComment: { color: theme.ink, fontSize: 13, lineHeight: 19, marginTop: 8 },
});
