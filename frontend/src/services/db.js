/**
 * IndexedDB service for offline-first local persistence.
 * Uses the native IndexedDB API — no extra dependencies required.
 */

const DB_NAME = 'voicefirst-ledger';
const DB_VERSION = 1;

const STORES = {
  TRANSACTIONS: 'transactions',
  CUSTOMERS: 'customers',
  SYNC_QUEUE: 'sync_queue',
};

let dbInstance = null;

function openDB() {
  if (dbInstance) return Promise.resolve(dbInstance);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      // Transactions store
      if (!db.objectStoreNames.contains(STORES.TRANSACTIONS)) {
        const txStore = db.createObjectStore(STORES.TRANSACTIONS, { keyPath: 'id' });
        txStore.createIndex('customerId', 'customerId', { unique: false });
        txStore.createIndex('date', 'date', { unique: false });
        txStore.createIndex('synced', 'synced', { unique: false });
      }

      // Customers store
      if (!db.objectStoreNames.contains(STORES.CUSTOMERS)) {
        db.createObjectStore(STORES.CUSTOMERS, { keyPath: 'id' });
      }

      // Sync queue for pending uploads
      if (!db.objectStoreNames.contains(STORES.SYNC_QUEUE)) {
        db.createObjectStore(STORES.SYNC_QUEUE, { keyPath: 'id' });
      }
    };

    request.onsuccess = (event) => {
      dbInstance = event.target.result;
      resolve(dbInstance);
    };

    request.onerror = (event) => {
      reject(new Error(`IndexedDB open failed: ${event.target.error}`));
    };
  });
}

function withStore(storeName, mode, callback) {
  return openDB().then((db) => {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const result = callback(store);

      if (result && typeof result.then === 'function') {
        result.then(resolve).catch(reject);
        return;
      }

      tx.oncomplete = () => resolve(result?.result ?? result);
      tx.onerror = (e) => reject(new Error(`IDB transaction error: ${e.target.error}`));
    });
  });
}

function idbGet(storeName, key) {
  return withStore(storeName, 'readonly', (store) => {
    return new Promise((resolve, reject) => {
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  });
}

function idbGetAll(storeName) {
  return withStore(storeName, 'readonly', (store) => {
    return new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  });
}

function idbPut(storeName, item) {
  return withStore(storeName, 'readwrite', (store) => {
    return new Promise((resolve, reject) => {
      const req = store.put(item);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  });
}

function idbDelete(storeName, key) {
  return withStore(storeName, 'readwrite', (store) => {
    return new Promise((resolve, reject) => {
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  });
}

// --- Transactions ---
export async function saveTransaction(transaction) {
  const item = { ...transaction, savedAt: new Date().toISOString() };
  await idbPut(STORES.TRANSACTIONS, item);
  if (!item.synced) {
    await idbPut(STORES.SYNC_QUEUE, { id: item.id, type: 'transaction', createdAt: item.savedAt });
  }
  return item;
}

export async function getAllTransactions() {
  return idbGetAll(STORES.TRANSACTIONS);
}

export async function getTransaction(id) {
  return idbGet(STORES.TRANSACTIONS, id);
}

export async function markTransactionSynced(id) {
  const tx = await idbGet(STORES.TRANSACTIONS, id);
  if (tx) {
    await idbPut(STORES.TRANSACTIONS, {
      ...tx,
      synced: true,
      syncStatus: 'synced',
      syncError: null,
      syncedAt: new Date().toISOString(),
    });
    await idbDelete(STORES.SYNC_QUEUE, id);
  }
}

export async function markTransactionSyncFailed(id, errorMessage = 'Sync failed') {
  const tx = await idbGet(STORES.TRANSACTIONS, id);
  if (tx && !tx.synced) {
    await idbPut(STORES.TRANSACTIONS, {
      ...tx,
      synced: false,
      syncStatus: 'failed',
      syncError: errorMessage,
      lastSyncAttemptAt: new Date().toISOString(),
    });
  }
}

export async function getPendingSyncItems() {
  return idbGetAll(STORES.SYNC_QUEUE);
}

// --- Customers ---
export async function saveCustomer(customer) {
  await idbPut(STORES.CUSTOMERS, customer);
  return customer;
}

export async function getAllCustomers() {
  return idbGetAll(STORES.CUSTOMERS);
}

export async function getCustomer(id) {
  return idbGet(STORES.CUSTOMERS, id);
}

// --- Seed mock data into IDB on first run ---
// SEED_VERSION must be bumped whenever the mock dataset changes so that
// returning users get fresh data without having to clear IndexedDB manually.
const SEED_VERSION = '2026-v1';
const SEED_VERSION_KEY = 'vfl_seed_version';

export async function seedMockDataIfNeeded(mockCustomers, mockTransactions) {
  const storedVersion = localStorage.getItem(SEED_VERSION_KEY);
  if (storedVersion === SEED_VERSION) return; // already seeded with current dataset

  // Clear existing mock data before re-seeding (only mock IDs: 'c1'–'c6', 't1'–'t10')
  const existingCustomers = await idbGetAll(STORES.CUSTOMERS);
  const existingTransactions = await idbGetAll(STORES.TRANSACTIONS);

  for (const c of existingCustomers) {
    if (/^c\d+$/.test(c.id)) await idbDelete(STORES.CUSTOMERS, c.id);
  }
  for (const t of existingTransactions) {
    if (/^t\d+$/.test(t.id)) {
      await idbDelete(STORES.TRANSACTIONS, t.id);
      await idbDelete(STORES.SYNC_QUEUE, t.id);
    }
  }

  // Insert fresh mock data
  for (const c of mockCustomers) {
    await idbPut(STORES.CUSTOMERS, c);
  }
  for (const t of mockTransactions) {
    await idbPut(STORES.TRANSACTIONS, { ...t, savedAt: t.date });
  }

  localStorage.setItem(SEED_VERSION_KEY, SEED_VERSION);
}
