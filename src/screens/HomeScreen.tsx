import { API_URL } from '../config/api';
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
  ImageBackground,
  FlatList,
  Dimensions,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import axios from 'axios';
import { api } from '../api/client';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import AddressBar from '../components/AddressBar';
import { useAddress } from '../hooks/useAddress';
import { SafeAreaView } from 'react-native-safe-area-context';
import SupportRequestModal from '../components/SupportRequestModal';
import { LinearGradient } from 'expo-linear-gradient';
import { CascadeIn } from '../components/CascadeIn';
import { useRequireLogin } from '../components/LoginPrompt';
const SHOW_EMERGENCY = false; // set true to bring the Emergency card back

const { width } = Dimensions.get('window');
const BANNER_WIDTH = width - 36;
const BANNER_GAP = 12;
const BANNER_STRIDE = BANNER_WIDTH + BANNER_GAP;

const COLORS = {
  bg: '#050505',
  surface: '#0D0F10',
  surfaceSoft: '#121416',
  surfaceElevated: '#181B1D',
  border: '#23272A',
  borderSoft: '#1A1D20',

  text: '#F5F7F2',
  textSecondary: '#C7CEC7',
  textMuted: '#8B948C',

  primary: '#A6F400',
  primaryDark: '#7ECC00',
  primarySoft: 'rgba(166, 244, 0, 0.12)',

  dangerSoft: 'rgba(255, 90, 95, 0.12)',
  dangerBorder: 'rgba(255, 90, 95, 0.28)',
  dangerText: '#FF8A8F',

  shadow: '#000000',
};

type Poster = {
  id: string;
  image: number | string;
  serviceType: string;
};

const posters: Poster[] = [
  { id: 'p1', image: require('../../assets/posters/p1.webp'), serviceType: 'Emergency Services' },
  { id: 'p2', image: require('../../assets/posters/p2.webp'), serviceType: 'General Service' },
  { id: 'p3', image: require('../../assets/posters/p3.webp'), serviceType: 'Dent & Paint' },
  { id: 'p4', image: require('../../assets/posters/p4.webp'), serviceType: 'Bike Wash' },
  { id: 'p5', image: require('../../assets/posters/p5.webp'), serviceType: 'General Service' },
];

const services = [
  {
    id: 'ev-repair',
    title: 'EV REPAIR',
    subtitle: 'Electric scooters & bikes',
    icon: 'battery-half-outline',
    serviceType: 'EV Repair',
  },
  {
    id: 'general-service',
    title: 'GENERAL SERVICE',
    subtitle: 'Full check-up & oil change',
    icon: 'build-outline',
    serviceType: 'General Service',
  },
  {
    id: 'engine-repair',
    title: 'ENGINE REPAIR',
    subtitle: 'Diagnosis & rebuilds',
    icon: 'construct-outline',
    serviceType: 'Engine Repair',
  },
  {
    id: 'dent-paint',
    title: 'DENT & PAINT',
    subtitle: 'Bodywork & paint touch-ups',
    icon: 'color-wand-outline',
    serviceType: 'Dent & Paint',
  },
  {
    id: 'accident-repair',
    title: 'ACCIDENT REPAIR',
    subtitle: 'Damage check & repairs',
    icon: 'warning-outline',
    serviceType: 'Accident Repair',
  },
  {
    id: 'minor-service',
    title: 'MINOR SERVICE',
    subtitle: 'Quick fixes at your doorstep',
    icon: 'home-outline',
    serviceType: 'Minor Service',
  },
];

