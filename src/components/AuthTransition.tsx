import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useAuth } from '../context/AuthContext';
import { playLoginRatchet } from '../utils/feedback';

const BG = '#050505';
const GREEN = '#A6F400';

// wrench_only.png is 449×146; the jaw (bolt) end — the point it turns around — is at (66, 73)
const WRENCH = {
  src: require('../../assets/launch/wrench_only.png'),
  w: 449,
  h: 146,
  pivotX: 66,
  pivotY: 73,
};
const WRENCH_WIDTH = 200;

// ── Timeline (ms). The ratchet sound file has its clicks at exactly these times. ──
const START_DELAY = 150; // wrench fades in at -90°
const STEP_MS = 110; // each 30° ratchet step
const STEP_GAP = 70; // pause between steps (the "reset" of the ratchet)
const CLICKS = [0, 1, 2].map((i) => START_DELAY + STEP_MS + i * (STEP_MS + STEP_GAP)); // 260, 440, 620
const LOCK_AT = CLICKS[2];
const HOLD_MS = 380; // after the text lands, before sliding away
const SLIDE_MS = 420;
const SAFETY_TIMEOUT_MS = 3500;

function firstNameFrom(user: any): string | null {
  const name = (user?.name ?? '').trim();
  if (!name || name === 'Motospot User' || name === 'User') return null;
  return name.split(/\s+/)[0];
}

/**
 * After a fresh sign-in:
 *   1. wrench appears at -90° and ratchets to 0° in three exact 30° clicks
 *      (sound + light haptic on each; the last click "locks" = signed in)
 *   2. green pulse at the bolt + success haptic
 *   3. "Welcome, <name>" rises in
 *   4. overlay slides up; Home cascades in (CascadeIn)
 * Reduce Motion users get a plain fade instead of the rotation.
 */
