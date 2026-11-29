/**
 * API service layer with offline-first IndexedDB persistence.
 *
 * When VITE_API_BASE_URL is configured and the browser is online,
 * requests are sent to the FastAPI endpoints defined in apiConfig.js.
 * Offline or unconfigured environments seamlessly use IndexedDB without
 * discarding local unsynced data.
 */

import { API_ENDPOINTS } from './apiConfig.js';
import {
  getAllTransactions,
  getAllCustomers,
  getTransaction,
  saveTransaction,
  saveCustomer,
  getPendingSyncItems,
  markTransactionSynced,
  markTransactionSyncFailed,
} from './db.js';

function isBackendConfigured() {
  return Boolean(import.meta.env.VITE_API_BASE_URL);
}

// --- Transactions ---
export async function fetchTransactions() {
  const localTxs = await getAllTransactions();
  if (!isBackendConfigured() || !navigator.onLine) {
    return localTxs;
  }

  try {
    const response = await fetch(API_ENDPOINTS.transactions.list, {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return localTxs;

    const remoteTxs = await response.json();
    if (!Array.isArray(remoteTxs)) return localTxs;

    // Preserve any local unsynced transactions so offline entries are never lost
    const unsyncedLocal = localTxs.filter((tx) => !tx.synced);
    const unsyncedIds = new Set(unsyncedLocal.map((tx) => tx.id));

    for (const remote of remoteTxs) {
      if (!unsyncedIds.has(remote.id)) {
        await saveTransaction({ ...remote, synced: true });
      }
    }

    return getAllTransactions();
  } catch {
    return localTxs;
  }
}

export async function createTransaction(transaction) {
  const item = {
    ...transaction,
    id: transaction.id || `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    synced: false,
    createdAt: transaction.createdAt || new Date().toISOString(),
  };

  // Always persist locally first (offline-first guarantee)
  const saved = await saveTransaction(item);

  // Attempt immediate sync only if backend is configured and online
  if (isBackendConfigured() && navigator.onLine) {
    try {
      const response = await fetch(API_ENDPOINTS.transactions.create, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(saved),
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        await markTransactionSynced(saved.id);
        return { ...saved, synced: true, syncedAt: new Date().toISOString() };
      }
    } catch {
      // Remain unsynced in IndexedDB for later sync
    }
  }

  return saved;
}

// --- Customers ---
export async function fetchCustomers() {
  const localCustomers = await getAllCustomers();
  if (!isBackendConfigured() || !navigator.onLine) {
    return localCustomers;
  }

  try {
    const response = await fetch(API_ENDPOINTS.customers.list, {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return localCustomers;

    const remoteCustomers = await response.json();
    if (!Array.isArray(remoteCustomers)) return localCustomers;

    for (const remote of remoteCustomers) {
      await saveCustomer(remote);
    }

    return getAllCustomers();
  } catch {
    return localCustomers;
  }
}

export async function createCustomer(customer) {
  const item = {
    ...customer,
    id: customer.id || `c-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: customer.createdAt || new Date().toISOString(),
  };

  const saved = await saveCustomer(item);

  if (isBackendConfigured() && navigator.onLine) {
    try {
      await fetch(API_ENDPOINTS.customers.create, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(saved),
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      // Local customer remains saved in IndexedDB
    }
  }

  return saved;
}

export async function updateCustomerRecord(customer) {
  const saved = await saveCustomer(customer);

  if (isBackendConfigured() && navigator.onLine) {
    try {
      await fetch(API_ENDPOINTS.customers.update(saved.id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(saved),
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      // Local customer update remains saved in IndexedDB
    }
  }

  return saved;
}

// --- Voice / Speech ---
/**
 * Voice transcription integration boundary.
 * When backend speech API is configured, this sends audio blob to FastAPI.
 * Returns null and throws VoiceUnavailableError when not configured.
 */
export class VoiceUnavailableError extends Error {
  constructor() {
    super('Voice service not configured. Please ensure VITE_API_BASE_URL points to the backend.');
    this.name = 'VoiceUnavailableError';
  }
}

export async function transcribeAudio(audioBlob) {
  const apiBase = import.meta.env.VITE_API_BASE_URL;
  if (!apiBase) {
    throw new VoiceUnavailableError();
  }
  const formData = new FormData();
  formData.append('audio', audioBlob, 'recording.webm');
  const response = await fetch(API_ENDPOINTS.voice.transcribe, {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) throw new Error(`Voice API error: ${response.status}`);
  return response.json(); // { transcript: string, parsed: TransactionData }
}

export async function parseTranscript(transcript) {
  const apiBase = import.meta.env.VITE_API_BASE_URL;
  if (!apiBase) {
    throw new VoiceUnavailableError();
  }
  const response = await fetch(API_ENDPOINTS.voice.parse, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript }),
  });
  if (!response.ok) throw new Error(`Parse API error: ${response.status}`);
  return response.json();
}

// --- Sync ---
export async function syncPendingTransactions() {
  if (!isBackendConfigured()) return { synced: 0, failed: 0, skipped: 'no-api' };
  if (!navigator.onLine) return { synced: 0, failed: 0, skipped: 'offline' };

  const pending = await getPendingSyncItems();
  let synced = 0;
  let failed = 0;

  for (const item of pending) {
    try {
      const fullTx = await getTransaction(item.id);
      if (!fullTx || fullTx.synced) {
        // Already synced or missing — clean up queue entry
        await markTransactionSynced(item.id);
        continue;
      }

      const response = await fetch(API_ENDPOINTS.transactions.sync, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fullTx),
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        await markTransactionSynced(item.id);
        synced++;
      } else {
        await markTransactionSyncFailed(item.id, `HTTP ${response.status}`);
        failed++;
      }
    } catch (err) {
      await markTransactionSyncFailed(item.id, err?.message || 'Network error');
      failed++;
    }
  }
  return { synced, failed };
}

// --- Backend health check ---
export async function checkBackendHealth() {
  const apiBase = import.meta.env.VITE_API_BASE_URL;
  if (!apiBase) return false;
  try {
    const response = await fetch(API_ENDPOINTS.health, { signal: AbortSignal.timeout(3000) });
    return response.ok;
  } catch {
    return false;
  }
}
