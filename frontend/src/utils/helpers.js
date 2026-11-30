/**
 * Shared utility functions for VoiceFirst Ledger.
 */

/**
 * Format amount in Indian Rupees.
 */
export function formatCurrency(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Format a date string for display.
 */
export function formatDate(dateString, options = {}) {
  const defaults = {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  };
  return new Date(dateString).toLocaleDateString('en-IN', { ...defaults, ...options });
}

/**
 * Format a date with time.
 */
export function formatDateTime(dateString) {
  return new Date(dateString).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Format relative time (e.g. "2 hours ago").
 */
export function formatRelativeTime(dateString) {
  const diff = Date.now() - new Date(dateString).getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return formatDate(dateString);
}

/**
 * Generate a unique UUID v4 compatible with the backend schema.
 */
export function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Get initials from a name.
 */
export function getInitials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase();
}

/**
 * Debounce a function.
 */
export function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

/**
 * Compute balance summary from transaction array.
 *
 * totalOutstanding = sum of POSITIVE per-customer balances only.
 *   This matches the sum of individual outstanding amounts shown on
 *   the Customers page. Customers who have paid in advance do not
 *   reduce the outstanding figure for other customers.
 *
 * totalPayment = all payments received across all transactions.
 */
export function computeBalanceSummary(transactions) {
  let totalCredit = 0;
  let totalPayment = 0;
  for (const tx of transactions) {
    if (tx.type === 'credit') totalCredit += tx.amount;
    else if (tx.type === 'payment') totalPayment += tx.amount;
  }

  // Sum only positive per-customer balances for Total Outstanding Credit,
  // and negative per-customer balances for Customer Advances.
  const perCustomer = computeCustomerBalances(transactions);
  let totalOutstanding = 0;
  let totalAdvance = 0;
  let advanceCustomerCount = 0;

  for (const bal of Object.values(perCustomer)) {
    if (bal > 0) {
      totalOutstanding += bal;
    } else if (bal < 0) {
      totalAdvance += Math.abs(bal);
      advanceCustomerCount += 1;
    }
  }

  return {
    totalOutstanding,
    totalAdvance,
    advanceCustomerCount,
    totalCredit,
    totalPayment,
    netBalance: totalCredit - totalPayment,
  };
}

/**
 * Compute Today's Summary from actual transaction dates and types.
 * Uses local calendar date comparison so "today" matches the shopkeeper's day.
 */
export function computeTodaySummary(transactions, now = new Date()) {
  const todayY = now.getFullYear();
  const todayM = now.getMonth();
  const todayD = now.getDate();

  let todayCollection = 0;
  let todayCredit = 0;
  let todayPaymentCount = 0;
  let todayCreditCount = 0;

  for (const tx of transactions) {
    const d = new Date(tx.date);
    if (Number.isNaN(d.getTime())) continue;
    if (d.getFullYear() !== todayY || d.getMonth() !== todayM || d.getDate() !== todayD) {
      continue;
    }

    const amt = Number(tx.amount) || 0;
    if (tx.type === 'payment') {
      todayCollection += amt;
      todayPaymentCount += 1;
    } else if (tx.type === 'credit') {
      todayCredit += amt;
      todayCreditCount += 1;
    }
  }

  return {
    todayCollection,
    todayCredit,
    todayPaymentCount,
    todayCreditCount,
    todayTotalCount: todayPaymentCount + todayCreditCount,
  };
}

/**
 * Compute per-customer balances from full transaction list.
 */
export function computeCustomerBalances(transactions) {
  const map = {};
  for (const tx of transactions) {
    if (!map[tx.customerId]) map[tx.customerId] = 0;
    if (tx.type === 'credit') map[tx.customerId] += tx.amount;
    else if (tx.type === 'payment') map[tx.customerId] -= tx.amount;
  }
  return map;
}

/**
 * Filter transactions for a specific customer.
 */
export function getCustomerTransactions(transactions, customerId) {
  return transactions
    .filter((tx) => tx.customerId === customerId)
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

/**
 * Identify whether a transaction is part of the seeded sample dataset.
 */
export function isSampleTransaction(tx) {
  return Boolean(tx?.id && /^t\d+$/.test(tx.id));
}

/**
 * Compute time-filtered analytics for Payment vs Credit bar chart
 * and Transaction Distribution donut chart.
 *
 * @param {Array} transactions
 * @param {'7d'|'30d'|'all'} period
 */
export function computeAnalyticsByPeriod(transactions, period = '7d') {
  const now = Date.now();
  const msPerDay = 86400000;
  const cutoff =
    period === '7d'
      ? now - 7 * msPerDay
      : period === '30d'
      ? now - 30 * msPerDay
      : 0;

  const filtered = transactions.filter((tx) => {
    const time = new Date(tx.date).getTime();
    return Number.isFinite(time) && time >= cutoff;
  });

  // Group by local calendar day (YYYY-MM-DD)
  const dailyMap = {};
  let creditTotal = 0;
  let paymentTotal = 0;
  let creditCount = 0;
  let paymentCount = 0;

  for (const tx of filtered) {
    const d = new Date(tx.date);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const dateKey = `${yyyy}-${mm}-${dd}`;

    if (!dailyMap[dateKey]) {
      dailyMap[dateKey] = {
        dateKey,
        label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        credit: 0,
        payment: 0,
      };
    }

    const amt = Number(tx.amount) || 0;
    if (tx.type === 'credit') {
      dailyMap[dateKey].credit += amt;
      creditTotal += amt;
      creditCount += 1;
    } else if (tx.type === 'payment') {
      dailyMap[dateKey].payment += amt;
      paymentTotal += amt;
      paymentCount += 1;
    }
  }

  const dailySeries = Object.values(dailyMap).sort((a, b) =>
    a.dateKey.localeCompare(b.dateKey)
  );

  const totalAmount = creditTotal + paymentTotal;
  const totalCount = creditCount + paymentCount;
  const creditPct = totalAmount > 0 ? Math.round((creditTotal / totalAmount) * 100) : 0;
  const paymentPct = totalAmount > 0 ? 100 - creditPct : 0;

  return {
    dailySeries,
    creditTotal,
    paymentTotal,
    creditCount,
    paymentCount,
    totalAmount,
    totalCount,
    creditPct,
    paymentPct,
  };
}

/**
 * Compute mutually exclusive synchronization statistics from transaction records.
 *   - synced:  tx.synced === true
 *   - failed:  !tx.synced && tx.syncStatus === 'failed'
 *   - pending: !tx.synced && tx.syncStatus !== 'failed'
 * Guarantees synced + pending + failed === total (no double-counting).
 */
export function computeSyncStats(transactions) {
  let synced = 0;
  let pending = 0;
  let failed = 0;

  for (const tx of transactions) {
    if (tx.synced === true) {
      synced += 1;
    } else if (tx.syncStatus === 'failed') {
      failed += 1;
    } else {
      pending += 1;
    }
  }

  const total = transactions.length;
  const syncedPct = total > 0 ? Math.round((synced / total) * 100) : 0;
  const pendingPct = total > 0 ? Math.round((pending / total) * 100) : 0;
  const failedPct = total > 0 ? Math.max(0, 100 - syncedPct - pendingPct) : 0;

  return {
    total,
    synced,
    pending,
    failed,
    syncedPct,
    pendingPct,
    failedPct,
  };
}
