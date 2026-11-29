import { useState, useEffect } from 'react';
import { Server, Database, Info, Clock, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { Card } from '../components/ui/index.jsx';
import { checkBackendHealth } from '../services/api.js';

export default function Settings() {
  const { isOnline, isSyncing, pendingSyncCount, showToast, syncNow } = useApp();
  const [syncResult, setSyncResult] = useState(null);
  const [backendStatus, setBackendStatus] = useState('checking'); // 'checking' | 'connected' | 'unreachable' | 'unconfigured'

  const apiBase = import.meta.env.VITE_API_BASE_URL;

  useEffect(() => {
    let active = true;
    async function verifyHealth() {
      if (!apiBase) {
        if (active) setBackendStatus('unconfigured');
        return;
      }
      setBackendStatus('checking');
      const ok = await checkBackendHealth();
      if (active) setBackendStatus(ok ? 'connected' : 'unreachable');
    }
    verifyHealth();
    return () => { active = false; };
  }, [apiBase, isOnline]);

  async function handleSync() {
    try {
      const result = await syncNow();
      setSyncResult(result);
      if (result.skipped === 'no-api') {
        showToast('Backend API not configured. Set VITE_API_BASE_URL.', 'warning');
      } else if (result.skipped === 'offline') {
        showToast('You are offline. Sync will run when online.', 'warning');
      } else {
        showToast(
          `Sync complete: ${result.synced} synced, ${result.failed} failed.`,
          result.failed > 0 ? 'warning' : 'success'
        );
      }
    } catch (err) {
      showToast('Sync failed: ' + err.message, 'error');
    }
  }

  async function handleCheckHealth() {
    if (!apiBase) return;
    setBackendStatus('checking');
    const ok = await checkBackendHealth();
    setBackendStatus(ok ? 'connected' : 'unreachable');
    showToast(ok ? 'Backend is reachable.' : 'Backend is unreachable.', ok ? 'success' : 'warning');
  }

  const backendStatusLabel = {
    checking: 'Checking…',
    connected: 'Connected',
    unreachable: 'Unreachable',
    unconfigured: 'Not configured',
  }[backendStatus];

  const backendStatusColor = {
    checking: '#64716A',
    connected: '#16A34A',
    unreachable: '#DC2626',
    unconfigured: '#DC2626',
  }[backendStatus];

  return (
    <div className="max-w-2xl mx-auto fade-in space-y-6">

      {/* App info */}
      <Card className="p-5 space-y-4">
        <SectionHeader icon={Info} title="About" />
        <div className="space-y-3 text-sm">
          <Row label="Product" value="VoiceFirst Ledger" />
          <Row label="Version" value="1.0.0-beta" />
          <Row label="Build" value="Hackathon Edition" />
          <Row label="Storage" value="IndexedDB (Browser-local)" />
        </div>
      </Card>

      {/* Backend */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <SectionHeader icon={Server} title="Backend Configuration" />
          {apiBase && (
            <button
              onClick={handleCheckHealth}
              className="flex items-center gap-1.5 text-xs font-medium hover:underline"
              style={{ color: '#173F35' }}
            >
              <RefreshCw size={12} />
              Check
            </button>
          )}
        </div>
        <div className="space-y-3 text-sm">
          <Row
            label="API Base URL"
            value={apiBase || 'Not configured'}
            valueStyle={{ color: apiBase ? '#173F35' : '#DC2626' }}
          />
          <Row
            label="Backend Health"
            value={backendStatusLabel}
            valueStyle={{ color: backendStatusColor }}
          />
          <Row
            label="Network"
            value={isOnline ? 'Online' : 'Offline'}
            valueStyle={{ color: isOnline ? '#16A34A' : '#D97706' }}
          />
        </div>
        {!apiBase && (
          <div
            className="rounded-lg p-3 text-xs"
            style={{ backgroundColor: '#FEF3C7', color: '#92400E' }}
          >
            <p className="font-semibold mb-1">How to connect backend:</p>
            <p>Create <code className="bg-white px-1 rounded">frontend/.env.local</code> and add:</p>
            <code className="block mt-1 bg-white px-2 py-1 rounded font-mono">
              VITE_API_BASE_URL=http://localhost:8000
            </code>
          </div>
        )}
      </Card>

      {/* Sync */}
      <Card className="p-5 space-y-4">
        <SectionHeader icon={Clock} title="Data Synchronization" />
        <div className="space-y-3 text-sm">
          <Row label="Pending transactions" value={pendingSyncCount} />
          {syncResult && (
            <>
              <Row label="Last sync: synced" value={syncResult.synced} />
              <Row label="Last sync: failed" value={syncResult.failed} />
            </>
          )}
        </div>
        <button
          onClick={handleSync}
          disabled={isSyncing || !apiBase || !isOnline}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all disabled:opacity-50"
          style={{ backgroundColor: '#173F35', color: '#fff' }}
        >
          {isSyncing ? 'Syncing…' : 'Sync Now'}
        </button>
        {!apiBase && (
          <p className="text-xs" style={{ color: '#64716A' }}>
            Backend API must be configured to sync.
          </p>
        )}
      </Card>

      {/* Data */}
      <Card className="p-5 space-y-4">
        <SectionHeader icon={Database} title="Local Data" />
        <p className="text-sm" style={{ color: '#64716A' }}>
          All your transactions are saved in your browser's IndexedDB. Data persists across page refreshes and is accessible offline. Data is NOT shared across devices until synced with the backend.
        </p>
        <div
          className="rounded-lg p-3 text-xs"
          style={{ backgroundColor: '#DCE9DF', color: '#173F35' }}
        >
          <p className="font-semibold">📌 Mock Data Notice</p>
          <p className="mt-1">
            This app is seeded with illustrative mock data to demonstrate the product. All amounts and customer names are fictional. Your real transactions are saved separately and will appear alongside the mock data.
          </p>
        </div>
      </Card>
    </div>
  );
}

function SectionHeader({ icon: Icon, title }) {
  return (
    <div className="flex items-center gap-2">
      <Icon size={16} style={{ color: '#173F35' }} />
      <h2 className="text-sm font-semibold" style={{ color: '#29332F' }}>{title}</h2>
    </div>
  );
}

function Row({ label, value, valueStyle = {} }) {
  return (
    <div className="flex justify-between gap-4">
      <span style={{ color: '#64716A' }}>{label}</span>
      <span className="font-medium text-right" style={{ color: '#29332F', ...valueStyle }}>
        {value}
      </span>
    </div>
  );
}
