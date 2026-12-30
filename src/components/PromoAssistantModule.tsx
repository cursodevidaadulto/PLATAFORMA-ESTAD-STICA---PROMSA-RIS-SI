import React, { useState } from 'react';
import { ExternalLink, MessageSquareText, RefreshCw, ShieldAlert } from 'lucide-react';
import { REFERENCIAS_OFICIALES } from '../data/sanIgnacioCatalog';
import type { SourceCheckResult } from '../types/promsa';

interface PromoAssistantModuleProps {
  sourceStatus?: SourceCheckResult;
  onRecheck: () => void;
  checking: boolean;
}

export const PromoAssistantModule: React.FC<PromoAssistantModuleProps> = ({
  sourceStatus,
  onRecheck,
  checking,
}) => {
  const [forceFallback, setForceFallback] = useState(false);
  const iframeBlocked = forceFallback || sourceStatus?.iframeAllowed === false;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#0F766E]">Integración Original Sin Modificaciones</p>
          <h1 className="font-display text-2xl font-bold text-[#0B2545] mt-1">
            Asistente Virtual PROMO
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Acceso directo e íntegro al asistente oficial de Promoción de la Salud del MINSA, sin alterar su diseño, lógica ni identidad.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRecheck}
            disabled={checking}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-[#DDE4EC] rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            Verificar disponibilidad
          </button>
          <a
            href={REFERENCIAS_OFICIALES.asistente}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2545] hover:bg-[#134074] rounded-lg whitespace-nowrap"
          >
            Abrir en pestaña independiente
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Main Container */}
      {!iframeBlocked ? (
        <div className="bg-white border border-[#DDE4EC] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-2.5 bg-[#F8FAFC] border-b border-[#DDE4EC] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <span className="truncate font-mono text-[11px]">{REFERENCIAS_OFICIALES.asistente}</span>
            <button
              type="button"
              onClick={() => setForceFallback(true)}
              className="text-xs font-medium text-[#134074] hover:underline cursor-pointer whitespace-nowrap"
            >
              ¿No carga la vista incrustada? Cambiar a acceso externo
            </button>
          </div>
          <iframe
            src={REFERENCIAS_OFICIALES.asistente}
            title="Asistente Virtual PROMO - Promoción de la Salud MINSA"
            className="w-full h-[680px] border-0 bg-white"
            allow="clipboard-write; microphone"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      ) : (
        <div className="bg-white border border-[#DDE4EC] rounded-xl p-8 sm:p-12 text-center max-w-2xl mx-auto space-y-5">
          <div className="mx-auto w-14 h-14 rounded-xl bg-[#EFF6FF] text-[#134074] flex items-center justify-center">
            <MessageSquareText className="w-7 h-7" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-[#0B2545]">
              Acceso externo al Asistente Virtual PROMO
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              El servidor de destino restringe la incrustación directa mediante cabeceras de seguridad del navegador. Para respetar estrictamente la integridad del sistema original sin alterarlo, ábralo directamente en una pestaña independiente.
            </p>
          </div>

          {sourceStatus?.frameHeader && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono">{sourceStatus.frameHeader}</span>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <a
              href={REFERENCIAS_OFICIALES.asistente}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B2545] hover:bg-[#134074] rounded-lg transition-colors"
            >
              Ingresar al Asistente PROMO original
              <ExternalLink className="w-4 h-4" />
            </a>
            {forceFallback && sourceStatus?.iframeAllowed !== false && (
              <button
                type="button"
                onClick={() => setForceFallback(false)}
                className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-[#F4F7FA] hover:bg-[#E7EEF5] border border-[#DDE4EC] rounded-lg cursor-pointer"
              >
                Reintentar vista incrustada
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
