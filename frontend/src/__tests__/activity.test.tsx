import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ActivityScreen } from '../screens/ActivityScreen';
import { AppProvider } from '../state/AppContext';
import * as api from '../services/api';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/api')>();
  return {
    ...actual,
    listCommits: vi.fn(),
    listPending: vi.fn(),
    getDailySummary: vi.fn(),
  };
});

beforeEach(() => {
  vi.mocked(api.listCommits).mockResolvedValue([]);
  vi.mocked(api.listPending).mockResolvedValue([]);
  vi.mocked(api.getDailySummary).mockResolvedValue({
    date: '2026-11-29',
    orders: 0,
    deliveries: 0,
    stockMovements: 0,
    warnings: [],
  });
});

describe('ActivityScreen date filters', () => {
  it('renders filter dropdown with Today, This Week, This Month, Custom Range', async () => {
    render(
      <AppProvider>
        <ActivityScreen onOpenHome={vi.fn()} />
      </AppProvider>,
    );

    const filterSelect = screen.getByLabelText('Filter activity by date');
    expect(filterSelect).toBeInTheDocument();
    expect(filterSelect).toHaveValue('today');

    expect(await screen.findByText(/Daily summary · 29\/11\/26/)).toBeInTheDocument();
  });

  it('switches between presets and updates summary stats', async () => {
    const user = userEvent.setup();
    render(
      <AppProvider>
        <ActivityScreen onOpenHome={vi.fn()} />
      </AppProvider>,
    );

    const filterSelect = screen.getByLabelText('Filter activity by date');
    await user.selectOptions(filterSelect, 'this_week');

    expect(await screen.findByText('Weekly summary · This Week')).toBeInTheDocument();
    expect(screen.getByText('₹38,420')).toBeInTheDocument();
    expect(screen.getByText('118')).toBeInTheDocument();
    expect(screen.getByText('92')).toBeInTheDocument();
  });

  it('reveals from and to date pickers when Custom Range is selected', async () => {
    const user = userEvent.setup();
    render(
      <AppProvider>
        <ActivityScreen onOpenHome={vi.fn()} />
      </AppProvider>,
    );

    expect(screen.queryByLabelText('From date')).not.toBeInTheDocument();

    const filterSelect = screen.getByLabelText('Filter activity by date');
    await user.selectOptions(filterSelect, 'custom');

    expect(await screen.findByLabelText('From date')).toBeInTheDocument();
    expect(screen.getByLabelText('To date')).toBeInTheDocument();
    expect(screen.getByText('Summary · Custom Range')).toBeInTheDocument();
  });
});
