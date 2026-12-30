import React, { useState } from 'react';
import { ShieldCheck, BarChart3, CheckSquare, Wallet, MessageSquareText, AlertCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { INSTITUCION_NOMBRE, PLATAFORMA_TITULO } from '../data/sanIgnacioCatalog';

const EMBLEM_SRC = '/src/assets/images/ris_san_ignacio_emblem_1798647336897.jpg';
const BANNER_SRC = '/src/assets/images/san_ignacio_banner_1798647337195.jpg';

export const LoginView: React.FC = () => {
  const { signInWithGoogle, authError } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-12 bg-[#F4F7FA]">
      {/* Left Institutional Visual Column */}
      <div className="relative hidden lg:flex lg:col-span-7 flex-col justify-between overflow-hidden bg-[#0B2545] p-12 text-white">
        <img
          src={BANNER_SRC}
          alt="Valle cafetalero de San Ignacio, Cajamarca"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-60"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#07192F]/95 via-[#0B2545]/75 to-[#0B2545]/55"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-lg bg-white p-1 shrink-0 shadow-sm">
            <img
              src={EMBLEM_SRC}
              alt="Emblema RIS San Ignacio"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <p className="text-xs font-medium tracking-wide text-slate-200">
              Gobierno Regional de Cajamarca · DIRESA
            </p>
            <p className="font-display text-sm font-bold text-white">
              {INSTITUCION_NOMBRE}
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl">
          <h1 className="font-display text-4xl font-bold leading-tight text-white [text-wrap:balance]">
            Plataforma Estadística PROMSA RIS San Ignacio
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-200">
            Sistema institucional de información sanitaria, control de calidad con trazabilidad y seguimiento de programas presupuestales, delimitado exclusivamente a la provincia de San Ignacio.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-4 pt-8 border-t border-white/15">
            <div className="flex items-start gap-3">
              <BarChart3 className="w-5 h-5 text-teal-300 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">Reporte Analítico</p>
                <p className="text-xs text-slate-300 mt-0.5">Filtros territoriales dinámicos y exportación Excel/PDF</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CheckSquare className="w-5 h-5 text-teal-300 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">Control de Calidad</p>
                <p className="text-xs text-slate-300 mt-0.5">Validación sin alterar datos originales y auditoría</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Wallet className="w-5 h-5 text-teal-300 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">Programas Presupuestales</p>
                <p className="text-xs text-slate-300 mt-0.5">Seguimiento de metas físicas, avance y brechas</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MessageSquareText className="w-5 h-5 text-teal-300 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">Asistente PROMO</p>
                <p className="text-xs text-slate-300 mt-0.5">Acceso directo e íntegro al asistente oficial MINSA</p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-3 text-xs text-slate-300">
          <span>Provincia de San Ignacio</span>
          <span aria-hidden="true">·</span>
          <span>7 distritos y 7 microrredes</span>
          <span aria-hidden="true">·</span>
          <span>Información exclusiva RIS SI</span>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:col-span-5 flex flex-col justify-center items-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-[#DDE4EC] rounded-xl p-8 sm:p-10">
          <div className="flex items-center gap-3.5 mb-8">
            <div className="w-12 h-12 rounded-lg border border-[#DDE4EC] bg-white p-1 shrink-0">
              <img
                src={EMBLEM_SRC}
                alt="Emblema RIS San Ignacio"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B2545] leading-snug">
                {PLATAFORMA_TITULO}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">{INSTITUCION_NOMBRE}</p>
            </div>
          </div>

          <h3 className="font-display text-xl font-bold text-[#0F1E33]">
            Acceso institucional
          </h3>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Inicie sesión con su cuenta de Google verificada para consultar los módulos estadísticos. Los permisos de importación, sincronización y configuración están reservados para administradores autorizados.
          </p>

          {authError && (
            <div className="mt-5 flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleLogin}
            disabled={submitting}
            className="mt-7 w-full flex items-center justify-center gap-3 px-4 py-3 text-sm font-semibold text-white bg-[#0B2545] hover:bg-[#134074] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#FFFFFF"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            {submitting ? 'Verificando acceso...' : 'Ingresar con cuenta de Google'}
          </button>

          <div className="mt-8 pt-6 border-t border-[#DDE4EC] flex items-start gap-2.5 text-xs text-slate-600">
            <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Las reglas de seguridad de la base de datos bloquean automáticamente cualquier registro externo a la provincia de San Ignacio. No se muestran datos de demostración como cifras reales.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
