import { useState, type ChangeEvent } from 'react';
import * as api from '../services/api';
import type { ImportError, ImportResult } from '../types/api';
import { errorMessage } from '../utils/errors';

interface ImportProductsScreenProps {
  onBack: () => void;
}

function errorText(error: string | ImportError): string {
  return typeof error === 'string' ? error : `Row ${error.row ?? '?'}: ${error.message}`;
}

export function ImportProductsScreen({ onBack }: ImportProductsScreenProps) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
    setResult(null);
    setError(null);
  }

  async function handleUpload() {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await api.importProducts(file));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="screen" aria-labelledby="import-heading">
      <div className="section-heading section-heading--row">
        <div>
          <h2 id="import-heading">Import products</h2>
          <p className="muted">CSV or XLSX upload; the backend validates every row.</p>
        </div>
        <button type="button" className="button button--ghost" onClick={onBack}>
          Back
        </button>
      </div>
      <div className="panel">
        <label htmlFor="import-file">Product file</label>
        <input id="import-file" type="file" accept=".csv,.xlsx" onChange={handleFile} />
        <button
          type="button"
          className="button button--green"
          onClick={() => void handleUpload()}
          disabled={!file || busy}
        >
          {busy ? 'Uploading…' : 'Upload'}
        </button>
        {error ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : null}
        {result ? (
          <div className="import-result" role="status">
            <p>Created: {result.created}</p>
            <p>Updated: {result.updated}</p>
            <p>Errors: {result.errors.length}</p>
            {result.errors.map((item, index) => (
              <p key={`${index}-${errorText(item)}`} className="alert">
                {errorText(item)}
              </p>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
