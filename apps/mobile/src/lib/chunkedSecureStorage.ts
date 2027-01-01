/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * A storage adapter for supabase-js that keeps the GoTrue session in the
 * device keystore instead of AsyncStorage, and can move an existing session
 * across without signing anybody out.
 *
 * WHY. `supabase.auth` persists a JSON blob containing the access token AND
 * the refresh token. In AsyncStorage that blob is an ordinary row in an
 * app-private SQLite file: unreadable by other apps, but carried into
 * `adb backup`, into Android auto-backup to the customer's Drive, and into an
 * unencrypted iTunes backup. The refresh token is the long-lived credential —
 * it mints access tokens until it is revoked — so it is the one value in this
 * app that must not travel in a backup. `expo-secure-store` puts it in the
 * Android Keystore / iOS Keychain, neither of which is included in a device
 * backup by default.
 *
 * WHY THIS FILE IS PURE. Everything here is injected, so the whole thing runs
 * under Node in `chunkedSecureStorage.test.ts`. The React Native and Expo
 * wiring lives in `secureSessionStorage.ts`, which this file never imports —
 * the root vitest config requires mobile suites to be framework-free.
 *
 * THE 2048-BYTE PROBLEM IS THE REASON THIS IS NOT FOUR LINES. SecureStore
 * documents a 2048-byte ceiling per value, and a Supabase session is routinely
 * larger than that once the JWT and the user object are in it — a name in
 * Arabic pushes it further, because the limit is on BYTES and those characters
 * cost two. So the value is split across numbered entries with a manifest, and
 * the manifest is written LAST. Entries go to the slot the current manifest does
 * NOT point at, so until it lands the old session is still whole: an app killed
 * in the middle of a write reads back the previous session.
 *
 * NOTHING HERE MAY SIGN A CUSTOMER OUT BY ACCIDENT (2027-01-01). Three ways did:
 *  - a read while a refresh was writing saw half of each session, or an entry the
 *    writer had just swept, and the cleanup below then deleted the new session.
 *    Operations now run one at a time;
 *  - entries were overwritten in place, so a kill in the middle of a write left a
 *    mix of two sessions. Hence the two slots;
 *  - an entry the keystore FAILED to read was treated as missing and the session
 *    was deleted. A failed read is now retried and never deletes anything.
 *
 * FAILURE IS LOUD, DELIBERATELY. If the keystore refuses a write this adapter
 * rejects rather than quietly writing to AsyncStorage instead. A silent
 * fallback would mean the control cannot be verified from the outside — the
 * token might be in the keystore, or might not, and nothing would say which.
 * The cost of being loud is a rare forced re-login; the cost of being quiet is
 * a security property that is only sometimes true.
 */

