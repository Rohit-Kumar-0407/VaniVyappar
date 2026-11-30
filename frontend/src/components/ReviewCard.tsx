import { useState } from 'react';
import type { FieldCandidate, FieldState, PendingOut } from '../types/api';
import {
  candidateLabel,
  formatValue,
  type ReviewField,
} from '../utils/review';

interface ReviewCardProps {
  /** Optional draft context; used for its summary only, never auto-selected. */
  draft?: PendingOut | null;
  fields: ReviewField[];
  transcript?: string;
  summary?: string | null;
  warnings?: string[];
  busy?: boolean;
  submitLabel?: string;
  autoConfirmEligible?: boolean;
  onAutoConfirmToggle?: (enabled: boolean) => void;
  onValueChange: (field: ReviewField, value: unknown) => void;
  onSubmit: () => void;
  onReject?: () => void;
}

const stateLabels: Record<FieldState, string> = {
  filled: 'Filled',
  needs_check: 'Needs check',
  blank: 'Blank',
};

function sameValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  try {
    return JSON.stringify(left) === JSON.stringify(right);
  } catch {
    return false;
  }
}

export function ReviewCard({
  draft,
  fields,
  transcript,
  summary,
  warnings = [],
  busy = false,
  submitLabel = 'Submit',
  autoConfirmEligible = false,
  onAutoConfirmToggle,
  onValueChange,
  onSubmit,
  onReject,
}: ReviewCardProps) {
  // Guessed candidates are never preselected: the map starts empty on every review.
  const [selected, setSelected] = useState<Record<string, unknown>>({});
  const displaySummary = summary ?? draft?.summary ?? null;

  function select(field: ReviewField, candidate: FieldCandidate) {
    setSelected((previous) => ({ ...previous, [field.key]: candidate.value }));
    onValueChange(field, candidate.value);
  }

  return (
    <section className="review-card" aria-label="Review draft">
      <div className="section-heading">
        <h2>Review before submit</h2>
        <p className="muted">Nothing is written until you tap Submit.</p>
      </div>
      {transcript ? (
        <blockquote className="transcript">“{transcript}”</blockquote>
      ) : null}
      {displaySummary ? <p className="summary-line">{displaySummary}</p> : null}
      {warnings.length > 0 ? (
        <div className="warning-box" role="status">
          {warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      ) : null}

      <ul className="field-list">
        {fields.map((field) => (
          <li key={field.key} className={`field field--${field.state}`}>
            <div className="field-head">
              <span className="field-label">{field.label}</span>
              <span className={`state-badge state-badge--${field.state}`}>
                {stateLabels[field.state]}
              </span>
            </div>
            <div className="field-value">{formatValue(field.value)}</div>
            {field.hint ? <p className="field-hint">{field.hint}</p> : null}
            {field.state !== 'filled' && field.candidates.length > 0 ? (
              <div className="chips" role="group" aria-label={`${field.label} candidates`}>
                {field.candidates.map((candidate, index) => (
                  <button
                    type="button"
                    key={`${field.key}-${index}`}
                    className="chip"
                    aria-pressed={sameValue(selected[field.key], candidate.value)}
                    onClick={() => select(field, candidate)}
                  >
                    {candidateLabel(candidate)}
                  </button>
                ))}
              </div>
            ) : null}
            {field.state !== 'filled' && field.path ? (
              <label className="manual-value">
                <span>Or enter a value</span>
                <input
                  aria-label={`${field.label} value`}
                  onChange={(event) => onValueChange(field, event.target.value)}
                />
              </label>
            ) : null}
          </li>
        ))}
      </ul>

      <div className="review-actions">
        {onAutoConfirmToggle ? (
          <label className="auto-confirm-toggle">
            <input
              type="checkbox"
              checked={autoConfirmEligible}
              onChange={(event) => onAutoConfirmToggle(event.target.checked)}
            />
            Allow auto-confirm (short orders only)
          </label>
        ) : null}
        {onReject ? (
          <button type="button" className="button button--ghost" onClick={onReject} disabled={busy}>
            Reject draft
          </button>
        ) : null}
        <button type="button" className="button button--primary" onClick={onSubmit} disabled={busy}>
          {submitLabel}
        </button>
      </div>
    </section>
  );
}
