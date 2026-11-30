/**
 * Centralized API configuration.
 * All backend URLs are defined here — never scattered in UI components.
 * Replace VITE_API_BASE_URL in .env.local for production.
 */

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/+$/, '');

export const API_ENDPOINTS = {
  // Transactions
  transactions: {
    list: `${API_BASE}/transactions`,
    create: `${API_BASE}/transactions`,
  },
  // Customers
  customers: {
    list: `${API_BASE}/customers`,
    create: `${API_BASE}/customers`,
    get: (id) => `${API_BASE}/customers/${id}`,
    update: (id) => `${API_BASE}/customers/${id}`,
  },
  // Ledger
  ledger: {
    customer: (id) => `${API_BASE}/ledger/customers/${id}`,
  },
  // Batch Offline Sync
  sync: `${API_BASE}/sync`,
  // Dashboard
  dashboard: {
    summary: `${API_BASE}/dashboard/summary`,
  },
  // Voice / Speech
  voice: {
    transcribe: `${API_BASE}/voice/transcribe`,
    extract: `${API_BASE}/voice/extract`,
  },
  // Health
  health: `${API_BASE}/health`,
};

export default API_BASE;
