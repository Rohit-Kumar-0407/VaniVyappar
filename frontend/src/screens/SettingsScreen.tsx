import type { LanguageHint, Mode } from '../types/api';
import { useApp } from '../state/AppContext';
import type { MicMode } from '../state/AppContext';

interface SettingsScreenProps {
  onBack: () => void;
  onOpenImport: () => void;
}

const apiBase = import.meta.env.VITE_API_BASE ?? 'http://localhost:8000/api';

export function SettingsScreen({ onBack, onOpenImport }: SettingsScreenProps) {
  const { preferences, setPreferences, logout, auth } = useApp();

  return (
    <section className="screen" aria-labelledby="settings-heading">
      <div className="section-heading section-heading--row">
        <div>
          <h2 id="settings-heading">Settings</h2>
          <p className="muted">Web MVP preferences are stored locally in this browser.</p>
        </div>
        <button type="button" className="button button--ghost" onClick={onBack}>
          Back
        </button>
      </div>

      <div className="panel settings-panel">
        <div className="field-row">
          <label htmlFor="settings-mic">Microphone</label>
          <select
            id="settings-mic"
            value={preferences.micMode}
            onChange={(event) => setPreferences({ micMode: event.target.value as MicMode })}
          >
            <option value="hold">Hold to record</option>
            <option value="tap">Tap to record</option>
          </select>
        </div>
        <div className="field-row">
          <label htmlFor="settings-mode">Pipeline mode</label>
          <select
            id="settings-mode"
            value={preferences.pipelineMode}
            onChange={(event) => setPreferences({ pipelineMode: event.target.value as Mode })}
          >
            <option value="large">Large</option>
            <option value="short">Short</option>
          </select>
        </div>
        <div className="field-row">
          <label htmlFor="settings-language">Language hint</label>
          <select
            id="settings-language"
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
        <p className="hint">Backend: {apiBase}</p>
        <p className="hint">Signed in as business {auth.businessId ?? 'unknown'}</p>
        <div className="heading-actions">
          <button type="button" className="button button--outline" onClick={onOpenImport}>
            Import products
          </button>
          <button type="button" className="button button--ghost" onClick={logout}>
            Sign out
          </button>
        </div>
      </div>
      <div className="panel">
        <h3>Privacy &amp; scope</h3>
        <p className="muted">
          Audio leaves this device and is transcribed by the backend via Wispr Flow; it is deleted
          after transcription. There is no voice confirmation or spoken reply, no external LLM,
          and the browser never calls the ML service directly.
        </p>
      </div>
    </section>
  );
}