export function AuthTransition() {
  const { justSignedIn, clearJustSignedIn } = useAuth();
  const { height: screenH } = useWindowDimensions();

  const [visible, setVisible] = useState(false);
  const [firstName, setFirstName] = useState<string | null>(null);

  const wrenchO = useRef(new Animated.Value(0)).current;
  const angle = useRef(new Animated.Value(-90)).current; // degrees
  const ringScale = useRef(new Animated.Value(0.5)).current;
  const ringO = useRef(new Animated.Value(0)).current;
  const textO = useRef(new Animated.Value(0)).current;
  const textY = useRef(new Animated.Value(12)).current;
  const slideY = useRef(new Animated.Value(0)).current;

  const playing = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const anims = useRef<Animated.CompositeAnimation[]>([]);
  const cancelFeedback = useRef<(() => void) | null>(null);

  // Clean up only on unmount — not when justSignedIn flips to false mid-animation
  useEffect(() => {
    return () => {
      timers.current.forEach(clearTimeout);
      anims.current.forEach((a) => a.stop());
      cancelFeedback.current?.();
    };
  }, []);

  useEffect(() => {
    if (!justSignedIn || playing.current) return;
    playing.current = true;

    SecureStore.getItemAsync('user')
      .then((raw) => setFirstName(firstNameFrom(raw ? JSON.parse(raw) : null)))
      .catch(() => setFirstName(null));

    wrenchO.setValue(0);
    angle.setValue(-90);
    ringScale.setValue(0.5);
    ringO.setValue(0);
    textO.setValue(0);
    textY.setValue(12);
    slideY.setValue(0);
    setVisible(true);

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      timers.current.forEach(clearTimeout);
      timers.current = [];
      clearJustSignedIn();
      setVisible(false);
      playing.current = false;
    };

    const textIn = Animated.parallel([
      Animated.timing(textO, {
        toValue: 1,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(textY, {
        toValue: 0,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    const outro = Animated.timing(slideY, {
      toValue: -screenH,
      duration: SLIDE_MS,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });

    const runOutro = () =>
      timers.current.push(
        setTimeout(() => {
          clearJustSignedIn(); // Home starts its cascade as the overlay leaves
          outro.start(finish);
        }, HOLD_MS)
      );

    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduceMotion) => {
        if (reduceMotion) {
          // No rotation: wrench shown in final pose, text fades in
          angle.setValue(0);
          const simple = Animated.sequence([
            Animated.timing(wrenchO, { toValue: 1, duration: 200, useNativeDriver: true }),
            textIn,
          ]);
          anims.current = [simple, outro];
          simple.start(runOutro);
          return;
        }

        // One 30° ratchet step: quick turn, ease out (like a pawl seating)
        const step = (to: number) =>
          Animated.timing(angle, {
            toValue: to,
            duration: STEP_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          });

        const ratchet = Animated.sequence([
          Animated.timing(wrenchO, {
            toValue: 1,
            duration: 120,
            useNativeDriver: true,
          }),
          Animated.delay(START_DELAY - 120),
          step(-60),
          Animated.delay(STEP_GAP),
          step(-30),
          Animated.delay(STEP_GAP),
          step(0), // ← locked: signed in
        ]);

        const lockPulse = Animated.parallel([
          Animated.timing(ringO, { toValue: 0.7, duration: 1, useNativeDriver: true }),
          Animated.timing(ringScale, {
            toValue: 2.4,
            duration: 480,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(ringO, {
            toValue: 0,
            duration: 480,
            delay: 40,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]);

        anims.current = [ratchet, lockPulse, textIn, outro];

        // Sound + haptics on the same clock as the animation
        cancelFeedback.current = playLoginRatchet(CLICKS);

        ratchet.start(() => {
          lockPulse.start();
          textIn.start(runOutro);
        });
      });

    timers.current.push(setTimeout(finish, SAFETY_TIMEOUT_MS));
  }, [justSignedIn]);

  if (!visible) return null;

  // Rotate around the jaw: shift pivot to centre → rotate → shift back
  const s = WRENCH_WIDTH / WRENCH.w;
  const h = WRENCH.h * s;
  const px = WRENCH.pivotX * s;
  const py = WRENCH.pivotY * s;
  const dx = px - WRENCH_WIDTH / 2;
  const dy = py - h / 2;
  const rotate = angle.interpolate({
    inputRange: [-90, 0],
    outputRange: ['-90deg', '0deg'],
  });
  const RING = 36;

  return (
    <Animated.View
      style={[styles.overlay, { transform: [{ translateY: slideY }] }]}
      pointerEvents="auto"
    >
      <View style={styles.center}>
        <View style={{ width: WRENCH_WIDTH, height: h }}>
          {/* "locked" pulse at the bolt */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.ring,
              {
                width: RING,
                height: RING,
                borderRadius: RING / 2,
                left: px - RING / 2,
                top: py - RING / 2,
                opacity: ringO,
                transform: [{ scale: ringScale }],
              },
            ]}
          />
          <Animated.Image
            source={WRENCH.src}
            style={{
              width: WRENCH_WIDTH,
              height: h,
              opacity: wrenchO,
              transform: [
                { translateX: dx },
                { translateY: dy },
                { rotate },
                { translateX: -dx },
                { translateY: -dy },
              ],
            }}
            resizeMode="contain"
          />
        </View>

        <Animated.View style={{ opacity: textO, transform: [{ translateY: textY }] }}>
          {firstName ? (
            <Text style={styles.welcome}>
              Welcome, <Text style={styles.name}>{firstName}</Text>
            </Text>
          ) : (
            <Text style={styles.welcome}>
              Welcome to <Text style={styles.name}>Motospot</Text>
            </Text>
          )}
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: BG,
    zIndex: 9999,
    elevation: 9999,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 40,
  },
  ring: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: GREEN,
  },
  welcome: {
    marginTop: 36,
    fontSize: 28,
    fontWeight: '800',
    color: '#F5F7F2',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  name: {
    color: GREEN,
    textShadowColor: 'rgba(166, 244, 0, 0.55)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 14,
  },
});