import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CommitSummary } from '../components/CommitSummary';
import { MicButton } from '../components/MicButton';
import { ReviewCard } from '../components/ReviewCard';
import { useApp } from '../state/AppContext';
import * as api from '../services/api';
import type { LanguageHint, Mode, PipelineResponse } from '../types/api';
import { errorMessage } from '../utils/errors';
import { applyPatches, buildReviewFields, formatValue, type ReviewField } from '../utils/review';

export function HomeScreen() {
  const {
    drafts,
    upsertDraft,
    removeDraft,
    lastCommit,
    setLastCommit,
    preferences,
    setPreferences,
  } = useApp();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pipeline, setPipeline] = useState<PipelineResponse | null>(null);
  const [edits, setEdits] = useState<Record<string, unknown>>({});
  const [autoConfirmEligible, setAutoConfirmEligible] = useState(false);
  const [showTypedInput, setShowTypedInput] = useState(false);
  const [micPermission, setMicPermission] = useState<'prompt' | 'granted' | 'denied' | 'unknown'>('unknown');
  const [showMicPrompt, setShowMicPrompt] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function checkMicPermission() {
      try {
        const alreadyPrompted = window.sessionStorage.getItem('vanivyappar.mic_prompted');
        if (alreadyPrompted === 'true') {
          return;
        }

        if (navigator.permissions && typeof navigator.permissions.query === 'function') {
          const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
          if (!isMounted) return;
          setMicPermission(status.state as 'prompt' | 'granted' | 'denied');
          if (status.state === 'prompt') {
            setShowMicPrompt(true);
          }
          status.onchange = () => {
            if (isMounted) {
              setMicPermission(status.state as 'prompt' | 'granted' | 'denied');
              if (status.state === 'granted') setShowMicPrompt(false);
            }
          };
        } else {
          if (isMounted) setShowMicPrompt(true);
        }
      } catch {
        if (isMounted && window.sessionStorage.getItem('vanivyappar.mic_prompted') !== 'true') {
          setShowMicPrompt(true);
        }
      }
    }

    void checkMicPermission();
    return () => {
      isMounted = false;
    };
  }, []);

  async function handleRequestPermission() {
    try {
      if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
        setMicPermission('granted');
        setShowMicPrompt(false);
        window.sessionStorage.setItem('vanivyappar.mic_prompted', 'true');
      } else {
        setShowMicPrompt(false);
      }
    } catch {
      setMicPermission('denied');
      setShowMicPrompt(false);
      window.sessionStorage.setItem('vanivyappar.mic_prompted', 'true');
    }
  }

  const activeDraft = drafts.find((draft) => draft.status === 'pending') ?? drafts[0] ?? null;
  const fields = useMemo(
    () => buildReviewFields(activeDraft, pipeline?.parse ?? null),
    [activeDraft, pipeline?.parse],
  );

  async function runPipeline(task: Promise<PipelineResponse>) {
    setBusy(true);
    setError(null);
    try {
      const result = await task;
      setPipeline(result);
      setEdits({});
      if (result.pending) upsertDraft(result.pending);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function handleTextSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (text.trim() === '') return;
    void runPipeline(
      api.sendText({
        text: text.trim(),
        mode: preferences.pipelineMode,
        languageHint: preferences.languageHint,
        autoConfirmEligible,
      }),
    );
  }

  function handleAudio(blob: Blob, filename: string) {
    return runPipeline(
      api.sendVoice({
        audio: blob,
        filename,
        mode: preferences.pipelineMode,
        languageHint: preferences.languageHint,
        autoConfirmEligible,
      }),
    );
  }

  function handleValueChange(field: ReviewField, value: unknown) {
    const path = field.path;
    if (!path) return;
    setEdits((previous) => ({ ...previous, [path]: value }));
  }

  async function handleSubmitDraft() {
    if (!activeDraft) return;
    setBusy(true);
    setError(null);
    try {
      let draft = activeDraft;
      if (Object.keys(edits).length > 0) {
        draft = await api.patchPending(draft.id, {
          expectedVersion: draft.version,
          payload: applyPatches(draft.payload, edits),
          summary: draft.summary ?? undefined,
        });
        upsertDraft(draft);
      }
      const result = await api.confirmPending(draft.id);
      removeDraft(draft.id);
      setEdits({});
      setLastCommit(result.commit);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleReject() {
    if (!activeDraft) return;
    setBusy(true);
    setError(null);
    try {
      await api.rejectPending(activeDraft.id);
      removeDraft(activeDraft.id);
      setEdits({});
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleUndo() {
    if (!lastCommit) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.undoCommit(lastCommit.id);
      setLastCommit(result.commit);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="screen screen--home" aria-labelledby="voice-assistant-heading">
      {/* Microphone Permission Request Modal */}
      {showMicPrompt ? (
        <div className="mic-permission-overlay" role="dialog" aria-modal="true" aria-labelledby="mic-permission-title">
          <div className="mic-permission-card">
            <div className="mic-permission-icon-wrap" aria-hidden="true">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" y1="19" x2="12" y2="22" />
              </svg>
            </div>
            <h3 id="mic-permission-title">Allow Microphone Access</h3>
            <p className="mic-permission-text">
              VaniVyappar uses your voice to record orders, update stock, and manage your shop hands-free in Hindi, Hinglish, or English.
            </p>
            <div className="mic-permission-actions">
              <button
                type="button"
                className="button button--primary mic-allow-btn"
                onClick={handleRequestPermission}
              >
                🎙️ Allow Microphone Access
              </button>
              <button
                type="button"
                className="button button--ghost mic-dismiss-btn"
                onClick={() => {
                  setShowMicPrompt(false);
                  window.sessionStorage.setItem('vanivyappar.mic_prompted', 'true');
                }}
              >
                Not Now
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}

      <div className="voice-assistant-column">
        {/* Top Controls: Order Type on left, Choose Language on right, with rounded boxes */}
        <div className="voice-side-by-side-bar">
          <div className="control-side-group">
            <span className="control-side-label">Order Type</span>
            <div className="control-box-group" role="group" aria-label="Order Type">
              <button
                type="button"
                className={`control-box-btn ${preferences.pipelineMode === 'short' ? 'control-box-btn--active' : ''}`}
                onClick={() => setPreferences({ pipelineMode: 'short' })}
                title="Fast single-step command mode"
              >
                ⚡ Short Order
              </button>
              <button
                type="button"
                className={`control-box-btn ${preferences.pipelineMode === 'large' ? 'control-box-btn--active' : ''}`}
                onClick={() => setPreferences({ pipelineMode: 'large' })}
                title="Multi-operation or bulk instruction mode"
              >
                📦 Large Order
              </button>
            </div>
          </div>

          <div className="control-side-group">
            <span className="control-side-label">Choose Language</span>
            <div className="control-box-group" role="group" aria-label="Choose Language">
              {(
                [
                  { id: 'hi_en', label: 'Hinglish' },
                  { id: 'hi', label: 'हिंदी' },
                  { id: 'en', label: 'English' },
                ] as const
              ).map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  className={`control-box-btn ${preferences.languageHint === lang.id ? 'control-box-btn--active' : ''}`}
                  onClick={() => setPreferences({ languageHint: lang.id as LanguageHint })}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Dedicated Voice Assistant Card with Big Mic */}
        <div className="voice-assistant-card">
          <div className="voice-card-header">
            <span className="voice-indicator-dot" aria-hidden="true" />
            <h2 id="voice-assistant-heading" className="voice-card-title">
              Voice Assistant
            </h2>
          </div>

          <p className="voice-card-description">
            Speak natural operations in Hindi, Hinglish or English. Operations will be verified before saving.
          </p>

          <div className="voice-mic-stage">
            <MicButton
              mode={preferences.micMode}
              onModeChange={(micMode) => setPreferences({ micMode })}
              onAudio={handleAudio}
              disabled={busy}
              size="large"
              showModeToggle={false}
            />
          </div>

          {/* Quick Voice Hints */}
          <div className="voice-hints">
            <span className="voice-hints-label">Try saying:</span>
            <div className="voice-hints-list">
              <span className="voice-hint-chip">"Add 50 bags sugar to inventory"</span>
              <span className="voice-hint-chip">"Sharmaji ko 20 packet tel bhejo"</span>
              <span className="voice-hint-chip">"Delivery schedule kal subah 11 baje"</span>
            </div>
          </div>
        </div>

        {/* Collapsible Typing Fallback for Shopkeeper */}
        <div className="typing-fallback-container">
          <button
            type="button"
            className="typing-toggle-btn"
            onClick={() => setShowTypedInput((prev) => !prev)}
            aria-expanded={showTypedInput}
          >
            <span className="typing-toggle-content">
              <svg
                className="keyboard-icon"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="2" y="4" width="20" height="16" rx="2.5" />
                <path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M6 12h.01M10 12h.01M14 12h.01M18 12h.01M7 16h10" />
              </svg>
              <span>{showTypedInput ? 'Hide typed instruction' : 'Type instruction instead'}</span>
            </span>
            <span className="toggle-chevron" aria-hidden="true">{showTypedInput ? '▲' : '▼'}</span>
          </button>

          {showTypedInput && (
            <form className="panel typed-panel-embedded" onSubmit={handleTextSubmit}>
              <label htmlFor="typed-instruction">Type instruction in Hindi, Hinglish or English</label>
              <textarea
                id="typed-instruction"
                rows={3}
                value={text}
                placeholder="e.g. Rahul bhai ko 2 carton chawal do aur kal 11 baje tak deliver karo"
                onChange={(event) => setText(event.target.value)}
              />

              <div className="typed-actions-row">
                <label className="checkbox-row" style={{ margin: 0 }}>
                  <input
                    type="checkbox"
                    checked={autoConfirmEligible}
                    onChange={(event) => setAutoConfirmEligible(event.target.checked)}
                  />
                  <span>Short-mode auto-confirm eligible</span>
                </label>
                <button
                  className="button button--green"
                  type="submit"
                  disabled={busy || text.trim() === ''}
                >
                  {busy ? 'Parsing...' : 'Parse Text'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Parsed Result / Transcript */}
        {pipeline ? (
          <section className="panel voice-pipeline-result" aria-label="Pipeline result">
            <div className="transcript-header">
              <span className="badge badge--green">Transcribed Voice</span>
            </div>
            <p className="transcript-quote">"{pipeline.transcript}"</p>
            {pipeline.pending ? null : (
              <>
                <h3 className="result-subheading">Read-only result</h3>
                <pre className="result-block">{formatValue(pipeline.results)}</pre>
              </>
            )}
          </section>
        ) : null}

        {/* Review Card for editable draft verification */}
        {activeDraft ? (
          <ReviewCard
            fields={fields}
            transcript={pipeline?.transcript}
            summary={activeDraft.summary}
            warnings={pipeline?.warnings ?? []}
            busy={busy}
            onValueChange={handleValueChange}
            onSubmit={() => void handleSubmitDraft()}
            onReject={() => void handleReject()}
          />
        ) : null}

        {/* Confirmation Summary with Undo */}
        {lastCommit ? (
          <CommitSummary
            commit={lastCommit}
            busy={busy}
            onUndo={() => void handleUndo()}
            onRecordNext={() => setLastCommit(null)}
          />
        ) : null}
      </div>
    </section>
  );
}
