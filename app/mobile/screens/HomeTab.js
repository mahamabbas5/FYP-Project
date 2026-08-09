import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

export default function HomeTab({ navigation }) {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <View style={styles.brandRow}>
          <MaterialCommunityIcons name="hanger" size={20} color="#3A2E2A" />
          <View style={styles.brandTextBlock}>
            <Text style={styles.brand}>FITCHECK</Text>
            <Text style={styles.tagline}>FROM DESIGN TO DRIP, CHECKED.</Text>
          </View>
        </View>
        <View style={styles.headerIcons}>
          <Ionicons name="notifications-outline" size={20} color="#3A2E2A" style={styles.bellIcon} />
          <View style={styles.avatarCircle}>
            <Ionicons name="person" size={16} color="#8A6D3B" />
          </View>
        </View>
      </View>

      <View style={styles.searchBar}>
        <Text style={styles.searchPlaceholder}>Ask FitCheck for outfit ideas...</Text>
      </View>

      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>Discover</Text>
        <Text style={styles.seeAll}>SEE ALL</Text>
      </View>

      <View style={styles.cardRow}>
        <TouchableOpacity
          style={styles.card}
          onPress={() => navigation.navigate('BodyScan')}
        >
          <View style={[styles.cardImagePlaceholder, styles.imageGold]} />
          <View style={styles.cardLabel}>
            <Text style={styles.cardLabelText}>Body Measurements</Text>
          </View>
        </TouchableOpacity>

        <View style={[styles.card, styles.cardComingSoon]}>
          <View style={[styles.cardImagePlaceholder, styles.imageBeige]} />
          <View style={styles.cardLabel}>
            <Text style={styles.cardLabelText}>Virtual Try-On</Text>
          </View>
        </View>
      </View>

      <View style={styles.sectionHeaderRow}>
        <View>
          <Text style={styles.sectionTitle}>For You</Text>
          <Text style={styles.sectionCaption}>Curated by FitCheck AI</Text>
        </View>
        <View style={styles.dotsRow}>
          <View style={[styles.dot, styles.dotActive]} />
          <View style={styles.dot} />
          <View style={styles.dot} />
        </View>
      </View>

      <View style={styles.featuredCard}>
        <View style={styles.matchBadge}>
          <Ionicons name="sparkles" size={12} color="#3A2E2A" />
          <Text style={styles.matchBadgeText}>98% MATCH</Text>
        </View>
        <TouchableOpacity
          style={styles.cameraFab}
          onPress={() => navigation.navigate('BodyScan')}
        >
          <Ionicons name="camera" size={22} color="#fff" />
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FBF1EA',
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  brandTextBlock: {},
  brand: {
    fontSize: 18,
    fontWeight: '700',
    color: '#3A2E2A',
    letterSpacing: 1,
  },
  tagline: {
    fontSize: 9,
    color: '#8A7F72',
    marginTop: 1,
    letterSpacing: 0.3,
  },
  headerIcons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bellIcon: {
    marginRight: 12,
  },
  avatarCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3E7DE',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E4D2C4',
  },
  searchBar: {
    backgroundColor: '#F3E7DE',
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 14,
    marginBottom: 28,
    borderWidth: 1,
    borderColor: '#E4D2C4',
  },
  searchPlaceholder: {
    color: '#B0A390',
    fontSize: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#3A2E2A',
  },
  sectionCaption: {
    fontSize: 12,
    color: '#8A7F72',
    marginTop: 2,
  },
  seeAll: {
    fontSize: 11,
    color: '#8A7F72',
    letterSpacing: 0.5,
    marginTop: 4,
  },
  cardRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 28,
  },
  card: {
    flex: 1,
    borderRadius: 18,
    overflow: 'hidden',
  },
  cardComingSoon: {
    opacity: 0.6,
  },
  cardImagePlaceholder: {
    height: 170,
    width: '100%',
  },
  imageGold: {
    backgroundColor: '#C7A15B',
  },
  imageBeige: {
    backgroundColor: '#D9C7AE',
  },
  cardLabel: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    backgroundColor: 'rgba(251,241,234,0.92)',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  cardLabelText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#3A2E2A',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E4D2C4',
  },
  dotActive: {
    backgroundColor: '#8A7F72',
  },
  featuredCard: {
    height: 320,
    borderRadius: 20,
    backgroundColor: '#8B9B87',
    padding: 16,
    justifyContent: 'space-between',
  },
  matchBadge: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(251,241,234,0.92)',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 4,
  },
  matchBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#3A2E2A',
  },
  cameraFab: {
    alignSelf: 'flex-end',
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#5C4A42',
    justifyContent: 'center',
    alignItems: 'center',
  },
});