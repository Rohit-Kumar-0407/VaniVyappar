import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { MicMode } from '../state/AppContext';
import { startRecording, type RecorderSession } from '../utils/audio';
import { errorMessage } from '../utils/errors';

interface MicButtonProps {
  mode: MicMode;
  onModeChange: (mode: MicMode) => void;
  onAudio: (blob: Blob, filename: string) => Promise<void> | void;
  disabled?: boolean;
  size?: 'normal' | 'large';
  showModeToggle?: boolean;
}

export function MicButton({
  mode,
  onModeChange,
  onAudio,
  disabled = false,
  size = 'large',
  showModeToggle = true,
}: MicButtonProps) {
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startingRef = useRef<Promise<RecorderSession> | null>(null);

  const start = () => {
    if (disabled || busy || startingRef.current) return;
    setError(null);
    startingRef.current = startRecording();
    setRecording(true);
  };

  const stop = async () => {
    const starting = startingRef.current;
    if (!starting) return;
    startingRef.current = null;
    setRecording(false);
    setBusy(true);
    try {
      const session = await starting;
      const result = await session.stop();
      await onAudio(result.blob, result.filename);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    start();
  };

  const handlePointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    void stop();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (!recording) start();
  };

  const handleKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    void stop();
  };

  const label = mode === 'hold' ? 'Hold to record' : 'Record voice note';

  return (
    <div className={`mic-control ${size === 'large' ? 'mic-control--large' : ''}`}>
      {showModeToggle ? (
        <button
          type="button"
          className="mic-mode-toggle"
          aria-label="Recording mode"
          aria-pressed={mode === 'tap'}
          onClick={() => onModeChange(mode === 'hold' ? 'tap' : 'hold')}
          disabled={busy || disabled}
        >
          {mode === 'hold' ? 'Mode: Hold to record' : 'Mode: Tap to record'}
        </button>
      ) : null}

      <div className={`mic-button-wrapper ${recording ? 'mic-button-wrapper--active' : ''}`}>
        {recording ? (
          <>
            <span className="mic-ripple-ring ring-1" aria-hidden="true" />
            <span className="mic-ripple-ring ring-2" aria-hidden="true" />
            <span className="mic-ripple-ring ring-3" aria-hidden="true" />
          </>
        ) : null}

        <button
          type="button"
          data-testid="mic-button"
          className={`mic-button ${size === 'large' ? 'mic-button--large' : ''}${recording ? ' mic-button--active' : ''}`}
          aria-label={recording ? 'Stop recording' : label}
          disabled={disabled || busy}
          onPointerDown={mode === 'hold' ? handlePointerDown : undefined}
          onPointerUp={mode === 'hold' ? handlePointerUp : undefined}
          onPointerCancel={mode === 'hold' ? handlePointerUp : undefined}
          onKeyDown={mode === 'hold' ? handleKeyDown : undefined}
          onKeyUp={mode === 'hold' ? handleKeyUp : undefined}
          onClick={
            mode === 'tap'
              ? () => {
                  if (recording) void stop();
                  else start();
                }
              : undefined
          }
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm6-3a6 6 0 0 1-12 0H4a8 8 0 0 0 7 7.94V22h2v-2.06A8 8 0 0 0 20 12h-2Z" />
          </svg>
          <span className="mic-action-label">
            {busy ? 'Processing…' : recording ? 'Listening…' : mode === 'hold' ? 'Hold to speak' : 'Tap to speak'}
          </span>
        </button>
      </div>

      <p className="mic-instruction-subtext">
        {recording
          ? '🔴 Recording active... Release or tap to finish'
          : mode === 'hold'
            ? 'Press and hold while speaking'
            : 'Tap once to start, tap again to finish'}
      </p>

      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
