import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { introLook } from './introLook';

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

/**
 * Reported on the 1.1.0 test build, 2026-12-28: the app was light and the
 * launch intro was black. The intro took the phone's setting, and the app took
 * the customer's own choice from Profile.
 */
describe('introLook', () => {
  it('the reported case: Light chosen in the app, dark phone, the intro is light', () => {
    expect(introLook('light', 'dark')).toEqual({ look: 'light', from: 'dark' });
  });

  it('the mirror case: Dark chosen in the app on a light phone', () => {
    expect(introLook('dark', 'light')).toEqual({ look: 'dark', from: 'light' });
  });

  it('with no override the intro is the splash, and there is nothing to fade from', () => {
    expect(introLook('light', 'light')).toEqual({ look: 'light', from: null });
    expect(introLook('dark', 'dark')).toEqual({ look: 'dark', from: null });
  });

  it('a phone that reports no setting shows the light splash', () => {
    expect(introLook('light', null)).toEqual({ look: 'light', from: null });
    expect(introLook('light', undefined)).toEqual({ look: 'light', from: null });
    expect(introLook('dark', null)).toEqual({ look: 'dark', from: 'light' });
  });
});

describe('launch intro wiring', () => {
  const intro = read('../app/index.tsx');
  const layout = read('../app/_layout.tsx');
  const provider = read('./ThemeProvider.tsx');

  it("the intro takes the app's theme, not the phone's setting alone", () => {
    expect(intro).toContain('introLook(resolved, useColorScheme())');
    expect(intro).not.toContain("LOOKS[useColorScheme() === 'dark' ? 'dark' : 'light']");
  });

  it('neither the splash nor the animation goes before the saved theme is read', () => {
    // Before that the theme is only the phone's setting, and the intro would
    // start in one look and switch to the other.
    expect(layout).toContain('if (fontsReady && themeLoaded) void SplashScreen.hideAsync()');
    expect(intro).toContain('if (!fontsReady || !themeLoaded || reduceMotion === null) return undefined;');
  });

  it('a failed read of the saved theme still lets the app open', () => {
    const load = provider.slice(provider.indexOf('AsyncStorage.getItem(STORAGE_KEY)'));
    expect(load.slice(0, load.indexOf('return () =>'))).toMatch(
      /\.finally\(\(\) => \{\s*if \(alive\) setLoaded\(true\);/,
    );
  });

  it("the clock and battery text follow the app's theme on every screen", () => {
    // On iOS a native-stack screen answers for the status bar itself. With no
    // style of its own it follows the phone, so a light app on a dark phone
    // had white text on the cream header.
    expect(layout).toContain("const barStyle = resolved === 'dark' ? 'light' : 'dark';");
    expect(layout).toContain('statusBarStyle: barStyle');
    expect(layout).toContain('<StatusBar style={barStyle} />');
  });

  it("fades the splash's ground and its disc into the intro's when they differ", () => {
    expect(intro.match(/opacity: handover/g)?.length).toBe(2);
    expect(intro).toContain('backgroundColor: splashLook.ground');
    expect(intro).toContain('backgroundColor: splashLook.disc');
  });
});
