import { CheckCircle, AlertCircle, Info } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';

const VARIANTS = {
  success: { icon: CheckCircle, bg: '#173F35', color: '#fff' },
  error: { icon: AlertCircle, bg: '#DC2626', color: '#fff' },
  info: { icon: Info, bg: '#1e40af', color: '#fff' },
  warning: { icon: AlertCircle, bg: '#D97706', color: '#fff' },
};

export default function Toast() {
  const { toast } = useApp();
  if (!toast) return null;

  const { icon: Icon, bg, color } = VARIANTS[toast.variant] || VARIANTS.success;

  return (
    <div
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 toast-enter"
      style={{ minWidth: 280, maxWidth: 400 }}
    >
      <div
        className="flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg"
        style={{ backgroundColor: bg, color }}
      >
        <Icon size={18} className="flex-shrink-0" />
        <span className="text-sm font-medium flex-1">{toast.message}</span>
      </div>
    </div>
  );
}