/** The three methods supabase-js calls, and the three this needs of a backend. */
export interface KeyValueBackend {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface ChunkedSecureStorageOptions {
  /** The keystore. Writes that fail here are NOT re-routed anywhere. */
  secure: KeyValueBackend;
  /**
   * The AsyncStorage the session used to live in, read once per key so an
   * already-signed-in customer is carried over instead of logged out. Pass
   * `null` to disable adoption entirely (a fresh install needs no migration).
   */
  legacy: KeyValueBackend | null;
  /** Bytes per entry. Default 1800, under SecureStore's documented 2048. */
  chunkBytes?: number;
  /**
   * Refuse to write more entries than this. A session is 2-3 entries; an order
   * of magnitude more means something is wrong, and writing it would scatter
   * credential fragments across entries this adapter would then have to track.
   */
  maxChunks?: number;
  /** Waits before reading again when the keystore throws. Default 50 and 200 ms. */
  readRetryDelaysMs?: readonly number[];
}

const DEFAULT_CHUNK_BYTES = 1800;
const DEFAULT_MAX_CHUNKS = 16;
const DEFAULT_READ_RETRY_DELAYS_MS = [50, 200] as const;

/** UTF-8 cost of one code point — the unit SecureStore's limit is measured in. */
function utf8Cost(codePoint: number): number {
  if (codePoint < 0x80) return 1;
  if (codePoint < 0x800) return 2;
  if (codePoint < 0x10000) return 3;
  return 4;
}

/**
 * Split on CODE POINT boundaries, never inside a surrogate pair.
 *
 * Splitting by `.slice()` on a fixed character count would cut an emoji or a
 * rare CJK character in half, and the two halves would concatenate back into a
 * different string than went in — a session that no longer parses, on exactly
 * the customers whose data is least like the developer's.
 */
export function splitByUtf8Bytes(value: string, limit: number): string[] {
  if (value === '') return [''];
  const chunks: string[] = [];
  let current = '';
  let used = 0;
  for (const ch of value) {
    const cost = utf8Cost(ch.codePointAt(0) as number);
    if (used + cost > limit && current !== '') {
      chunks.push(current);
      current = '';
      used = 0;
    }
    current += ch;
    used += cost;
  }
  chunks.push(current);
  return chunks;
}

/** Slot 0 keeps the entry names every earlier build wrote, so it reads them. */
type Slot = 0 | 1;

interface Manifest {
  n: number;
  slot: Slot;
}

function chunkKey(key: string, slot: Slot, index: number): string {
  return slot === 0 ? `${key}.${index}` : `${key}.b.${index}`;
}

/** Swallow a failure that is housekeeping rather than data. */
async function ignore(work: Promise<unknown>): Promise<void> {
  try {
    await work;
  } catch {
    /* best effort: a leftover entry is never read, and cannot be repaired here */
  }
}

export function createChunkedSecureStorage(opts: ChunkedSecureStorageOptions): KeyValueBackend {
  const secure = opts.secure;
  const legacy = opts.legacy;
  const chunkBytes = opts.chunkBytes ?? DEFAULT_CHUNK_BYTES;
  const maxChunks = opts.maxChunks ?? DEFAULT_MAX_CHUNKS;
  const retryDelays = opts.readRetryDelaysMs ?? DEFAULT_READ_RETRY_DELAYS_MS;

  /** One entry, read again a few times when the keystore throws. */
  async function read(key: string): Promise<{ failed: boolean; value: string | null }> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return { failed: false, value: await secure.getItem(key) };
      } catch {
        if (attempt >= retryDelays.length) return { failed: true, value: null };
        await new Promise<void>((done) => { setTimeout(done, retryDelays[attempt]); });
      }
    }
  }

  /** What a key's manifest says, or null when nothing readable is stored. */
  async function readManifest(key: string): Promise<Manifest | null> {
    const { value: raw } = await read(key);
    if (raw === null) return null;
    try {
      const parsed = JSON.parse(raw) as { n?: unknown; s?: unknown };
      const n = parsed && typeof parsed.n === 'number' ? parsed.n : null;
      if (n === null || !Number.isInteger(n) || n < 0 || n > maxChunks) return null;
      return { n, slot: parsed.s === 1 ? 1 : 0 };
    } catch {
      // Not a manifest. Most likely an entry written by an older build that
      // stored the session whole; treat it as unreadable rather than guessing,
      // and let removeItem's sweep clear it.
      return null;
    }
  }

  async function sweep(key: string, slot: Slot, upto: number): Promise<void> {
    for (let i = 0; i < upto; i += 1) {
      await ignore(secure.removeItem(chunkKey(key, slot, i)));
    }
  }

  async function setItem(key: string, value: string): Promise<void> {
    const previous = await readManifest(key);
    const chunks = splitByUtf8Bytes(value, chunkBytes);
    if (chunks.length > maxChunks) {
      throw new Error(`secure storage: "${key}" needs ${chunks.length} entries, over the ${maxChunks} limit`);
    }
    const slot: Slot = previous?.slot === 0 ? 1 : 0;
    for (let i = 0; i < chunks.length; i += 1) {
      await secure.setItem(chunkKey(key, slot, i), chunks[i]);
    }
    // THE COMMIT POINT. Everything above is invisible until this lands, which
    // is what makes a half-finished write read back as the previous session
    // rather than as a truncated one.
    await secure.setItem(key, JSON.stringify({ v: 1, n: chunks.length, s: slot }));
    // The previous session's entries hold the token that was just replaced, so
    // they are cleared rather than left.
    await sweep(key, slot === 0 ? 1 : 0, previous?.n ?? maxChunks);
  }

  async function removeItem(key: string): Promise<void> {
    await ignore(secure.removeItem(key));
    await sweep(key, 0, maxChunks);
    await sweep(key, 1, maxChunks);
    // Sign-out must also drop any legacy copy, or the next launch would adopt
    // it straight back and the customer would still be signed in.
    if (legacy) await ignore(legacy.removeItem(key));
  }

  async function adopt(key: string): Promise<string | null> {
    if (!legacy) return null;
    let raw: string | null = null;
    try {
      raw = await legacy.getItem(key);
    } catch {
      return null;
    }
    if (raw === null) return null;
    try {
      await setItem(key, raw);
    } catch {
      // The keystore refused. Keep the customer signed in on the copy that
      // exists, and LEAVE it in place so the next launch can try again — the
      // alternative is deleting a working session to protect it.
      return raw;
    }
    await ignore(legacy.removeItem(key));
    return raw;
  }

  async function getItem(key: string): Promise<string | null> {
    const manifest = await readManifest(key);
    if (manifest === null) return adopt(key);
    if (manifest.n === 0) return null;
    const parts: string[] = [];
    for (let i = 0; i < manifest.n; i += 1) {
      const part = await read(chunkKey(key, manifest.slot, i));
      // The keystore would not answer. The session may be perfectly good, so it
      // is left alone for the next read.
      if (part.failed) return null;
      if (part.value === null) {
        // The manifest promises an entry that is not there. Returning the rest
        // would hand supabase-js a truncated JSON blob; clearing it turns a
        // corrupt session into an ordinary signed-out one.
        await removeItem(key);
        return null;
      }
      parts.push(part.value);
    }
    return parts.join('');
  }

  // One operation at a time: supabase-js reads the session for every request,
  // also while a refresh is writing the next one.
  let last: Promise<unknown> = Promise.resolve();
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const mine = last.then(work, work);
    last = mine;
    return mine;
  }

  return {
    getItem: (key) => inTurn(() => getItem(key)),
    setItem: (key, value) => inTurn(() => setItem(key, value)),
    removeItem: (key) => inTurn(() => removeItem(key)),
  };
}
