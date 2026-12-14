import { api } from '../api/client';
import { describeApiError } from '../api/errors';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as SecureStore from 'expo-secure-store';


/**
 * Phone number for the logged-in user.
 *
 * Source of truth on the device is the stored `user` object (same one ProfileScreen
 * updates). We re-read it every time the screen gains focus, so a number saved on
 * Profile shows up on Booking too, and we update it immediately after saving here.
 */
export function usePhone() {
  const [userPhone, setUserPhone] = useState<string | null>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneModal, setPhoneModal] = useState(false);
  const [phoneLoading, setPhoneLoading] = useState(false);

  const loadPhone = useCallback(async () => {
    try {
      const raw = await SecureStore.getItemAsync('user');
      const user = raw ? JSON.parse(raw) : null;
      setUserPhone(user?.phone || null);
    } catch {
      setUserPhone(null);
    }
  }, []);

  // Refresh whenever the screen comes into view (e.g. after editing on Profile)
  useFocusEffect(
    useCallback(() => {
      loadPhone();
    }, [loadPhone])
  );

  const openPhoneEdit = () => {
    setPhoneInput((userPhone ?? '').replace(/^\+91/, ''));
    setPhoneModal(true);
  };

  const closePhoneModal = () => {
    if (!phoneLoading) setPhoneModal(false);
  };

  const savePhone = async () => {
    const number = phoneInput.trim();

    if (!/^\d{10}$/.test(number)) {
      Alert.alert('Invalid number', 'Enter a 10-digit phone number.');
      return;
    }

    setPhoneLoading(true);

    try {
      await api.put('/user/phone', { number });
    } catch (error) {
      setPhoneLoading(false);
      const err = describeApiError(error);
      if (err.kind === 'network') Alert.alert('Connection problem', err.message);
      else if (err.kind === 'server') Alert.alert('Could not save phone number', err.message);
      // 'unauthorized' → the session-expired prompt is already showing
      return;
    }

    // Saved on the server → update the card right away, then persist locally
    const saved = `+91${number}`;
    setUserPhone(saved);
    try {
      const raw = await SecureStore.getItemAsync('user');
      const user = raw ? JSON.parse(raw) : {};
      await SecureStore.setItemAsync('user', JSON.stringify({ ...user, phone: saved }));
    } catch {
      // even if caching fails, the phone WAS saved on the server
    }

    setPhoneLoading(false);
    setPhoneModal(false);
  };

  return {
    userPhone,
    phoneInput,
    setPhoneInput,
    phoneModal,
    phoneLoading,
    openPhoneEdit,
    closePhoneModal,
    savePhone,
  };
}