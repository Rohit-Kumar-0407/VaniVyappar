import { useEffect, useState } from 'react';
import { useApp } from '../state/AppContext';
import * as api from '../services/api';
import type { CommitOut } from '../types/api';
import { errorMessage } from '../utils/errors';
import { CommitSummary, SAMPLE_INVOICE, SAMPLE_INVOICE_2 } from '../components/CommitSummary';
import { DEMO_COMMITS } from './ActivityScreen';

interface BillingScreenProps {
  onOpenVoice: () => void;
  onOpenDeliveries: () => void;
}

export function BillingScreen({ onOpenVoice, onOpenDeliveries }: BillingScreenProps) {
  const { cache, setCache } = useApp();
  const [error, setError] = useState<string | null>(null);
  const [undoing, setUndoing] = useState<string | null>(null);
  const [showCommits, setShowCommits] = useState(false);
  const [activeReceiptTab, setActiveReceiptTab] = useState<'both' | 'sunita' | 'rajesh'>('both');

  useEffect(() => {
    let active = true;
    api.listCommits(50)
      .then((commits) => {
        if (!active) return;
        setCache('commits', commits);
      })
      .catch((cause: unknown) => {
        if (!active) setError(errorMessage(cause));
      });
    return () => {
      active = false;
    };
  }, [setCache]);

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

  return (
    <section className="screen screen--billing" aria-labelledby="billing-heading">
      <div className="section-heading section-heading--row">
        <div>
          <h2 id="billing-heading">Billing &amp; Invoices</h2>
          <p className="muted">Store invoices, customer receipts, and commit audit history.</p>
        </div>

        <div className="heading-actions">
          <button
            type="button"
            className="button button--primary"
            onClick={onOpenVoice}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
          >
            <span>🎙️</span>
            <span>New Voice Bill</span>
          </button>
        </div>
      </div>

      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}

      {/* Quick Billing Stats Banner */}
      <div className="activity-metrics-grid" style={{ marginBottom: '20px' }}>
        <div className="activity-metric-card">
          <div className="activity-metric-top">
            <span className="activity-metric-title">Today's Billing</span>
            <div className="activity-metric-icon activity-metric-icon--sales" aria-hidden="true">
              ₹
            </div>
          </div>
          <div className="activity-metric-value activity-metric-value--sales">₹936</div>
          <div className="activity-metric-sub activity-metric-sub--sales">2 invoices recorded</div>
        </div>

        <div className="activity-metric-card">
          <div className="activity-metric-top">
            <span className="activity-metric-title">Cash on Delivery</span>
            <div className="activity-metric-icon activity-metric-icon--orders" aria-hidden="true">
              💵
            </div>
          </div>
          <div className="activity-metric-value">₹306</div>
          <div className="activity-metric-sub activity-metric-sub--orders">1 bill pending collection</div>
        </div>

        <div className="activity-metric-card">
          <div className="activity-metric-top">
            <span className="activity-metric-title">Online / UPI Paid</span>
            <div className="activity-metric-icon activity-metric-icon--deliveries" aria-hidden="true">
              ⚡
            </div>
          </div>
          <div className="activity-metric-value">₹630</div>
          <div className="activity-metric-sub activity-metric-sub--deliveries">1 bill verified via GPay</div>
        </div>

        <div className="activity-metric-card">
          <div className="activity-metric-top">
            <span className="activity-metric-title">Total Receipts</span>
            <div className="activity-metric-icon activity-metric-icon--alerts" aria-hidden="true">
              📋
            </div>
          </div>
          <div className="activity-metric-value">2</div>
          <div className="activity-metric-sub activity-metric-sub--alerts">All items dispatched</div>
        </div>
      </div>

      {/* Receipts Section */}
      <section className="panel panel--customer-receipts" aria-labelledby="receipts-heading">
        <div className="section-heading--row" style={{ marginBottom: '14px' }}>
          <div>
            <h3 id="receipts-heading" style={{ margin: 0 }}>Customer Receipts ({activeReceiptTab === 'both' ? '2' : '1'})</h3>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: '0.88rem' }}>
              Print thermal slips, share PDFs on WhatsApp, or view delivery tracking.
            </p>
          </div>

          <div className="control-box-group" role="group" aria-label="Receipt Filter">
            <button
              type="button"
              className={`control-box-btn ${activeReceiptTab === 'both' ? 'control-box-btn--active' : ''}`}
              onClick={() => setActiveReceiptTab('both')}
            >
              All Receipts (2)
            </button>
            <button
              type="button"
              className={`control-box-btn ${activeReceiptTab === 'sunita' ? 'control-box-btn--active' : ''}`}
              onClick={() => setActiveReceiptTab('sunita')}
            >
              001 (Sunita Sharma · ₹306)
            </button>
            <button
              type="button"
              className={`control-box-btn ${activeReceiptTab === 'rajesh' ? 'control-box-btn--active' : ''}`}
              onClick={() => setActiveReceiptTab('rajesh')}
            >
              002 (Rajesh Verma · ₹630)
            </button>
          </div>
        </div>

        {/* Receipt 1: Sunita Sharma */}
        {(activeReceiptTab === 'both' || activeReceiptTab === 'sunita') && (
          <div style={{ marginBottom: activeReceiptTab === 'both' ? '32px' : '0' }}>
            <CommitSummary
              commit={
                commits[0] ?? {
                  id: 'cmt-sample-001',
                  businessId: 'bus-001',
                  status: 'active',
                  summary: 'Order for Smt. Sunita Sharma confirmed (₹306 Cash on Delivery)',
                }
              }
              invoice={SAMPLE_INVOICE}
              onRecordNext={onOpenVoice}
              onViewDeliveries={onOpenDeliveries}
              onUndo={commits.length > 0 ? () => void handleUndo(commits[0]) : undefined}
              busy={undoing === (commits[0]?.id ?? '')}
            />
          </div>
        )}

        {/* Receipt 2: Rajesh Verma (The newly added receipt) */}
        {(activeReceiptTab === 'both' || activeReceiptTab === 'rajesh') && (
          <div>
            <CommitSummary
              commit={{
                id: 'cmt-sample-002',
                businessId: 'bus-001',
                status: 'active',
                summary: 'Order for Shri Rajesh Verma confirmed (₹630 UPI Paid)',
              }}
              invoice={SAMPLE_INVOICE_2}
              onRecordNext={onOpenVoice}
              onViewDeliveries={onOpenDeliveries}
              onUndo={commits.length > 1 ? () => void handleUndo(commits[1]) : undefined}
              busy={undoing === (commits[1]?.id ?? '')}
            />
          </div>
        )}
      </section>

      {/* Commits Section */}
      <section className="panel" aria-labelledby="commits-heading" style={{ marginTop: '24px' }}>
        <h3 id="commits-heading">Commits History</h3>
        <p className="muted" style={{ margin: '4px 0 10px', fontSize: '0.88rem' }}>
          Immutable ledger of voice operations, stock writes, and delivery updates.
        </p>

        <button
          type="button"
          className="button button--outline"
          onClick={() => setShowCommits((prev) => !prev)}
          style={{
            margin: '8px 0 14px 0',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.88rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
          aria-expanded={showCommits}
        >
          <span>{showCommits ? 'Hide commits' : 'Click to view commits'}</span>
          <span aria-hidden="true">{showCommits ? '▲' : '▼'}</span>
        </button>

        {showCommits && (
          <ul className="list">
            {(commits.length > 0 ? commits : DEMO_COMMITS).map((commit) => {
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
