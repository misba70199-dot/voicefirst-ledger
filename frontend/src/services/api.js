/**
 * API service layer integrating the React frontend with FastAPI + SQLite
 * and offline-first IndexedDB persistence.
 *
 * Units:
 *   - Frontend UI & IndexedDB store amounts in Indian Rupees (e.g. 500 or 12.5).
 *   - Backend FastAPI stores and validates amounts as integer Paise (e.g. 50000 or 1250).
 *   - All conversions happen here at the API boundary.
 */

import { API_ENDPOINTS } from './apiConfig.js';
import {
  getAllTransactions,
  getAllCustomers,
  getCustomer,
  getTransaction,
  saveTransaction,
  saveCustomer,
  getPendingSyncItems,
  getPendingCustomerSyncItems,
  reconcileSyncedCustomer,
  markTransactionSynced,
  markTransactionSyncFailed,
} from './db.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export function generateUUID() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function rupeesToPaise(rupees) {
  return Math.round((Number(rupees) || 0) * 100);
}

export function paiseToRupees(paise) {
  return Number(paise || 0) / 100;
}

function isBackendConfigured() {
  return Boolean(import.meta.env.VITE_API_BASE_URL);
}

function toLocalCustomer(remote, existingLocal = null) {
  return {
    ...(existingLocal || {}),
    id: remote.id,
    name: remote.name,
    phone: remote.phone || '',
    createdAt: remote.created_at || existingLocal?.createdAt || new Date().toISOString(),
    updatedAt: remote.updated_at || new Date().toISOString(),
    outstandingBalance: paiseToRupees(remote.outstanding_balance || 0),
    synced: true,
  };
}

function toLocalTransaction(remote, customerNameById = {}, existingLocal = null) {
  return {
    ...(existingLocal || {}),
    id: existingLocal?.id || remote.id,
    serverId: remote.id,
    customerId: remote.customer_id,
    customerName:
      customerNameById[remote.customer_id] ||
      existingLocal?.customerName ||
      'Customer',
    type: remote.type,
    amount: paiseToRupees(remote.amount),
    description: remote.description || '',
    date: remote.created_at || existingLocal?.date || new Date().toISOString(),
    createdAt: remote.created_at || existingLocal?.createdAt || new Date().toISOString(),
    source: existingLocal?.source || 'manual',
    synced: true,
    syncStatus: 'synced',
  };
}

