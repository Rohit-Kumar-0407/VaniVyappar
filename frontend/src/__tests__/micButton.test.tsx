import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MicButton } from '../components/MicButton';

describe('MicButton', () => {
  it('toggles between hold and tap recording modes', async () => {
    const onModeChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <MicButton mode="hold" onModeChange={onModeChange} onAudio={vi.fn()} />,
    );

    expect(screen.getByRole('button', { name: 'Recording mode' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByTestId('mic-button')).toHaveAttribute('aria-label', 'Hold to record');

    await user.click(screen.getByRole('button', { name: 'Recording mode' }));
    expect(onModeChange).toHaveBeenCalledWith('tap');

    rerender(<MicButton mode="tap" onModeChange={onModeChange} onAudio={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Recording mode' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('mic-button')).toHaveAttribute('aria-label', 'Record voice note');
    expect(screen.getByText('Mode: Tap to record')).toBeInTheDocument();
  });
});
