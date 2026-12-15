// src/screens/BookingListScreen.tsx

import { API_URL } from '../config/api';
import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Alert,
  ActivityIndicator,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Keyboard,
} from 'react-native';

import * as SecureStore from 'expo-secure-store';
import axios from 'axios';
import { api } from '../api/client';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';


interface Booking {
  id: string;
  bike_id: string;
  company_name: string;
  model_name: string;
  registration_number: string;
  preferred_date: string;
  preferred_time: string;
  pickup_address: string | null;
  manual_address: string | null;
  current_condition: string;
  status:
    | 'confirmed'
    | 'bike_picked_up'
    | 'reached_service_centre'
    | 'under_process'
    | 'bike_left_service_centre'
    | 'cancelled'
    | 'rejected'
    | 'delivered'
    | 'completed';
  notes: string;
}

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
  textDark: '#050505',

  primary: '#A6F400',
  primaryDark: '#7ECC00',
  primarySoft: 'rgba(166, 244, 0, 0.12)',

  greenBg: 'rgba(166, 244, 0, 0.12)',
  greenText: '#A6F400',

  amberBg: 'rgba(245, 158, 11, 0.12)',
  amberText: '#FBBF24',

  blueBg: 'rgba(59, 130, 246, 0.12)',
  blueText: '#60A5FA',

  purpleBg: 'rgba(139, 92, 246, 0.12)',
  purpleText: '#A78BFA',

  redBg: 'rgba(255, 90, 95, 0.12)',
  redText: '#FF8A8F',

  shadow: '#000000',
};

// ✅ manual date parsing avoids UTC midnight → IST day-shift bug
const formatDateTime = (dateStr: string, timeStr: string): string => {
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  const formattedDate = date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const [hours, minutes] = timeStr.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHour = hours % 12 === 0 ? 12 : hours % 12;
  const displayMinute = String(minutes).padStart(2, '0');

  return `${formattedDate} • ${displayHour}:${displayMinute} ${period}`;
};

