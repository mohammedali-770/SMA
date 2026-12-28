/**
 * Entry route: the launch intro, then the tabs — signed in or as a guest.
 *
 * A signed-out customer is NOT sent to login. The menu is browsable without an
 * account (App Store 5.1.1(v)); sign-in is asked for where an account is needed
 * — checkout, delivery, orders, profile — and returns there afterwards.
 *
 * The intro continues the native splash rather than replacing it: same ground,
 * same disc, same mark, same place (app.json, expo-splash-screen). It has a
 * light and a dark look, and takes the one of the APP's theme: the phone's
 * setting, unless the customer chose Light or Dark in Profile. The native
 * splash can only follow the phone, so when the two differ the intro first
 * fades from the splash's look into its own (`introLook`).
 * The mark then hops, a red ring opens around it, the lockup lifts and the name
 * rises under a short red stroke. It leaves by fading out over the app's
 * ground, which is the ground it is already on.
 */
import { Image } from 'expo-image';
import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, useColorScheme, View } from 'react-native';

import { useDesignSystemFonts } from '../design-system/fonts';
import { color, radius, space } from '../design-system/generated/tokens';
import { Text } from '../design-system/ui/Text';
import { useI18n } from '../i18n/I18nProvider';
import { useAuth } from '../store';
import { introLook } from '../theme/introLook';
import { makeStyles } from '../theme/makeStyles';
import { darkPalette } from '../theme/palette';
import { useTheme } from '../theme/ThemeProvider';

/**
 * Point sizes shared with the native splash image (scripts/build-logo-mark.mjs;
 * `imageWidth` in app.json is the disc times 1.5). Change them together, or the
 * logo jumps at the hand-over.
 */
const LAUNCH_DISC = 208;
const LAUNCH_MARK = 150;
/** How far the logo rises to make room for the name. */
const LIFT = 56;
/** The least time the finished lockup is on screen, so the name can be read. */
const HOLD_MS = 500;

/** How long the splash's look takes to turn into the intro's, when they differ. */
const HANDOVER_MS = 240;

/**
 * The two looks. Each must match its native splash: `backgroundColor` in
 * app.json, and the disc colour in scripts/build-logo-mark.mjs. On the dark
 * ground the disc is white, because the mark's outline is dark. Each ground is
 * also the app's own ground in that theme, so the intro leaves without a seam.
 */
const LOOKS = {
  light: {
    ground: color.appBg,
    disc: color.appSurface2,
    accent: color.ember,
    name: color.appText,
    since: color.emberText,
    statusBar: 'dark' as const,
  },
  dark: {
    ground: darkPalette.appBg,
    disc: darkPalette.onEmber,
    accent: darkPalette.ember,
    name: darkPalette.appText,
    since: darkPalette.emberText,
    statusBar: 'light' as const,
  },
};

const run = (value: Animated.Value, toValue: number, duration: number, easing = Easing.out(Easing.cubic)) =>
  Animated.timing(value, { toValue, duration, easing, useNativeDriver: true });

