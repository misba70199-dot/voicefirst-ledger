import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, Plus, Mic, Filter, ChevronDown } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { Card, EmptyState, SearchInput, PrimaryButton, Spinner } from '../components/ui/index.jsx';
import Modal from '../components/ui/Modal.jsx';
import TransactionRow from '../components/transaction/TransactionRow.jsx';
import QuickEntry from '../components/transaction/QuickEntry.jsx';
import VoiceEntry from '../components/transaction/VoiceEntry.jsx';
import { formatCurrency, formatDate } from '../utils/helpers.js';

const FILTER_OPTIONS = {
  type: [
    { value: '', label: 'All Types' },
    { value: 'credit', label: 'Credit' },
    { value: 'payment', label: 'Payment' },
  ],
  source: [
    { value: '', label: 'All Sources' },
    { value: 'manual', label: 'Manual Entry' },
    { value: 'voice', label: 'Voice Entry' },
  ],
  sync: [
    { value: '', label: 'All' },
    { value: 'pending', label: 'Pending Sync' },
    { value: 'synced', label: 'Synced' },
  ],
};

export default function Transactions() {
  const { transactions, isLoading } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterSource, setFilterSource] = useState('');
  const [filterSync, setFilterSync] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedTx, setSelectedTx] = useState(null);
  const [showQuickEntry, setShowQuickEntry] = useState(false);
  const [showVoice, setShowVoice] = useState(false);

  // Handle action from query params (from TopBar quick actions)
  useEffect(() => {
    const action = searchParams.get('action');
    if (action === 'quick-entry') setShowQuickEntry(true);
    if (action === 'voice') setShowVoice(true);
  }, [searchParams]);

  function closeQuickEntry() {
    setShowQuickEntry(false);
    if (searchParams.has('action')) setSearchParams({});
  }

  function closeVoice() {
    setShowVoice(false);
    if (searchParams.has('action')) setSearchParams({});
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return transactions
      .filter((tx) => {
        if (q && !tx.customerName?.toLowerCase().includes(q) && !tx.description?.toLowerCase().includes(q)) return false;
        if (filterType && tx.type !== filterType) return false;
        if (filterSource && tx.source !== filterSource) return false;
        if (filterSync === 'pending' && tx.synced) return false;
        if (filterSync === 'synced' && !tx.synced) return false;
        return true;
      })
      .sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [transactions, search, filterType, filterSource, filterSync]);

  const hasActiveFilters = filterType || filterSource || filterSync;

  // Group by date
  const grouped = useMemo(() => {
    const groups = {};
    for (const tx of filtered) {
      const day = formatDate(tx.date);
      if (!groups[day]) groups[day] = [];
      groups[day].push(tx);
    }
    return groups;
  }, [filtered]);

  // Summary of filtered
  const filteredSummary = useMemo(() => {
    let credit = 0, payment = 0;
    for (const tx of filtered) {
      if (tx.type === 'credit') credit += tx.amount;
      else payment += tx.amount;
    }
    return { credit, payment };
  }, [filtered]);

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><Spinner size={24} /></div>;
  }

  return (
    <div className="max-w-4xl mx-auto fade-in space-y-4">
      {/* Controls */}
      <div className="flex flex-col sm:flex-row gap-3">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search customer or description…"
          className="flex-1"
        />
        <div className="flex gap-2">
          <button
            onClick={() => setShowFilters((v) => !v)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition-colors"
            style={{
              borderColor: hasActiveFilters ? '#173F35' : '#E7E9E5',
              color: hasActiveFilters ? '#173F35' : '#29332F',
              backgroundColor: hasActiveFilters ? '#DCE9DF' : '#fff',
            }}
          >
            <Filter size={15} />
            Filters
            {hasActiveFilters && (
              <span
                className="w-4 h-4 rounded-full text-xs flex items-center justify-center font-bold"
                style={{ backgroundColor: '#173F35', color: '#fff' }}
              >
                !
              </span>
            )}
          </button>
          <button
            onClick={() => setShowVoice(true)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium"
            style={{ backgroundColor: '#E5A64B', color: '#fff' }}
          >
            <Mic size={15} />
            <span className="hidden sm:inline">Voice</span>
          </button>
          <PrimaryButton onClick={() => setShowQuickEntry(true)}>
            <Plus size={15} />
            <span className="hidden sm:inline">Add</span>
          </PrimaryButton>
        </div>
      </div>

      {/* Filter panel */}
      {showFilters && (
        <Card className="p-4 fade-in">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium" style={{ color: '#29332F' }}>Filters</p>
            {hasActiveFilters && (
              <button
                className="text-xs underline"
                style={{ color: '#DC2626' }}
                onClick={() => { setFilterType(''); setFilterSource(''); setFilterSync(''); }}
              >
                Clear all
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-3">
            <FilterSelect label="Type" value={filterType} onChange={setFilterType} options={FILTER_OPTIONS.type} />
            <FilterSelect label="Source" value={filterSource} onChange={setFilterSource} options={FILTER_OPTIONS.source} />
            <FilterSelect label="Sync Status" value={filterSync} onChange={setFilterSync} options={FILTER_OPTIONS.sync} />
          </div>
        </Card>
      )}

      {/* Summary strip */}
      {filtered.length > 0 && (
        <div className="flex gap-4 text-sm">
          <span style={{ color: '#64716A' }}>{filtered.length} transactions</span>
          <span style={{ color: '#DC2626' }}>Credit: {formatCurrency(filteredSummary.credit)}</span>
          <span style={{ color: '#16A34A' }}>Payments: {formatCurrency(filteredSummary.payment)}</span>
        </div>
      )}

      {/* Transaction list */}
      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={ArrowLeftRight}
            title="No transactions found"
            description={
              hasActiveFilters || search
                ? 'Try adjusting your search or filters.'
                : 'Record your first transaction to get started.'
            }
            action={
              !hasActiveFilters && !search && (
                <PrimaryButton onClick={() => setShowQuickEntry(true)}>
                  <Plus size={16} />
                  Add First Transaction
                </PrimaryButton>
              )
            }
          />
        </Card>
      ) : (
        Object.entries(grouped).map(([day, txs]) => (
          <div key={day}>
            <div className="flex items-center gap-3 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#64716A' }}>
                {day}
              </span>
              <div className="flex-1 border-t" style={{ borderColor: '#E7E9E5' }} />
            </div>
            <Card>
              {txs.map((tx, i) => (
                <div key={tx.id}>
                  <TransactionRow transaction={tx} onClick={setSelectedTx} />
                  {i < txs.length - 1 && <div className="border-t mx-4" style={{ borderColor: '#E7E9E5' }} />}
                </div>
              ))}
            </Card>
          </div>
        ))
      )}

      {/* Transaction Detail Modal */}
      <Modal isOpen={!!selectedTx} onClose={() => setSelectedTx(null)} title="Transaction Details" size="sm">
        {selectedTx && <TxDetailPanel tx={selectedTx} />}
      </Modal>

      {/* Quick Entry Modal */}
      <Modal isOpen={showQuickEntry} onClose={closeQuickEntry} title="Quick Entry" size="sm">
        <QuickEntry onDone={closeQuickEntry} />
      </Modal>

      {/* Voice Entry Modal */}
      <Modal isOpen={showVoice} onClose={closeVoice} title="Voice Transaction" size="sm">
        <VoiceEntry onDone={closeVoice} />
      </Modal>
    </div>
  );
}

function FilterSelect({ label, value, onChange, options }) {
  return (
    <div>
      <label className="block text-xs font-medium mb-1" style={{ color: '#64716A' }}>{label}</label>
      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full appearance-none px-3 py-2 rounded-lg border text-sm pr-8"
          style={{ borderColor: '#E7E9E5', color: '#29332F', backgroundColor: '#fff' }}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <ChevronDown
          size={14}
          className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
          style={{ color: '#64716A' }}
        />
      </div>
    </div>
  );
}

function TxDetailPanel({ tx }) {
  const rows = [
    { label: 'Customer', value: tx.customerName },
    { label: 'Type', value: tx.type === 'credit' ? '📌 Credit' : '✅ Payment' },
    { label: 'Amount', value: formatCurrency(tx.amount) },
    { label: 'Description', value: tx.description || '—' },
    { label: 'Date', value: new Date(tx.date).toLocaleString('en-IN') },
    { label: 'Source', value: tx.source === 'voice' ? '🎙️ Voice' : '⌨️ Manual' },
    { label: 'Sync', value: tx.synced ? '✅ Synced' : '🕐 Pending sync' },
  ];
  return (
    <div className="p-5 space-y-3">
      <div
        className="rounded-xl p-4 text-center"
        style={{ backgroundColor: tx.type === 'credit' ? '#FEF2F2' : '#F0FDF4' }}
      >
        <span
          className="text-3xl font-bold"
          style={{ color: tx.type === 'credit' ? '#DC2626' : '#16A34A', letterSpacing: '-0.5px' }}
        >
          {tx.type === 'credit' ? '−' : '+'}{formatCurrency(tx.amount)}
        </span>
      </div>
      {rows.map(({ label, value }) => (
        <div key={label} className="flex justify-between gap-4 text-sm">
          <span style={{ color: '#64716A' }}>{label}</span>
          <span className="font-medium text-right" style={{ color: '#29332F' }}>{value}</span>
        </div>
      ))}
    </div>
  );
}
