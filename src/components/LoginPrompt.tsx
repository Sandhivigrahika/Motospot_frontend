import React, { createContext, useCallback, useContext, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { navigationRef } from '../navigation/navigationRef';

const COLORS = {
  backdrop: 'rgba(0, 0, 0, 0.6)',
  surface: '#0D0F10',
  border: '#23272A',
  text: '#F5F7F2',
  textSecondary: '#C7CEC7',
  textMuted: '#8B948C',
  primary: '#A6F400',
  primarySoft: 'rgba(166, 244, 0, 0.12)',
};

const DEFAULT_MESSAGE = 'Log in to save your details and book services.';

/**
 * requireLogin(action, message?)
 * - logged in  -> runs action right away
 * - guest      -> shows the login prompt (action does not run)
 */
type RequireLogin = (action: () => void, message?: string) => void;

const LoginPromptContext = createContext<RequireLogin | null>(null);

export function useRequireLogin(): RequireLogin {
  const ctx = useContext(LoginPromptContext);
  if (!ctx) throw new Error('useRequireLogin must be used inside <LoginPromptProvider>');
  return ctx;
}

export function LoginPromptProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState(DEFAULT_MESSAGE);

  const requireLogin = useCallback<RequireLogin>(
    (action, msg) => {
      if (isAuthenticated) {
        action();
        return;
      }
      setMessage(msg ?? DEFAULT_MESSAGE);
      setVisible(true);
    },
    [isAuthenticated]
  );

  const close = () => setVisible(false);

  const goToLogin = () => {
    setVisible(false);
    if (navigationRef.isReady()) navigationRef.navigate('Login');
  };

  return (
    <LoginPromptContext.Provider value={requireLogin}>
      {children}

      <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
        <Pressable style={styles.backdrop} onPress={close}>
          {/* inner Pressable stops taps on the card from closing it */}
          <Pressable style={[styles.sheet, { paddingBottom: 20 + insets.bottom }]} onPress={() => {}}>
            <View style={styles.handle} />

            <View style={styles.iconWrap}>
              <Ionicons name="lock-closed" size={24} color={COLORS.primary} />
            </View>

            <Text style={styles.title}>Log in to continue</Text>
            <Text style={styles.message}>{message}</Text>

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={goToLogin}
              activeOpacity={0.88}
              accessibilityRole="button"
              accessibilityLabel="Log in"
            >
              <Text style={styles.primaryButtonText}>Log in</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={close}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Not now"
            >
              <Text style={styles.secondaryButtonText}>Not now</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </LoginPromptContext.Provider>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.backdrop,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 22,
    paddingTop: 12,
    alignItems: 'center',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    marginBottom: 18,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: 'rgba(166, 244, 0, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 6,
  },
  message: {
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: 20,
  },
  primaryButton: {
    width: '100%',
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#050505',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    marginTop: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  secondaryButtonText: {
    color: COLORS.textMuted,
    fontSize: 15,
    fontWeight: '600',
  },
});