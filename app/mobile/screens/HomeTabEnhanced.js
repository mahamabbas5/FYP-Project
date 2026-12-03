import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
  TextInput,
  Alert,
} from 'react-native';
import { auth } from '../firebaseConfig';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

// Enhanced copy of HomeTab.js.
// The original HomeTab.js is intentionally left unchanged.
const COLORS = {
  background: '#FBF1EA',
  surface: '#F3E7DE',
  border: '#E4D2C4',
  brown: '#3A2E2A',
  muted: '#8A7F72',
  gold: '#C7A15B',
  sage: '#8B9B87',
  cream: '#FFF9F4',
};

const CATEGORIES = [
  { label: 'Eastern', icon: 'flower-outline' },
  { label: 'Western', icon: 'shirt-outline' },
  { label: 'Modest', icon: 'woman-outline' },
  { label: 'Accessories', icon: 'watch-outline' },
];

const PRODUCTS = [
  {
    name: 'Everyday elegance',
    detail: 'Soft neutral co-ord',
    price: 'Rs. 4,999',
    match: '98% match',
    category: 'Western',
    category: 'Western',
    image: 'https://images.unsplash.com/photo-1539008835657-9e8e9680c956?w=700&q=85',
  },
  {
    name: 'Classic occasion',
    detail: 'A timeless statement',
    price: 'Rs. 6,500',
    match: '95% match',
    category: 'Eastern',
    category: 'Eastern',
    image: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=700&q=85',
  },
];

