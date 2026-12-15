/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyDocumentLang } from '../../lib/documentLang';
import { OPS_STRINGS, OpsLang, OpsStringKey, opsT } from './opsStrings';

/**
 * Language state for the operations consoles.
 *
 * Arabic by default and PERSISTED, unlike the admin console's `adminLang`,
 * which is English-first and resets on every reload (`AppContext.tsx`). A
 * cashier should not have to switch language at the start of every shift.
 *
 * ARABIC WAS THE DEFAULT ONLY ON PAPER UNTIL 2026-09-16, AND THIS IS WHERE IT
 * WENT WRONG. Persistence was a mount effect keyed on `lang`, which fires on
 * the FIRST render as well as after a toggle — so it wrote whatever the
 * fallback happened to be. `AuthScreen` passes `'en'`, and every operator
 * reaches the console through it, so simply loading the sign-in page stamped
 * `en` into storage before anybody chose anything. The console then read that
 * back and dutifully rendered English, which is exactly what the owner's
 * screenshot showed.
 *
 * The rule now: PERSIST A CHOICE, NEVER A DEFAULT. Only `toggle` marks the
 * language as chosen, and only a chosen language is written.
 *
 * THE KEY IS VERSIONED BECAUSE THE OLD VALUES CANNOT BE TRUSTED. A stored
 * `sm-ops-lang` is indistinguishable between "this person picked English" and
 * "the bug wrote English", so the old key is abandoned rather than read. The
 * cost is that anyone who genuinely wanted English picks it once more; the
 * alternative is leaving every existing device wrong.
 */
const KEY = 'sm-ops-lang-v2';

/**
 * Fired on `window` after somebody CHOOSES a language, so the console shell
 * (header, loaders, error panels — mounted outside the ops console) can follow
 * a toggle made inside it. Storage alone cannot do that: the `storage` event
 * fires only in OTHER tabs, and private mode has no storage at all, hence the
 * language travels in the event as well.
 */
export const OPS_LANG_EVENT = 'sm-ops-lang-change';

function asLang(v: unknown): OpsLang | null {
  return v === 'en' || v === 'ar' ? v : null;
}

/** The stored CHOICE, or null when none was made or storage is unavailable. */
function readChoice(): OpsLang | null {
  try {
    return asLang(window.localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

function readStored(fallback: OpsLang): OpsLang {
  return readChoice() ?? fallback;
}

/**
 * Call `onChoice` when ANOTHER tab records a language choice. The `storage`
 * event fires only in other tabs, so this never echoes this tab's own write.
 * A cleared or corrupt value is ignored: it is not a choice (F-DELTA-13-001).
 */
function useOtherTabChoice(onChoice: (lang: OpsLang) => void): void {
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY) return;
      const next = asLang(e.newValue);
      if (next) onChoice(next);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [onChoice]);
}

export interface OpsLangValue {
  lang: OpsLang;
  isRTL: boolean;
  dir: 'rtl' | 'ltr';
  t: (key: OpsStringKey) => string;
  toggle: () => void;
}

/**
 * @param fallback language to use when nothing has been chosen yet. The ops
 * consoles pass 'ar'; the shared sign-in screen passes 'en' so that adding a
 * language toggle there does not change what existing admins see on first run.
 * Once anyone picks a language it is remembered for both.
 */
export function useOpsLang(fallback: OpsLang = 'ar'): OpsLangValue {
  const [lang, setLang] = useState<OpsLang>(() => readStored(fallback));
  const chosen = useRef(false);

  useEffect(() => {
    // The DOCUMENT follows the language on mount and on every change, the
    // default included — unlike storage, which records only a choice. A
    // screen reader picks its pronunciation from `<html lang>`.
    applyDocumentLang(lang);
    if (!chosen.current) return;
    try { window.localStorage.setItem(KEY, lang); } catch { /* private mode */ }
    window.dispatchEvent(new CustomEvent<OpsLang>(OPS_LANG_EVENT, { detail: lang }));
  }, [lang]);

  const toggle = useCallback(() => {
    chosen.current = true;
    setLang((p) => (p === 'ar' ? 'en' : 'ar'));
  }, []);
  // A choice made in another tab moves this console too, as it moves the shell
  // (F-DELTA-13-001). Adopting it is not a new choice here, so nothing is
  // re-announced unless this tab had chosen before, and then only the same value.
  useOtherTabChoice(setLang);
  const t = useCallback((key: OpsStringKey) => opsT(lang, key), [lang]);

  return useMemo(
    () => ({ lang, isRTL: lang === 'ar', dir: lang === 'ar' ? 'rtl' : 'ltr', t, toggle }),
    [lang, t, toggle],
  );
}

export interface OpsLangFollower {
  lang: OpsLang;
  isRTL: boolean;
  dir: 'rtl' | 'ltr';
  t: (key: OpsStringKey) => string;
}

/**
 * Read-only view of the operations language, for the console shell.
 *
 * It deliberately does NOT call `applyDocumentLang` and never writes storage:
 * the surface that owns the language (the ops console, the sign-in screen, the
 * access notices) already does both, and a second writer mounted ABOVE the admin
 * dashboard would run its effect after the dashboard's and put the document
 * back on the wrong language. `fallback` is read on every render, so it may
 * change with the audience without remounting anything; storage is not.
 */
export function useOpsLangFollower(fallback: OpsLang): OpsLangFollower {
  // The latest choice this page has seen: the stored one at mount, then a toggle
  // in this page (the custom event) or in another tab (the `storage` event).
  //
  // Storage is read ONCE, at mount, like `useOpsLang` (F-DELTA-13-001). Reading
  // it on every render let the shell take a language another tab had written
  // while the console it wraps kept its own, so one screen showed both.
  const [chosen, setChosen] = useState<OpsLang | null>(readChoice);

  useEffect(() => {
    const onChange = (e: Event) => {
      const next = asLang((e as CustomEvent<OpsLang>).detail);
      if (next) setChosen(next);
    };
    window.addEventListener(OPS_LANG_EVENT, onChange);
    return () => window.removeEventListener(OPS_LANG_EVENT, onChange);
  }, []);
  useOtherTabChoice(setChosen);

  // Before any choice, the audience's fallback.
  const lang: OpsLang = chosen ?? fallback;
  return useMemo(
    () => ({
      lang,
      isRTL: lang === 'ar',
      dir: lang === 'ar' ? 'rtl' : 'ltr',
      t: (key: OpsStringKey) => opsT(lang, key),
    }),
    [lang],
  );
}

export { OPS_STRINGS };
export type { OpsLang, OpsStringKey };