// --- Customers ---
export async function fetchCustomers() {
  const localCustomers = await getAllCustomers();
  if (!isBackendConfigured() || !navigator.onLine) {
    return localCustomers;
  }

  try {
    const limit = 100;
    let offset = 0;
    const remoteItems = [];

    while (true) {
      const response = await fetch(`${API_ENDPOINTS.customers.list}?limit=${limit}&offset=${offset}`, {
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return localCustomers;

      const data = await response.json();
      const items = Array.isArray(data) ? data : data?.items;
      if (!Array.isArray(items)) return localCustomers;

      remoteItems.push(...items);
      if (Array.isArray(data) || items.length < limit || remoteItems.length >= (data.total || 0)) {
        break;
      }
      offset += limit;
    }

    const localById = new Map(localCustomers.map((c) => [c.id, c]));
    for (const remote of remoteItems) {
      const existing = localById.get(remote.id);
      if (existing && existing.synced === false) continue;
      await saveCustomer(toLocalCustomer(remote, existing));
    }

    return getAllCustomers();
  } catch {
    return localCustomers;
  }
}

export async function createCustomer(customer) {
  const localId = isUuid(customer.id) ? customer.id : generateUUID();
  const localItem = {
    ...customer,
    id: localId,
    phone: customer.phone || '',
    createdAt: customer.createdAt || new Date().toISOString(),
    synced: false,
  };

  // Persist locally first (offline-first)
  await saveCustomer(localItem, { queueSync: true });

  if (isBackendConfigured() && navigator.onLine) {
    try {
      const response = await fetch(API_ENDPOINTS.customers.create, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: localItem.name,
          phone: localItem.phone || null,
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        const remote = await response.json();
        const syncedCustomer = toLocalCustomer(remote, localItem);
        await reconcileSyncedCustomer(localId, syncedCustomer);
        return syncedCustomer;
      }
    } catch {
      // Remain queued in IndexedDB for later sync
    }
  }

  return localItem;
}

export async function updateCustomerRecord(customer) {
  const saved = await saveCustomer(customer, { queueSync: customer.synced === false });

  if (isBackendConfigured() && navigator.onLine && isUuid(saved.id)) {
    try {
      const response = await fetch(API_ENDPOINTS.customers.update(saved.id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: saved.name,
          phone: saved.phone || null,
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        const remote = await response.json();
        const synced = toLocalCustomer(remote, saved);
        await saveCustomer(synced);
        return synced;
      }
    } catch {
      // Local customer update remains saved in IndexedDB
    }
  }

  return saved;
}

// --- Transactions ---
export async function fetchTransactions() {
  const localTxs = await getAllTransactions();
  if (!isBackendConfigured() || !navigator.onLine) {
    return localTxs;
  }

  try {
    const limit = 100;
    let offset = 0;
    const remoteItems = [];

    while (true) {
      const response = await fetch(`${API_ENDPOINTS.transactions.list}?limit=${limit}&offset=${offset}`, {
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return localTxs;

      const data = await response.json();
      const items = Array.isArray(data) ? data : data?.items;
      if (!Array.isArray(items)) return localTxs;

      remoteItems.push(...items);
      if (Array.isArray(data) || items.length < limit || remoteItems.length >= (data.total || 0)) {
        break;
      }
      offset += limit;
    }

    const customers = await getAllCustomers();
    const customerNameById = Object.fromEntries(customers.map((c) => [c.id, c.name]));

    // Map existing local transactions by both id and serverId to avoid duplicates
    const localById = new Map();
    const localByServerId = new Map();
    for (const tx of localTxs) {
      localById.set(tx.id, tx);
      if (tx.serverId) localByServerId.set(tx.serverId, tx);
    }

    for (const remote of remoteItems) {
      const existing = localByServerId.get(remote.id) || localById.get(remote.id);
      if (existing && !existing.synced) continue;
      await saveTransaction(toLocalTransaction(remote, customerNameById, existing));
    }

    return getAllTransactions();
  } catch {
    return localTxs;
  }
}

export async function createTransaction(transaction) {
  const clientTxId = isUuid(transaction.id) ? transaction.id : generateUUID();
  const item = {
    ...transaction,
    id: clientTxId,
    client_transaction_id: isUuid(transaction.client_transaction_id)
      ? transaction.client_transaction_id
      : clientTxId,
    synced: false,
    createdAt: transaction.createdAt || transaction.date || new Date().toISOString(),
  };

  // Always persist locally first (offline-first guarantee)
  const saved = await saveTransaction(item);
  const paiseAmount = rupeesToPaise(saved.amount);

  // Only attempt direct POST /transactions if backend is configured, online,
  // amount is positive paise, and the customer already exists on the backend.
  const customer = await getCustomer(saved.customerId);
  const customerReadyOnServer = isUuid(saved.customerId) && customer?.synced !== false;

  if (isBackendConfigured() && navigator.onLine && paiseAmount > 0 && customerReadyOnServer) {
    try {
      const response = await fetch(API_ENDPOINTS.transactions.create, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: saved.customerId,
          type: saved.type,
          amount: paiseAmount,
          description: saved.description || null,
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        const remote = await response.json();
        await markTransactionSynced(saved.id, remote.id);
        return {
          ...saved,
          serverId: remote.id,
          synced: true,
          syncStatus: 'synced',
          syncedAt: new Date().toISOString(),
        };
      }
    } catch {
      // Remain unsynced in IndexedDB for later batch sync
    }
  }

  return saved;
}

// --- Voice / Speech ---
export class VoiceUnavailableError extends Error {
  constructor(message = 'Voice service not configured. Please ensure VITE_API_BASE_URL points to the backend.') {
    super(message);
    this.name = 'VoiceUnavailableError';
  }
}

export async function transcribeAudio(audioBlob) {
  if (!isBackendConfigured()) {
    throw new VoiceUnavailableError();
  }
  const formData = new FormData();
  formData.append('file', audioBlob, 'recording.webm');
  const response = await fetch(API_ENDPOINTS.voice.transcribe, {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || `Voice API error: ${response.status}`);
  }
  const data = await response.json(); // { transcription: string, model: string }
  return {
    transcript: data.transcription,
    model: data.model,
  };
}

export async function parseTranscript(text) {
  if (!isBackendConfigured()) {
    throw new VoiceUnavailableError();
  }
  const response = await fetch(API_ENDPOINTS.voice.extract, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || `Extraction API error: ${response.status}`);
  }
  const data = await response.json(); // { customer_name, amount (paise), transaction_type, description }
  return {
    customerName: data.customer_name,
    amount: paiseToRupees(data.amount),
    type: data.transaction_type,
    description: data.description || '',
  };
}

// --- Helper: ensure a local customer has a real backend UUID ---
async function ensureCustomerOnBackend(localCustomer) {
  if (!localCustomer) return null;
  if (isUuid(localCustomer.id) && localCustomer.synced === true) {
    return localCustomer;
  }

  // 1. Check if this customer already exists on the backend by name (+ phone if present)
  try {
    const searchUrl = `${API_ENDPOINTS.customers.list}?search=${encodeURIComponent(localCustomer.name)}&limit=20&offset=0`;
    const searchRes = await fetch(searchUrl, { signal: AbortSignal.timeout(5000) });
    if (searchRes.ok) {
      const data = await searchRes.json();
      const items = Array.isArray(data) ? data : data?.items || [];
      const normName = localCustomer.name.trim().toLowerCase();
      const normPhone = (localCustomer.phone || '').trim();
      const exactMatch = items.find(
        (c) =>
          c.name.trim().toLowerCase() === normName &&
          ((c.phone || '').trim() === normPhone || !normPhone)
      );
      if (exactMatch) {
        const synced = toLocalCustomer(exactMatch, localCustomer);
        await reconcileSyncedCustomer(localCustomer.id, synced);
        return synced;
      }
    }
  } catch {
    // Fall through to POST /customers
  }

  // 2. Otherwise create the customer on the backend and remap all local references
  const response = await fetch(API_ENDPOINTS.customers.create, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: localCustomer.name,
      phone: localCustomer.phone || null,
    }),
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) return null;

  const remote = await response.json();
  const syncedCustomer = toLocalCustomer(remote, localCustomer);
  await reconcileSyncedCustomer(localCustomer.id, syncedCustomer);
  return syncedCustomer;
}

// --- Batch Offline Sync ---
export async function syncPendingTransactions() {
  if (!isBackendConfigured()) return { synced: 0, failed: 0, skipped: 'no-api' };
  if (!navigator.onLine) return { synced: 0, failed: 0, skipped: 'offline' };

  // Step 1: Customer-first syncing.
  // Gather both explicitly queued offline customers AND any non-UUID / unsynced
  // customers referenced by pending transactions (e.g. legacy 'c1' or 'c-...' IDs).
  const pendingCustomerQueue = await getPendingCustomerSyncItems();
  const pendingTxQueue = await getPendingSyncItems();

  const customerIdsToSync = new Set(pendingCustomerQueue.map((item) => item.id));
  for (const txItem of pendingTxQueue) {
    const fullTx = await getTransaction(txItem.id);
    if (fullTx && !fullTx.synced && fullTx.customerId) {
      customerIdsToSync.add(fullTx.customerId);
    }
  }

  for (const custId of customerIdsToSync) {
    try {
      const localCustomer = await getCustomer(custId);
      if (!localCustomer) continue;
      if (isUuid(localCustomer.id) && localCustomer.synced === true) {
        await reconcileSyncedCustomer(localCustomer.id, localCustomer);
        continue;
      }
      await ensureCustomerOnBackend(localCustomer);
    } catch {
      // Keep customer & dependent transactions queued for retry
    }
  }

  // Step 2: Batch transaction synchronization via POST /sync
  const pending = await getPendingSyncItems();
  const payloadItems = [];
  const localIdByClientUuid = new Map();

  for (const item of pending) {
    const fullTx = await getTransaction(item.id);
    if (!fullTx || fullTx.synced) {
      await markTransactionSynced(item.id);
      continue;
    }

    // Never send sample mock IDs (e.g. 't1') to backend
    if (/^t\d+$/.test(fullTx.id)) {
      await markTransactionSynced(fullTx.id);
      continue;
    }

    const clientUuid = isUuid(fullTx.client_transaction_id)
      ? fullTx.client_transaction_id
      : isUuid(fullTx.id)
      ? fullTx.id
      : generateUUID();

    localIdByClientUuid.set(clientUuid, fullTx.id);
    payloadItems.push({
      client_transaction_id: clientUuid,
      customer_id: fullTx.customerId,
      transaction_type: fullTx.type,
      amount: rupeesToPaise(fullTx.amount),
      description: fullTx.description || null,
      timestamp: fullTx.date || fullTx.createdAt || new Date().toISOString(),
    });
  }

  if (payloadItems.length === 0) {
    return { synced: 0, failed: 0 };
  }

  let synced = 0;
  let failed = 0;
  const BATCH_SIZE = 100;

  for (let i = 0; i < payloadItems.length; i += BATCH_SIZE) {
    const chunk = payloadItems.slice(i, i + BATCH_SIZE);
    try {
      const response = await fetch(API_ENDPOINTS.sync, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: chunk }),
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        for (const p of chunk) {
          const localId = localIdByClientUuid.get(p.client_transaction_id);
          if (localId) await markTransactionSyncFailed(localId, `HTTP ${response.status}`);
          failed++;
        }
        continue;
      }

      const data = await response.json();
      for (const result of data.results || []) {
        const localId = localIdByClientUuid.get(result.client_transaction_id);
        if (!localId) continue;

        if (result.status === 'synced' || result.status === 'already_synced') {
          await markTransactionSynced(localId, result.transaction_id);
          synced++;
        } else {
          await markTransactionSyncFailed(localId, result.error || 'Rejected by server');
          failed++;
        }
      }
    } catch (err) {
      for (const p of chunk) {
        const localId = localIdByClientUuid.get(p.client_transaction_id);
        if (localId) await markTransactionSyncFailed(localId, err?.message || 'Network error');
        failed++;
      }
    }
  }

  return { synced, failed };
}

