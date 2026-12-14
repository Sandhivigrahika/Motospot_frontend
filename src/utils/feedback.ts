// src/utils/feedback.ts
// Sounds + haptics for key moments. Every call is fire-and-forget and never throws,
// so a missing/failed sound can't break login or booking.

import { createAudioPlayer, setAudioModeAsync, AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';

let ready = false;
let ratchetPlayer: AudioPlayer | null = null;
let bookingPlayer: AudioPlayer | null = null;
let launchPlayer: AudioPlayer | null = null;

/** Call once at app start (App.tsx). Preloads sounds so they play instantly. */
export async function initFeedback() {
  if (ready) return;
  ready = true;
  try {
    // Created before the (async) audio-mode call so it starts loading straight away:
    // the launch animation asks for it within the first frame or two.
    launchPlayer = createAudioPlayer(require('../../assets/sounds/launch_rev.wav'));
    launchPlayer.volume = 0.7;
  } catch (e) {
    if (__DEV__) console.warn('launch sound init failed:', e);
  }
  try {
    await setAudioModeAsync({
      playsInSilentMode: false, // respect the iPhone silent switch
      interruptionMode: 'mixWithOthers', // don't stop the user's music
    });
    ratchetPlayer = createAudioPlayer(require('../../assets/sounds/ratchet.wav'));
    bookingPlayer = createAudioPlayer(require('../../assets/sounds/booking_success.wav'));
  } catch (e) {
    if (__DEV__) console.warn('feedback init failed (sounds disabled):', e);
  }
}

function play(player: AudioPlayer | null) {
  try {
    if (!player) return;
    player.seekTo(0);
    player.play();
  } catch {
    // ignore — sound is a nice-to-have
  }
}

const safe = (p: Promise<unknown>) => p.catch(() => {});

/**
 * Login ratchet: ONE sound file containing all three clicks, timed to the animation
 * (clicks at 260 / 440 / 620 ms after start). Haptics are scheduled on the same clock.
 * Returns a cancel function.
 */
export function playLoginRatchet(clickTimesMs: number[]): () => void {
  play(ratchetPlayer);
  const timers = clickTimesMs.map((ms, i) =>
    setTimeout(() => {
      const last = i === clickTimesMs.length - 1;
      if (last) {
        safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
        setTimeout(
          () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
          90
        );
      } else {
        safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
      }
    }, ms)
  );
  return () => timers.forEach(clearTimeout);
}

/**
 * App-open engine rev, timed to LaunchAnimation (peak ~1.05 s, when MOTO + SPOT meet).
 * If the file is still loading, waits up to `maxDelayMs` for it; after that it skips,
 * because a late rev would no longer line up with the animation. Returns a cancel function.
 */
export function playLaunchRev(maxDelayMs = 250): () => void {
  const player = launchPlayer;
  if (!player) return () => {};
  if (player.isLoaded) {
    play(player);
    return () => {};
  }
  const startedAt = Date.now();
  let done = false;
  const sub = player.addListener('playbackStatusUpdate', (status) => {
    if (done || !status.isLoaded) return;
    done = true;
    sub.remove();
    if (Date.now() - startedAt <= maxDelayMs) play(player);
  });
  const timeout = setTimeout(() => {
    if (done) return;
    done = true;
    sub.remove();
  }, maxDelayMs);
  return () => {
    done = true;
    clearTimeout(timeout);
    sub.remove();
  };
}

/** Booking confirmed: two-note chime + success haptic. */
export function playBookingSuccess() {
  play(bookingPlayer);
  safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
}