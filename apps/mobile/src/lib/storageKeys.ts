/**
 * AsyncStorage keys used by the mobile app, in one place so no two features
 * can collide — and so nobody "cleans up" a key literal without realizing it
 * orphans data already persisted on customers' devices. NEVER change these
 * values: a changed key silently discards every existing cart / language
 * preference in the field.
 *
 * Not listed here: the pending checkout-session key, which lives beside its
 * pure recovery logic in features/checkout/pendingSession.ts. (The payment
 * WebView hand-off is held in memory only and has no key.)
 */
/**
 * Where supabase-js keeps the sign-in. Left unset, the library derives it from
 * the Supabase address, so a custom domain or a changed default in a library
 * update would sign every customer out at the next app update. This is the
 * derived value every installed build already uses.
 */
export const AUTH_SESSION_STORAGE_KEY = 'sb-wxfmmnihidsdyemasstf-auth-token';
export const CART_STORAGE_KEY = 'spicymeal.cart';
export const LANGUAGE_STORAGE_KEY = 'spicymeal.lang';
export const ORDER_CONTEXT_STORAGE_KEY = 'spicymeal.orderContext';
/**
 * On-device behaviour profile behind the cart suggestion strip. No version
 * suffix in the KEY — the header above forbids ever changing these values, so
 * the schema version lives inside the payload as `v` instead.
 */
export const SUGGESTIONS_STORAGE_KEY = 'spicymeal.suggestions';
