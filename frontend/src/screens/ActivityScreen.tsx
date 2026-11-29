import { useEffect, useState } from 'react';
import { useApp } from '../state/AppContext';
import * as api from '../services/api';
import type { CommitOut, DailySummary } from '../types/api';
import { errorMessage } from '../utils/errors';

interface ActivityScreenProps {
  onOpenHome: () => void;
}

export function ActivityScreen({ onOpenHome }: ActivityScreenProps) {
  const { cache, setCache, drafts, setDrafts } = useApp();
  const [error, setError] = useState<string | null>(null);
  const [undoing, setUndoing] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    // Business timezone is Asia/Kolkata (see ASSUMPTIONS.md).
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    void Promise.all([
      api.listCommits(50),
      api.listPending('pending'),
      api.getDailySummary(today),
    ])
      .then(([commits, pending, summary]) => {
        if (!active) return;
        setCache('commits', commits);
        setDrafts(pending);
        setCache('daily', summary);
      })
      .catch((cause: unknown) => {
        if (active) setError(errorMessage(cause));
      });
    return () => {
      active = false;
    };
  }, [setCache, setDrafts]);

  async function handleUndo(commit: CommitOut) {
    setUndoing(commit.id);
    setError(null);
    try {
      const result = await api.undoCommit(commit.id);
      const previous = cache.commits ?? [];
      setCache(
        'commits',
        previous.map((item) => (item.id === result.commit.id ? result.commit : item)),
      );
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setUndoing(null);
    }
  }

  const commits = cache.commits ?? [];
  const summary: DailySummary | null = cache.daily;

  return (
    <section className="screen" aria-labelledby="activity-heading">
      <div className="section-heading">
        <h2 id="activity-heading">Activity &amp; audit</h2>
        <p className="muted">Commits, undo history and pending drafts.</p>
      </div>
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}

      {summary ? (
        <section className="panel" aria-label="Daily summary">
          <h3>Daily summary · {summary.date}</h3>
          <div className="stat-grid">
            <div className="stat">
              <span>Orders</span>
              <strong>{summary.orders}</strong>
            </div>
            <div className="stat">
              <span>Deliveries</span>
              <strong>{summary.deliveries}</strong>
            </div>
            <div className="stat">
              <span>Stock movements</span>
              <strong>{summary.stockMovements}</strong>
            </div>
          </div>
          {summary.warnings.length > 0 ? (
            <div className="warning-box" role="status">
              {summary.warnings.map((warning) => (
                <p key={warning}>{warning}</p>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="panel" aria-labelledby="pending-heading">
        <h3 id="pending-heading">Pending review ({drafts.length})</h3>
        {drafts.length === 0 ? (
          <p className="muted">No drafts waiting for review.</p>
        ) : (
          <ul className="list">
            {drafts.map((draft) => (
              <li key={draft.id}>
                <span>{draft.summary ?? 'Untitled draft'}</span>
                <span className="muted">v{draft.version}</span>
                <button type="button" className="button button--outline" onClick={onOpenHome}>
                  Review
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" aria-labelledby="commits-heading">
        <h3 id="commits-heading">Commits</h3>
        {commits.length === 0 ? (
          <p className="muted">No commits recorded yet.</p>
        ) : (
          <ul className="list">
            {commits.map((commit) => {
              const undone = Boolean(commit.undoneAt || commit.status === 'undone');
              return (
                <li key={commit.id}>
                  <div>
                    <span className="mono">{commit.id}</span>
                    <p className="muted">{commit.summary ?? 'No summary'}</p>
                    <p className="muted">
                      {commit.actor ?? 'unknown actor'} · {commit.createdAt ?? 'unknown time'}
                    </p>
                  </div>
                  <div className="list-actions">
                    <span className={`tag${undone ? '' : ' tag--ok'}`}>
                      {undone ? 'undone' : (commit.status ?? 'applied')}
                    </span>
                    {!undone ? (
                      <button
                        type="button"
                        className="button button--ghost"
                        onClick={() => void handleUndo(commit)}
                        disabled={undoing === commit.id}
                      >
                        {undoing === commit.id ? 'Undoing…' : 'Undo'}
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </section>
  );
}
