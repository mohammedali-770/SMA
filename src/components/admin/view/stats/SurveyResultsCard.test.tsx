// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Branch } from '../../../../types';

const summary = vi.fn();
vi.mock('../../../../lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../lib/api')>()),
  orderSurveys: { summary: () => summary() },
}));

import { SurveyResultsCard } from './SurveyResultsCard';

const branches = [{ id: 'b1', nameEn: 'Safwa', nameAr: 'صفوى' }] as Branch[];
afterEach(cleanup);

describe('SurveyResultsCard', () => {
  it('shows each branch with its averages', async () => {
    summary.mockResolvedValue([{ branch_id: 'b1', responses: 4, food: 2.75, speed: 2.5, service: 3 }]);
    render(<SurveyResultsCard branches={branches} lang="ar" />);
    expect(await screen.findByText('صفوى')).toBeTruthy();
    expect(screen.getByText('2.75')).toBeTruthy();
  });
  it('says so when nobody has answered, and when the read failed', async () => {
    summary.mockResolvedValue([]);
    render(<SurveyResultsCard branches={branches} lang="en" />);
    expect(await screen.findByText('No answers yet.')).toBeTruthy();
    cleanup();
    summary.mockRejectedValue(new Error('boom'));
    render(<SurveyResultsCard branches={branches} lang="en" />);
    expect(await screen.findByText('Could not load the survey answers.')).toBeTruthy();
  });
  it('shows nothing before the migration is applied', async () => {
    summary.mockRejectedValue(new Error('Could not find the function public.admin_order_survey_summary'));
    const { container } = render(<SurveyResultsCard branches={branches} lang="en" />);
    await waitFor(() => expect(summary).toHaveBeenCalled());
    await Promise.resolve();
    expect(container.innerHTML).toBe('');
  });
});
