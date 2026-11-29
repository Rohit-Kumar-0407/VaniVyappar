import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import * as api from '../services/api';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/api')>();
  return { ...actual, login: vi.fn() };
});

beforeEach(() => {
  vi.mocked(api.login).mockReset();
});

describe('Login flow', () => {
  it('signs in with phone and PIN and opens the app shell', async () => {
    vi.mocked(api.login).mockResolvedValue({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      businessId: 'biz-1',
    });
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByLabelText(/phone number/i), '9999999999');
    await user.type(screen.getByLabelText(/pin/i), '1234');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => expect(api.login).toHaveBeenCalledWith('9999999999', '1234'));
    expect(await screen.findByRole('navigation', { name: /primary/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /sign in/i })).not.toBeInTheDocument();
  });

  it('shows an error and stays signed out when login fails', async () => {
    vi.mocked(api.login).mockRejectedValue(new Error('Invalid PIN'));
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByLabelText(/phone number/i), '9999999999');
    await user.type(screen.getByLabelText(/pin/i), '0000');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid PIN');
    expect(screen.queryByRole('navigation', { name: /primary/i })).not.toBeInTheDocument();
  });
});
