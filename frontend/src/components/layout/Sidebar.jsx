import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  ArrowLeftRight,
  Settings,
  Mic,
  BookOpen,
  Wifi,
  WifiOff,
  Clock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ onClose }) {
  const { isOnline, pendingSyncCount } = useApp();
  const location = useLocation();

  return (
    <aside
      className="flex flex-col h-full"
      style={{ backgroundColor: '#173F35', color: '#fff' }}
    >
      {/* Brand */}
      <div
        className="flex items-center gap-3 px-6 py-5 border-b"
        style={{ borderColor: 'rgba(255,255,255,0.1)' }}
      >
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: '#E5A64B' }}
        >
          <BookOpen size={16} style={{ color: '#173F35' }} />
        </div>
        <div>
          <div className="font-semibold text-sm leading-tight" style={{ color: '#fff' }}>
            VoiceFirst
          </div>
          <div className="text-xs" style={{ color: 'rgba(255,255,255,0.6)' }}>
            Ledger
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onClose}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 ${
                isActive
                  ? 'text-white'
                  : 'hover:text-white'
              }`
            }
            style={({ isActive }) => ({
              backgroundColor: isActive ? 'rgba(255,255,255,0.15)' : 'transparent',
              color: isActive ? '#fff' : 'rgba(255,255,255,0.65)',
            })}
          >
            <Icon size={18} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Status footer */}
      <div
        className="px-4 py-4 border-t space-y-2"
        style={{ borderColor: 'rgba(255,255,255,0.1)' }}
      >
        {/* Online/offline */}
        <div className="flex items-center gap-2 text-xs" style={{ color: 'rgba(255,255,255,0.65)' }}>
          {isOnline ? (
            <>
              <Wifi size={13} className="text-green-400" />
              <span>Online</span>
            </>
          ) : (
            <>
              <WifiOff size={13} className="text-amber-400" />
              <span style={{ color: '#E5A64B' }}>Offline</span>
            </>
          )}
        </div>

        {/* Pending sync */}
        {pendingSyncCount > 0 && (
          <div className="flex items-center gap-2 text-xs" style={{ color: '#E5A64B' }}>
            <Clock size={13} />
            <span>{pendingSyncCount} pending sync</span>
          </div>
        )}
      </div>
    </aside>
  );
}
