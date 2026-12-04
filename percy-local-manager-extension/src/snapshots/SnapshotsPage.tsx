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

export function SnapshotsPage() {
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const { token, hasToken, isLoading: isTokenLoading } = useToken();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingSnapshot, setEditingSnapshot] = useState<Snapshot | null>(null);
  // Slot (after the action bar) where the build progress card is rendered.
  const [progressHost, setProgressHost] = useState<HTMLDivElement | null>(null);

  async function refresh() {
    setLoading(true);

    try {
      const data = await getSnapshots();
      setSnapshots(data);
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
    } catch (error) {
      console.error('Failed to delete snapshot:', error);
    } finally {
      setDeletingId(null);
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
                    onDelete={handleDelete}
                    onEdit={setEditingSnapshot}
                  />
                ))}
              </tbody>
            </table>
          </div>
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