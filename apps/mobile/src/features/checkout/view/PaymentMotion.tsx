/**
 * The motion graphic shown while the payment page is prepared, loads, or the
 * payment is verified: the mascot taps a bank card, and a padlock on the card
 * snaps shut.
 *
 * It says "secure card payment" and nothing about the outcome: no tick and no
 * success colour on the card, since nothing is paid yet, or known to be.
 *
 * Decorative: the sentence under it carries the meaning. With Reduce Motion on
 * it is the same picture, still, with the padlock shut.
 */
import { Image } from 'expo-image';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { color as lightColor, space } from '../../../design-system/generated/tokens';
import { useReduceMotion } from '../../../lib/useReduceMotion';
import { makeStyles } from '../../../theme/makeStyles';
import { useTheme } from '../../../theme/ThemeProvider';
import { TAP_INPUT, TAP_MS, TAP_POSES, tapPose, waveAt } from '../paymentMotion';

const WIDTH = 248;
const HEIGHT = 164;
const DISC = 156;
const MARK = 140;
const MARK_X = -44;
/** The mark's fingertip, from the centre of the graphic. */
const TIP_X = MARK_X + MARK * 0.387;
const TIP_Y = -MARK * 0.092;
const CARD_W = 108;
const CARD_H = 70;
const CARD_X = TIP_X + 7 + CARD_W / 2;
const CARD_Y = TIP_Y + 8;
const WAVE = 64;
const BADGE = 34;
const REST = tapPose(0.7);

function CardFace() {
  return (
    <Svg width={CARD_W} height={CARD_H} viewBox="0 0 108 70">
      <Rect width={108} height={70} fill={lightColor.ember} />
      <Circle cx={96} cy={4} r={44} fill="#ffffff" opacity={0.1} />
      <Circle cx={108} cy={30} r={44} fill="#ffffff" opacity={0.08} />
      <Rect x={12} y={18} width={19} height={14} rx={3} fill="#FFC93C" />
      <Path d="M12 25h6M25 25h6M18 18v14M25 18v14" stroke="#B97F12" strokeWidth={1.2} />
      <Path
        d="M39 20q4 5 0 10M44 17.500q6 7.500 0 15M49 15q8 10 0 20"
        stroke="#ffffff"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
        opacity={0.9}
      />
      <Path
        d="M13 46h.01M18 46h.01M23 46h.01M28 46h.01M37 46h.01M42 46h.01M47 46h.01M52 46h.01"
        stroke="#ffffff"
        strokeWidth={3}
        strokeLinecap="round"
      />
      <Path d="M13 58h28" stroke="#ffffff" strokeWidth={3} strokeLinecap="round" opacity={0.55} />
    </Svg>
  );
}

