/**
 * The launch intro's look, and the native splash's look when the two differ.
 *
 * The native splash is drawn by the phone before any of our code runs, so it
 * can only follow the PHONE's setting. The intro follows the APP's theme, which
 * is the phone's setting unless the customer chose Light or Dark in Profile.
 *
 * Until the 1.1.0 test build the intro followed the phone too, so a customer
 * who had chosen Light on a dark phone got a black intro in front of a light
 * app (reported 2026-12-28). `from` is what the intro fades in from in that
 * case, so the splash turns into the intro instead of being cut to it.
 */
export type IntroLook = 'light' | 'dark';

export function introLook(
  appTheme: IntroLook,
  deviceScheme: string | null | undefined,
): { look: IntroLook; from: IntroLook | null } {
  const splash: IntroLook = deviceScheme === 'dark' ? 'dark' : 'light';
  return { look: appTheme, from: splash === appTheme ? null : splash };
}
