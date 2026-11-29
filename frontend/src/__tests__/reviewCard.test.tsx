import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ReviewCard } from '../components/ReviewCard';
import type { ReviewField } from '../utils/review';

const fields: ReviewField[] = [
  {
    key: 'customer',
    label: 'Customer',
    state: 'needs_check',
    value: 'Rahul bhai',
    candidates: [
      { value: 'Rahul Sharma', label: 'Rahul Sharma' },
      { value: 'Rahul Verma', label: 'Rahul Verma' },
    ],
    path: 'actions.0.customerId',
  },
  {
    key: 'deliveryDate',
    label: 'Delivery date',
    state: 'blank',
    value: null,
    candidates: [],
    path: 'actions.0.deliveryDate',
  },
  {
    key: 'quantity',
    label: 'Quantity',
    state: 'filled',
    value: '2 carton',
    candidates: [],
  },
];

describe('ReviewCard', () => {
  it('shows the true state of every field and never preselects guessed candidates', async () => {
    const onValueChange = vi.fn();
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(
      <ReviewCard
        fields={fields}
        transcript="Rahul bhai ko 2 carton chawal do"
        onValueChange={onValueChange}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByText('Needs check')).toBeInTheDocument();
    expect(screen.getByText('Blank')).toBeInTheDocument();
    expect(screen.getByText('Filled')).toBeInTheDocument();

    const chips = screen.getAllByRole('button', { name: /^Rahul / });
    expect(chips).toHaveLength(2);
    chips.forEach((chip) => expect(chip).toHaveAttribute('aria-pressed', 'false'));
    expect(onValueChange).not.toHaveBeenCalled();

    await user.click(chips[0]);
    expect(chips[0]).toHaveAttribute('aria-pressed', 'true');
    expect(onValueChange).toHaveBeenCalledWith(fields[0], 'Rahul Sharma');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('writes only when Submit is explicitly tapped', async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(<ReviewCard fields={fields} onSubmit={onSubmit} onValueChange={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
