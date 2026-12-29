// @vitest-environment jsdom
//
// The bulk importer for branch trading hours.
//
// THE BEHAVIOUR WORTH PINNING IS WHAT IT DOES *NOT* DO. A paste box that writes
// on paste, or that silently picks a branch when a name is ambiguous, would fill
// forty branches with wrong data faster than any form could. So: pasting writes
// nothing, Apply writes exactly the rows the preview showed, and an
// accountant cannot press Apply at all.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  saveWorkingHours: vi.fn(),
}));

vi.mock('../../lib/branchConfigApi', () => ({ branchConfig: api }));

import { BranchDataImportPanel } from './BranchDataImportPanel';

const BRANCHES = [
  { id: 'b-olaya', nameEn: 'Olaya', nameAr: 'العليا' },
  { id: 'b-malaz', nameEn: 'Malaz', nameAr: 'الملز' },
];

const HOURS_HEADER = 'branch\tsun\tmon\ttue\twed\tthu\tfri\tsat';
const OPEN_ROW = '11:00-23:00\t11:00-23:00\t11:00-23:00\t11:00-23:00\t11:00-23:00\t11:00-23:00\t11:00-23:00';

function renderPanel(disabled = false) {
  return render(<BranchDataImportPanel branches={BRANCHES} lang="en" disabled={disabled} />);
}

/**
 * The paste box.
 *
 * Matched on a leading "branch " because testing-library's default normaliser
 * collapses the placeholder's tabs to single spaces.
 */
function boxes(): HTMLTextAreaElement[] {
  return screen.getAllByPlaceholderText(/^branch /);
}

function paste(index: number, text: string) {
  fireEvent.change(boxes()[index], { target: { value: text } });
}

function check(index: number) {
  fireEvent.click(screen.getAllByRole('button', { name: 'Check' })[index]);
}

beforeEach(() => {
  api.saveWorkingHours.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

describe('BranchDataImportPanel — working hours', () => {
  it('writes NOTHING on paste, and nothing on Check', async () => {
    renderPanel();
    paste(0, `${HOURS_HEADER}\nOlaya\t${OPEN_ROW}`);
    expect(api.saveWorkingHours).not.toHaveBeenCalled();
    check(0);
    await screen.findByText('1 branch(es) ready');
    expect(api.saveWorkingHours).not.toHaveBeenCalled();
  });

  it('previews the branches it will touch before any write', async () => {
    renderPanel();
    paste(
      0,
      `${HOURS_HEADER}\nOlaya\t${OPEN_ROW}\nMalaz\tclosed\tclosed\tclosed\tclosed\tclosed\tclosed\tclosed`,
    );
    check(0);
    await screen.findByText('2 branch(es) ready');
    expect(screen.getByText('Olaya')).toBeTruthy();
    expect(screen.getByText('open 7 days')).toBeTruthy();
    expect(screen.getByText('7 day(s) closed')).toBeTruthy();
  });

  it('applies one call per branch with the seven parsed days', async () => {
    renderPanel();
    paste(0, `${HOURS_HEADER}\nOlaya\t${OPEN_ROW}`);
    check(0);
    fireEvent.click(await screen.findByRole('button', { name: 'Apply to 1 branch(es)' }));

    await waitFor(() => expect(api.saveWorkingHours).toHaveBeenCalledTimes(1));
    const [branchId, days] = api.saveWorkingHours.mock.calls[0];
    expect(branchId).toBe('b-olaya');
    expect(days).toHaveLength(7);
    expect(days[0]).toEqual({
      dayOfWeek: 0,
      isClosed: false,
      opensAt: '11:00',
      closesAt: '23:00',
    });
    await screen.findByText('Applied');
  });

  it('shows the refused rows and applies only the rest', async () => {
    renderPanel();
    paste(0, `${HOURS_HEADER}\nNowhere\t${OPEN_ROW}\nMalaz\t${OPEN_ROW}`);
    check(0);
    await screen.findByText('1 row(s) refused');
    expect(screen.getByText('line 2: no branch matches "Nowhere"')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Apply to 1 branch(es)' }));
    await waitFor(() => expect(api.saveWorkingHours).toHaveBeenCalledTimes(1));
    expect(api.saveWorkingHours.mock.calls[0][0]).toBe('b-malaz');
  });

  it('reports a partial failure instead of claiming success', async () => {
    api.saveWorkingHours
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('permission denied'));
    renderPanel();
    paste(0, `${HOURS_HEADER}\nOlaya\t${OPEN_ROW}\nMalaz\t${OPEN_ROW}`);
    check(0);
    fireEvent.click(await screen.findByRole('button', { name: 'Apply to 2 branch(es)' }));

    await screen.findByText('Partly applied');
    expect(screen.getByText('written: 1 · failed: 1')).toBeTruthy();
    expect(screen.getByText('Malaz: permission denied')).toBeTruthy();
  });

  it('discards a stale plan when the paste changes', async () => {
    renderPanel();
    paste(0, `${HOURS_HEADER}\nOlaya\t${OPEN_ROW}`);
    check(0);
    await screen.findByText('1 branch(es) ready');
    // Editing after Check must not leave an Apply button describing the OLD text.
    paste(0, `${HOURS_HEADER}\nMalaz\t${OPEN_ROW}`);
    expect(screen.queryByRole('button', { name: /^Apply to/ })).toBeNull();
  });

  it('does not let an accountant apply', async () => {
    renderPanel(true);
    paste(0, `${HOURS_HEADER}\nOlaya\t${OPEN_ROW}`);
    check(0);
    const apply = await screen.findByRole('button', { name: 'Apply to 1 branch(es)' });
    expect(apply.hasAttribute('disabled')).toBe(true);
    fireEvent.click(apply);
    expect(api.saveWorkingHours).not.toHaveBeenCalled();
  });
});
