import type { CommitOut } from '../types/api';

interface CommitSummaryProps {
  commit: CommitOut;
  onUndo?: () => void;
  busy?: boolean;
}

export function CommitSummary({ commit, onUndo, busy = false }: CommitSummaryProps) {
  const undone = Boolean(commit.undoneAt || commit.status === 'undone');
  return (
    <section className="commit-summary" aria-label="Commit summary">
      <div className="section-heading">
        <h2>{undone ? 'Commit undone' : 'Committed'}</h2>
        <p className="muted">Every write is recorded in the activity log.</p>
      </div>
      <dl className="commit-details">
        <div>
          <dt>Commit</dt>
          <dd>{commit.id}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{commit.status ?? (undone ? 'undone' : 'applied')}</dd>
        </div>
        {commit.summary ? (
          <div>
            <dt>Summary</dt>
            <dd>{commit.summary}</dd>
          </div>
        ) : null}
        {commit.createdAt ? (
          <div>
            <dt>Created</dt>
            <dd>{commit.createdAt}</dd>
          </div>
        ) : null}
      </dl>
      {onUndo && !undone ? (
        <button type="button" className="button button--outline" onClick={onUndo} disabled={busy}>
          {busy ? 'Undoing…' : 'Undo commit'}
        </button>
      ) : null}
    </section>
  );
}
