import { nowIso } from '../utils.js';
import { logAudit } from './audit.js';
import { parseActions } from './parseActions.js';
import { createPending, pendingOut } from './pending.js';

/**
 * Text and voice share exactly one pipeline after transcription.
 * ML is called through its HTTP client only; every business decision is deterministic here.
 */
export async function runTextPipeline({
  repo, mlClient, cfg, businessId, text, language,
  source = 'text', mode = 'large', autoConfirmEligible = false, actor = null,
}) {
  const transcript = await repo.addTranscript({
    businessId,
    text,
    language,
    source,
    mode,
    parse: null,
    warnings: [],
    createdAt: nowIso(),
  });
  await logAudit(repo, null, {
    businessId,
    action: 'transcript',
    entityType: 'transcript',
    entityId: transcript.id,
    after: { text, language, source, mode },
    actor,
  });

  const parse = await mlClient.parse({ text, language });
  const resolved = await parseActions({ repo, businessId, parse, config: cfg });
  await repo.updateTranscript(businessId, transcript.id, { parse, warnings: resolved.warnings });

  let pending = null;
  if (resolved.mutating) {
    const payload = {
      actions: resolved.actions,
      language: parse.language ?? language,
      notes: null,
    };
    const draft = await createPending(repo, null, {
      businessId,
      payload,
      mode,
      transcriptId: transcript.id,
      autoConfirmEligible,
      cfg,
    });
    pending = pendingOut(draft);
    await logAudit(repo, null, {
      businessId,
      action: 'draft',
      entityType: 'pending_action',
      entityId: draft.id,
      after: { payload, warnings: resolved.warnings, mode },
      actor,
      transcriptId: transcript.id,
    });
  }

  return {
    transcriptId: transcript.id,
    transcript: text,
    language: parse.language ?? language,
    parse,
    pending,
    results: resolved.results.length ? resolved.results : null,
    warnings: resolved.warnings,
  };
}
