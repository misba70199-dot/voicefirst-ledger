import React, { createContext, useContext, useEffect, useReducer, useCallback, useRef } from 'react';
import { MOCK_CUSTOMERS, MOCK_TRANSACTIONS } from '../data/mockData.js';
import { seedMockDataIfNeeded, getAllTransactions, getAllCustomers, getPendingSyncItems } from '../services/db.js';
import {
  createTransaction,
  createCustomer,
  updateCustomerRecord,
  fetchTransactions,
  fetchCustomers,
  syncPendingTransactions,
} from '../services/api.js';
import { computeCustomerBalances } from '../utils/helpers.js';

const AppContext = createContext(null);

const initialState = {
  customers: [],
  transactions: [],
  customerBalances: {},
  pendingSyncCount: 0,
  isOnline: navigator.onLine,
  isSyncing: false,
  isLoading: true,
  toast: null,
};

function reducer(state, action) {
  switch (action.type) {
    case 'LOAD_DATA':
      return {
        ...state,
        customers: action.customers,
        transactions: action.transactions,
        customerBalances: computeCustomerBalances(action.transactions),
        isLoading: false,
      };
    case 'ADD_TRANSACTION': {
      const transactions = [action.transaction, ...state.transactions];
      return {
        ...state,
        transactions,
        customerBalances: computeCustomerBalances(transactions),
        pendingSyncCount: state.pendingSyncCount + (action.transaction.synced ? 0 : 1),
      };
    }
    case 'ADD_CUSTOMER':
      return { ...state, customers: [action.customer, ...state.customers] };
    case 'UPDATE_CUSTOMER': {
      const customers = state.customers.map((c) =>
        c.id === action.customer.id ? action.customer : c
      );
      return { ...state, customers };
    }
    case 'SET_PENDING_SYNC':
      return { ...state, pendingSyncCount: action.count };
    case 'SET_SYNCING':
      return { ...state, isSyncing: action.isSyncing };
    case 'SET_ONLINE':
      return { ...state, isOnline: action.isOnline };
    case 'SHOW_TOAST':
      return { ...state, toast: action.toast };
    case 'CLEAR_TOAST':
      return { ...state, toast: null };
    default:
      return state;
  }
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const toastTimerRef = useRef(null);
  const syncingRef = useRef(false);

  // Load data from IndexedDB (and backend if configured) on mount
  useEffect(() => {
    async function init() {
      try {
        await seedMockDataIfNeeded(MOCK_CUSTOMERS, MOCK_TRANSACTIONS);
        const [customers, transactions, pendingItems] = await Promise.all([
          fetchCustomers(),
          fetchTransactions(),
          getPendingSyncItems(),
        ]);
        dispatch({ type: 'LOAD_DATA', customers, transactions });
        dispatch({ type: 'SET_PENDING_SYNC', count: pendingItems.length });
      } catch (err) {
        console.error('Failed to load data from IndexedDB:', err);
        // Fallback to mock data in memory
        dispatch({ type: 'LOAD_DATA', customers: MOCK_CUSTOMERS, transactions: MOCK_TRANSACTIONS });
      }
    }
    init();
  }, []);

  const showToast = useCallback((message, variant = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    dispatch({ type: 'SHOW_TOAST', toast: { message, variant } });
    toastTimerRef.current = setTimeout(() => dispatch({ type: 'CLEAR_TOAST' }), 3500);
  }, []);

  const syncNow = useCallback(async () => {
    if (syncingRef.current) return { synced: 0, failed: 0, skipped: 'in-progress' };
    syncingRef.current = true;
    dispatch({ type: 'SET_SYNCING', isSyncing: true });
    try {
      const result = await syncPendingTransactions();
      const [customers, transactions, pendingItems] = await Promise.all([
        getAllCustomers(),
        getAllTransactions(),
        getPendingSyncItems(),
      ]);
      dispatch({ type: 'LOAD_DATA', customers, transactions });
      dispatch({ type: 'SET_PENDING_SYNC', count: pendingItems.length });
      return result;
    } finally {
      syncingRef.current = false;
      dispatch({ type: 'SET_SYNCING', isSyncing: false });
    }
  }, []);

  // Online/offline listener + auto-sync when connectivity returns
  useEffect(() => {
    const handleOnline = async () => {
      dispatch({ type: 'SET_ONLINE', isOnline: true });
      if (import.meta.env.VITE_API_BASE_URL) {
        const res = await syncNow();
        if (res.synced > 0) {
          showToast(`Synced ${res.synced} pending transaction${res.synced > 1 ? 's' : ''}.`);
        }
      }
    };
    const handleOffline = () => dispatch({ type: 'SET_ONLINE', isOnline: false });
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncNow, showToast]);

  const addTransaction = useCallback(async (txData) => {
    const saved = await createTransaction(txData);
    dispatch({ type: 'ADD_TRANSACTION', transaction: saved });
    return saved;
  }, []);

  const addCustomer = useCallback(async (customerData) => {
    const saved = await createCustomer(customerData);
    dispatch({ type: 'ADD_CUSTOMER', customer: saved });
    return saved;
  }, []);

  const updateCustomer = useCallback(async (customer) => {
    const saved = await updateCustomerRecord(customer);
    dispatch({ type: 'UPDATE_CUSTOMER', customer: saved });
    return saved;
  }, []);

  return (
    <AppContext.Provider
      value={{
        ...state,
        showToast,
        addTransaction,
        addCustomer,
        updateCustomer,
        syncNow,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
