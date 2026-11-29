import { useMemo, useState, type FormEvent } from 'react';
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
    <section className="screen" aria-labelledby="home-heading">
      <div className="section-heading">
        <h2 id="home-heading">Speak or type an instruction</h2>
        <p className="muted">
          Audio goes to the backend for transcription; parsing is backend-side only. No spoken replies.
        </p>
      </div>

      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}

      <div className="capture-grid">
        <div className="panel mic-panel">
          <MicButton
            mode={preferences.micMode}
            onModeChange={(micMode) => setPreferences({ micMode })}
            onAudio={handleAudio}
            disabled={busy}
          />
          <p className="hint">
            In hold mode, press and hold; in tap mode, tap once to start and once to stop.
          </p>
        </div>

        <form className="panel typed-panel" onSubmit={handleTextSubmit}>
          <label htmlFor="typed-instruction">Typed text fallback</label>
          <textarea
            id="typed-instruction"
            rows={4}
            value={text}
            placeholder="e.g. Rahul bhai ko 2 carton chawal do"
            onChange={(event) => setText(event.target.value)}
          />
          <div className="field-row">
            <label htmlFor="pipeline-mode">Mode</label>
            <select
              id="pipeline-mode"
              value={preferences.pipelineMode}
              onChange={(event) =>
                setPreferences({ pipelineMode: event.target.value as Mode })
              }
            >
              <option value="large">Large</option>
              <option value="short">Short</option>
            </select>
            <label htmlFor="language-hint">Language</label>
            <select
              id="language-hint"
              value={preferences.languageHint}
              onChange={(event) =>
                setPreferences({ languageHint: event.target.value as LanguageHint })
              }
            >
              <option value="hi_en">Hinglish</option>
              <option value="hi">Hindi</option>
              <option value="en">English</option>
            </select>
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={autoConfirmEligible}
              onChange={(event) => setAutoConfirmEligible(event.target.checked)}
            />
            <span>Short-mode auto-confirm eligible (backend decides; no local auto-write)</span>
          </label>
          <button className="button button--green" type="submit" disabled={busy || text.trim() === ''}>
            Parse text
          </button>
        </form>
      </div>

      {pipeline ? (
        <section className="panel" aria-label="Pipeline result">
          <h3>Transcript</h3>
          <p>{pipeline.transcript}</p>
          {pipeline.pending ? null : (
            <>
              <h3>Read-only result</h3>
              <pre className="result-block">{formatValue(pipeline.results)}</pre>
            </>
          )}
        </section>
      ) : null}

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

      {lastCommit ? (
        <CommitSummary commit={lastCommit} busy={busy} onUndo={() => void handleUndo()} />
      ) : null}
    </section>
  );
}
