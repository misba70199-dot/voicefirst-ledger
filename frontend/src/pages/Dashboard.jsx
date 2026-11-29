import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  IndianRupee,
  Users,
  ArrowLeftRight,
  TrendingDown,
  Mic,
  Plus,
  ChevronRight,
  Wifi,
  WifiOff,
  Clock,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { SummaryCard, Card, EmptyState } from '../components/ui/index.jsx';
import TransactionRow from '../components/transaction/TransactionRow.jsx';
import Modal from '../components/ui/Modal.jsx';
import QuickEntry from '../components/transaction/QuickEntry.jsx';
import VoiceEntry from '../components/transaction/VoiceEntry.jsx';
import TransactionAnalytics from '../components/dashboard/TransactionAnalytics.jsx';
import SyncOverview from '../components/dashboard/SyncOverview.jsx';
import {
  formatCurrency,
  formatDate,
  computeBalanceSummary,
  computeTodaySummary,
  computeCustomerBalances,
  isSampleTransaction,
} from '../utils/helpers.js';

export default function Dashboard() {
  const navigate = useNavigate();
  const { transactions, customers, isOnline, pendingSyncCount, isLoading } = useApp();
  const [showQuickEntry, setShowQuickEntry] = useState(false);
  const [showVoice, setShowVoice] = useState(false);
  const [txDetail, setTxDetail] = useState(null);

  const summary = useMemo(() => computeBalanceSummary(transactions), [transactions]);
  const todaySummary = useMemo(() => computeTodaySummary(transactions), [transactions]);
  const customerBalances = useMemo(() => computeCustomerBalances(transactions), [transactions]);
  const realTransactionCount = useMemo(
    () => transactions.filter((tx) => !isSampleTransaction(tx)).length,
    [transactions]
  );

  const recentTransactions = useMemo(
    () => [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 8),
    [transactions]
  );

  const topDebtors = useMemo(() => {
    return customers
      .map((c) => ({ ...c, balance: customerBalances[c.id] || 0 }))
      .filter((c) => c.balance > 0)
      .sort((a, b) => b.balance - a.balance)
      .slice(0, 5);
  }, [customers, customerBalances]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-sm" style={{ color: '#64716A' }}>Loading your ledger…</div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 fade-in">

      {/* Header strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold" style={{ color: '#29332F' }}>Good evening! 👋</h2>
          <p className="text-sm" style={{ color: '#64716A' }}>Here's your ledger summary.</p>
        </div>

        {/* Status pills */}
        <div className="flex items-center gap-2 flex-wrap">
          <div
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium"
            style={{
              backgroundColor: isOnline ? '#DCE9DF' : '#FEF3C7',
              color: isOnline ? '#173F35' : '#92400E',
            }}
          >
            {isOnline ? <Wifi size={12} /> : <WifiOff size={12} />}
            {isOnline ? 'Online' : 'Offline mode'}
          </div>
          {pendingSyncCount > 0 && (
            <div
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium"
              style={{ backgroundColor: '#FEF3C7', color: '#92400E' }}
            >
              <Clock size={12} />
              {pendingSyncCount} pending sync
            </div>
          )}
          <div
            className="text-xs px-2.5 py-1 rounded-full font-medium"
            style={{
              backgroundColor: realTransactionCount > 0 ? '#DCE9DF' : '#F7F5EF',
              color: realTransactionCount > 0 ? '#173F35' : '#64716A',
              border: '1px solid #E7E9E5',
            }}
          >
            {realTransactionCount > 0
              ? `📊 ${realTransactionCount} live + sample data`
              : '📊 Sample data'}
          </div>
        </div>
      </div>

      {/* Today's Summary */}
      <section aria-label="Today's Summary" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold" style={{ color: '#29332F' }}>
            Today&apos;s Summary
          </h3>
          <span className="text-xs" style={{ color: '#64716A' }}>
            {formatDate(new Date().toISOString())}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <SummaryCard
            label="Today's Collection"
            value={formatCurrency(todaySummary.todayCollection)}
            icon={IndianRupee}
            iconBg="#DCFCE7"
            trendLabel={
              todaySummary.todayPaymentCount === 0
                ? 'No payments received today'
                : `${todaySummary.todayPaymentCount} payment${todaySummary.todayPaymentCount === 1 ? '' : 's'} received today`
            }
          />
          <SummaryCard
            label="Today's Credit"
            value={formatCurrency(todaySummary.todayCredit)}
            icon={TrendingDown}
            iconBg="#FEE2E2"
            trendLabel={
              todaySummary.todayCreditCount === 0
                ? 'No new credit recorded today'
                : `${todaySummary.todayCreditCount} credit entry${todaySummary.todayCreditCount === 1 ? '' : ' entries'} today`
            }
          />
        </div>
      </section>

      {/* Overall Business Summary */}
      <section aria-label="Overall Business Summary" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold" style={{ color: '#29332F' }}>
            Overall Business Summary
          </h3>
          {summary.totalAdvance > 0 && (
            <span
              className="text-xs px-2.5 py-1 rounded-full font-medium"
              style={{ backgroundColor: '#DCFCE7', color: '#166534' }}
            >
              Customer Advances: {formatCurrency(summary.totalAdvance)} ({summary.advanceCustomerCount}{' '}
              {summary.advanceCustomerCount === 1 ? 'customer' : 'customers'})
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <SummaryCard
            label="Total Outstanding Credit"
            value={formatCurrency(summary.totalOutstanding)}
            icon={TrendingDown}
            iconBg="#FEE2E2"
            trendLabel={`${customers.filter(c => (customerBalances[c.id] || 0) > 0).length} customers owe`}
          />
          <SummaryCard
            label="Total Payments Received"
            value={formatCurrency(summary.totalPayment)}
            icon={IndianRupee}
            iconBg="#DCFCE7"
            trendLabel="All-time collected"
          />
          <SummaryCard
            label="Total Customers"
            value={customers.length}
            icon={Users}
            iconBg="#DCE9DF"
            trendLabel="Registered"
          />
          <SummaryCard
            label="Total Transactions"
            value={transactions.length}
            icon={ArrowLeftRight}
            iconBg="#EDE9FE"
            trendLabel="All time"
          />
        </div>
      </section>

      {/* Quick actions */}
      <div className="grid grid-cols-2 gap-4">
        <button
          onClick={() => setShowVoice(true)}
          className="flex flex-col items-start gap-3 p-5 rounded-xl border-2 transition-all hover:border-amber-400 hover:shadow-sm text-left"
          style={{ borderColor: '#E5A64B', backgroundColor: '#FFFBF3' }}
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: '#E5A64B' }}
          >
            <Mic size={20} style={{ color: '#fff' }} />
          </div>
          <div>
            <p className="text-sm font-semibold" style={{ color: '#29332F' }}>Speak Transaction</p>
            <p className="text-xs mt-0.5" style={{ color: '#64716A' }}>
              Say it in your language
            </p>
          </div>
        </button>

        <button
          onClick={() => setShowQuickEntry(true)}
          className="flex flex-col items-start gap-3 p-5 rounded-xl border-2 transition-all hover:border-primary hover:shadow-sm text-left"
          style={{ borderColor: '#173F35', backgroundColor: '#F3F7F5' }}
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: '#173F35' }}
          >
            <Plus size={20} style={{ color: '#fff' }} />
          </div>
          <div>
            <p className="text-sm font-semibold" style={{ color: '#29332F' }}>Quick Entry</p>
            <p className="text-xs mt-0.5" style={{ color: '#64716A' }}>
              Numeric keypad entry
            </p>
          </div>
        </button>
      </div>

      {/* Overall Transaction Analytics */}
      <TransactionAnalytics transactions={transactions} />

      {/* Record Synchronization Overview */}
      <SyncOverview />

      {/* Main content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Transactions */}
        <div className="lg:col-span-2">
          <Card>
            <div
              className="flex items-center justify-between px-4 py-3 border-b"
              style={{ borderColor: '#E7E9E5' }}
            >
              <h3 className="text-sm font-semibold" style={{ color: '#29332F' }}>
                Recent Transactions
              </h3>
              <button
                className="flex items-center gap-1 text-xs font-medium hover:underline"
                style={{ color: '#173F35' }}
                onClick={() => navigate('/transactions')}
              >
                View all <ChevronRight size={14} />
              </button>
            </div>

            {recentTransactions.length === 0 ? (
              <EmptyState
                icon={ArrowLeftRight}
                title="No transactions yet"
                description="Record your first transaction using voice or the keypad."
                action={
                  <button
                    onClick={() => setShowQuickEntry(true)}
                    className="text-sm font-medium px-4 py-2 rounded-lg"
                    style={{ backgroundColor: '#173F35', color: '#fff' }}
                  >
                    Add First Transaction
                  </button>
                }
              />
            ) : (
              <div className="divide-y divide-[#E7E9E5]">
                {recentTransactions.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    transaction={tx}
                    onClick={setTxDetail}
                    compact
                  />
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Top debtors */}
        <div>
          <Card>
            <div
              className="flex items-center justify-between px-4 py-3 border-b"
              style={{ borderColor: '#E7E9E5' }}
            >
              <h3 className="text-sm font-semibold" style={{ color: '#29332F' }}>
                Outstanding Balances
              </h3>
              <button
                className="flex items-center gap-1 text-xs font-medium hover:underline"
                style={{ color: '#173F35' }}
                onClick={() => navigate('/customers')}
              >
                All <ChevronRight size={14} />
              </button>
            </div>

            {topDebtors.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No outstanding credit"
                description="All customers are settled up!"
              />
            ) : (
              <div className="divide-y p-1" style={{ borderColor: '#E7E9E5' }}>
                {topDebtors.map((c) => (
                  <button
                    key={c.id}
                    className="w-full flex items-center gap-3 px-3 py-3 text-left hover:bg-gray-50 rounded-lg transition-colors"
                    onClick={() => navigate(`/customers?id=${c.id}`)}
                  >
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0"
                      style={{ backgroundColor: '#173F35', color: '#fff' }}
                    >
                      {c.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate" style={{ color: '#29332F' }}>
                        {c.name}
                      </p>
                    </div>
                    <span className="text-sm font-semibold flex-shrink-0" style={{ color: '#DC2626' }}>
                      {formatCurrency(c.balance)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Quick Entry Modal */}
      <Modal
        isOpen={showQuickEntry}
        onClose={() => setShowQuickEntry(false)}
        title="Quick Entry"
        size="sm"
      >
        <QuickEntry onDone={() => setShowQuickEntry(false)} />
      </Modal>

      {/* Voice Entry Modal */}
      <Modal
        isOpen={showVoice}
        onClose={() => setShowVoice(false)}
        title="Voice Transaction"
        size="sm"
      >
        <VoiceEntry onDone={() => setShowVoice(false)} />
      </Modal>

      {/* Transaction Detail Modal */}
      <Modal
        isOpen={!!txDetail}
        onClose={() => setTxDetail(null)}
        title="Transaction Details"
        size="sm"
      >
        {txDetail && <TransactionDetail tx={txDetail} />}
      </Modal>
    </div>
  );
}

function TransactionDetail({ tx }) {
  const { type, amount, customerName, description, date, source, synced } = tx;
  const isCredit = type === 'credit';

  return (
    <div className="p-5 space-y-4">
      <div
        className="rounded-xl p-5 text-center"
        style={{ backgroundColor: isCredit ? '#FEF2F2' : '#F0FDF4' }}
      >
        <div
          className="text-3xl font-bold"
          style={{ color: isCredit ? '#DC2626' : '#16A34A', letterSpacing: '-0.5px' }}
        >
          {isCredit ? '−' : '+'}{formatCurrency(amount)}
        </div>
        <p className="text-sm mt-1" style={{ color: '#64716A' }}>
          {isCredit ? 'Credit' : 'Payment Received'}
        </p>
      </div>
      <div className="space-y-2 text-sm">
        <Row label="Customer" value={customerName} />
        <Row label="Description" value={description || '—'} />
        <Row label="Date" value={new Date(date).toLocaleString('en-IN')} />
        <Row label="Source" value={source === 'voice' ? '🎙️ Voice' : '⌨️ Manual'} />
        <Row
          label="Sync Status"
          value={
            synced
              ? '✅ Synced'
              : tx.syncStatus === 'failed'
              ? '⚠️ Sync failed'
              : '🕐 Pending sync'
          }
        />
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-4">
      <span style={{ color: '#64716A' }}>{label}</span>
      <span className="font-medium text-right" style={{ color: '#29332F' }}>{value}</span>
    </div>
  );
}