function BrandIntro({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const styles = useStyles();
  const { pick } = useI18n();
  // The app's theme, not the phone's setting. The native splash can only
  // follow the phone, so `from` is its look when the customer overrode the
  // theme in Profile, and the intro fades out of it.
  const { resolved, loaded: themeLoaded } = useTheme();
  const { look: lookName, from } = introLook(resolved, useColorScheme());
  const look = LOOKS[lookName];
  const splashLook = from ? LOOKS[from] : null;
  // The native splash covers this screen until the fonts and the saved theme
  // are ready. Starting before that would play the animation behind it.
  const { ready: fontsReady } = useDesignSystemFonts();
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const [entered, setEntered] = useState(false);
  const [hop] = useState(() => new Animated.Value(0));
  const [ring] = useState(() => new Animated.Value(0));
  const [lift] = useState(() => new Animated.Value(0));
  const [stroke] = useState(() => new Animated.Value(0));
  const [name] = useState(() => new Animated.Value(0));
  const [since] = useState(() => new Animated.Value(0));
  const [leave] = useState(() => new Animated.Value(0));
  const [handover] = useState(() => new Animated.Value(1));

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      (on) => alive && setReduceMotion(on),
      () => alive && setReduceMotion(false),
    );
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!fontsReady || !themeLoaded || reduceMotion === null) return undefined;
    const turn = run(handover, 0, HANDOVER_MS);
    turn.start();
    const enter = reduceMotion
      ? Animated.parallel([run(stroke, 1, 200), run(name, 1, 200), run(since, 1, 200)])
      : Animated.parallel([
          Animated.sequence([
            run(hop, 1, 170),
            Animated.spring(hop, { toValue: 0, friction: 4, tension: 150, useNativeDriver: true }),
          ]),
          Animated.sequence([Animated.delay(120), run(ring, 1, 620)]),
          Animated.sequence([Animated.delay(260), run(lift, 1, 480, Easing.inOut(Easing.cubic))]),
          Animated.sequence([Animated.delay(480), run(stroke, 1, 320)]),
          Animated.sequence([Animated.delay(520), run(name, 1, 380)]),
          Animated.sequence([Animated.delay(640), run(since, 1, 380)]),
        ]);
    if (reduceMotion) lift.setValue(1);
    enter.start();
    const timer = setTimeout(() => setEntered(true), (reduceMotion ? 200 : 1020) + HOLD_MS);
    return () => {
      clearTimeout(timer);
      enter.stop();
      turn.stop();
    };
  }, [fontsReady, themeLoaded, reduceMotion, handover, hop, lift, name, ring, since, stroke]);

  const leaving = entered && ready;
  useEffect(() => {
    if (!leaving) return undefined;
    const exit = run(leave, 1, reduceMotion ? 200 : 360, Easing.inOut(Easing.cubic));
    exit.start(({ finished }) => {
      if (finished) onDone();
    });
    return () => exit.stop();
  }, [leaving, reduceMotion, leave, onDone]);

  const rise = (value: Animated.Value) => ({
    opacity: value,
    transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
  });

  return (
    <View
      style={[styles.root, { backgroundColor: look.ground }]}
      accessible
      accessibilityLabel={pick('Spicy Meal. Since 1997.', 'سبايسي ميل. منذ 1997.')}
    >
      <StatusBar style={look.statusBar} />
      {splashLook ? (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: splashLook.ground, opacity: handover }]}
        />
      ) : null}
      <Animated.View
        style={[
          styles.lockup,
          {
            opacity: leave.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: 'clamp' }),
            transform: [{ scale: leave.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }],
          },
        ]}
      >
        <View style={styles.copy}>
          <Animated.View
            style={[
              styles.stroke,
              { backgroundColor: look.accent, opacity: stroke, transform: [{ scaleX: stroke }] },
            ]}
          />
          <Animated.View style={rise(name)}>
            <Text variant="display" align="center" style={[styles.name, { color: look.name }]}>
              {pick('Spicy Meal', 'سبايسي ميل')}
            </Text>
          </Animated.View>
          <Animated.View style={rise(since)}>
            <Text variant="heading" align="center" style={{ color: look.since }}>
              {pick('Since 1997', 'منذ 1997')}
            </Text>
          </Animated.View>
        </View>
        <Animated.View
          style={[
            styles.stage,
            {
              transform: [{ translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -LIFT] }) }],
            },
          ]}
        >
          <Animated.View
            style={[
              styles.ring,
              {
                borderColor: look.accent,
                opacity: ring.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.8, 0] }),
                transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }],
              },
            ]}
          />
          <View style={[styles.disc, { backgroundColor: look.disc }]} />
          {splashLook ? (
            <Animated.View style={[styles.disc, { backgroundColor: splashLook.disc, opacity: handover }]} />
          ) : null}
          <Animated.View
            style={{
              transform: [
                { translateY: hop.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) },
                { scale: hop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) },
              ],
            }}
          >
            {/* The launch screen's LCP image: eager and high priority on web, or it
                queues behind 700 KB of fonts. Only this mark and the chooser's. */}
            <Image
              source={require('../../assets/logo-mark.png')}
              style={styles.mark}
              contentFit="contain"
              priority="high"
              loading="eager"
            />
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

export default function Index() {
  const { status } = useAuth();
  const [introDone, setIntroDone] = useState(false);
  const finishIntro = useCallback(() => setIntroDone(true), []);
  if (!introDone) return <BrandIntro ready={status !== 'loading'} onDone={finishIntro} />;
  return <Redirect href="/(tabs)" />;
}

const useStyles = makeStyles(() => ({
  // Colours come from LOOKS, by the app's theme.
  root: { flex: 1 },
  lockup: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const },
  stage: {
    width: LAUNCH_DISC,
    height: LAUNCH_DISC,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  disc: {
    position: 'absolute' as const,
    width: LAUNCH_DISC,
    height: LAUNCH_DISC,
    borderRadius: LAUNCH_DISC / 2,
  },
  ring: {
    position: 'absolute' as const,
    width: LAUNCH_DISC,
    height: LAUNCH_DISC,
    borderRadius: LAUNCH_DISC / 2,
    borderWidth: 2,
  },
  mark: { width: LAUNCH_MARK, height: LAUNCH_MARK },
  copy: {
    position: 'absolute' as const,
    top: '50%' as const,
    left: space.s5,
    right: space.s5,
    marginTop: LAUNCH_DISC / 2 - LIFT + space.s4,
    alignItems: 'center' as const,
    gap: space.s1,
  },
  stroke: {
    width: 44,
    height: 4,
    borderRadius: radius.pill,
    marginBottom: space.s2,
  },
  name: { fontSize: 34, lineHeight: 46 },
}));
