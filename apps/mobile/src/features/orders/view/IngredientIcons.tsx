/** The food that circles the mascot while an order is being confirmed. Drawn on a 40-unit square. */
import React from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

// Food keeps its own colours in both themes, like the photographs on the menu.
const INK = '#241436';
const RED = '#E02D3D';
const RED_DARK = '#AE0F20';
const GREEN = '#4CA64C';
const BUN = '#E9A23B';
const BUN_LIGHT = '#F6C56B';
const CHEESE = '#FFC93C';
const CREAM = '#FFF0E1';
const PATTY = '#7A3E22';

const line = { stroke: INK, strokeWidth: 2, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

function Burger() {
  return (
    <G {...line}>
      <Path d="M6 17C6 9 12 5 20 5s14 4 14 12z" fill={BUN} />
      <Path d="M5 21c3 4 5 0 7.5 2s5 0 7.5 0 5 2 7.5 0 4.5 2 7.5-2l-1-4H6z" fill={GREEN} />
      <Rect x={6} y={23} width={28} height={5} rx={2.5} fill={PATTY} />
      <Path d="M7 28h26v2a5 5 0 0 1-5 5H12a5 5 0 0 1-5-5z" fill={BUN} />
      <Path d="M14 11.500h.01M20 9.500h.01M26 11.500h.01" stroke={CREAM} />
    </G>
  );
}

function Chilli() {
  return (
    <G {...line}>
      <Path d="M27 11c5 3 6 10 1 16S13 36 5 33c8-1 11-5 13-10s4-12 9-12z" fill={RED} />
      <Path d="M22 13c2-4 8-4 10 1-3-1-6 0-8 2z" fill={GREEN} />
      <Path d="M28 11c0-3 1-5 4-6" fill="none" />
    </G>
  );
}

function Fries() {
  return (
    <G {...line}>
      <Path d="M10 18V8h5v10M15 16V4h5v12M20 16V6h5v10M25 18V9h5v9" fill={BUN_LIGHT} />
      <Path d="M7 16c4 4 22 4 26 0l-3 19H10z" fill={RED} />
      <Path d="M16 27h8" stroke={CREAM} />
    </G>
  );
}

function Drumstick() {
  return (
    <G {...line}>
      <Path d="M14 23l-7 6a3.5 3.5 0 1 0 1 4 3.5 3.5 0 1 0 5-1l6-5z" fill={CREAM} />
      <Path d="M12 20C11 11 18 4 26 5s11 9 7 16-13 10-18 7-3-5-3-8z" fill={BUN} />
      <Path d="M20 11c2-2 4-2 6-1.5" stroke={BUN_LIGHT} />
    </G>
  );
}

function Tomato() {
  return (
    <G {...line}>
      <Circle cx={20} cy={20} r={15} fill={RED} />
      <Circle cx={20} cy={20} r={10.5} fill={CREAM} strokeWidth={0} />
      <Path
        d="M20 11.500a8.5 8.5 0 0 1 7.4 4.250L21 19.400zM28.2 17.500a8.5 8.5 0 0 1 0 5L21.5 20zM19 19.400l-6.4-3.650A8.5 8.5 0 0 1 19 11.500zM11.8 17.500L18.5 20l-6.7 2.500a8.5 8.5 0 0 1 0-5zM19 20.600v7.900a8.5 8.5 0 0 1-6.4-4.250zM21 20.600l6.4 3.650A8.5 8.5 0 0 1 21 28.500z"
        fill={RED_DARK}
        strokeWidth={0}
      />
    </G>
  );
}

function Drink() {
  return (
    <G {...line}>
      <Path d="M22 9l2-6h5" fill="none" />
      <Path d="M9 13h22l-3 23H12z" fill={RED} />
      <Path d="M10.5 21h19l-1 8h-17z" fill={CREAM} />
      <Rect x={7} y={9} width={26} height={5} rx={2.5} fill={CHEESE} />
      <Ellipse cx={20} cy={25} rx={2.5} ry={2.5} fill={RED} strokeWidth={0} />
    </G>
  );
}

const FOODS = [Burger, Chilli, Fries, Drumstick, Tomato, Drink];
export const INGREDIENTS = FOODS.length;

export function IngredientIcon({ index, size }: { index: number; size: number }) {
  const Food = FOODS[index % FOODS.length];
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Food />
    </Svg>
  );
}
