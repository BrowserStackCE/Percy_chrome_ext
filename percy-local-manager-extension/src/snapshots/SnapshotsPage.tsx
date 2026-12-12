import { useEffect, useState } from 'react';
import {
  deleteSnapshot,
  getSnapshots,
} from '../services/backendApi';
import { SnapshotRow } from '../components/SnapshotRow';
import { FinalizeBuildPanel } from '../components/FinalizeBuildPanel';
import { ClearSnapshotsButton } from '../components/ClearSnapshotsButton';
import { BrandMark } from '../components/BrandMark';
import type { Snapshot } from '../types';
import { EditSnapshotPanel } from '../components/EditSnapshotPanel';
import { TokenRequiredNotice } from '../components/TokenRequiredNotice';
import { useToken } from '../hooks/useToken';
import { WorkflowRunsSection } from '../components/WorkflowRunsSection';
import { BulkSnapshotOptionsPanel } from '../components/BulkSnapshotOptionsPanel';
import { updateSnapshot } from '../services/backendApi';
import type { SnapshotOptionsDraft } from '../components/SnapshotOptionsFields';
import type { SnapshotStepOptions } from '../types/workflow';

export function SnapshotsPage() {
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const { token, hasToken, isLoading: isTokenLoading } = useToken();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingSnapshot, setEditingSnapshot] = useState<Snapshot | null>(null);
  const [selectedSnapshotIds, setSelectedSnapshotIds] = useState<string[]>([]);
  const [showBulkOptions, setShowBulkOptions] = useState(false);
  const [bulkMessage, setBulkMessage] = useState<string | null>(null);
  // Slot (after the action bar) where the build progress card is rendered.
  const [progressHost, setProgressHost] = useState<HTMLDivElement | null>(null);

  async function refresh() {
    setLoading(true);

    try {
      const data = await getSnapshots();
      setSnapshots(data);
      setSelectedSnapshotIds((current) =>
        current.filter((id) => data.some((snapshot) => snapshot.id === id)),
      );
    } catch (error) {
      console.error('Failed to load snapshots:', error);
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);

    try {
      await deleteSnapshot(id);

      setSnapshots((current) =>
        current.filter((snapshot) => snapshot.id !== id)
      );
      setSelectedSnapshotIds((current) => current.filter((selectedId) => selectedId !== id));
    } catch (error) {
      console.error('Failed to delete snapshot:', error);
    } finally {
      setDeletingId(null);
    }
  }

  async function applyBulkOptions(options: SnapshotStepOptions | undefined, draft: SnapshotOptionsDraft) {
    const ids = [...selectedSnapshotIds];
    if (!ids.length) return;
    const widths = options?.widths;
    if (!widths?.length) throw new Error('At least one width is required for queued snapshots.');
    const parsedMinHeight = draft.minHeight.trim() === '' ? 0 : Number(draft.minHeight);
    if (!Number.isInteger(parsedMinHeight) || parsedMinHeight < 0) {
      throw new Error('Minimum height must be a whole number greater than or equal to zero.');
    }

    const updates = {
      widths,
      minHeight: parsedMinHeight,
      enableJavaScript: draft.enableJavaScript,
      scope: draft.scope.trim(),
      percyCSS: draft.percyCSS.trim(),
    };
    const results = await Promise.allSettled(
      ids.map(async (id) => ({ id, snapshot: await updateSnapshot(id, updates) })),
    );
    const succeeded = results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
    const failedIds = results.flatMap((result, index) => result.status === 'rejected' ? [ids[index]] : []);
    setSnapshots((current) =>
      current.map((snapshot) => succeeded.find((item) => item.id === snapshot.id)?.snapshot ?? snapshot),
    );
    setSelectedSnapshotIds(failedIds);
    if (failedIds.length) {
      setBulkMessage(`Updated ${succeeded.length}; ${failedIds.length} failed. Failed snapshots remain selected.`);
    } else {
      setBulkMessage(`Updated advanced options for ${succeeded.length} snapshots.`);
      setShowBulkOptions(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  return (
    <>
      <div className="topbar">
        <div className="topbar__inner">
          <div className="topbar__brand">
            <BrandMark  />

            <div className="topbar__brand-text">
              <span className="topbar__title">Percy</span>
              <span className="topbar__subtitle">
                Chrome Extension
              </span>
            </div>
          </div>
        </div>
      </div>

      <div
        className="topbar__accent-strip"
        aria-hidden="true"
      />

      <main className="snapshots-page">
        <div className="page-header">
          <div>
            <h1>Snapshot Queue</h1>
            <p>
              Review what's captured before you finalize a Percy build.
            </p>
          </div>

          <div className="stat-pill">
            <span className="stat-pill__value">
              {loading ? '—' : snapshots.length}
            </span>

            <span className="stat-pill__label">
              Queued
            </span>
          </div>
        </div>

        {loading && (
          <div className="loading-state">
            Loading snapshots…
          </div>
        )}

        {!loading && snapshots.length === 0 && (
          <div className="empty-state">
            No snapshots queued yet. Capture one from the extension
            popup to get started.
          </div>
        )}

        {!loading && snapshots.length > 0 && (
          <div className="table-wrap">
            <table className="snapshot-table">
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="Select all queued snapshots"
                      checked={snapshots.length > 0 && selectedSnapshotIds.length === snapshots.length}
                      onChange={(event) => setSelectedSnapshotIds(event.target.checked
                        ? snapshots.flatMap((snapshot) => snapshot.id ? [snapshot.id] : [])
                        : [])}
                    />
                  </th>
                  <th>Name</th>
                  <th>URL</th>
                  <th>Widths</th>
                  <th>Min Height</th>
                  <th>Options</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {snapshots.map((snapshot) => (
                  <SnapshotRow
                    key={snapshot.id}
                    snapshot={snapshot}
                    deleting={deletingId === snapshot.id}
                    selected={!!snapshot.id && selectedSnapshotIds.includes(snapshot.id)}
                    onSelect={(id, selected) => setSelectedSnapshotIds((current) =>
                      selected ? [...new Set([...current, id])] : current.filter((item) => item !== id),
                    )}
                    onDelete={handleDelete}
                    onEdit={setEditingSnapshot}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {bulkMessage && (
          <p
            className={`message ${bulkMessage.includes(' failed.') ? 'message--error' : 'message--success'}`}
            role={bulkMessage.includes(' failed.') ? 'alert' : 'status'}
          >
            {bulkMessage}
          </p>
        )}
        {selectedSnapshotIds.length > 0 && (
          <div className="bulk-options-toolbar">
            <span>{selectedSnapshotIds.length} snapshots selected</span>
            <button type="button" className="button button--secondary" onClick={() => {
              setShowBulkOptions((current) => !current);
              setBulkMessage(null);
            }}>
              {showBulkOptions ? 'Hide bulk options' : 'Bulk edit advanced options'}
            </button>
            <button type="button" className="button button--link" onClick={() => {
              setSelectedSnapshotIds([]);
              setShowBulkOptions(false);
            }}>
              Clear selection
            </button>
          </div>
        )}
        {showBulkOptions && selectedSnapshotIds.length > 0 && (
          <BulkSnapshotOptionsPanel
            key={selectedSnapshotIds.join(',')}
            selectedCount={selectedSnapshotIds.length}
            requireWidths
            onApply={applyBulkOptions}
            onClose={() => setShowBulkOptions(false)}
          />
        )}

        {!isTokenLoading && !hasToken && (
          <TokenRequiredNotice message="A Percy token is required to finalize a build. Click the ⚙ icon in the Percy extension popup to set it." />
        )}

        <div className="page-actions">
          <ClearSnapshotsButton
            disabled={snapshots.length === 0}
            onCleared={refresh}
          />

          <FinalizeBuildPanel
            token={token}
            disabled={
              snapshots.length === 0 ||
              !hasToken
            }
            onFinalized={refresh}
            progressHost={progressHost}
          />
        </div>

        <div className="build-progress-slot" ref={setProgressHost} />

        <WorkflowRunsSection token={token} hasToken={hasToken} busy={false} />
      </main>
      {editingSnapshot && (
        <EditSnapshotPanel
          snapshot={editingSnapshot}
          onClose={() => setEditingSnapshot(null)}
          onSaved={(updatedSnapshot) => {
            setSnapshots((current) =>
              current.map((snapshot) =>
                snapshot.id === updatedSnapshot.id
                  ? updatedSnapshot
                  : snapshot
              )
            );
          }}
        />
      )}
    </>
  );
}