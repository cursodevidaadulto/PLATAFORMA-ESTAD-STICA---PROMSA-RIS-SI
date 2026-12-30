import React, { useState } from 'react';
import { X, Upload, Download, CheckCircle2, AlertTriangle, FileSpreadsheet } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { commitParsedUpload } from '../services/promsaService';
import type { ParseUploadResponse, Territory } from '../types/promsa';

interface DataImportDrawerProps {
  open: boolean;
  defaultTipo: 'analitico' | 'presupuestal' | 'establecimientos';
  territories: Territory[];
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

export const DataImportDrawer: React.FC<DataImportDrawerProps> = ({
  open,
  defaultTipo,
  territories,
  onClose,
  onSuccess,
}) => {
  const { getIdToken } = useAuth();
  const [tipo, setTipo] = useState<'analitico' | 'presupuestal' | 'establecimientos'>(defaultTipo);
  const [file, setFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParseUploadResponse | null>(null);
  const [commitResult, setCommitResult] = useState<{
    inserted: number;
    skippedDuplicates: number;
  } | null>(null);

  React.useEffect(() => {
    if (open) {
      setTipo(defaultTipo);
      setFile(null);
      setPreview(null);
      setError(null);
      setCommitResult(null);
    }
  }, [open, defaultTipo]);

  if (!open) return null;

  const handleAnalyze = async () => {
    if (!file) {
      setError('Seleccione un archivo Excel (.xlsx, .xls) o CSV.');
      return;
    }
    setError(null);
    setPreview(null);
    setCommitResult(null);
    setParsing(true);

    try {
      const token = await getIdToken();
      if (!token) throw new Error('Sesión no disponible.');

      const form = new FormData();
      form.append('file', file);
      form.append('tipo', tipo);
      if (territories.length > 0) {
        form.append(
          'knownEstablishments',
          JSON.stringify(territories.map((t) => t.establecimiento))
        );
      }

      const resp = await fetch('/api/parse-upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json?.error || 'Error al analizar el archivo.');
      }
      setPreview(json as ParseUploadResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error procesando el archivo.');
    } finally {
      setParsing(false);
    }
  };

  const handleCommit = async () => {
    if (!preview) return;
    setError(null);
    setCommitting(true);
    try {
      const result = await commitParsedUpload(preview);
      setCommitResult(result);
      await onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar en la base de datos.');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-900/45">
      <div className="w-full max-w-xl h-full bg-white shadow-xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DDE4EC] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0B2545]">
              Importar datos Excel / CSV
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Filtrado estricto automático: solo registros de la provincia de San Ignacio.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
            aria-label="Cerrar panel de importación"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Tipo */}
          <div>
            <label className="block text-xs font-semibold text-[#0F1E33] mb-2">
              Destino de la información
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
              {[
                { key: 'analitico', label: 'Analítico' },
                { key: 'presupuestal', label: 'Presupuestal' },
                { key: 'establecimientos', label: 'IPRESS' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setTipo(opt.key as typeof tipo);
                    setPreview(null);
                    setCommitResult(null);
                  }}
                  className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    tipo === opt.key
                      ? 'bg-white text-[#0B2545] shadow-sm'
                      : 'text-slate-600 hover:text-[#0B2545]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Plantilla oficial */}
          <div className="p-4 bg-[#F8FAFC] border border-[#DDE4EC] rounded-lg flex items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <FileSpreadsheet className="w-5 h-5 text-[#0F766E] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#0F1E33]">
                  Plantilla Excel compatible ({tipo})
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Incluye columnas exactas e instrucciones de San Ignacio.
                </p>
              </div>
            </div>
            <a
              href={`/api/templates/${tipo}`}
              download
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#134074] bg-white border border-[#DDE4EC] rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar
            </a>
          </div>

          {/* File Selector */}
          <div>
            <label className="block text-xs font-semibold text-[#0F1E33] mb-2">
              Archivo Excel (.xlsx, .xls) o CSV (.csv)
            </label>
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-[#C7D3E0] hover:border-[#1D5B9B] rounded-xl p-6 text-center cursor-pointer transition-colors bg-[#FAFBFD]">
              <Upload className="w-7 h-7 text-[#134074] mb-2" />
              <span className="text-sm font-medium text-[#0F1E33]">
                {file ? file.name : 'Haga clic para seleccionar un archivo'}
              </span>
              <span className="text-xs text-slate-500 mt-1">
                Máximo 10 MB · hasta 5,000 filas por carga
              </span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="sr-only"
                onChange={(e) => {
                  setFile(e.target.files?.[0] || null);
                  setPreview(null);
                  setCommitResult(null);
                  setError(null);
                }}
              />
            </label>
          </div>

          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-xs text-red-800">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Validation Summary Preview */}
          {preview && !commitResult && (
            <div className="border border-[#DDE4EC] rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#DDE4EC]">
                <h3 className="text-xs font-bold text-[#0B2545]">
                  Resultado de validación previa (aún no guardado)
                </h3>
              </div>
              <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-4 text-center">
                <div>
                  <p className="text-[11px] text-slate-500">Total filas</p>
                  <p className="font-mono tabular-nums text-lg font-bold text-[#0F1E33]">{preview.totalFilas}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">San Ignacio válidas</p>
                  <p className="font-mono tabular-nums text-lg font-bold text-[#166534]">{preview.filasValidas}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Otras provincias</p>
                  <p className="font-mono tabular-nums text-lg font-bold text-[#991B1B]">{preview.filasDescartadasOtrasProvincias}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Duplicadas</p>
                  <p className="font-mono tabular-nums text-lg font-bold text-[#92400E]">{preview.filasDuplicadas}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Observadas</p>
                  <p className="font-mono tabular-nums text-lg font-bold text-[#92400E]">{preview.filasObservadas}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Calidad</p>
                  <p className="font-mono tabular-nums text-lg font-bold text-[#0F766E]">{preview.porcentajeCalidad.toFixed(1)}%</p>
                </div>
              </div>

              {preview.provinciasDescartadas.length > 0 && (
                <div className="px-4 py-3 bg-amber-50 border-t border-amber-200 text-xs text-amber-900">
                  <strong>Provincias excluidas automáticamente:</strong>{' '}
                  {preview.provinciasDescartadas.join(', ')}.
                </div>
              )}

              {preview.observations.length > 0 && (
                <div className="px-4 py-3 border-t border-[#DDE4EC] max-h-44 overflow-y-auto space-y-2">
                  <p className="text-[11px] font-semibold text-slate-600">
                    Muestra de observaciones ({preview.observations.length})
                  </p>
                  {preview.observations.slice(0, 8).map((obs, idx) => (
                    <div key={idx} className="text-[11px] text-slate-700 pb-2 border-b border-slate-100 last:border-b-0">
                      <span className="font-mono font-semibold text-[#0B2545]">{obs.filaReferencia}</span>
                      {' · '}
                      <span className="font-medium">{obs.campo}:</span> {obs.detalle}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {commitResult && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3 text-sm text-emerald-900">
              <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Carga completada con trazabilidad</p>
                <p className="text-xs mt-1">
                  Se incorporaron <strong>{commitResult.inserted}</strong> registros válidos de San Ignacio. Duplicados omitidos: <strong>{commitResult.skippedDuplicates}</strong>. Las observaciones quedaron registradas en Control de Calidad.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-[#DDE4EC] bg-[#F8FAFC] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors cursor-pointer"
          >
            Cerrar
          </button>
          {!preview && (
            <button
              type="button"
              onClick={() => void handleAnalyze()}
              disabled={!file || parsing}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#134074] hover:bg-[#0B2545] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {parsing ? 'Analizando archivo...' : 'Validar archivo'}
            </button>
          )}
          {preview && !commitResult && (
            <button
              type="button"
              onClick={() => void handleCommit()}
              disabled={committing || preview.filasValidas === 0 && preview.observations.length === 0}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D9488] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {committing ? 'Guardando en base de datos...' : 'Confirmar y guardar'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
