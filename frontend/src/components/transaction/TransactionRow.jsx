/**
 * Transaction row — used in dashboard and transactions page.
 */
import { formatCurrency, formatRelativeTime } from '../../utils/helpers.js';
import { Badge, Avatar } from '../ui/index.jsx';
import { Clock } from 'lucide-react';

export default function TransactionRow({ transaction, onClick, compact = false }) {
  const { type, amount, customerName, description, date, synced, source } = transaction;
  const isCredit = type === 'credit';

  return (
    <button
      className="w-full flex items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-gray-50 rounded-lg"
      onClick={() => onClick?.(transaction)}
    >
      {/* Avatar */}
      <Avatar name={customerName} size={36} />

      {/* Middle */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium truncate" style={{ color: '#29332F' }}>
            {customerName}
          </span>
          {!synced && (
            <span title="Pending sync">
              <Clock size={12} style={{ color: '#D97706' }} />
            </span>
          )}
        </div>
        {!compact && description && (
          <p className="text-xs truncate mt-0.5" style={{ color: '#64716A' }}>
            {description}
          </p>
        )}
        <p className="text-xs mt-0.5" style={{ color: '#64716A' }}>
          {formatRelativeTime(date)}
        </p>
      </div>

      {/* Amount */}
      <div className="text-right flex-shrink-0">
        <span
          className="text-sm font-semibold"
          style={{ color: isCredit ? '#DC2626' : '#16A34A' }}
        >
          {isCredit ? '−' : '+'}{formatCurrency(amount)}
        </span>
        <div className="mt-0.5">
          <Badge variant={isCredit ? 'credit' : 'payment'}>
            {isCredit ? 'Credit' : 'Payment'}
          </Badge>
        </div>
      </div>
    </button>
  );
}
