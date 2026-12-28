import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * The menu screen has no rendering test, and the first-tap bug lived entirely
 * in how the screen drives the list: the first tap on a far category after the
 * menu opened stopped at an estimate, one section short (1.1.0 test build,
 * 2026-12-28). The decision is tested in categoryFocus.test.ts. This pins the
 * wiring that decision needs, so a later edit cannot quietly drop a piece.
 */
const source = readFileSync(fileURLToPath(new URL('./HomeMenuScreen.tsx', import.meta.url)), 'utf8');

describe('category tap: the screen checks that it arrived', () => {
  it('asks the verdict when the list stops, and scrolls again from it', () => {
    expect(source).toContain('categoryArrivalVerdict({');
    const settle = source.slice(source.indexOf('const settleNow = useCallback('));
    const again = settle.slice(settle.indexOf("verdict === 'scroll-again'"));
    expect(again.slice(0, again.indexOf('return;'))).toContain('scrollPending(pending)');
  });

  it('measures the section title against the box the list scrolls in', () => {
    expect(source).toContain('ref={listBoxRef}');
    expect(source).toContain('sectionTitleRefs.current[section.category.id] = node');
    expect(source).toContain('titleY - boxY - SECTION_HEADER_OFFSET');
  });

  it('keeps both measured views out of view flattening, or Android has nothing to measure', () => {
    expect(source.match(/collapsable=\{false\}/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it('follows the content height as rows are drawn, not only on scroll', () => {
    // The first jump goes to the end of the ESTIMATED list. Rows drawn after it
    // make the list longer with no scroll event, and a stale height would read
    // that spot as the end of the menu and stop there.
    expect(source).toContain('scrollMetrics.current.content = h');
  });

  it('a failed scroll no longer gets exactly one retry', () => {
    expect(source).not.toContain('retried');
    const failed = source.slice(source.indexOf('const onScrollToIndexFailed = '));
    expect(failed.slice(0, failed.indexOf('};'))).toContain('scrollFailed.current = true');
  });

  it("the customer's finger ends the tap: no further scroll lands mid-drag", () => {
    const drag = source.slice(source.indexOf('const dragBegan = useCallback('));
    expect(drag.slice(0, drag.indexOf('}, ['))).toContain('pendingScroll.current = null');
  });

  it('a check that comes back after a newer tap does nothing', () => {
    expect(source).toContain('if (pendingScroll.current !== pending) return;');
  });
});
