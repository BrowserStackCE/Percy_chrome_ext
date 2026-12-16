import { useState } from 'react';
import {
  DEFAULT_SNAPSHOT_WIDTHS,
} from '../../../go-backend/internal/runtime/runnerjs/src/snapshotConstants.js';
import type { SnapshotStepOptions } from '../types/workflow';
import {
  draftFromStep,
  parseDraft,
  SnapshotOptionsFields,
  type SnapshotOptionsDraft,
} from './SnapshotOptionsFields';

interface BulkSnapshotOptionsPanelProps {
  selectedCount: number;
  requireWidths?: boolean;
  onApply: (options: SnapshotStepOptions | undefined, draft: SnapshotOptionsDraft) => void | Promise<void>;
  onClose: () => void;
}

export function BulkSnapshotOptionsPanel({
  selectedCount,
  requireWidths = false,
  onApply,
  onClose,
}: BulkSnapshotOptionsPanelProps) {
  const [draft, setDraft] = useState(() =>
    draftFromStep(0, { widths: [...DEFAULT_SNAPSHOT_WIDTHS] }),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function apply() {
    const parsed = parseDraft({ ...draft, waitSeconds: '0' });
    if ('error' in parsed) {
      setError(parsed.error);
      return;
    }
    if (requireWidths && !parsed.options?.widths?.length) {
      setError('At least one width is required for queued snapshots.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onApply(parsed.options, draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bulk-options-panel" aria-label="Bulk advanced options">
      <div>
        <h3>Advanced options for {selectedCount} selected</h3>
        <p>These values replace the advanced options on each selected snapshot. Capture names and wait times are unchanged.</p>
      </div>
      <SnapshotOptionsFields
        idPrefix="bulk-snapshot"
        value={draft}
        onChange={setDraft}
        includeWait={false}
      />
      {error && <p className="message message--error" role="alert">{error}</p>}
      <div className="bulk-options-panel__actions">
        <button type="button" className="button button--secondary" onClick={onClose} disabled={saving}>
          Cancel
        </button>
        <button type="button" className="button button--primary" onClick={apply} disabled={saving}>
          {saving ? 'Applying…' : 'Apply to selected'}
        </button>
      </div>
    </section>
  );
}
