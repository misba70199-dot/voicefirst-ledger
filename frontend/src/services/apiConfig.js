/**
 * Centralized API configuration.
 * All backend URLs are defined here — never scattered in UI components.
 * Replace VITE_API_BASE_URL in .env.local for production.
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

export const API_ENDPOINTS = {
  // Transactions
  transactions: {
    list: `${API_BASE}/api/transactions`,
    create: `${API_BASE}/api/transactions`,
    get: (id) => `${API_BASE}/api/transactions/${id}`,
    sync: `${API_BASE}/api/transactions/sync`,
  },
  // Customers
  customers: {
    list: `${API_BASE}/api/customers`,
    create: `${API_BASE}/api/customers`,
    get: (id) => `${API_BASE}/api/customers/${id}`,
    update: (id) => `${API_BASE}/api/customers/${id}`,
    delete: (id) => `${API_BASE}/api/customers/${id}`,
  },
  // Voice / Speech
  voice: {
    transcribe: `${API_BASE}/api/voice/transcribe`,
    parse: `${API_BASE}/api/voice/parse`,
  },
  // Health
  health: `${API_BASE}/health`,
};

export default API_BASE;
