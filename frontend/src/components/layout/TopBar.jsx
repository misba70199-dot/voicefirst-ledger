import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, Mic, Plus, Wifi, WifiOff, Clock } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';

const PAGE_TITLES = {
  '/': 'Dashboard',
  '/customers': 'Customers',
  '/transactions': 'Transactions',
  '/settings': 'Settings',
};

function formatDate(date) {
  return date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function TopBar({ onMenuToggle, isMobileMenuOpen }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isOnline, pendingSyncCount } = useApp();

  const title = PAGE_TITLES[location.pathname] ?? 'VoiceFirst Ledger';

  return (
    <header
      className="sticky top-0 z-30 flex items-center justify-between gap-4 px-4 md:px-6 h-14 md:h-16 border-b bg-white"
      style={{ borderColor: '#E7E9E5' }}
    >
      {/* Left: hamburger (mobile) + title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          className="md:hidden p-1.5 rounded-lg transition-colors hover:bg-gray-100"
          onClick={onMenuToggle}
          aria-label="Toggle menu"
        >
          {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        <div className="min-w-0">
          <h1 className="text-base md:text-lg font-semibold truncate" style={{ color: '#29332F' }}>
            {title}
          </h1>
          <p className="text-xs hidden sm:block" style={{ color: '#64716A' }}>
            {formatDate(new Date())}
          </p>
        </div>
      </div>

      {/* Right: status + actions */}
      <div className="flex items-center gap-2 flex-shrink-0">
        {/* Online/offline pill */}
        <div
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
          style={{
            backgroundColor: isOnline ? '#DCE9DF' : '#FEF3C7',
            color: isOnline ? '#173F35' : '#92400E',
          }}
        >
          {isOnline ? <Wifi size={12} /> : <WifiOff size={12} />}
          {isOnline ? 'Online' : 'Offline'}
        </div>

        {/* Pending sync badge */}
        {pendingSyncCount > 0 && (
          <div
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
            style={{ backgroundColor: '#FEF3C7', color: '#92400E' }}
          >
            <Clock size={12} />
            {pendingSyncCount} pending
          </div>
        )}

        {/* Quick Entry */}
        <button
          onClick={() => navigate('/transactions?action=quick-entry')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:opacity-90"
          style={{ backgroundColor: '#173F35', color: '#fff' }}
        >
          <Plus size={14} />
          <span className="hidden sm:inline">Quick Entry</span>
        </button>

        {/* Voice */}
        <button
          onClick={() => navigate('/transactions?action=voice')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:opacity-90"
          style={{ backgroundColor: '#E5A64B', color: '#fff' }}
        >
          <Mic size={14} />
          <span className="hidden sm:inline">Speak</span>
        </button>
      </div>
    </header>
  );
}
