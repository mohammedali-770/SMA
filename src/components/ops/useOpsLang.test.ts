// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

import { OPS_LANG_EVENT, useOpsLang, useOpsLangFollower } from './useOpsLang';

const KEY = 'sm-ops-lang-v2';

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe('useOpsLang', () => {
  it('is Arabic and RTL on a first-ever visit', () => {
    const { result } = renderHook(() => useOpsLang());
    expect(result.current.lang).toBe('ar');
    expect(result.current.isRTL).toBe(true);
    expect(result.current.dir).toBe('rtl');
  });

  it('writes NOTHING until somebody actually chooses', () => {
    // This is the whole defect. Persisting on mount meant the sign-in screen's
    // 'en' fallback was stamped into storage before anyone touched the toggle,
    // and the console read it back as a preference.
    renderHook(() => useOpsLang('en'));
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it('the sign-in screen no longer decides the console for the operator', () => {
    // The owner's English branch console, reproduced as a sequence: land on the
    // sign-in screen (English fallback), then open the console (Arabic
    // fallback). The console must be Arabic.
    const auth = renderHook(() => useOpsLang('en'));
    expect(auth.result.current.lang).toBe('en');
    cleanup();

    const console_ = renderHook(() => useOpsLang('ar'));
    expect(console_.result.current.lang).toBe('ar');
  });

  it('remembers a real choice across mounts, in both directions', () => {
    const first = renderHook(() => useOpsLang('ar'));
    act(() => first.result.current.toggle());
    expect(first.result.current.lang).toBe('en');
    expect(window.localStorage.getItem(KEY)).toBe('en');
    cleanup();

    // A cashier who picked English keeps it — the default does not reassert
    // itself at the start of every shift.
    const second = renderHook(() => useOpsLang('ar'));
    expect(second.result.current.lang).toBe('en');
    act(() => second.result.current.toggle());
    expect(window.localStorage.getItem(KEY)).toBe('ar');
  });

  it('ignores the pre-2026-09-16 key, whose values may have been written by the bug', () => {
    window.localStorage.setItem('sm-ops-lang', 'en');
    const { result } = renderHook(() => useOpsLang('ar'));
    expect(result.current.lang).toBe('ar');
  });

  it('falls back rather than trusting a corrupt stored value', () => {
    window.localStorage.setItem(KEY, 'fr');
    const { result } = renderHook(() => useOpsLang('ar'));
    expect(result.current.lang).toBe('ar');
  });

  it('translates through the active language', () => {
    const { result } = renderHook(() => useOpsLang('en'));
    const english = result.current.t('branchConsole');
    act(() => result.current.toggle());
    expect(result.current.t('branchConsole')).not.toBe(english);
  });
});

describe('useOpsLangFollower (the console shell)', () => {
  it('reads the audience fallback on every render, so it needs no remount', () => {
    const { result, rerender } = renderHook(({ fb }: { fb: 'ar' | 'en' }) => useOpsLangFollower(fb), {
      initialProps: { fb: 'en' as 'ar' | 'en' },
    });
    expect(result.current.lang).toBe('en');
    rerender({ fb: 'ar' });
    expect(result.current.lang).toBe('ar');
    expect(result.current.dir).toBe('rtl');
  });

  it('follows a toggle made by the console it wraps', () => {
    const shell = renderHook(() => useOpsLangFollower('ar'));
    const console_ = renderHook(() => useOpsLang('ar'));
    expect(shell.result.current.lang).toBe('ar');

    act(() => console_.result.current.toggle());
    expect(shell.result.current.lang).toBe('en');
    expect(shell.result.current.t('signOut')).toBe('Sign out');

    act(() => console_.result.current.toggle());
    expect(shell.result.current.lang).toBe('ar');
  });

  it('follows a toggle even when storage is unavailable', () => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error('private mode');
    };
    try {
      const shell = renderHook(() => useOpsLangFollower('ar'));
      const console_ = renderHook(() => useOpsLang('ar'));
      act(() => console_.result.current.toggle());
      expect(shell.result.current.lang).toBe('en');
    } finally {
      Storage.prototype.setItem = real;
    }
  });

  it('a default is never announced: mounting the console leaves the shell on its own fallback', () => {
    // F-DELTA-13-002. The event is a CHOICE, like storage. If mounting
    // useOpsLang('ar') announced its default, the shell would treat 'ar' as
    // chosen and override the sign-in screen's 'en' fallback.
    const heard: unknown[] = [];
    const listen = (e: Event) => heard.push((e as CustomEvent).detail);
    window.addEventListener(OPS_LANG_EVENT, listen);
    try {
      const shell = renderHook(() => useOpsLangFollower('en'));
      const console_ = renderHook(() => useOpsLang('ar'));
      expect(console_.result.current.lang).toBe('ar');
      expect(heard).toEqual([]);
      expect(shell.result.current.lang).toBe('en');

      // A real choice is announced, and only then does the shell follow.
      act(() => console_.result.current.toggle());
      act(() => console_.result.current.toggle());
      expect(heard).toEqual(['en', 'ar']);
      expect(shell.result.current.lang).toBe('ar');
    } finally {
      window.removeEventListener(OPS_LANG_EVENT, listen);
    }
  });

  it.each([['fr'], [''], [null], [undefined], [42], [{ lang: 'en' }]])(
    'ignores an event whose detail is not a language (%j)',
    (detail) => {
      const shell = renderHook(() => useOpsLangFollower('ar'));
      act(() => {
        window.dispatchEvent(new CustomEvent(OPS_LANG_EVENT, { detail }));
      });
      expect(shell.result.current.lang).toBe('ar');
      expect(shell.result.current.dir).toBe('rtl');

      // A valid event after the bad one still lands.
      act(() => {
        window.dispatchEvent(new CustomEvent(OPS_LANG_EVENT, { detail: 'en' }));
      });
      expect(shell.result.current.lang).toBe('en');
    },
  );

  it('never writes storage or changes the document by itself', () => {
    document.documentElement.lang = 'fr';
    renderHook(() => useOpsLangFollower('ar'));
    expect(window.localStorage.getItem(KEY)).toBeNull();
    expect(document.documentElement.lang).toBe('fr');
  });
});

