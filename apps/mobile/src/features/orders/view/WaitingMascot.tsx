/**
 * The motion graphic of the waiting window: the brand mark, large, hopping on
 * a disc inside a turning ring, with the food of the menu circling it.
 *
 * Everything moves on the native driver, so it stays smooth while the app is
 * busy re-reading the order. Still (Reduce Motion, or a slow branch) it is the
 * same picture without movement, and a slow branch loses the ring as well: a
 * turning ring says "any second now".
 *
 * Decorative: the window's own label says what is happening.
 */
import { Image } from 'expo-image';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

import { color as lightColor, space } from '../../../design-system/generated/tokens';
import { makeStyles } from '../../../theme/makeStyles';
import { useTheme } from '../../../theme/ThemeProvider';
import { BEAT_INPUT, BEAT_MS, BEAT_POSES, rippleAt } from '../waitingMotion';
import { INGREDIENTS, IngredientIcon } from './IngredientIcons';

const STAGE = 336;
const DISC = 224;
const RING = 244;
const RING_STROKE = 6;
const MARK = 196;
/** Where the feet are, below the centre of the mark: it squashes against them. */
const FEET = MARK * 0.41;
const HOP = 20;
const ORBIT = 148;
const FOOD = 40;
const TURN_MS = 1100;
const ORBIT_MS = 16000;

export function WaitingMascot({ moving, busy }: { moving: boolean; busy: boolean }) {
  const styles = useStyles();
  const { resolved, colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const fit = Math.min(1, (width - space.s5 * 2) / STAGE, (height * 0.44) / STAGE);

  const enter = useRef(new Animated.Value(0)).current;
  const beat = useRef(new Animated.Value(0)).current;
  const turn = useRef(new Animated.Value(0)).current;
  const orbit = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!moving) {
      // Rest in the standing pose, wherever the loops were stopped.
      enter.setValue(1);
      beat.setValue(0);
      return undefined;
    }
    const loop = (value: Animated.Value, duration: number) =>
      Animated.loop(
        Animated.timing(value, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }),
      );
    const motion = Animated.parallel([
      Animated.spring(enter, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
      loop(beat, BEAT_MS),
      loop(turn, TURN_MS),
      loop(orbit, ORBIT_MS),
    ]);
    motion.start();
    return () => motion.stop();
  }, [beat, enter, moving, orbit, turn]);

  const onBeat = (value: (i: number) => number) =>
    beat.interpolate({ inputRange: BEAT_INPUT, outputRange: BEAT_INPUT.map((_, i) => value(i)) });
  const lean = beat.interpolate({
    inputRange: BEAT_INPUT,
    outputRange: BEAT_POSES.map((pose) => `${pose.leanDeg}deg`),
  });

  // Squashing about the centre would lift the feet off the floor; this puts them back.
  const y = onBeat((i) => FEET * (1 - BEAT_POSES[i].scaleY) - HOP * BEAT_POSES[i].lift);
  const ripple = BEAT_INPUT.map(rippleAt);
  const orbitTurn = orbit.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const orbitBack = orbit.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] });
  const pop = enter.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] });
  const appear = enter.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <View
      style={{ width: STAGE * fit, height: STAGE * fit, alignItems: 'center', justifyContent: 'center' }}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[styles.stage, { opacity: appear, transform: [{ scale: fit }, { scale: pop }] }]}>
        {moving ? (
          <Animated.View
            style={[
              styles.circle,
              styles.ripple,
              {
                opacity: onBeat((i) => 0.55 * (1 - ripple[i])),
                transform: [{ scale: onBeat((i) => 1 + 0.32 * ripple[i]) }],
              },
            ]}
          />
        ) : null}

        {/* The mark's outline is dark, so its ground is light in both themes (app/index.tsx). */}
        <Animated.View
          style={[
            styles.circle,
            styles.disc,
            { backgroundColor: resolved === 'dark' ? colors.onEmber : colors.appSurface2 },
          ]}
        />

        {busy ? (
          <>
            <View style={[styles.circle, styles.ring, styles.ringTrack]} />
            <Animated.View
              style={[
                styles.circle,
                styles.ring,
                styles.ringArc,
                {
                  transform: [
                    { rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) },
                  ],
                },
              ]}
            />
            <Animated.View
              style={[styles.stage, StyleSheet.absoluteFill, { transform: [{ rotate: orbitTurn }] }]}
            >
              {Array.from({ length: INGREDIENTS }, (_, i) => {
                const angle = (i / INGREDIENTS) * Math.PI * 2;
                return (
                  <Animated.View
                    key={i}
                    style={[
                      styles.food,
                      {
                        transform: [
                          { translateX: Math.cos(angle) * ORBIT },
                          { translateY: Math.sin(angle) * ORBIT },
                          { rotate: orbitBack },
                          {
                            scale: onBeat((k) => 1 + 0.16 * Math.sin(Math.min(1, ripple[k] * 1.4) * Math.PI)),
                          },
                        ],
                      },
                    ]}
                  >
                    <IngredientIcon index={i} size={FOOD} />
                  </Animated.View>
                );
              })}
            </Animated.View>
          </>
        ) : null}

        <Animated.View
          style={[
            styles.shadow,
            {
              opacity: onBeat((i) => 0.18 - 0.1 * BEAT_POSES[i].lift),
              transform: [
                { translateY: FEET },
                { scaleX: onBeat((i) => 1 - 0.3 * BEAT_POSES[i].lift) },
                { scaleY: 0.12 },
              ],
            },
          ]}
        />
        <Animated.View
          style={{
            transform: [
              { translateY: y },
              { rotate: lean },
              { scaleX: onBeat((i) => BEAT_POSES[i].scaleX) },
              { scaleY: onBeat((i) => BEAT_POSES[i].scaleY) },
            ],
          }}
        >
          <Image
            source={require('../../../../assets/logo-mark.png')}
            style={styles.mark}
            contentFit="contain"
          />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const circle = (size: number) => ({ width: size, height: size, borderRadius: size / 2 });

const useStyles = makeStyles((colors) => ({
  stage: { width: STAGE, height: STAGE, alignItems: 'center' as const, justifyContent: 'center' as const },
  circle: { position: 'absolute' as const },
  disc: circle(DISC),
  ripple: { ...circle(RING), borderWidth: 3, borderColor: colors.ember },
  ring: { ...circle(RING), borderWidth: RING_STROKE },
  ringTrack: { borderColor: colors.appLine },
  // A quarter arc: one coloured edge of a circle whose other edges are clear.
  ringArc: { borderColor: 'transparent', borderTopColor: colors.ember },
  food: { position: 'absolute' as const, width: FOOD, height: FOOD },
  // A circle pressed flat. On the light disc in both themes, so one ink serves both.
  shadow: {
    ...circle(108),
    position: 'absolute' as const,
    backgroundColor: lightColor.brandInk,
  },
  mark: { width: MARK, height: MARK },
}));