export default function HomeScreen({ navigation }: any) {
  const [user, setUser] = useState<{ name: string; phone: string } | null>(null);
  const [myBikes, setMyBikes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [supportVisible, setSupportVisible] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const posterListRef = useRef<FlatList<Poster>>(null);

  const { signOut, devSignIn, isAuthenticated } = useAuth();
  const {
    selectedAddress,
    isLoading: loadingAddresses,
    refetch: refetchAddresses,
  } = useAddress();

  const loadUserAndBikes = async () => {
    try {
      setLoading(true);

      const token = await SecureStore.getItemAsync('accessToken');
      if (!token) {
        setLoading(false);
        return;
      }

      refetchAddresses();

      const storedUser = await SecureStore.getItemAsync('user');


      if (storedUser) {
        setUser(JSON.parse(storedUser));

        const bikesRes = await api.get(`${API_URL}/user/my-bikes`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        setMyBikes(bikesRes.data || []);
        return;
      }

      const bikesRes = await api.get(`${API_URL}/user/my-bikes`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      setMyBikes(bikesRes.data || []);

      const profileRes = await api.get(`${API_URL}/dashboard/me/`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const freshUser = profileRes.data;
      setUser(freshUser);
      await SecureStore.setItemAsync('user', JSON.stringify(freshUser));
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        const detail = err.response?.data?.detail;

        const isAuthError =
          status === 401 ||
          detail === 'Token expired' ||
          detail === 'Could not validate credentials';

        if (isAuthError) {
          return;
        }
      }
      console.error(
        'Load error:',
        axios.isAxiosError(err) ? err.response?.data || err.message : err
      );
      Alert.alert('Error', 'Failed to load your data. Pull to refresh or try again');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadUserAndBikes();
    } else {
      // Guest (or just logged out): clear personal data and stop the loader
      setUser(null);
      setMyBikes([]);
      setLoading(false);
    }
  }, [isAuthenticated]);

  // Guests get the login prompt; logged-in users go straight through
  const requireLogin = useRequireLogin();

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', async () => {
      if (!isAuthenticated) return;
      loadUserAndBikes();
    });

    return unsubscribe;
  }, [navigation, isAuthenticated]);

  // Auto-advance carousel
  useEffect(() => {
    if (posters.length < 2) return;

    const timer = setInterval(() => {
      setActiveIndex((prev) => {
        const next = (prev + 1) % posters.length;
        posterListRef.current?.scrollToIndex({ index: next, animated: true });
        return next;
      });
    }, 4000);

    return () => clearInterval(timer);
  }, []);

  const handleServicePress = (serviceType: string) => {
    navigation.navigate('Book', { serviceType });
  };

  const renderPoster = ({ item }: { item: Poster }) => (
    <TouchableOpacity
      activeOpacity={0.92}
      style={[styles.bannerCard, { width: BANNER_WIDTH }]}
      onPress={() => handleServicePress(item.serviceType)}
    >
      <ImageBackground
        source={typeof item.image === 'string' ? { uri: item.image } : item.image}
        style={styles.bannerImage}
        imageStyle={styles.bannerImageStyle}
        resizeMode="contain"
      >
        <View style={styles.bannerOverlay} />
      </ImageBackground>
    </TouchableOpacity>
  );

  const renderService = (service: any) => (
    <TouchableOpacity
      activeOpacity={0.9}
      style={styles.serviceCard}
      onPress={() => handleServicePress(service.serviceType)}
      accessibilityRole="button"
      accessibilityLabel={`${service.serviceType}: ${service.subtitle}`}
    >
      {/* Subtle top-to-bottom gradient: slightly lighter at the top for depth */}
      <LinearGradient
        colors={['#1B1F22', '#101214']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={styles.serviceGlow} />

      {/* Top: icon + arrow; bottom: title + one-line description. Fixed card height keeps the grid even. */}
      <View style={styles.serviceTopRow}>
        <View style={styles.serviceIconWrap}>
          <Ionicons name={service.icon as any} size={22} color={COLORS.primary} />
        </View>
        <View style={styles.serviceArrow}>
          <Ionicons name="arrow-forward" size={14} color={COLORS.textSecondary} />
        </View>
      </View>

      <View style={styles.serviceTextBlock}>
        <Text style={styles.serviceTitle} numberOfLines={2}>
          {service.title}
        </Text>
        <Text style={styles.serviceSubtitle} numberOfLines={2}>
          {service.subtitle}
        </Text>
      </View>
    </TouchableOpacity>
  );

  if (isAuthenticated && loading && !user) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="light-content" />
        <View style={styles.center}>
          <View style={styles.loaderCard}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingTitle}>Loading your dashboard</Text>
            <Text style={styles.loadingText}>Fetching profile and home content...</Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (isAuthenticated && !user) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="light-content" />
        <View style={styles.center}>
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const hasBikes = myBikes.length > 0;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" />

      <View style={styles.wrapper}>
        <CascadeIn index={0} from="top" style={styles.headerShell}>
          <View style={styles.headerRow}>
            <View style={styles.addressContainer}>
              <AddressBar
                onPress={() =>
                  requireLogin(
                    () => navigation.navigate('AddressForm'),
                    'Log in to add your address for doorstep service.'
                  )
                }
              />
            </View>

            <TouchableOpacity activeOpacity={0.85} style={styles.profileButton}
              onPress={() => (isAuthenticated ? navigation.navigate('Profile') : navigation.navigate('Login'))}>
              <Ionicons name="person" size={22} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
        </CascadeIn>

        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isAuthenticated && loading}
              onRefresh={loadUserAndBikes}
              colors={[COLORS.primary]}
              tintColor={COLORS.primary}
            />
          }
        >
          {SHOW_EMERGENCY && (
            <TouchableOpacity
              activeOpacity={0.9}
              style={styles.emergencyCard}
              onPress={() => navigation.navigate('Emergency')}
            >
              <View style={styles.emergencyGlow} />
              <LinearGradient
                colors={['#FF5A5F', '#FF3B30', '#D32118']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.emergencyContent}
              >
                <View style={styles.emergencyLeft}>
                  <View style={styles.emergencyIconWrap}>
                    <Ionicons name="warning" size={22} color="#FFFFFF" />
                  </View>

                  <View style={styles.emergencyTextBlock}>
                    <Text style={styles.emergencyTitle}>Emergency Services</Text>
                    <Text style={styles.emergencySubtitle}>
                      Roadside help, urgent support, and quick access posters.
                    </Text>
                  </View>
                </View>

                <View style={styles.emergencyArrow}>
                  <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
                </View>
              </LinearGradient>
            </TouchableOpacity>
          )}

          {/* Poster carousel */}
          <CascadeIn index={1} style={styles.carouselWrap}>
            <FlatList
              ref={posterListRef}
              data={posters}
              keyExtractor={(item) => item.id}
              renderItem={renderPoster}
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToInterval={BANNER_STRIDE}
              snapToAlignment="start"
              decelerationRate="fast"
              ItemSeparatorComponent={() => <View style={{ width: BANNER_GAP }} />}
              getItemLayout={(_, index) => ({
                length: BANNER_STRIDE,
                offset: BANNER_STRIDE * index,
                index,
              })}
              onMomentumScrollEnd={(e) => {
                const idx = Math.round(e.nativeEvent.contentOffset.x / BANNER_STRIDE);
                setActiveIndex(idx);
              }}
              initialNumToRender={2}
              windowSize={5}
            />

            <View style={styles.dotsRow}>
              {posters.map((_, i) => (
                <View
                  key={i}
                  style={[styles.dot, i === activeIndex && styles.dotActive]}
                />
              ))}
            </View>
          </CascadeIn>

          <CascadeIn index={2} style={styles.welcomeBlock}>
            <Text style={styles.welcomeTitle}>
              {user?.name ? `Welcome, ${user.name}!` : 'Welcome!'}
            </Text>
            <Text style={styles.welcomeSubtitle}>Select a service to continue....</Text>

            {!isAuthenticated && (
              <TouchableOpacity
                style={styles.guestLoginRow}
                onPress={() => navigation.navigate('Login')}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Log in"
              >
                <Text style={styles.guestLoginText}>
                  Have an account? <Text style={styles.guestLoginLink}>Log in</Text>
                </Text>
                <Ionicons name="chevron-forward" size={14} color={COLORS.primary} />
              </TouchableOpacity>
            )}
          </CascadeIn>

          <View style={styles.servicesGrid}>
            {services.map((service, i) => (
              <CascadeIn key={service.id} index={3 + i} style={styles.serviceSlot}>
                {renderService(service)}
              </CascadeIn>
            ))}
          </View>

          {!hasBikes && (
            <CascadeIn index={3 + services.length} style={styles.quickActionsCard}>
              <Text style={styles.quickActionsTitle}>Before you book</Text>
              <Text style={styles.quickActionsText}>
                Add your bike first so bookings are linked to the correct vehicle.
              </Text>

              <TouchableOpacity
                activeOpacity={0.88}
                style={styles.secondaryButton}
                onPress={() =>
                  requireLogin(
                    () => navigation.navigate('BikeForm'),
                    'Log in to add your bike to your garage.'
                  )
                }
              >
                <Text style={styles.secondaryButtonText}>Add Bike</Text>
              </TouchableOpacity>
            </CascadeIn>
          )}

          {__DEV__ && (
            <View style={styles.devSection}>
              <Text style={styles.devTitle}>Developer Tools</Text>

              <TouchableOpacity style={styles.devButton} onPress={devSignIn} activeOpacity={0.85}>
                <Text style={styles.devButtonText}>🔧 Dev Login</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.devButton, styles.devDangerButton]}
                onPress={signOut}
                activeOpacity={0.85}
              >
                <Text style={styles.devDangerButtonText}>🚪 Logout</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.devButton}
                onPress={loadUserAndBikes}
                activeOpacity={0.85}
              >
                <Text style={styles.devButtonText}>🔄 Reload</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>

        <TouchableOpacity
          style={styles.supportFab}
          activeOpacity={0.88}
          onPress={() => setSupportVisible(true)}
        >
          <Ionicons name="help-circle-outline" size={22} color="#0D0F10" />
        </TouchableOpacity>

        <SupportRequestModal
          visible={supportVisible}
          onClose={() => setSupportVisible(false)}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  wrapper: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  headerShell: {
    backgroundColor: COLORS.bg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSoft,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  addressContainer: {
    flex: 1,
    marginRight: 12,
  },
  profileButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.surfaceElevated,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.primarySoft,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 4,
  },
  profileIcon: {
    fontSize: 22,
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 36,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: COLORS.bg,
  },
  loaderCard: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    paddingVertical: 28,
    paddingHorizontal: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 6,
  },
  loadingTitle: {
    marginTop: 14,
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  loadingText: {
    marginTop: 8,
    fontSize: 15,
    color: COLORS.textMuted,
    textAlign: 'center',
  },

  // Carousel
  carouselWrap: {
    marginBottom: 16,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.border,
  },
  dotActive: {
    width: 18,
    backgroundColor: COLORS.primary,
  },

  bannerCard: {
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.34,
    shadowRadius: 18,
    elevation: 8,
  },
  bannerImage: {
  width: '100%',
  aspectRatio: 7 / 5,      // was: height: 255
  justifyContent: 'flex-end',
  },
  bannerImageStyle: {
    borderRadius: 26,
  },
  bannerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.10)',
  },

  welcomeBlock: {
    marginBottom: 16,
    paddingHorizontal: 2,
  },
  welcomeTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 4,
  },
  welcomeSubtitle: {
    fontSize: 15,
    color: COLORS.textSecondary,
  },
  guestLoginRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 10,
    paddingVertical: 4,
  },
  guestLoginText: {
    fontSize: 14,
    color: COLORS.textMuted,
  },
  guestLoginLink: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  servicesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  // Each card sits in a CascadeIn slot that takes the 48% column width
  serviceSlot: {
    width: '48%',
  },
  serviceCard: {
    width: '100%',
    height: 158, // fits a 2-line title + 2-line description on small phones
    backgroundColor: COLORS.surface, // fallback under the gradient
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    justifyContent: 'space-between',
    overflow: 'hidden',
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.24,
    shadowRadius: 14,
    elevation: 6,
  },
  serviceGlow: {
    position: 'absolute',
    top: -45,
    right: -45,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(166, 244, 0, 0.07)',
  },
  serviceTextBlock: {
    marginTop: 10,
  },
  serviceTitle: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3,
    color: COLORS.text,
    lineHeight: 18,
    marginBottom: 3,
  },
  serviceSubtitle: {
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.textMuted,
  },
  serviceIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.primarySoft,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(166, 244, 0, 0.22)',
  },
  serviceTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  serviceArrow: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickActionsCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    padding: 20,
    marginTop: 18,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 6,
  },
  quickActionsTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 8,
  },
  quickActionsText: {
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.textSecondary,
    marginBottom: 16,
  },
  secondaryButton: {
    backgroundColor: COLORS.surfaceElevated,
    minHeight: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: 'rgba(166, 244, 0, 0.28)',
  },
  secondaryButtonText: {
    color: COLORS.primary,
    fontSize: 16,
    fontWeight: '700',
  },
  devSection: {
    marginTop: 8,
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  devTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 14,
  },
  devButton: {
    backgroundColor: COLORS.surfaceSoft,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 15,
    paddingHorizontal: 16,
    borderRadius: 16,
    alignItems: 'center',
    marginBottom: 12,
  },
  devButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
  devDangerButton: {
    backgroundColor: COLORS.dangerSoft,
    borderColor: COLORS.dangerBorder,
  },
  devDangerButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.dangerText,
  },
  supportFab: {
    position: 'absolute',
    right: 18,
    bottom: 88,
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  emergencyCard: {
    marginBottom: 16,
    borderRadius: 22,
    backgroundColor: '#FF3B30',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
    shadowColor: '#FF3B30',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 12,
  },
  emergencyGlow: {
    position: 'absolute',
    top: -24,
    left: -10,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  emergencyContent: {
    minHeight: 82,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  emergencyLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 12,
  },
  emergencyIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  emergencyTextBlock: {
    flex: 1,
  },
  emergencyTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  emergencySubtitle: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 13,
    lineHeight: 18,
  },
  emergencyArrow: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});