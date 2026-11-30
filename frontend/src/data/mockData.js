/**
 * Mock data for VoiceFirst Ledger
 * Clearly separated from real user data.
 * Replace with real API calls when backend is ready.
 */

export const MOCK_CUSTOMERS = [
  {
    id: 'c1',
    name: 'Rahul Sharma',
    phone: '9876543210',
    email: 'rahul@example.com',
    address: '12 Gandhi Nagar, Pune',
    createdAt: '2026-10-15T08:00:00.000Z',
    notes: 'Regular customer, pays on weekends',
  },
  {
    id: 'c2',
    name: 'Priya Mehta',
    phone: '9845671234',
    email: '',
    address: 'Near Bus Stand, Nashik',
    createdAt: '2026-10-20T09:00:00.000Z',
    notes: '',
  },
  {
    id: 'c3',
    name: 'Suresh Patil',
    phone: '9765432100',
    email: '',
    address: 'Laxmi Road, Kolhapur',
    createdAt: '2026-11-01T10:00:00.000Z',
    notes: 'Prefers WhatsApp reminders',
  },
  {
    id: 'c4',
    name: 'Anjali Desai',
    phone: '9654321098',
    email: 'anjali.d@example.com',
    address: '5 Shivaji Park, Mumbai',
    createdAt: '2026-11-05T11:00:00.000Z',
    notes: '',
  },
  {
    id: 'c5',
    name: 'Mohammed Farouk',
    phone: '9543210987',
    email: '',
    address: 'Station Road, Aurangabad',
    createdAt: '2026-11-10T12:00:00.000Z',
    notes: 'Monthly settlement',
  },
  {
    id: 'c6',
    name: 'Lata Joshi',
    phone: '9432109876',
    email: '',
    address: 'Peth Area, Satara',
    createdAt: '2026-11-12T13:00:00.000Z',
    notes: '',
  },
];

export const MOCK_TRANSACTIONS = [
  {
    id: 't1',
    customerId: 'c1',
    customerName: 'Rahul Sharma',
    type: 'credit',
    amount: 850,
    description: 'Groceries and dairy',
    date: '2026-11-28T07:30:00.000Z',
    source: 'manual',
    synced: true,
  },
  {
    id: 't2',
    customerId: 'c2',
    customerName: 'Priya Mehta',
    type: 'payment',
    amount: 1200,
    description: 'Full payment',
    date: '2026-11-28T09:15:00.000Z',
    source: 'voice',
    synced: true,
  },
  {
    id: 't3',
    customerId: 'c3',
    customerName: 'Suresh Patil',
    type: 'credit',
    amount: 450,
    description: 'Vegetable purchase',
    date: '2026-11-27T14:00:00.000Z',
    source: 'manual',
    synced: true,
  },
  {
    id: 't4',
    customerId: 'c1',
    customerName: 'Rahul Sharma',
    type: 'payment',
    amount: 500,
    description: 'Partial payment',
    date: '2026-11-27T18:30:00.000Z',
    source: 'manual',
    synced: true,
  },
  {
    id: 't5',
    customerId: 'c4',
    customerName: 'Anjali Desai',
    type: 'credit',
    amount: 2200,
    description: 'Monthly grocery bill',
    date: '2026-11-26T10:00:00.000Z',
    source: 'voice',
    synced: true,
  },
  {
    id: 't6',
    customerId: 'c5',
    customerName: 'Mohammed Farouk',
    type: 'credit',
    amount: 650,
    description: 'Pulses and spices',
    date: '2026-11-26T11:30:00.000Z',
    source: 'manual',
    synced: true,
  },
  {
    id: 't7',
    customerId: 'c2',
    customerName: 'Priya Mehta',
    type: 'credit',
    amount: 380,
    description: 'Snacks and beverages',
    date: '2026-11-25T16:00:00.000Z',
    source: 'manual',
    synced: true,
  },
  {
    id: 't8',
    customerId: 'c6',
    customerName: 'Lata Joshi',
    type: 'credit',
    amount: 920,
    description: 'Weekly groceries',
    date: '2026-11-25T08:45:00.000Z',
    source: 'voice',
    synced: true,
  },
  {
    id: 't9',
    customerId: 'c3',
    customerName: 'Suresh Patil',
    type: 'payment',
    amount: 900,
    description: 'Settlement',
    date: '2026-11-24T17:00:00.000Z',
    source: 'manual',
    synced: true,
  },
  {
    id: 't10',
    customerId: 'c4',
    customerName: 'Anjali Desai',
    type: 'payment',
    amount: 1500,
    description: 'Partial payment',
    date: '2026-11-23T12:00:00.000Z',
    source: 'manual',
    synced: true,
  },
];

/**
 * Compute balance for each customer from transactions.
 * Balance = sum of credits - sum of payments (positive = customer owes)
 */
export function computeCustomerBalances(transactions) {
  const balances = {};
  for (const tx of transactions) {
    if (!balances[tx.customerId]) balances[tx.customerId] = 0;
    if (tx.type === 'credit') balances[tx.customerId] += tx.amount;
    else if (tx.type === 'payment') balances[tx.customerId] -= tx.amount;
  }
  return balances;
}

export function computeSummary(transactions) {
  let totalCredit = 0;
  let totalPayment = 0;
  for (const tx of transactions) {
    if (tx.type === 'credit') totalCredit += tx.amount;
    else if (tx.type === 'payment') totalPayment += tx.amount;
  }
  return {
    totalOutstanding: totalCredit - totalPayment,
    totalPaymentsReceived: totalPayment,
    totalTransactions: transactions.length,
  };
}
