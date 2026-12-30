import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  ShieldCheck,
  Wallet,
  MessageSquareText,
  Settings,
  LogOut,
  Menu,
  X,
  Wifi,
  WifiOff,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { INSTITUCION_NOMBRE, PLATAFORMA_TITULO } from '../data/sanIgnacioCatalog';
import type { ModuleKey } from '../types/promsa';

const EMBLEM_SRC = '/src/assets/images/ris_san_ignacio_emblem_1798647336897.jpg';

interface LayoutShellProps {
  activeModule: ModuleKey;
  onSelectModule: (m: ModuleKey) => void;
  lastUpdatedAt: string | null;
  onRefreshAll: () => void;
  refreshing: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  key: ModuleKey;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}> = [
  {
    key: 'analitico',
    label: 'Reporte Analítico PROMSA',
    shortDesc: 'SIR DIRESA Cajamarca',
    icon: BarChart3,
  },
  {
    key: 'calidad',
    label: 'Control de Calidad',
    shortDesc: 'Auditoría de registros',
    icon: ShieldCheck,
  },
  {
    key: 'presupuestal',
    label: 'Programas Presupuestales',
    shortDesc: 'Metas, avances y brechas',
    icon: Wallet,
  },
  {
    key: 'asistente',
    label: 'Asistente Virtual PROMO',
    shortDesc: 'Sistema oficial MINSA',
    icon: MessageSquareText,
  },
  {
    key: 'administracion',
    label: 'Administración',
    shortDesc: 'Usuarios, fuentes y carga',
    icon: Settings,
    adminOnly: true,
  },
];

export const LayoutShell: React.FC<LayoutShellProps> = ({
  activeModule,
  onSelectModule,
  lastUpdatedAt,
  onRefreshAll,
  refreshing,
  children,
}) => {
  const { user, profile, role, isAdmin, dbConnected, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [nowText, setNowText] = useState('');
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const updateClock = () => {
      const formatted = new Date().toLocaleString('es-PE', {
        timeZone: 'America/Lima',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
      setNowText(formatted);
    };
    updateClock();
    const timer = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const formattedLastUpdate = lastUpdatedAt
    ? new Date(lastUpdatedAt).toLocaleString('es-PE', {
        timeZone: 'America/Lima',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : 'Sin carga registrada';

  const handleSelect = (key: ModuleKey) => {
    onSelectModule(key);
    setSidebarOpen(false);
  };

  const connected = isOnline && dbConnected;

  return (
    <div className="min-h-screen flex bg-[#F4F7FA] text-[#0F1E33]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/45 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Persistent Institutional Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[272px] shrink-0 bg-[#0B2545] text-white flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Block */}
        <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => handleSelect('analitico')}
            className="flex items-center gap-3 text-left cursor-pointer min-w-0"
          >
            <div className="w-10 h-10 rounded-lg bg-white p-1 shrink-0">
              <img
                src={EMBLEM_SRC}
                alt="Emblema RIS San Ignacio"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-white leading-tight truncate">
                PROMSA RIS SI
              </p>
              <p className="text-[11px] text-slate-300 truncate mt-0.5">
                San Ignacio · Cajamarca
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Cerrar menú lateral"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1" aria-label="Navegación principal">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelect(item.key)}
                className={`w-full flex items-start gap-3 px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1D5B9B] text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium leading-tight truncate">{item.label}</p>
                  <p className={`text-[11px] mt-0.5 truncate ${active ? 'text-blue-100' : 'text-slate-400'}`}>
                    {item.shortDesc}
                  </p>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer Scope Info */}
        <div className="px-5 py-4 border-t border-white/10 text-[11px] text-slate-300 space-y-1">
          <p className="font-semibold text-white">Jurisdicción exclusiva</p>
          <p>Provincia de San Ignacio</p>
          <p className="text-slate-400">Dpto. de Cajamarca · Perú</p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Institutional Header Bar */}
        <header className="sticky top-0 z-30 bg-white border-b border-[#DDE4EC]">
          {/* Row 1: Institutional Identity & User Controls */}
          <div className="px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 -ml-2 rounded-lg text-slate-700 hover:bg-slate-100"
                aria-label="Abrir menú lateral"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-bold text-[#0B2545] truncate">
                  {PLATAFORMA_TITULO}
                </p>
                <p className="hidden sm:block text-xs text-slate-600 truncate">
                  {INSTITUCION_NOMBRE}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onRefreshAll}
                disabled={refreshing}
                title="Recargar registros desde la base de datos"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B2545] bg-[#F4F7FA] hover:bg-[#E7EEF5] border border-[#DDE4EC] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Actualizar
              </button>

              <div className="hidden md:flex items-center gap-2.5 pl-3 border-l border-[#DDE4EC]">
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={profile?.displayName || 'Usuario'}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-[#DDE4EC]"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[#134074] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                    {(profile?.displayName || user?.email || 'U').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="text-right leading-tight max-w-[170px]">
                  <p className="text-xs font-semibold text-[#0F1E33] truncate">
                    {profile?.displayName || user?.email}
                  </p>
                  <p className="text-[11px] text-slate-600 truncate">
                    {role === 'admin' ? 'Administrador' : 'Consulta'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-red-700 hover:bg-red-50 border border-[#DDE4EC] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Cerrar sesión</span>
              </button>
            </div>
          </div>

          {/* Row 2: Live Operational Strip (Clock, Connection, Last Data Update) */}
          <div className="px-4 sm:px-6 py-1.5 bg-[#F8FAFC] border-t border-[#E6ECF2] flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-[11px] text-slate-600">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums whitespace-nowrap">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>{nowText || '—'}</span>
              </span>
              <span aria-hidden="true" className="text-slate-300 hidden sm:inline">·</span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                {connected ? (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-[#16A34A]" />
                    <span className="text-[#166534] font-medium">Conectado</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-[#DC2626]" />
                    <span className="text-[#991B1B] font-medium">Sin conexión</span>
                  </>
                )}
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="text-slate-500">Última actualización de datos:</span>
              <span className="font-mono tabular-nums font-medium text-[#0F1E33]">
                {formattedLastUpdate}
              </span>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
