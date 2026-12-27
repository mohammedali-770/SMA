/**
 * Entry route: the launch intro, then the tabs — signed in or as a guest.
 *
 * A signed-out customer is NOT sent to login. The menu is browsable without an
 * account (App Store 5.1.1(v)); sign-in is asked for where an account is needed
 * — checkout, delivery, orders, profile — and returns there afterwards.
 *
 * The intro continues the native splash rather than replacing it: same dark
 * ground, same white disc, same mark, same place (app.json, expo-splash-screen).
 * The logo then settles and lifts, the name rises under it, and the disc grows
 * into the app's own background, so the first screen appears out of the logo.
 */
import { Image } from 'expo-image';
import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View, useWindowDimensions } from 'react-native';

import { useDesignSystemFonts } from '../design-system/fonts';
import { space } from '../design-system/generated/tokens';
import { Text } from '../design-system/ui/Text';
import { useI18n } from '../i18n/I18nProvider';
import { useAuth } from '../store';
import { makeStyles } from '../theme/makeStyles';
import { darkPalette } from '../theme/palette';

/**
 * Point sizes shared with the native splash image (scripts/build-logo-mark.mjs
 * and `imageWidth` in app.json). Change all three together, or the logo jumps
 * at the hand-over.
 */
const LAUNCH_DISC = 188;
const LAUNCH_MARK = 144;
/** How far the logo rises to make room for the name. */
const LIFT = 44;
/** The least time the finished lockup is on screen, so the name can be read. */
const HOLD_MS = 450;

const run = (value: Animated.Value, toValue: number, duration: number, easing = Easing.out(Easing.cubic)) =>
  Animated.timing(value, { toValue, duration, easing, useNativeDriver: true });

function BrandIntro({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const styles = useStyles();
  const { pick } = useI18n();
  const { width, height } = useWindowDimensions();
  // The native splash covers this screen until the fonts are ready. Starting
  // before that would play the animation behind it.
  const { ready: fontsReady } = useDesignSystemFonts();
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const [entered, setEntered] = useState(false);
  const [pop] = useState(() => new Animated.Value(1));
  const [lift] = useState(() => new Animated.Value(0));
  const [ring] = useState(() => new Animated.Value(0));
  const [name] = useState(() => new Animated.Value(0));
  const [since] = useState(() => new Animated.Value(0));
  const [grow] = useState(() => new Animated.Value(0));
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
      ? Animated.parallel([run(name, 1, 200), run(since, 1, 200)])
      : Animated.parallel([
          Animated.sequence([
            run(pop, 0.92, 140, Easing.inOut(Easing.quad)),
            Animated.spring(pop, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
          ]),
          Animated.sequence([Animated.delay(140), run(ring, 1, 700)]),
          Animated.sequence([Animated.delay(200), run(lift, 1, 460)]),
          Animated.sequence([Animated.delay(320), run(name, 1, 380)]),
          Animated.sequence([Animated.delay(430), run(since, 1, 380)]),
        ]);
    if (reduceMotion) lift.setValue(1);
    enter.start();
    const timer = setTimeout(() => setEntered(true), (reduceMotion ? 200 : 810) + HOLD_MS);
    return () => {
      clearTimeout(timer);
      enter.stop();
    };
  }, [fontsReady, reduceMotion, lift, name, pop, ring, since]);

  const leaving = entered && ready;
  useEffect(() => {
    if (!leaving) return undefined;
    const exit = reduceMotion
      ? run(leave, 1, 200)
      : Animated.parallel([
          run(grow, 1, 480, Easing.inOut(Easing.cubic)),
          Animated.sequence([Animated.delay(200), run(leave, 1, 240)]),
        ]);
    exit.start(({ finished }) => {
      if (finished) onDone();
    });
    return () => exit.stop();
  }, [leaving, reduceMotion, grow, leave, onDone]);

  const translateY = lift.interpolate({ inputRange: [0, 1], outputRange: [0, -LIFT] });
  // Far enough to pass the furthest corner from the lifted centre.
  const cover = (2 * Math.hypot(width / 2, height / 2 + LIFT)) / LAUNCH_DISC + 0.2;
  const rise = (value: Animated.Value) => ({
    opacity: value,
    transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
  });

  return (
    <View
      style={styles.root}
      accessible
      accessibilityLabel={pick('Spicy Meal. Since 1997.', 'سبايسي ميل. منذ 1997.')}
    >
      <StatusBar style="light" />
      <View style={styles.copy}>
        <Animated.View style={rise(name)}>
          <Text variant="display" align="center" style={styles.name}>
            {pick('Spicy Meal', 'سبايسي ميل')}
          </Text>
        </Animated.View>
        <Animated.View style={rise(since)}>
          <Text variant="heading" align="center" style={styles.since}>
            {pick('Since 1997', 'منذ 1997')}
          </Text>
        </Animated.View>
      </View>
      <Animated.View style={[styles.stage, { transform: [{ translateY }] }]}>
        <Animated.View
          style={[
            styles.ring,
            {
              opacity: ring.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.9, 0] }),
              transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }],
            },
          ]}
        />
        <Animated.View style={[styles.disc, { transform: [{ scale: pop }] }]} />
        <Animated.View
          style={[
            styles.disc,
            styles.appGround,
            {
              transform: [{ scale: grow.interpolate({ inputRange: [0, 1], outputRange: [0, cover] }) }],
            },
          ]}
        />
        <Animated.View
          style={{
            opacity: leave.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
            transform: [{ scale: pop }],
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
      {reduceMotion ? (
        <Animated.View pointerEvents="none" style={[styles.fade, styles.appGround, { opacity: leave }]} />
      ) : null}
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
  // The dark theme's ground in both themes, because the native splash has one
  // colour (`backgroundColor` in app.json). The texts take that theme's inks.
  root: {
    flex: 1,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    overflow: 'hidden' as const,
    backgroundColor: darkPalette.appBg,
  },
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
    backgroundColor: darkPalette.onEmber,
  },
  appGround: { backgroundColor: colors.appBg },
  ring: {
    position: 'absolute' as const,
    width: LAUNCH_DISC,
    height: LAUNCH_DISC,
    borderRadius: LAUNCH_DISC / 2,
    borderWidth: 2,
    borderColor: darkPalette.ember,
  },
  mark: { width: LAUNCH_MARK, height: LAUNCH_MARK },
  copy: {
    position: 'absolute' as const,
    top: '50%' as const,
    left: space.s5,
    right: space.s5,
    marginTop: LAUNCH_DISC / 2 - LIFT + space.s5,
    alignItems: 'center' as const,
    gap: space.s1,
  },
  name: { fontSize: 34, lineHeight: 44, color: darkPalette.appText },
  since: { color: darkPalette.emberText },
  fade: { position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0 },
}));
