import { useMemo } from 'react';
import {
  Database,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { Card } from '../ui/index.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { computeSyncStats } from '../../utils/helpers.js';

export default function SyncOverview() {
  const { transactions, isOnline, isSyncing, syncNow, showToast } = useApp();
  const apiBase = import.meta.env.VITE_API_BASE_URL;

  const stats = useMemo(() => computeSyncStats(transactions), [transactions]);

  async function handleSyncNow() {
    if (!isOnline) {
      showToast('You are offline. Records will sync once connectivity returns.', 'warning');
      return;
    }
    if (!apiBase) {
      showToast('Backend API not configured. Set VITE_API_BASE_URL in .env.local.', 'warning');
      return;
    }
    const result = await syncNow();
    if (result.skipped === 'no-api') {
      showToast('Backend API not configured.', 'warning');
    } else if (result.skipped === 'offline') {
      showToast('Offline — sync skipped.', 'warning');
    } else {
      showToast(
        `Sync complete: ${result.synced} synced, ${result.failed} failed.`,
        result.failed > 0 ? 'warning' : 'success'
      );
    }
  }

  return (
    <section aria-label="Record Synchronization Overview">
      <Card className="p-5 space-y-4">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ backgroundColor: '#DCE9DF' }}
            >
              <Database size={16} style={{ color: '#173F35' }} />
            </div>
            <div>
              <h3 className="text-sm font-semibold" style={{ color: '#29332F' }}>
                Record Synchronization Overview
              </h3>
              <p className="text-xs" style={{ color: '#64716A' }}>
                IndexedDB local persistence and backend confirmation status
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isOnline && (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
                style={{ backgroundColor: '#FEF3C7', color: '#92400E' }}
              >
                <WifiOff size={12} />
                Offline — Sync paused
              </span>
            )}
            {isOnline && apiBase && (stats.pending > 0 || stats.failed > 0) && (
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all disabled:opacity-50"
                style={{ backgroundColor: '#173F35', color: '#FFFFFF' }}
              >
                <RefreshCw size={13} className={isSyncing ? 'animate-spin' : ''} />
                {isSyncing ? 'Syncing…' : 'Sync Now'}
              </button>
            )}
          </div>
        </div>

        {/* 4 Status Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <SyncMetricTile
            label="Saved Locally"
            value={stats.total}
            icon={Database}
            bg="#F7F5EF"
            color="#173F35"
            sublabel="In IndexedDB"
          />
          <SyncMetricTile
            label="Synced"
            value={stats.synced}
            icon={CheckCircle2}
            bg="#F0FDF4"
            color="#16A34A"
            sublabel={`${stats.syncedPct}% confirmed`}
          />
          <SyncMetricTile
            label="Pending Sync"
            value={stats.pending}
            icon={Clock}
            bg="#FEF3C7"
            color="#D97706"
            sublabel={`${stats.pendingPct}% waiting`}
          />
          <SyncMetricTile
            label="Failed"
            value={stats.failed}
            icon={AlertTriangle}
            bg="#FEF2F2"
            color="#DC2626"
            sublabel={`${stats.failedPct}% needs retry`}
          />
        </div>

        {/* Visual Distribution Bar */}
        <div className="space-y-2">
          <div
            className="w-full h-3 rounded-full overflow-hidden flex"
            style={{ backgroundColor: '#E7E9E5' }}
            role="img"
            aria-label={`Sync distribution: ${stats.synced} synced, ${stats.pending} pending, ${stats.failed} failed`}
          >
            {stats.total > 0 && (
              <>
                {stats.synced > 0 && (
                  <div
                    style={{
                      width: `${(stats.synced / stats.total) * 100}%`,
                      backgroundColor: '#16A34A',
                    }}
                    title={`Synced: ${stats.synced}`}
                  />
                )}
                {stats.pending > 0 && (
                  <div
                    style={{
                      width: `${(stats.pending / stats.total) * 100}%`,
                      backgroundColor: '#D97706',
                    }}
                    title={`Pending: ${stats.pending}`}
                  />
                )}
                {stats.failed > 0 && (
                  <div
                    style={{
                      width: `${(stats.failed / stats.total) * 100}%`,
                      backgroundColor: '#DC2626',
                    }}
                    title={`Failed: ${stats.failed}`}
                  />
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: '#64716A' }}>
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: '#16A34A' }} />
                Synced ({stats.synced})
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: '#D97706' }} />
                Pending ({stats.pending})
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: '#DC2626' }} />
                Failed ({stats.failed})
              </span>
            </div>

            {!isOnline ? (
              <span>Offline mode: backend sync unavailable</span>
            ) : !apiBase ? (
              <span>Backend not configured — local-only storage active</span>
            ) : stats.pending === 0 && stats.failed === 0 ? (
              <span style={{ color: '#16A34A' }}>All local records confirmed by backend</span>
            ) : (
              <span>Pending records stay queued until backend confirms</span>
            )}
          </div>
        </div>
      </Card>
    </section>
  );
}

function SyncMetricTile({ label, value, icon: Icon, bg, color, sublabel }) {
  return (
    <div
      className="rounded-xl p-3.5 border"
      style={{ backgroundColor: bg, borderColor: '#E7E9E5' }}
    >
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-medium" style={{ color: '#64716A' }}>
          {label}
        </span>
        <Icon size={15} style={{ color }} />
      </div>
      <p className="text-xl font-bold" style={{ color: '#29332F' }}>
        {value}
      </p>
      <p className="text-[11px] mt-0.5" style={{ color: '#64716A' }}>
        {sublabel}
      </p>
    </div>
  );
}