const BookingsListScreen = () => {
  const { isAuthenticated } = useAuth();
  const navigation = useNavigation<any>();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [feedbackVisible, setFeedbackVisible] = useState(false);
  const [feedbackBookingId, setFeedbackBookingId] = useState<string | null>(null);
  const [rating, setRating] = useState<number>(0);
  const [comment, setComment] = useState<string>('');
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [submittedFeedback, setSubmittedFeedback] = useState<Set<string>>(new Set());

  const loadBookings = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const token = await SecureStore.getItemAsync('accessToken');
      // Guests have no bookings — don't call the API (a 401 would look like an expired session)
      if (!token) {
        setBookings([]);
        return;
      }

      const response = await api.get('/bookings/me?status=active', {
        headers: { Authorization: `Bearer ${token}` },
      });

      setBookings(response.data);
    } catch (error: unknown) {
      if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        const detail = error.response?.data?.detail;

        const isAuthError =
          status === 401 ||
          detail === 'Token expired' ||
          detail === 'Could not validate credentials';

        if (isAuthError) {
          return;
        }
      }

      if (__DEV__) console.warn('Bookings load error:', error);
      Alert.alert('Error', 'Failed to load bookings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Refetch every time the screen comes into focus (after booking, cancelling, etc.)
  useFocusEffect(
    useCallback(() => {
      loadBookings();
    }, [isAuthenticated])
  );

  const handleCancel = async (bookingId: string) => {
    Alert.alert(
      'Cancel Booking',
      'Are you sure you want to cancel this booking?',
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await SecureStore.getItemAsync('accessToken');
              await api.post(
                `${API_URL}/bookings/${bookingId}/cancel`,
                {},
                { headers: { Authorization: `Bearer ${token}` } }
              );
              Alert.alert('Done', 'Booking cancelled successfully');
              loadBookings();
            } catch (error: any) {
              // The request threw — but the cancel may have succeeded server-side.
              // Re-fetch and check the actual state before deciding what to show.
              try {
                const token = await SecureStore.getItemAsync('accessToken');
                const res = await api.get('/bookings/me?status=active', {
                  headers: { Authorization: `Bearer ${token}` },
                });
                const stillActive = res.data.some((b: Booking) => b.id === bookingId);
                setBookings(res.data);

                if (!stillActive) {
                  // It's gone from the active list → cancel actually worked
                  Alert.alert('Done', 'Booking cancelled successfully');
                } else {
                  // Genuinely still active → real failure
                  const detail = error?.response?.data?.detail;
                  Alert.alert('Error', detail || 'Could not cancel booking. Please try again.');
                }
              } catch {
                // Couldn't even re-check (network still down)
                loadBookings();
                Alert.alert(
                  'Check your connection',
                  'We could not confirm the cancellation. Please refresh in a moment.'
                );
              }
            }
          },
        },
      ]
    );
  };

  // ---------- Feedback ----------

  const openFeedback = (bookingId: string) => {
    setFeedbackBookingId(bookingId);
    setRating(0);
    setComment('');
    setFeedbackVisible(true);
  };

  const closeFeedback = () => {
    if (feedbackSubmitting) return;
    Keyboard.dismiss();
    setFeedbackVisible(false);
    setFeedbackBookingId(null);
    setRating(0);
    setComment('');
  };

  const submitFeedback = async () => {
    if (!feedbackBookingId || feedbackSubmitting) return;
    Keyboard.dismiss();

    if (rating === 0) {
      Alert.alert('Rating required', 'Please select at least 1 star');
      return;
    }

    try {
      setFeedbackSubmitting(true);
      const token = await SecureStore.getItemAsync('accessToken');

      await api.post(
        `${API_URL}/bookings/${feedbackBookingId}/feedback`,
        {
          booking_id: feedbackBookingId,
          rating,
          comment: comment.trim() || null,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const submittedId = feedbackBookingId;
      setSubmittedFeedback((prev) => {
        const next = new Set(prev);
        next.add(submittedId);
        return next;
      });

      setFeedbackVisible(false);
      setFeedbackBookingId(null);
      setRating(0);
      setComment('');

      Alert.alert('Thank you!', 'Your feedback has been submitted');
    } catch (error: unknown) {
      if (__DEV__) console.warn('Feedback error:', error);
      let message = 'Could not submit feedback. Try again.';
      if (axios.isAxiosError(error)) {
        const detail = error.response?.data?.detail;
        if (typeof detail === 'string') message = detail;
      }
      Alert.alert('Error', message);
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  // ---------- Rendering helpers ----------

  const getStatusConfig = (status: string) => {
    const config: Record<string, { color: string; bgColor: string }> = {
      confirmed: { color: COLORS.greenText, bgColor: COLORS.greenBg },
      bike_picked_up: { color: COLORS.amberText, bgColor: COLORS.amberBg },
      reached_service_centre: { color: COLORS.amberText, bgColor: COLORS.amberBg },
      under_process: { color: COLORS.purpleText, bgColor: COLORS.purpleBg },
      bike_left_service_centre: { color: COLORS.blueText, bgColor: COLORS.blueBg },
      delivered: { color: COLORS.greenText, bgColor: COLORS.greenBg },
      completed: { color: COLORS.greenText, bgColor: COLORS.greenBg },
      cancelled: { color: COLORS.redText, bgColor: COLORS.redBg },
      rejected: { color: COLORS.redText, bgColor: COLORS.redBg },
    };
    return config[status] || { color: COLORS.textMuted, bgColor: COLORS.surfaceElevated };
  };

  const renderStatusBadge = (status: string) => {
    const statusText = status
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
    const { color, bgColor } = getStatusConfig(status);

    return (
      <View style={[styles.statusBadge, { backgroundColor: bgColor }]}>
        <Text style={[styles.statusText, { color }]} numberOfLines={1} ellipsizeMode="tail">
          {statusText}
        </Text>
      </View>
    );
  };

  const renderEmptyState = () =>
    !isAuthenticated ? (
      <View style={styles.emptyState}>
        <View style={styles.emptyIconWrap}>
          <Text style={styles.emptyIcon}>🏍️</Text>
        </View>
        <Text style={styles.emptyTitle}>Track your bookings</Text>
        <Text style={styles.emptySubtitle}>
          Log in to see the live status of your service bookings
        </Text>
        <TouchableOpacity
          style={styles.guestLoginButton}
          onPress={() => navigation.navigate('Login')}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Log in to see your bookings"
        >
          <Text style={styles.guestLoginText}>Log in</Text>
        </TouchableOpacity>
      </View>
    ) : (
    <View style={styles.emptyState}>
      <View style={styles.emptyIconWrap}>
        <Text style={styles.emptyIcon}>🏍️</Text>
      </View>
      <Text style={styles.emptyTitle}>No Active Bookings</Text>
      <Text style={styles.emptySubtitle}>
        Your active service bookings will appear here
      </Text>
    </View>
    );

  const renderStars = () => {
    const stars = [1, 2, 3, 4, 5];
    return (
      <View style={styles.starsRow}>
        {stars.map((s) => (
          <TouchableOpacity
            key={s}
            onPress={() => setRating(s)}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            accessibilityRole="button"
            accessibilityLabel={`Rate ${s} star${s > 1 ? 's' : ''}`}
          >
            <Text style={[styles.star, rating >= s && styles.starActive]}>★</Text>
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  const renderBooking = ({ item }: { item: Booking }) => {
    const feedbackDone = submittedFeedback.has(item.id);

    return (
      <View style={styles.bookingCard}>
        <View style={styles.headerRow}>
          <View style={styles.bikeSection}>
            <Text style={styles.companyName} numberOfLines={1}>
              {item.company_name}
            </Text>
            <Text style={styles.modelName} numberOfLines={1}>
              {item.model_name}
            </Text>
            <Text style={styles.regNumber} numberOfLines={1}>
              {item.registration_number}
            </Text>
          </View>
          {renderStatusBadge(item.status)}
        </View>

        <Text style={styles.dateTime}>
          🗓 {formatDateTime(item.preferred_date, item.preferred_time)}
        </Text>

        <Text style={styles.conditionText}>Condition: {item.current_condition}</Text>

        <Text style={styles.addressText}>
          {item.manual_address || item.pickup_address || 'No address provided'}
        </Text>

        {item.notes ? <Text style={styles.notesText}>📝 {item.notes}</Text> : null}

        {item.status === 'confirmed' && (
          <TouchableOpacity
            style={styles.cancelButton}
            onPress={() => handleCancel(item.id)}
            activeOpacity={0.9}
          >
            <Text style={styles.cancelButtonText}>Cancel Booking</Text>
          </TouchableOpacity>
        )}

        {item.status === 'completed' && (
          <TouchableOpacity
            onPress={() => openFeedback(item.id)}
            disabled={feedbackDone}
            style={[styles.feedbackButton, feedbackDone && styles.feedbackButtonDone]}
            activeOpacity={0.9}
          >
            <Text style={styles.feedbackButtonText}>
              {feedbackDone ? 'Feedback Submitted' : 'Rate Service'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={bookings}
        keyExtractor={(item) => item.id}
        refreshing={refreshing}
        onRefresh={() => loadBookings(true)}
        ListEmptyComponent={renderEmptyState}
        renderItem={renderBooking}
        style={styles.list}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      />

      {/* Feedback modal — keyboard handling must live INSIDE the Modal,
          because a Modal renders above the screen, outside its parent views */}
      <Modal
        visible={feedbackVisible}
        transparent
        animationType="fade"
        onRequestClose={closeFeedback}
      >
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable style={styles.modalOverlay} onPress={Keyboard.dismiss}>
            {/* Inner Pressable swallows taps so tapping the card doesn't bubble to the overlay */}
            <Pressable style={styles.modalContent} onPress={Keyboard.dismiss}>
              <Text style={styles.modalTitle}>Rate your service</Text>

              {renderStars()}

              <TextInput
                style={styles.commentInput}
                placeholder="Add a note (optional)"
                placeholderTextColor={COLORS.textMuted}
                multiline
                maxLength={500}
                value={comment}
                onChangeText={setComment}
              />

              <View style={styles.modalButtonsRow}>
                <TouchableOpacity
                  style={[styles.modalButton, styles.modalCancel]}
                  onPress={closeFeedback}
                  disabled={feedbackSubmitting}
                  activeOpacity={0.9}
                >
                  <Text style={styles.modalCancelText}>Later</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.modalButton,
                    styles.modalSubmit,
                    feedbackSubmitting && { opacity: 0.7 },
                  ]}
                  onPress={submitFeedback}
                  disabled={feedbackSubmitting}
                  activeOpacity={0.9}
                >
                  {feedbackSubmitting ? (
                    <ActivityIndicator color={COLORS.textDark} />
                  ) : (
                    <Text style={styles.modalSubmitText}>Submit</Text>
                  )}
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  container: {
    padding: 20,
    backgroundColor: COLORS.bg,
    flexGrow: 1,
    paddingBottom: 36,
  },
  list: { flex: 1 },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 80,
  },
  emptyIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: 'rgba(166, 244, 0, 0.18)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  emptyIcon: { fontSize: 30 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  emptySubtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  guestLoginButton: {
    marginTop: 20,
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 12,
  },
  guestLoginText: {
    color: '#050505',
    fontSize: 15,
    fontWeight: '700',
  },
  bookingCard: {
    backgroundColor: COLORS.surface,
    padding: 20,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 6,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  bikeSection: { flex: 1, flexShrink: 1, marginRight: 12 },
  companyName: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 2,
  },
  modelName: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: 2,
  },
  regNumber: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  dateTime: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    minWidth: 70,
    maxWidth: 120,
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  statusText: { fontSize: 12, fontWeight: '700' },
  conditionText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  addressText: {
    fontSize: 14,
    color: COLORS.text,
    marginBottom: 6,
  },
  notesText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    backgroundColor: COLORS.surfaceSoft,
    borderWidth: 1,
    borderColor: COLORS.borderSoft,
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
  },
  cancelButton: {
    backgroundColor: COLORS.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 90, 95, 0.24)',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  cancelButtonText: {
    color: COLORS.redText,
    fontWeight: '700',
    fontSize: 16,
  },
  feedbackButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  feedbackButtonDone: {
    opacity: 0.5,
  },
  feedbackButtonText: {
    color: COLORS.textDark,
    fontWeight: '800',
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  modalContent: {
    width: '100%',
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 16,
    textAlign: 'center',
  },
  starsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 16,
  },
  star: {
    fontSize: 32,
    color: '#3A3F42',
    marginHorizontal: 4,
  },
  starActive: {
    color: COLORS.primary,
  },
  commentInput: {
    minHeight: 90,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceSoft,
    borderRadius: 12,
    padding: 12,
    textAlignVertical: 'top',
    fontSize: 14,
    color: COLORS.text,
    marginBottom: 16,
  },
  modalButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  modalButton: {
    minHeight: 44,
    minWidth: 88,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginLeft: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCancel: {
    backgroundColor: COLORS.surfaceSoft,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalSubmit: {
    backgroundColor: COLORS.primary,
  },
  modalCancelText: {
    color: COLORS.text,
    fontWeight: '700',
  },
  modalSubmitText: {
    color: COLORS.textDark,
    fontWeight: '800',
  },
});

export default BookingsListScreen;