// --- Dashboard Summary ---
export async function fetchDashboardSummary() {
  if (!isBackendConfigured() || !navigator.onLine) return null;
  try {
    const response = await fetch(API_ENDPOINTS.dashboard.summary, {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    return {
      totalCustomers: data.total_customers,
      totalCredit: paiseToRupees(data.total_credit),
      totalPayments: paiseToRupees(data.total_payments),
      totalOutstandingBalance: paiseToRupees(data.total_outstanding_balance),
      customersWithPositiveBalance: data.customers_with_positive_balance,
      customersWithZeroBalance: data.customers_with_zero_balance,
      customersWithNegativeBalance: data.customers_with_negative_balance,
      latestTransactions: (data.latest_transactions || []).map((t) => ({
        id: t.transaction_id,
        customerId: t.customer_id,
        customerName: t.customer_name,
        type: t.transaction_type,
        amount: paiseToRupees(t.amount),
        description: t.description || '',
        date: t.timestamp,
      })),
    };
  } catch {
    return null;
  }
}

// --- Backend health check ---
export async function checkBackendHealth() {
  if (!isBackendConfigured()) return false;
  try {
    const response = await fetch(API_ENDPOINTS.health, { signal: AbortSignal.timeout(3000) });
    return response.ok;
  } catch {
    return false;
  }
}