describe('another tab changes the language (F-DELTA-13-001)', () => {
  function otherTabWrites(value: string | null) {
    // What another tab's write looks like here: storage already holds the value
    // and a `storage` event arrives; this tab's own writes raise no such event.
    if (value === null) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, value);
    window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: value }));
  }

  it('the shell does not re-read storage on render, so it cannot leave the console behind', () => {
    const shell = renderHook(() => useOpsLangFollower('ar'));
    const console_ = renderHook(() => useOpsLang('ar'));
    // Storage changes with no event (the audit's reproduction), then both render.
    window.localStorage.setItem(KEY, 'en');
    shell.rerender();
    console_.rerender();
    expect(shell.result.current.lang).toBe(console_.result.current.lang);
    expect(shell.result.current.lang).toBe('ar');
  });

  it('a choice made in another tab moves the console and the shell together', () => {
    const shell = renderHook(() => useOpsLangFollower('ar'));
    const console_ = renderHook(() => useOpsLang('ar'));
    act(() => otherTabWrites('en'));
    expect(console_.result.current.lang).toBe('en');
    expect(shell.result.current.lang).toBe('en');

    act(() => otherTabWrites('ar'));
    expect(console_.result.current.lang).toBe('ar');
    expect(shell.result.current.lang).toBe('ar');
  });

  it('another tab wins over an earlier choice made in this tab', () => {
    const shell = renderHook(() => useOpsLangFollower('ar'));
    const console_ = renderHook(() => useOpsLang('ar'));
    act(() => console_.result.current.toggle());
    expect(shell.result.current.lang).toBe('en');

    act(() => otherTabWrites('ar'));
    expect(console_.result.current.lang).toBe('ar');
    expect(shell.result.current.lang).toBe('ar');
  });

  it('ignores a cleared or corrupt value, and events for other keys', () => {
    const shell = renderHook(() => useOpsLangFollower('ar'));
    const console_ = renderHook(() => useOpsLang('ar'));
    act(() => otherTabWrites('en'));
    act(() => otherTabWrites(null));
    act(() => otherTabWrites('fr'));
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'something-else', newValue: 'ar' }));
    });
    expect(console_.result.current.lang).toBe('en');
    expect(shell.result.current.lang).toBe('en');
  });
});
