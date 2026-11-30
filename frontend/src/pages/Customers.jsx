import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Users, Plus, Phone } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import {
  Card,
  EmptyState,
  SearchInput,
  Avatar,
  PrimaryButton,
  SecondaryButton,
  Spinner,
} from '../components/ui/index.jsx';
import Modal from '../components/ui/Modal.jsx';
import TransactionRow from '../components/transaction/TransactionRow.jsx';
import {
  formatCurrency,
  formatDate,
  computeCustomerBalances,
  getCustomerTransactions,
} from '../utils/helpers.js';
import QuickEntry from '../components/transaction/QuickEntry.jsx';

export default function Customers() {
  const { customers, transactions, addCustomer, showToast, isLoading } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(searchParams.get('id') || null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showQuickEntry, setShowQuickEntry] = useState(false);
  const [selectedTx, setSelectedTx] = useState(null);

  const customerBalances = useMemo(() => computeCustomerBalances(transactions), [transactions]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return customers
      .map((c) => ({ ...c, balance: customerBalances[c.id] || 0 }))
      .filter((c) =>
        !q || c.name.toLowerCase().includes(q) || (c.phone || '').includes(q)
      )
      .sort((a, b) => b.balance - a.balance);
  }, [customers, customerBalances, search]);

  const selectedCustomer = selectedId ? filtered.find((c) => c.id === selectedId) || customers.find(c => c.id === selectedId) : null;
  const customerTxs = useMemo(
    () => (selectedId ? getCustomerTransactions(transactions, selectedId) : []),
    [transactions, selectedId]
  );

  function openCustomer(id) {
    setSelectedId(id);
    setSearchParams({ id });
  }

  function closeCustomer() {
    setSelectedId(null);
    setSearchParams({});
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spinner size={24} />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
        <div className="flex-1">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search by name or phone…"
          />
        </div>
        <PrimaryButton onClick={() => setShowAddModal(true)}>
          <Plus size={16} />
          Add Customer
        </PrimaryButton>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={Users}
            title={search ? 'No customers found' : 'No customers yet'}
            description={
              search
                ? 'Try a different name or phone number.'
                : 'Add your first customer to get started.'
            }
            action={
              !search && (
                <PrimaryButton onClick={() => setShowAddModal(true)}>
                  <Plus size={16} />
                  Add Customer
                </PrimaryButton>
              )
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((c) => (
            <CustomerCard
              key={c.id}
              customer={c}
              balance={c.balance}
              onClick={() => openCustomer(c.id)}
            />
          ))}
        </div>
      )}

      {/* Customer Detail Modal */}
      <Modal
        isOpen={!!selectedCustomer}
        onClose={closeCustomer}
        title={selectedCustomer?.name || 'Customer Details'}
        size="lg"
      >
        {selectedCustomer && (
          <CustomerDetail
            customer={selectedCustomer}
            balance={customerBalances[selectedCustomer.id] || 0}
            transactions={customerTxs}
            onAddTransaction={() => { setShowQuickEntry(true); }}
            onSelectTransaction={setSelectedTx}
          />
        )}
      </Modal>

      {/* Add Customer Modal */}
      <Modal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="Add Customer"
        size="sm"
      >
        <AddCustomerForm
          onSave={async (data) => {
            await addCustomer(data);
            showToast(`${data.name} added successfully.`);
            setShowAddModal(false);
          }}
          onCancel={() => setShowAddModal(false)}
        />
      </Modal>

      {/* Quick Entry for selected customer */}
      <Modal
        isOpen={showQuickEntry}
        onClose={() => setShowQuickEntry(false)}
        title={selectedCustomer ? `Quick Entry — ${selectedCustomer.name}` : 'Quick Entry'}
        size="sm"
      >
        <QuickEntry
          initialCustomer={selectedCustomer}
          onDone={() => setShowQuickEntry(false)}
        />
      </Modal>

      {/* Transaction Detail Modal */}
      <Modal
        isOpen={!!selectedTx}
        onClose={() => setSelectedTx(null)}
        title="Transaction Details"
        size="sm"
      >
        {selectedTx && (
          <div className="p-5 space-y-3">
            <div
              className="rounded-xl p-4 text-center"
              style={{ backgroundColor: selectedTx.type === 'credit' ? '#FEF2F2' : '#F0FDF4' }}
            >
              <span
                className="text-3xl font-bold"
                style={{
                  color: selectedTx.type === 'credit' ? '#DC2626' : '#16A34A',
                  letterSpacing: '-0.5px',
                }}
              >
                {selectedTx.type === 'credit' ? '−' : '+'}
                {formatCurrency(selectedTx.amount)}
              </span>
            </div>
            {[
              { label: 'Customer', value: selectedTx.customerName },
              { label: 'Type', value: selectedTx.type === 'credit' ? '📌 Credit' : '✅ Payment' },
              { label: 'Description', value: selectedTx.description || '—' },
              { label: 'Date', value: new Date(selectedTx.date).toLocaleString('en-IN') },
              { label: 'Source', value: selectedTx.source === 'voice' ? '🎙️ Voice' : '⌨️ Manual' },
              { label: 'Sync', value: selectedTx.synced ? '✅ Synced' : '🕐 Pending sync' },
            ].map(({ label, value }) => (
              <div key={label} className="flex justify-between gap-4 text-sm">
                <span style={{ color: '#64716A' }}>{label}</span>
                <span className="font-medium text-right" style={{ color: '#29332F' }}>{value}</span>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}

function CustomerCard({ customer, balance, onClick }) {
  const isDebtor = balance > 0;
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-4 p-4 bg-white rounded-xl border text-left transition-all hover:shadow-sm hover:border-gray-300"
      style={{ borderColor: '#E7E9E5' }}
    >
      <Avatar name={customer.name} size={44} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold truncate" style={{ color: '#29332F' }}>
          {customer.name}
        </p>
        {customer.phone && (
          <p className="text-xs flex items-center gap-1 mt-0.5" style={{ color: '#64716A' }}>
            <Phone size={11} />
            {customer.phone}
          </p>
        )}
        <p className="text-xs mt-0.5" style={{ color: '#64716A' }}>
          Since {formatDate(customer.createdAt)}
        </p>
      </div>
      <div className="text-right flex-shrink-0">
        {isDebtor ? (
          <span className="text-sm font-bold" style={{ color: '#DC2626' }}>
            {formatCurrency(balance)}
          </span>
        ) : balance < 0 ? (
          <span className="text-sm font-bold" style={{ color: '#16A34A' }}>
            Advance: {formatCurrency(Math.abs(balance))}
          </span>
        ) : (
          <span
            className="text-xs px-2 py-0.5 rounded-full"
            style={{ backgroundColor: '#DCE9DF', color: '#173F35' }}
          >
            Settled
          </span>
        )}
        {isDebtor && (
          <div className="text-xs mt-0.5" style={{ color: '#64716A' }}>outstanding</div>
        )}
      </div>
    </button>
  );
}

function CustomerDetail({ customer, balance, transactions, onAddTransaction, onSelectTransaction }) {
  const isDebtor = balance > 0;

  return (
    <div className="divide-y" style={{ borderColor: '#E7E9E5' }}>
      {/* Profile header */}
      <div className="p-5 flex gap-4">
        <Avatar name={customer.name} size={56} />
        <div className="flex-1">
          <h3 className="text-lg font-bold" style={{ color: '#29332F' }}>{customer.name}</h3>
          {customer.phone && (
            <p className="text-sm flex items-center gap-1 mt-1" style={{ color: '#64716A' }}>
              <Phone size={13} /> {customer.phone}
            </p>
          )}
          {customer.address && (
            <p className="text-xs mt-1" style={{ color: '#64716A' }}>{customer.address}</p>
          )}
          {customer.notes && (
            <p className="text-xs mt-1 italic" style={{ color: '#64716A' }}>{customer.notes}</p>
          )}
        </div>
      </div>

      {/* Balance summary */}
      <div className="p-5">
        <div
          className="rounded-xl p-4 text-center"
          style={{ backgroundColor: isDebtor ? '#FEF2F2' : '#F0FDF4' }}
        >
          <p className="text-xs mb-1" style={{ color: '#64716A' }}>
            {isDebtor ? 'Outstanding Credit' : balance < 0 ? 'Advance Paid' : 'Balance'}
          </p>
          <p
            className="text-3xl font-bold"
            style={{ color: isDebtor ? '#DC2626' : '#16A34A', letterSpacing: '-0.5px' }}
          >
            {formatCurrency(Math.abs(balance))}
          </p>
          <p className="text-xs mt-1" style={{ color: '#64716A' }}>
            {isDebtor ? 'Amount owed by customer' : balance < 0 ? 'Customer has credit' : 'All settled up'}
          </p>
        </div>
        <div className="mt-3">
          <PrimaryButton onClick={onAddTransaction} className="w-full">
            <Plus size={16} />
            Record Transaction
          </PrimaryButton>
        </div>
      </div>

      {/* Transaction history */}
      <div>
        <div className="px-5 py-3">
          <h4 className="text-sm font-semibold" style={{ color: '#29332F' }}>
            Transaction History ({transactions.length})
          </h4>
        </div>
        {transactions.length === 0 ? (
          <div className="px-5 pb-5">
            <p className="text-sm text-center py-8" style={{ color: '#64716A' }}>
              No transactions yet.
            </p>
          </div>
        ) : (
          <div className="max-h-72 overflow-y-auto pb-2">
            {transactions.map((tx) => (
              <TransactionRow key={tx.id} transaction={tx} onClick={onSelectTransaction} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AddCustomerForm({ onSave, onCancel }) {
  const [form, setForm] = useState({ name: '', phone: '', address: '', notes: '' });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  function validate() {
    const e = {};
    if (!form.name.trim()) e.name = 'Name is required.';
    if (form.phone && !/^\d{10}$/.test(form.phone)) e.phone = 'Enter a valid 10-digit phone number.';
    return e;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const e2 = validate();
    if (Object.keys(e2).length) { setErrors(e2); return; }
    setLoading(true);
    try {
      await onSave({ name: form.name.trim(), phone: form.phone, address: form.address, notes: form.notes });
    } finally {
      setLoading(false);
    }
  }

  function handleFieldChange(name, value) {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((v) => ({ ...v, [name]: '' }));
  }

  return (
    <form onSubmit={handleSubmit} className="p-5 space-y-4">
      <CustomerFormField
        label="Full Name *"
        name="name"
        value={form.name}
        error={errors.name}
        onChange={(val) => handleFieldChange('name', val)}
        placeholder="e.g. Rahul Sharma"
      />
      <CustomerFormField
        label="Phone Number"
        name="phone"
        type="tel"
        value={form.phone}
        error={errors.phone}
        onChange={(val) => handleFieldChange('phone', val)}
        placeholder="10-digit mobile number"
      />
      <CustomerFormField
        label="Address"
        name="address"
        value={form.address}
        error={errors.address}
        onChange={(val) => handleFieldChange('address', val)}
        placeholder="Street, area, city"
      />
      <div>
        <label className="block text-xs font-medium mb-1" style={{ color: '#29332F' }}>Notes</label>
        <textarea
          value={form.notes}
          onChange={(e) => handleFieldChange('notes', e.target.value)}
          placeholder="Any notes about this customer…"
          rows={2}
          className="w-full px-3 py-2 rounded-lg border text-sm resize-none focus:outline-none"
          style={{ borderColor: '#E7E9E5', color: '#29332F' }}
        />
      </div>
      <div className="flex gap-3 pt-2">
        <SecondaryButton type="button" onClick={onCancel} className="flex-1">Cancel</SecondaryButton>
        <PrimaryButton type="submit" className="flex-1" loading={loading}>Save Customer</PrimaryButton>
      </div>
    </form>
  );
}

function CustomerFormField({ label, name, type = 'text', value, error, onChange, placeholder }) {
  return (
    <div>
      <label htmlFor={`customer-${name}`} className="block text-xs font-medium mb-1" style={{ color: '#29332F' }}>
        {label}
      </label>
      <input
        id={`customer-${name}`}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none"
        style={{ borderColor: error ? '#DC2626' : '#E7E9E5', color: '#29332F' }}
      />
      {error && <p className="text-xs mt-1" style={{ color: '#DC2626' }}>{error}</p>}
    </div>
  );
}
