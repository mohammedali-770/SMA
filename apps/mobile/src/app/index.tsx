/**
 * Entry route: the launch intro, then the tabs — signed in or as a guest.
 *
 * A signed-out customer is NOT sent to login. The menu is browsable without an
 * account (App Store 5.1.1(v)); sign-in is asked for where an account is needed
 * — checkout, delivery, orders, profile — and returns there afterwards.
 *
 * The intro continues the native splash rather than replacing it: same ground,
 * same disc, same mark, same place (app.json, expo-splash-screen). Like the
 * splash it has a light and a dark look, chosen by the DEVICE's setting.
 * The mark then hops, a red ring opens around it, the lockup lifts and the name
 * rises under a short red stroke. It leaves by fading into the app's own
 * ground, which differs only when the customer overrode the theme in Profile.
 */
import { Image } from 'expo-image';
import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, useColorScheme, View } from 'react-native';

import { useDesignSystemFonts } from '../design-system/fonts';
import { color, radius, space } from '../design-system/generated/tokens';
import { Text } from '../design-system/ui/Text';
import { useI18n } from '../i18n/I18nProvider';
import { useAuth } from '../store';
import { makeStyles } from '../theme/makeStyles';
import { darkPalette } from '../theme/palette';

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

/**
 * The two looks. Each must match its native splash: `backgroundColor` in
 * app.json, and the disc colour in scripts/build-logo-mark.mjs. On the dark
 * ground the disc is white, because the mark's outline is dark.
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
  // The device's setting, not the app's theme: the native splash follows the
  // device, and this screen has to continue it.
  const look = LOOKS[useColorScheme() === 'dark' ? 'dark' : 'light'];
  // The native splash covers this screen until the fonts are ready. Starting
  // before that would play the animation behind it.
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
    if (!fontsReady || reduceMotion === null) return undefined;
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
    };
  }, [fontsReady, reduceMotion, hop, lift, name, ring, since, stroke]);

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
      <Animated.View pointerEvents="none" style={[styles.appGround, { opacity: leave }]} />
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

const useStyles = makeStyles((colors) => ({
  // Colours come from LOOKS, by the device's setting. `appGround` is the app's.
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
  appGround: {
    position: 'absolute' as const,
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.appBg,
  },
}));
