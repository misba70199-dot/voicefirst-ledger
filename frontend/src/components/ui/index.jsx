/**
 * Reusable UI primitives.
 */

export function Badge({ children, variant = 'default', className = '' }) {
  const styles = {
    credit: { backgroundColor: '#FEE2E2', color: '#DC2626' },
    payment: { backgroundColor: '#DCFCE7', color: '#16A34A' },
    pending: { backgroundColor: '#FEF3C7', color: '#D97706' },
    synced: { backgroundColor: '#DCE9DF', color: '#173F35' },
    voice: { backgroundColor: '#EDE9FE', color: '#7C3AED' },
    manual: { backgroundColor: '#F3F4F6', color: '#374151' },
    default: { backgroundColor: '#F3F4F6', color: '#374151' },
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${className}`}
      style={styles[variant] || styles.default}
    >
      {children}
    </span>
  );
}

export function Avatar({ name, size = 36 }) {
  const initials = name
    ? name.split(' ').slice(0, 2).map((n) => n[0]).join('').toUpperCase()
    : '?';

  // Deterministic color based on name
  const colors = [
    ['#173F35', '#DCE9DF'],
    ['#1e40af', '#DBEAFE'],
    ['#7C3AED', '#EDE9FE'],
    ['#C2410C', '#FED7AA'],
    ['#0F766E', '#CCFBF1'],
    ['#9D174D', '#FCE7F3'],
  ];
  const idx = name ? name.charCodeAt(0) % colors.length : 0;
  const [bg] = colors[idx];

  return (
    <div
      className="rounded-full flex items-center justify-center font-semibold flex-shrink-0"
      style={{
        width: size,
        height: size,
        backgroundColor: bg,
        color: '#fff',
        fontSize: size * 0.36,
      }}
    >
      {initials}
    </div>
  );
}

export function Spinner({ size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      className="animate-spin"
    >
      <circle cx="12" cy="12" r="10" strokeOpacity={0.2} />
      <path d="M12 2 A10 10 0 0 1 22 12" />
    </svg>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
      <div
        className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
        style={{ backgroundColor: '#DCE9DF' }}
      >
        <Icon size={28} style={{ color: '#173F35' }} />
      </div>
      <h3 className="text-base font-semibold mb-1" style={{ color: '#29332F' }}>
        {title}
      </h3>
      <p className="text-sm mb-4 max-w-xs" style={{ color: '#64716A' }}>
        {description}
      </p>
      {action}
    </div>
  );
}

export function Card({ children, className = '', style = {} }) {
  return (
    <div
      className={`bg-white rounded-xl border ${className}`}
      style={{ borderColor: '#E7E9E5', boxShadow: '0 1px 3px rgba(0,0,0,0.06)', ...style }}
    >
      {children}
    </div>
  );
}

export function SummaryCard({ label, value, icon: Icon, iconBg, trend, trendLabel }) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium mb-1" style={{ color: '#64716A' }}>
            {label}
          </p>
          <p className="text-2xl font-bold" style={{ color: '#29332F', letterSpacing: '-0.5px' }}>
            {value}
          </p>
          {trendLabel && (
            <p className="text-xs mt-1" style={{ color: '#64716A' }}>
              {trendLabel}
            </p>
          )}
        </div>
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: iconBg || '#DCE9DF' }}
        >
          <Icon size={20} style={{ color: '#173F35' }} />
        </div>
      </div>
    </Card>
  );
}

export function Divider({ className = '' }) {
  return <div className={`border-t ${className}`} style={{ borderColor: '#E7E9E5' }} />;
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className = '' }) {
  return (
    <div className={`relative ${className}`}>
      <svg
        className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#64716A"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="11" cy="11" r="8" />
        <path d="M21 21l-4.35-4.35" />
      </svg>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-9 pr-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2"
        style={{
          borderColor: '#E7E9E5',
          color: '#29332F',
          backgroundColor: '#fff',
          '--tw-ring-color': '#E5A64B',
        }}
      />
    </div>
  );
}

export function PrimaryButton({ children, onClick, disabled, className = '', type = 'button', loading }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      style={{ backgroundColor: '#173F35', color: '#fff' }}
    >
      {loading && <Spinner size={16} />}
      {children}
    </button>
  );
}

export function SecondaryButton({ children, onClick, disabled, className = '', type = 'button' }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 ${className}`}
      style={{ borderColor: '#E7E9E5', color: '#29332F' }}
    >
      {children}
    </button>
  );
}
