/**
 * TransactionConfirm — shared confirmation screen for both
 * voice and manual (keypad) transaction entry.
 */
import { Check, X, User, IndianRupee, FileText, Calendar } from 'lucide-react';
import { Badge, PrimaryButton, SecondaryButton } from '../ui/index.jsx';
import { formatCurrency, formatDateTime } from '../../utils/helpers.js';

export default function TransactionConfirm({ transaction, onConfirm, onBack, loading }) {
  const { type, amount, customerName, description, date } = transaction;
  const isCredit = type === 'credit';

  return (
    <div className="p-5 space-y-5">
      {/* Type + Amount hero */}
      <div
        className="rounded-xl p-5 text-center"
        style={{ backgroundColor: isCredit ? '#FEF2F2' : '#F0FDF4' }}
      >
        <Badge variant={isCredit ? 'credit' : 'payment'} className="mb-3 text-sm px-3 py-1">
          {isCredit ? '📌 Credit' : '✅ Payment Received'}
        </Badge>
        <div
          className="text-4xl font-bold"
          style={{ color: isCredit ? '#DC2626' : '#16A34A', letterSpacing: '-1px' }}
        >
          {formatCurrency(amount)}
        </div>
      </div>

      {/* Details */}
      <div className="space-y-3">
        <DetailRow icon={User} label="Customer" value={customerName || '—'} />
        <DetailRow icon={FileText} label="Description" value={description || 'No description'} />
        <DetailRow
          icon={Calendar}
          label="Date & Time"
          value={formatDateTime(date || new Date().toISOString())}
        />
      </div>

      {/* Warning */}
      <p className="text-xs text-center" style={{ color: '#64716A' }}>
        Review carefully. This transaction will be saved to your ledger.
      </p>

      {/* Actions */}
      <div className="flex gap-3">
        <SecondaryButton onClick={onBack} className="flex-1" disabled={loading}>
          <X size={16} />
          Edit
        </SecondaryButton>
        <PrimaryButton onClick={onConfirm} className="flex-1" loading={loading}>
          <Check size={16} />
          Confirm & Save
        </PrimaryButton>
      </div>
    </div>
  );
}

function DetailRow({ icon: Icon, label, value }) {
  return (
    <div
      className="flex items-start gap-3 p-3 rounded-lg"
      style={{ backgroundColor: '#F7F5EF' }}
    >
      <Icon size={16} className="mt-0.5 flex-shrink-0" style={{ color: '#64716A' }} />
      <div className="min-w-0">
        <p className="text-xs" style={{ color: '#64716A' }}>
          {label}
        </p>
        <p className="text-sm font-medium truncate" style={{ color: '#29332F' }}>
          {value}
        </p>
      </div>
    </div>
  );
}
