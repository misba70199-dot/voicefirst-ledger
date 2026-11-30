/**
 * Numeric keypad for Quick Entry.
 * Implements the full flow:
 *   Choose type → Enter amount → Select customer → Review → Confirm
 *
 * Physical keyboard is supported on the AMOUNT step:
 *   0–9       → digit input
 *   .         → decimal point (once only)
 *   Backspace → delete last character
 *   Delete    → clear entire amount
 *   Enter     → advance to customer step (when amount is valid)
 * Keyboard input is ignored while focus is inside an <input> or <textarea>.
 */
import { useState, useRef, useEffect, useCallback } from 'react';
import { Delete, ChevronLeft, Search, Check, AlertCircle } from 'lucide-react';
import { Badge, PrimaryButton, SecondaryButton } from '../ui/index.jsx';
import TransactionConfirm from './TransactionConfirm.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { generateId, formatCurrency } from '../../utils/helpers.js';

const STEPS = { TYPE: 'type', AMOUNT: 'amount', CUSTOMER: 'customer', CONFIRM: 'confirm' };
const PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'];

export default function QuickEntry({ onDone, initialCustomer = null }) {
  const { customers, addTransaction, showToast } = useApp();
  const [step, setStep] = useState(STEPS.TYPE);
  const [txType, setTxType] = useState(null);
  const [amountStr, setAmountStr] = useState('');
  const [description, setDescription] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(initialCustomer);
  const [customerSearch, setCustomerSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const submitRef = useRef(false);

  const amount = parseFloat(amountStr) || 0;

  // --- KEYPAD HANDLER (shared by on-screen buttons and physical keyboard) ---
  function handleKey(key) {
    setError('');
    if (key === 'del') {
      setAmountStr((prev) => prev.slice(0, -1));
      return;
    }
    if (key === 'clear') {
      setAmountStr('');
      return;
    }
    if (key === '.' && amountStr.includes('.')) return;
    if (amountStr.length >= 10) return;
    setAmountStr((prev) => prev + key);
  }

  // --- STEP NAVIGATION ---
  function goToAmount() {
    if (!txType) { setError('Please select a transaction type.'); return; }
    setStep(STEPS.AMOUNT);
  }

  function goToCustomer() {
    if (amount <= 0) { setError('Please enter a valid amount.'); return; }
    if (initialCustomer && selectedCustomer?.id === initialCustomer.id) {
      setStep(STEPS.CONFIRM);
    } else {
      setStep(STEPS.CUSTOMER);
    }
  }

  function goToConfirm() {
    if (!selectedCustomer) { setError('Please select a customer.'); return; }
    setStep(STEPS.CONFIRM);
  }

  // --- PHYSICAL KEYBOARD HANDLER (AMOUNT step only) ---
  // Uses useCallback so the same function reference is added/removed correctly.
  const handlePhysicalKey = useCallback(
    (e) => {
      // Only intercept on the AMOUNT step
      if (step !== STEPS.AMOUNT) return;

      // Never intercept when user is typing in an input or textarea
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;

      const { key } = e;

      if (/^[0-9]$/.test(key)) {
        e.preventDefault();
        handleKey(key);
      } else if (key === '.') {
        e.preventDefault();
        handleKey('.');
      } else if (key === 'Backspace') {
        e.preventDefault();
        handleKey('del');
      } else if (key === 'Delete') {
        e.preventDefault();
        handleKey('clear');
      } else if (key === 'Enter') {
        e.preventDefault();
        // Advance to next step if amount is valid
        if (parseFloat(amountStr) > 0) {
          goToCustomer();
        } else {
          setError('Please enter a valid amount.');
        }
      }
      // Escape is handled by the Modal overlay — no action needed here
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [step, amountStr]
  );

  useEffect(() => {
    if (step !== STEPS.AMOUNT) return;
    window.addEventListener('keydown', handlePhysicalKey);
    return () => window.removeEventListener('keydown', handlePhysicalKey);
  }, [step, handlePhysicalKey]);

  async function handleConfirm() {
    if (submitRef.current) return;
    submitRef.current = true;
    setLoading(true);
    try {
      await addTransaction({
        id: generateId('tx'),
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        type: txType,
        amount,
        description: description.trim(),
        date: new Date().toISOString(),
        source: 'manual',
        synced: false,
      });
      setSubmitted(true);
      showToast(`${txType === 'credit' ? 'Credit' : 'Payment'} of ${formatCurrency(amount)} saved.`);
      setTimeout(() => onDone?.(), 1200);
    } catch (err) {
      setError('Failed to save transaction. Please try again.');
      submitRef.current = false;
    } finally {
      setLoading(false);
    }
  }

  const filteredCustomers = customers.filter((c) =>
    c.name.toLowerCase().includes(customerSearch.toLowerCase())
  );

  if (submitted) {
    return (
      <div className="p-8 flex flex-col items-center justify-center gap-3">
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center"
          style={{ backgroundColor: '#DCE9DF' }}
        >
          <Check size={32} style={{ color: '#173F35' }} />
        </div>
        <p className="text-base font-semibold" style={{ color: '#29332F' }}>
          Transaction Saved
        </p>
        <p className="text-sm" style={{ color: '#64716A' }}>
          Your ledger has been updated.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Step indicator */}
      <div className="flex gap-1 px-5 pt-4 pb-3">
        {Object.values(STEPS).map((s) => (
          <div
            key={s}
            className="flex-1 h-1 rounded-full transition-all duration-300"
            style={{
              backgroundColor:
                Object.values(STEPS).indexOf(s) <=
                Object.values(STEPS).indexOf(step)
                  ? '#173F35'
                  : '#E7E9E5',
            }}
          />
        ))}
      </div>

      {/* STEP: TYPE */}
      {step === STEPS.TYPE && (
        <div className="p-5 space-y-4">
          <h3 className="text-sm font-semibold" style={{ color: '#64716A' }}>
            What type of transaction?
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <TypeButton
              label="Credit"
              subtitle="Customer bought on credit"
              emoji="📌"
              selected={txType === 'credit'}
              color="#DC2626"
              bg="#FEF2F2"
              onClick={() => setTxType('credit')}
            />
            <TypeButton
              label="Payment Received"
              subtitle="Customer made a payment"
              emoji="✅"
              selected={txType === 'payment'}
              color="#16A34A"
              bg="#F0FDF4"
              onClick={() => setTxType('payment')}
            />
          </div>
          {error && <ErrorMsg message={error} />}
          <PrimaryButton className="w-full mt-2" onClick={goToAmount}>
            Continue
          </PrimaryButton>
        </div>
      )}

      {/* STEP: AMOUNT */}
      {step === STEPS.AMOUNT && (
        <div className="flex flex-col h-full">
          <div className="px-5 pb-2">
            <button
              className="flex items-center gap-1 text-sm mb-3"
              style={{ color: '#64716A' }}
              onClick={() => setStep(STEPS.TYPE)}
            >
              <ChevronLeft size={16} /> Back
            </button>
            <Badge variant={txType === 'credit' ? 'credit' : 'payment'} className="mb-3">
              {txType === 'credit' ? 'Credit' : 'Payment'}
            </Badge>
            {/* Amount display */}
            <div
              className="text-5xl font-bold mb-1 tracking-tight"
              style={{ color: '#29332F', minHeight: 60 }}
            >
              ₹{amountStr || <span style={{ color: '#E7E9E5' }}>0</span>}
            </div>
            {error && <ErrorMsg message={error} />}
          </div>

          {/* Keypad */}
          <div className="px-4 pb-2 grid grid-cols-3 gap-2 flex-1">
            {PAD_KEYS.map((key) => (
              <KeypadButton key={key} label={key} onPress={() => handleKey(key)} />
            ))}
          </div>

          {/* Description */}
          <div className="px-5 pb-3">
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (optional)"
              className="w-full px-3 py-2 rounded-lg border text-sm"
              style={{ borderColor: '#E7E9E5', color: '#29332F' }}
            />
          </div>

          <div className="px-5 pb-5">
            <PrimaryButton className="w-full" onClick={goToCustomer}>
              Continue
            </PrimaryButton>
          </div>
        </div>
      )}

      {/* STEP: CUSTOMER */}
      {step === STEPS.CUSTOMER && (
        <div className="p-5 space-y-3">
          <button
            className="flex items-center gap-1 text-sm"
            style={{ color: '#64716A' }}
            onClick={() => setStep(STEPS.AMOUNT)}
          >
            <ChevronLeft size={16} /> Back
          </button>
          <h3 className="text-sm font-semibold" style={{ color: '#29332F' }}>
            Select Customer
          </h3>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#64716A' }} />
            <input
              type="text"
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Search customers…"
              className="w-full pl-9 pr-3 py-2.5 rounded-lg border text-sm"
              style={{ borderColor: '#E7E9E5' }}
              autoFocus
            />
          </div>
          <div className="space-y-1 max-h-56 overflow-y-auto">
            {filteredCustomers.length === 0 && (
              <p className="text-sm text-center py-6" style={{ color: '#64716A' }}>
                No customers found.
              </p>
            )}
            {filteredCustomers.map((c) => (
              <button
                key={c.id}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors hover:bg-gray-50"
                style={{
                  backgroundColor: selectedCustomer?.id === c.id ? '#DCE9DF' : 'transparent',
                  border: selectedCustomer?.id === c.id ? '1.5px solid #173F35' : '1.5px solid transparent',
                }}
                onClick={() => { setSelectedCustomer(c); setError(''); }}
              >
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0"
                  style={{ backgroundColor: '#173F35', color: '#fff' }}
                >
                  {c.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-medium" style={{ color: '#29332F' }}>{c.name}</p>
                  {c.phone && <p className="text-xs" style={{ color: '#64716A' }}>{c.phone}</p>}
                </div>
              </button>
            ))}
          </div>
          {error && <ErrorMsg message={error} />}
          <PrimaryButton className="w-full" onClick={goToConfirm} disabled={!selectedCustomer}>
            Review Transaction
          </PrimaryButton>
        </div>
      )}

      {/* STEP: CONFIRM */}
      {step === STEPS.CONFIRM && (
        <TransactionConfirm
          transaction={{
            type: txType,
            amount,
            customerName: selectedCustomer?.name,
            description,
            date: new Date().toISOString(),
          }}
          onConfirm={handleConfirm}
          onBack={() => setStep(STEPS.CUSTOMER)}
          loading={loading}
        />
      )}
    </div>
  );
}

function TypeButton({ label, subtitle, emoji, selected, color, bg, onClick }) {
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-start gap-1 p-4 rounded-xl border-2 text-left transition-all"
      style={{
        borderColor: selected ? color : '#E7E9E5',
        backgroundColor: selected ? bg : '#fff',
      }}
    >
      <span className="text-2xl">{emoji}</span>
      <span className="text-sm font-semibold" style={{ color }}>
        {label}
      </span>
      <span className="text-xs" style={{ color: '#64716A' }}>
        {subtitle}
      </span>
    </button>
  );
}

function KeypadButton({ label, onPress }) {
  const isDelete = label === 'del';
  return (
    <button
      onPointerDown={(e) => { e.currentTarget.classList.add('keypress'); }}
      onPointerUp={(e) => { e.currentTarget.classList.remove('keypress'); onPress(); }}
      onPointerLeave={(e) => { e.currentTarget.classList.remove('keypress'); }}
      className="flex items-center justify-center rounded-xl text-xl font-semibold transition-colors active:scale-95"
      style={{
        height: 56,
        backgroundColor: isDelete ? '#FEF2F2' : '#F7F5EF',
        color: isDelete ? '#DC2626' : '#29332F',
        border: '1px solid #E7E9E5',
        fontSize: isDelete ? 14 : 22,
      }}
    >
      {isDelete ? <Delete size={20} /> : label}
    </button>
  );
}

function ErrorMsg({ message }) {
  return (
    <div className="flex items-center gap-2 text-sm" style={{ color: '#DC2626' }}>
      <AlertCircle size={15} />
      {message}
    </div>
  );
}
