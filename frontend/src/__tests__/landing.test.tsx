import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import * as api from '../services/api';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/api')>();
  return {
    ...actual,
    login: vi.fn(),
    getInventory: vi.fn(),
    getOrders: vi.fn(),
    getDeliveries: vi.fn(),
    listCommits: vi.fn(),
    listPending: vi.fn(),
    getDailySummary: vi.fn(),
  };
});

function mockMatchMedia(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

beforeEach(() => {
  window.history.pushState({}, '', '/');
  window.localStorage.clear();
  window.sessionStorage.clear();
  mockMatchMedia(false);
  vi.mocked(api.login).mockReset();
  vi.mocked(api.getInventory).mockResolvedValue([]);
  vi.mocked(api.getOrders).mockResolvedValue([]);
  vi.mocked(api.getDeliveries).mockResolvedValue([]);
  vi.mocked(api.listCommits).mockResolvedValue([]);
  vi.mocked(api.listPending).mockResolvedValue([]);
  vi.mocked(api.getDailySummary).mockResolvedValue({
    date: '2026-11-30',
    orders: 0,
    deliveries: 0,
    stockMovements: 0,
    warnings: [],
  });
});

describe('Landing and authentication flow', () => {
  it('opens on the landing screen with login and signup actions', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: /run your shop by voice/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^login$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^sign up$/i })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /primary/i })).not.toBeInTheDocument();
  });

  it('opens the login form and can return to the landing screen', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /^login$/i }));

    expect(await screen.findByRole('heading', { name: /sign in to your account/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/enter email \/ phone/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /back to welcome/i }));
    expect(await screen.findByRole('heading', { name: /run your shop by voice/i })).toBeInTheDocument();
  });

  it('opens the signup form directly from the landing screen', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /^sign up$/i }));

    expect(await screen.findByRole('heading', { name: /welcome to vanivyappar/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/what is your name\?/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/set pin/i)).toBeInTheDocument();
  });

  it('opens the app on Voice Assistant after a successful login', async () => {
    vi.mocked(api.login).mockResolvedValue({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      businessId: 'biz-1',
    });
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /^login$/i }));
    await user.type(screen.getByLabelText(/enter email \/ phone/i), '9999999999');
    await user.type(screen.getByLabelText(/pin/i), '1234');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByRole('heading', { name: /voice assistant/i })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: /primary/i })).toBeInTheDocument();
    expect(api.login).toHaveBeenCalledWith('9999999999', '1234');
    expect(window.location.pathname).toBe('/');
  });
});