export function PaymentMotion({ size = 1 }: { size?: number }) {
  // Never wider than the payment dialog's inside, down to a 320-point phone.
  const { width } = useWindowDimensions();
  const scale = Math.min(size, (width - space.s5 * 4) / WIDTH);
  const styles = useStyles();
  const { resolved, colors } = useTheme();
  const moving = !useReduceMotion();
  const tap = useRef(new Animated.Value(0)).current;
  const enter = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!moving) {
      enter.setValue(1);
      return undefined;
    }
    const motion = Animated.parallel([
      Animated.spring(enter, { toValue: 1, friction: 6, tension: 80, useNativeDriver: true }),
      Animated.loop(
        Animated.timing(tap, {
          toValue: 1,
          duration: TAP_MS,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ),
    ]);
    motion.start();
    return () => motion.stop();
  }, [enter, moving, tap]);

  const poses = moving ? TAP_POSES : TAP_POSES.map(() => REST);
  const along = (value: (i: number) => number) =>
    tap.interpolate({ inputRange: TAP_INPUT, outputRange: TAP_INPUT.map((_, i) => value(i)) });
  const turn = (deg: (i: number) => number) =>
    tap.interpolate({
      inputRange: TAP_INPUT,
      outputRange: TAP_INPUT.map((_, i) => `${deg(i)}deg`),
    });

  return (
    <View
      style={{
        width: WIDTH * scale,
        height: HEIGHT * scale,
        alignItems: 'center',
        justifyContent: 'center',
      }}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View
        style={[
          styles.stage,
          {
            opacity: enter.interpolate({
              inputRange: [0, 0.4],
              outputRange: [0, 1],
              extrapolate: 'clamp',
            }),
            transform: [
              { scale },
              { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) },
            ],
          },
        ]}
      >
        {/* The mark's outline is dark, so its ground is light in both themes. */}
        <View
          style={[
            styles.disc,
            { backgroundColor: resolved === 'dark' ? colors.onEmber : colors.appSurface2 },
          ]}
        />

        {moving
          ? [0, 0.1].map((delay) => (
              <Animated.View
                key={delay}
                style={[
                  styles.wave,
                  {
                    opacity: along((i) => {
                      const w = waveAt(TAP_INPUT[i], delay);
                      return w === 0 ? 0 : 0.7 * (1 - w);
                    }),
                    transform: [
                      { translateX: TIP_X + 6 },
                      { translateY: TIP_Y },
                      { scale: along((i) => 0.25 + 1.9 * waveAt(TAP_INPUT[i], delay)) },
                    ],
                  },
                ]}
              />
            ))
          : null}

        <Animated.View
          style={[
            styles.card,
            {
              transform: [
                { translateX: along((i) => CARD_X + 9 * poses[i].recoil) },
                { translateY: along((i) => CARD_Y - 3 * poses[i].recoil) },
                { rotate: turn((i) => -6 + 11 * poses[i].recoil) },
              ],
            },
          ]}
        >
          <View style={styles.cardFace}>
            <CardFace />
            {moving ? (
              <Animated.View
                style={[
                  styles.shine,
                  {
                    transform: [
                      { translateX: along((i) => -CARD_W + CARD_W * 2 * poses[i].shine) },
                      { rotate: '18deg' },
                    ],
                  },
                ]}
              />
            ) : null}
          </View>
          <Animated.View style={[styles.badge, { transform: [{ scale: along((i) => poses[i].badge) }] }]}>
            {/* The shackle is a layer of its own, so that it can drop into the body. */}
            <Animated.View
              style={[
                styles.lockPart,
                { transform: [{ translateY: along((i) => -4 * (1 - poses[i].lock)) }] },
              ]}
            >
              <Svg width={18} height={18} viewBox="0 0 18 18">
                <Path
                  d="M5.500 9V6a3.500 3.500 0 0 1 7 0v3"
                  stroke={lightColor.brandInk}
                  strokeWidth={2.2}
                  fill="none"
                />
              </Svg>
            </Animated.View>
            <View style={styles.lockPart}>
              <Svg width={18} height={18} viewBox="0 0 18 18">
                <Rect x={2.5} y={8} width={13} height={9} rx={2.2} fill={lightColor.brandInk} />
                <Circle cx={9} cy={12.4} r={1.5} fill="#ffffff" />
              </Svg>
            </View>
          </Animated.View>
        </Animated.View>

        <Animated.View
          style={[
            styles.mark,
            {
              transform: [
                { translateX: along((i) => MARK_X - 5 + 9 * poses[i].reach) },
                { rotate: turn((i) => 3.5 * poses[i].reach) },
              ],
            },
          ]}
        >
          <Image
            source={require('../../../../assets/logo-mark.png')}
            style={styles.markImage}
            contentFit="contain"
          />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

// Every layer is centred in the stage and moved by a transform, so the picture
// is the same in Arabic and English.
const centred = (width: number, height: number) => ({
  position: 'absolute' as const,
  width,
  height,
  left: (WIDTH - width) / 2,
  top: (HEIGHT - height) / 2,
});

const useStyles = makeStyles((colors) => ({
  stage: { width: WIDTH, height: HEIGHT },
  disc: {
    ...centred(DISC, DISC),
    borderRadius: DISC / 2,
    transform: [{ translateX: MARK_X }],
  },
  wave: {
    ...centred(WAVE, WAVE),
    borderRadius: WAVE / 2,
    borderWidth: 3,
    borderColor: colors.ember,
  },
  card: centred(CARD_W, CARD_H),
  cardFace: { width: CARD_W, height: CARD_H, borderRadius: 11, overflow: 'hidden' as const },
  shine: {
    position: 'absolute' as const,
    top: -30,
    left: CARD_W / 2 - 11,
    width: 22,
    height: CARD_H + 60,
    backgroundColor: lightColor.onEmber,
    opacity: 0.35,
  },
  badge: {
    position: 'absolute' as const,
    left: CARD_W - BADGE + 8,
    top: CARD_H - BADGE + 10,
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    borderWidth: 2,
    borderColor: lightColor.brandInk,
    backgroundColor: lightColor.onEmber,
  },
  lockPart: { position: 'absolute' as const, left: 6, top: 5 },
  mark: centred(MARK, MARK),
  markImage: { width: MARK, height: MARK },
}));
