/**
 * What a failed sign-out tells the customer, and where (F-DELTA-10-001).
 *
 * `auth.signOut` throws when the server call fails, and the session is kept, so
 * both callers (Profile and the account-deletion screen) stay signed in and say
 * so. They said so with `Alert.alert`, which react-native-web 0.21 implements
 * as an empty function: on the web export at /app the press did nothing
 * visible. Native keeps the alert; the web shows the same two lines inline.
 *
 * PURE and framework-free (callers pass `Platform.OS` and `pick`), so it is
 * unit-tested under Node. The copy is the existing pair, unchanged.
 */

export interface SignOutFailureCopy {
  title: string;
  body: string;
}

export function signOutFailureCopy(pick: (en: string, ar: string) => string): SignOutFailureCopy {
  return {
    title: pick('Could not sign out', 'تعذّر تسجيل الخروج'),
    body: pick('Check your connection and try again.', 'تحقق من اتصالك وحاول مرة أخرى.'),
  };
}

/** `alert` where `Alert.alert` shows something; `inline` on the web, where it does not. */
export function signOutFailureSurface(os: string): 'alert' | 'inline' {
  return os === 'web' ? 'inline' : 'alert';
}
