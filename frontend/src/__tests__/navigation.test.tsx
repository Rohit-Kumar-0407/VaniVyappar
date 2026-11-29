import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import * as api from '../services/api';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/api')>();
  return {
    ...actual,
    getInventory: vi.fn(),
    getOrders: vi.fn(),
    getDeliveries: vi.fn(),
    listCommits: vi.fn(),
    listPending: vi.fn(),
    getDailySummary: vi.fn(),
  };
});

beforeEach(() => {
  window.localStorage.setItem('vanivyappar.accessToken', 'test-token');
  vi.mocked(api.getInventory).mockResolvedValue([]);
  vi.mocked(api.getOrders).mockResolvedValue([]);
  vi.mocked(api.getDeliveries).mockResolvedValue([]);
  vi.mocked(api.listCommits).mockResolvedValue([]);
  vi.mocked(api.listPending).mockResolvedValue([]);
  vi.mocked(api.getDailySummary).mockResolvedValue({
    date: '2026-11-28',
    orders: 0,
    deliveries: 0,
    stockMovements: 0,
    warnings: [],
  });
});

describe('Navigation', () => {
  it('renders five tabs and switches between screens', async () => {
    const user = userEvent.setup();
    render(<App />);

    const nav = screen.getByRole('navigation', { name: 'Primary' });
    for (const label of ['Home', 'Inventory', 'Orders', 'Deliveries', 'Activity']) {
      expect(within(nav).getByRole('button', { name: new RegExp(label) })).toBeInTheDocument();
    }
    expect(within(nav).getByRole('button', { name: /Home/ })).toHaveAttribute('aria-current', 'page');

    await user.click(within(nav).getByRole('button', { name: /Orders/ }));
    expect(await screen.findByRole('heading', { name: 'Orders' })).toBeInTheDocument();
    expect(api.getOrders).toHaveBeenCalled();

    await user.click(within(nav).getByRole('button', { name: /Deliveries/ }));
    expect(await screen.findByRole('heading', { name: 'Deliveries' })).toBeInTheDocument();
    expect(api.getDeliveries).toHaveBeenCalled();

    await user.click(within(nav).getByRole('button', { name: /Activity/ }));
    expect(await screen.findByRole('heading', { name: /Activity & [Aa]udit/i })).toBeInTheDocument();
    expect(api.listCommits).toHaveBeenCalledWith(50);

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();

    await user.click(within(nav).getByRole('button', { name: /Inventory/ }));
    expect(await screen.findByRole('heading', { name: 'Inventory' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Import products' }));
    expect(await screen.findByRole('heading', { name: 'Import products' })).toBeInTheDocument();
  });
});