export default function HomeTab({ navigation }) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [favorites, setFavorites] = useState([]);
  const firstName = auth.currentUser?.displayName?.trim()?.split(' ')[0] || 'there';
  const visibleProducts = PRODUCTS.filter((product) => {
    const matchesSearch = (product.name + ' ' + product.detail).toLowerCase().includes(search.trim().toLowerCase());
    const matchesCategory = selectedCategory === 'All' || product.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });
  const toggleFavorite = (name) => setFavorites((current) => current.includes(name) ? current.filter((item) => item !== name) : [...current, name]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <View style={styles.brandRow}>
          <View style={styles.logoCircle}>
            <MaterialCommunityIcons name="hanger" size={21} color={COLORS.brown} />
          </View>
          <View>
            <Text style={styles.brand}>FITCHECK</Text>
            <Text style={styles.tagline}>FROM DESIGN TO DRIP, CHECKED.</Text>
          </View>
        </View>
        <View style={styles.headerIcons}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            style={styles.iconButton}
            onPress={() => Alert.alert('Notifications', 'You are all caught up! New FitCheck updates will appear here.')}
          >
            <Ionicons name="notifications-outline" size={21} color={COLORS.brown} />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Profile"
            style={styles.avatarCircle}
            onPress={() => navigation.navigate('Profile')}
          >
            <Ionicons name="person" size={16} color="#8A6D3B" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.welcomeBlock}>
        <Text style={styles.eyebrow}>YOUR PERSONAL STYLE SPACE</Text>
        <Text style={styles.welcomeTitle}>Hello, {firstName}.{ '\n' }Find your next favourite look.</Text>
        <Text style={styles.welcomeCaption}>Discover pieces that feel like you.</Text>
      </View>

      <View style={styles.searchBar}>
        <Ionicons name="search-outline" size={19} color={COLORS.muted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Ask FitCheck for outfit ideas..."
          placeholderTextColor="#A99B8D"
          style={styles.searchInput}
          returnKeyType="search"
          accessibilityLabel="Search outfit ideas"
        />
        <View style={styles.aiIcon}>
          <Ionicons name="sparkles" size={16} color={COLORS.brown} />
        </View>
      </View>
      {!!search.trim() && (
        <Text style={styles.searchHint}>
          Showing matching inspiration from your current FitCheck collection.
        </Text>
      )}

      <View style={styles.snapshotCard}>
        <View style={styles.snapshotIcon}><Ionicons name="sparkles" size={19} color={COLORS.brown} /></View>
        <View style={styles.snapshotCopy}>
          <Text style={styles.snapshotEyebrow}>YOUR STYLE STUDIO</Text>
          <Text style={styles.snapshotTitle}>Build your personal style profile</Text>
          <Text style={styles.snapshotCaption}>Save your measurements and style details for more relevant recommendations.</Text>
        </View>
        <TouchableOpacity style={styles.snapshotArrow} onPress={() => navigation.navigate('Profile')} accessibilityRole="button"><Ionicons name="arrow-forward" size={17} color={COLORS.brown} /></TouchableOpacity>
      </View>

      <View style={styles.sectionHeaderRow}>
        <View>
          <Text style={styles.sectionTitle}>Discover</Text>
          <Text style={styles.sectionCaption}>Explore what FitCheck can do</Text>
        </View>
        <Text style={styles.seeAll}>EXPLORE</Text>
      </View>

      <View style={styles.discoverRow}>
        <TouchableOpacity
          activeOpacity={0.88}
          style={styles.discoverCard}
          onPress={() => navigation.navigate('BodyScan')}
        >
          <Image
            source={{ uri: 'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?w=700&q=85' }}
            style={styles.discoverImage}
          />
          <View style={styles.imageTint} />
          <View style={styles.discoverIcon}>
            <MaterialCommunityIcons name="tape-measure" size={19} color={COLORS.brown} />
          </View>
          <View style={styles.discoverTextWrap}>
            <Text style={styles.discoverTitle}>Body{ '\n' }Measurements</Text>
            <Text style={styles.discoverSubtitle}>Find your fit</Text>
          </View>
          <View style={styles.cardArrow}>
            <Ionicons name="arrow-up" size={15} color={COLORS.brown} />
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.88}
          style={styles.discoverCard}
          onPress={() => navigation.navigate('Try-On')}
        >
          <Image
            source={{ uri: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=700&q=85' }}
            style={styles.discoverImage}
          />
          <View style={styles.imageTint} />
          <View style={styles.discoverIcon}>
            <Ionicons name="shirt-outline" size={19} color={COLORS.brown} />
          </View>
          <View style={styles.discoverTextWrap}>
            <Text style={styles.discoverTitle}>Virtual{ '\n' }Try-On</Text>
            <Text style={styles.discoverSubtitle}>Preview your look</Text>
          </View>
          <View style={styles.cardArrow}>
            <Ionicons name="arrow-up" size={15} color={COLORS.brown} />
          </View>
        </TouchableOpacity>
      </View>

      <View style={styles.sectionHeaderRow}>
        <View>
          <Text style={styles.sectionTitle}>Quick Access</Text>
          <Text style={styles.sectionCaption}>Your fashion tools, all in one place</Text>
        </View>
      </View>
      <View style={styles.quickActions}>
        <TouchableOpacity style={styles.quickAction} onPress={() => navigation.navigate('BodyScan')}><View style={styles.quickActionIcon}><MaterialCommunityIcons name="tape-measure" size={20} color={COLORS.brown} /></View><Text style={styles.quickActionText}>My Fit</Text></TouchableOpacity>
        <TouchableOpacity style={styles.quickAction} onPress={() => navigation.navigate('Try-On')}><View style={styles.quickActionIcon}><Ionicons name="shirt-outline" size={20} color={COLORS.brown} /></View><Text style={styles.quickActionText}>Try-On</Text></TouchableOpacity>
        <TouchableOpacity style={styles.quickAction} onPress={() => navigation.navigate('Style')}><View style={styles.quickActionIcon}><Ionicons name="color-palette-outline" size={20} color={COLORS.brown} /></View><Text style={styles.quickActionText}>Style</Text></TouchableOpacity>
        <TouchableOpacity style={styles.quickAction} onPress={() => navigation.navigate('Profile')}><View style={styles.quickActionIcon}><Ionicons name="person-outline" size={20} color={COLORS.brown} /></View><Text style={styles.quickActionText}>Profile</Text></TouchableOpacity>
      </View>
      <View style={styles.sectionHeaderRow}>
        <View>
          <Text style={styles.sectionTitle}>Shop by Category</Text>
          <Text style={styles.sectionCaption}>A little inspiration for every day</Text>
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryList}>
        <TouchableOpacity style={styles.categoryItem} activeOpacity={0.8} onPress={() => setSelectedCategory('All')}><View style={[styles.categoryIcon, selectedCategory === 'All' && styles.categoryIconActive]}><Ionicons name="grid-outline" size={22} color={COLORS.brown} /></View><Text style={styles.categoryLabel}>All</Text></TouchableOpacity>
        {CATEGORIES.map((category) => (
          <TouchableOpacity key={category.label} style={styles.categoryItem} activeOpacity={0.8} onPress={() => setSelectedCategory(category.label)}>
            <View style={[styles.categoryIcon, selectedCategory === category.label && styles.categoryIconActive]}>
              <Ionicons name={category.icon} size={22} color={COLORS.brown} />
            </View>
            <Text style={styles.categoryLabel}>{category.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={[styles.sectionHeaderRow, styles.trendingHeader]}>
        <View>
          <Text style={styles.sectionTitle}>Trending for You</Text>
          <Text style={styles.sectionCaption}>Curated inspiration from FitCheck</Text>
        </View>
        <TouchableOpacity accessibilityRole="button" onPress={() => setSelectedCategory('All')}>
          <Text style={styles.seeAll}>CLEAR FILTER</Text>
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.productList}>
        {visibleProducts.map((product) => (
          <View key={product.name} style={styles.productCard}>
            <View style={styles.productImageWrap}>
              <Image source={{ uri: product.image }} style={styles.productImage} />
              <View style={styles.productMatch}>
                <Ionicons name="sparkles" size={11} color={COLORS.brown} />
                <Text style={styles.productMatchText}>{product.match}</Text>
              </View>
              <TouchableOpacity style={styles.heartButton} accessibilityRole="button" accessibilityLabel={(favorites.includes(product.name) ? 'Unsave ' : 'Save ') + product.name} onPress={() => toggleFavorite(product.name)}>
                <Ionicons name={favorites.includes(product.name) ? 'heart' : 'heart-outline'} size={19} color={favorites.includes(product.name) ? '#B65D62' : COLORS.brown} />
              </TouchableOpacity>
            </View>
            <Text style={styles.productName}>{product.name}</Text>
            <Text style={styles.productDetail}>{product.detail}</Text>
            <Text style={styles.productPrice}>{product.price}</Text>
          </View>
        ))}
      </ScrollView>

      {visibleProducts.length === 0 && <Text style={styles.emptyProducts}>No matching looks yet. Try another category or search.</Text>}

      <View style={styles.styleBanner}>
        <View style={styles.bannerCopy}>
          <Text style={styles.bannerEyebrow}>A STYLE THAT IS YOURS</Text>
          <Text style={styles.bannerTitle}>Your style. Your fit. Your confidence.</Text>
          <Text style={styles.bannerCaption}>Build a profile to make recommendations more personal.</Text>
          <TouchableOpacity style={styles.bannerButton} onPress={() => navigation.navigate('Profile')}>
            <Text style={styles.bannerButtonText}>VIEW MY PROFILE</Text>
            <Ionicons name="arrow-forward" size={14} color={COLORS.cream} />
          </TouchableOpacity>
        </View>
        <MaterialCommunityIcons name="flower-tulip-outline" size={58} color="#F5E8D8" />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20, paddingBottom: 44 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 26 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  logoCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center' },
  brand: { fontSize: 18, fontWeight: '800', color: COLORS.brown, letterSpacing: 1.1 },
  tagline: { fontSize: 8, color: COLORS.muted, marginTop: 2, letterSpacing: 0.45 },
  headerIcons: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  avatarCircle: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.surface, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  welcomeBlock: { marginBottom: 19 },
  eyebrow: { fontSize: 9, letterSpacing: 1.5, color: '#9A805D', fontWeight: '700', marginBottom: 8 },
  welcomeTitle: { fontSize: 29, lineHeight: 34, fontWeight: '700', color: COLORS.brown, letterSpacing: -0.5 },
  welcomeCaption: { color: COLORS.muted, fontSize: 13, marginTop: 7 },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface, borderRadius: 25, paddingHorizontal: 15, minHeight: 49, marginBottom: 27, borderWidth: 1, borderColor: COLORS.border },
  searchInput: { flex: 1, color: COLORS.brown, fontSize: 13, paddingVertical: 10, paddingHorizontal: 9 },
  aiIcon: { width: 29, height: 29, borderRadius: 15, backgroundColor: '#E7D7C4', alignItems: 'center', justifyContent: 'center' },
  searchHint: { color: COLORS.muted, fontSize: 11, marginTop: -19, marginBottom: 20, paddingHorizontal: 5 },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 13 },
  snapshotCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#E9EBDD', borderRadius: 18, padding: 15, marginBottom: 27, borderWidth: 1, borderColor: '#D8DDCD' },
  snapshotIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#F8F5EB', alignItems: 'center', justifyContent: 'center', marginRight: 11 },
  snapshotCopy: { flex: 1 },
  snapshotEyebrow: { fontSize: 9, color: '#68765F', letterSpacing: 1, fontWeight: '800' },
  snapshotTitle: { color: COLORS.brown, fontSize: 13, fontWeight: '700', marginTop: 4 },
  snapshotCaption: { color: '#6F7468', fontSize: 10, lineHeight: 15, marginTop: 3 },
  snapshotArrow: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#F8F5EB', alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  snapshotCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#E9EBDD', borderRadius: 18, padding: 15, marginBottom: 27, borderWidth: 1, borderColor: '#D8DDCD' },
  snapshotIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#F8F5EB', alignItems: 'center', justifyContent: 'center', marginRight: 11 },
  snapshotCopy: { flex: 1 },
  snapshotEyebrow: { fontSize: 9, color: '#68765F', letterSpacing: 1, fontWeight: '800' },
  snapshotTitle: { color: COLORS.brown, fontSize: 13, fontWeight: '700', marginTop: 4 },
  snapshotCaption: { color: '#6F7468', fontSize: 10, lineHeight: 15, marginTop: 3 },
  snapshotArrow: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#F8F5EB', alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  snapshotCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#E9EBDD', borderRadius: 18, padding: 15, marginBottom: 27, borderWidth: 1, borderColor: '#D8DDCD' },
  snapshotIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#F8F5EB', alignItems: 'center', justifyContent: 'center', marginRight: 11 },
  snapshotCopy: { flex: 1 },
  snapshotEyebrow: { fontSize: 9, color: '#68765F', letterSpacing: 1, fontWeight: '800' },
  snapshotTitle: { color: COLORS.brown, fontSize: 13, fontWeight: '700', marginTop: 4 },
  snapshotCaption: { color: '#6F7468', fontSize: 10, lineHeight: 15, marginTop: 3 },
  snapshotArrow: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#F8F5EB', alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  quickActions: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 27, gap: 8 },
  quickAction: { flex: 1, alignItems: 'center' },
  quickActionIcon: { width: 52, height: 52, borderRadius: 17, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center', marginBottom: 7 },
  quickActionText: { color: COLORS.brown, fontSize: 10, fontWeight: '600' },
  categoryIconActive: { backgroundColor: '#E7D7C4', borderColor: COLORS.gold },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: COLORS.brown },
  sectionCaption: { fontSize: 11, color: COLORS.muted, marginTop: 3 },
  seeAll: { fontSize: 10, color: '#92764E', letterSpacing: 0.8, fontWeight: '700' },
  discoverRow: { flexDirection: 'row', gap: 12, marginBottom: 27 },
  discoverCard: { flex: 1, height: 190, borderRadius: 17, overflow: 'hidden', backgroundColor: '#D9C7AE' },
  discoverImage: { width: '100%', height: '100%', position: 'absolute' },
  imageTint: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(45,35,28,0.20)' },
  discoverIcon: { position: 'absolute', top: 11, left: 11, width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(251,241,234,0.94)', alignItems: 'center', justifyContent: 'center' },
  discoverTextWrap: { position: 'absolute', left: 12, bottom: 14 },
  discoverTitle: { fontSize: 15, lineHeight: 19, color: '#FFFFFF', fontWeight: '700' },
  discoverSubtitle: { color: '#FFF8F1', fontSize: 10, marginTop: 4 },
  cardArrow: { position: 'absolute', right: 10, bottom: 12, width: 27, height: 27, borderRadius: 14, backgroundColor: 'rgba(251,241,234,0.94)', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '45deg' }] },
  categoryList: { gap: 17, paddingBottom: 25 },
  categoryItem: { alignItems: 'center', width: 70 },
  categoryIcon: { width: 57, height: 57, borderRadius: 29, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center', marginBottom: 7 },
  categoryLabel: { color: COLORS.brown, fontSize: 10, fontWeight: '600' },
  trendingHeader: { marginTop: 1 },
  productList: { gap: 13, paddingBottom: 25 },
  productCard: { width: 175 },
  emptyProducts: { color: COLORS.muted, fontSize: 12, lineHeight: 18, paddingVertical: 12 },
  productImageWrap: { height: 205, borderRadius: 15, overflow: 'hidden', backgroundColor: COLORS.surface, marginBottom: 9 },
  productImage: { width: '100%', height: '100%' },
  productMatch: { position: 'absolute', left: 8, top: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(251,241,234,0.95)', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 5 },
  productMatchText: { color: COLORS.brown, fontSize: 9, fontWeight: '700' },
  heartButton: { position: 'absolute', right: 8, top: 8, backgroundColor: 'rgba(251,241,234,0.95)', width: 29, height: 29, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  productName: { color: COLORS.brown, fontSize: 12, fontWeight: '700' },
  productDetail: { color: COLORS.muted, fontSize: 10, marginTop: 3 },
  productPrice: { color: '#80633D', fontSize: 11, fontWeight: '700', marginTop: 5 },
  styleBanner: { backgroundColor: COLORS.sage, borderRadius: 18, padding: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', overflow: 'hidden' },
  bannerCopy: { flex: 1, paddingRight: 10 },
  bannerEyebrow: { color: '#F6EBDD', fontSize: 9, letterSpacing: 1.1, fontWeight: '700' },
  bannerTitle: { color: '#FFFFFF', fontSize: 17, lineHeight: 21, fontWeight: '700', marginTop: 7, maxWidth: 230 },
  bannerCaption: { color: '#F4EDE5', fontSize: 10, lineHeight: 15, marginTop: 6, maxWidth: 230 },
  bannerButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: COLORS.brown, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 9, marginTop: 12 },
  bannerButtonText: { color: COLORS.cream, fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
});
