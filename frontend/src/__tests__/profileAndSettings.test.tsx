import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import * as api from '../services/api';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/api')>();
  return {
    ...actual,
    login: vi.fn().mockResolvedValue({
      accessToken: 'test-token',
      refreshToken: 'test-refresh',
      businessId: 'biz-1',
    }),
    getInventory: vi.fn().mockResolvedValue([]),
    getOrders: vi.fn().mockResolvedValue([]),
    getDeliveries: vi.fn().mockResolvedValue([]),
    listCommits: vi.fn().mockResolvedValue([]),
    listPending: vi.fn().mockResolvedValue([]),
    getDailySummary: vi.fn().mockResolvedValue({
      date: '2026-11-30',
      orders: 0,
      deliveries: 0,
      stockMovements: 0,
      warnings: [],
    }),
  };
});

describe('Profile and Settings Functional Flows', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.mocked(api.login).mockResolvedValue({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      businessId: 'biz-1',
    });
    vi.mocked(api.listCommits).mockResolvedValue([]);
    vi.mocked(api.listPending).mockResolvedValue([]);
    vi.mocked(api.getInventory).mockResolvedValue([]);
    vi.mocked(api.getOrders).mockResolvedValue([]);
    vi.mocked(api.getDeliveries).mockResolvedValue([]);
  });

  it('allows opening Profile, editing merchant details, and updating shop name in header', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Click Login on the welcome landing screen
    await user.click(screen.getByRole('button', { name: /^login$/i }));

    // 1. Log in with demo account
    await user.type(screen.getByLabelText(/Enter Email \/ Phone/i), '9999999999');
    await user.type(screen.getByLabelText(/PIN/i), '1234');
    await user.click(screen.getByRole('button', { name: /^Sign in$/i }));

    // Verify on Voice Assistant (or header rendered)
    expect(await screen.findByRole('heading', { name: /Voice Assistant/i })).toBeInTheDocument();

    // 2. Click Profile button in header
    const profileBtn = screen.getByRole('button', { name: /^Profile$/i });
    await user.click(profileBtn);

    // Verify Profile screen is open
    expect(await screen.findByRole('heading', { name: /Merchant Profile/i })).toBeInTheDocument();
    expect(screen.getByText(/Owner Name/i)).toBeInTheDocument();
    expect(screen.getByText(/Mobile Number/i)).toBeInTheDocument();
    expect(screen.getByText(/Gmail \/ Email/i)).toBeInTheDocument();
    expect(screen.getByText(/Type of Shop/i)).toBeInTheDocument();

    // 3. Click Edit Details
    await user.click(screen.getByRole('button', { name: /✎ Edit Details/i }));

    // Edit shop name
    const shopNameInput = screen.getByLabelText(/Shop Name/i);
    await user.clear(shopNameInput);
    await user.type(shopNameInput, 'Aggarwal Super Kirana & Provision');

    // Click Save Profile Changes
    await user.click(screen.getByRole('button', { name: /Save Profile Changes/i }));

    // Verify success toast
    expect(await screen.findByText(/Merchant profile updated successfully!/i)).toBeInTheDocument();

    // Verify shop name updated across the header and profile
    const matchedElements = screen.getAllByText('Aggarwal Super Kirana & Provision');
    expect(matchedElements.length).toBeGreaterThanOrEqual(2);
  });

  it('allows switching to Settings, changing PIN, and updating preferences', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Click Login on the welcome landing screen
    await user.click(screen.getByRole('button', { name: /^login$/i }));

    // Log in
    await user.type(screen.getByLabelText(/Enter Email \/ Phone/i), '9999999999');
    await user.type(screen.getByLabelText(/PIN/i), '1234');
    await user.click(screen.getByRole('button', { name: /^Sign in$/i }));
    await screen.findByRole('heading', { name: /Voice Assistant/i });

    // Open Settings directly from header
    const settingsBtn = screen.getByRole('button', { name: /^Settings$/i });
    await user.click(settingsBtn);

    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByText(/Counter Security & PIN/i)).toBeInTheDocument();

    // Click Change PIN
    await user.click(screen.getByRole('button', { name: /Change PIN/i }));

    // Fill in PIN change form
    await user.type(screen.getByLabelText(/Current 4-Digit PIN/i), '1234');
    await user.type(screen.getByLabelText(/^New 4-Digit PIN/i), '5555');
    await user.type(screen.getByLabelText(/Confirm New PIN/i), '5555');
    await user.click(screen.getByRole('button', { name: /Update PIN/i }));

    // Verify PIN success toast
    expect(await screen.findByText(/Counter PIN updated successfully!/i)).toBeInTheDocument();
  });
});
