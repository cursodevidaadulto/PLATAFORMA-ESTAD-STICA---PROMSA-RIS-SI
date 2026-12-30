import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Play,
  Download,
  FileText,
  Search,
  Info,
  CheckCircle2,
  AlertTriangle,
  Clock,
  FlaskConical,
} from 'lucide-react';
import { exportRowsToExcel, exportTableToPdf } from '../lib/exportUtils';
import type {
  BudgetRecord,
  PromsaRecord,
  QualityAudit,
  QualityObservation,
  Territory,
} from '../types/promsa';

interface QualityControlModuleProps {
  promsaRecords: PromsaRecord[];
  budgetRecords: BudgetRecord[];
  territories: Territory[];
  audits: QualityAudit[];
  observations: QualityObservation[];
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
}

interface LiveQualityResult {
  pp: string;
  anio: string;
  red: string;
  modoOrigen: 'keycloak_oficial' | 'auditoria_parquet_en_vivo';
  avisoOrigen: string;
  fecha_actualizacion: string | null;
  segundos: number;
  filasEvaluadas: number;
  citasUnicas: number;
  citasInconsistentes: number;
  porcentajeInconsistentes: number;
  porcentajeCalidad: number;
  establecimientosConInconsistencia: number;
  totalEstablecimientos: number;
  actividades: Array<{
    actividad: string;
    descripcion: string;
    evaluadas: number;
    inconsistentes: number;
    pct: number;
  }>;
  redes: Array<{
    red: string;
    microred: string;
    evaluadas: number;
    inconsistentes: number;
    pct: number;
  }>;
  establecimientos: Array<{
    microred: string;
    establecimiento: string;
    distrito: string;
    evaluadas: number;
    inconsistentes: number;
    pct: number;
  }>;
  tipos: Array<{
    actividad: string;
    descripcion: string;
    inconsistencia: string;
    cantidad: number;
    pct: number;
  }>;
  detalle: Array<{
    actividad: string;
    descripcion: string;
    id_cita: string;
    microred: string;
    establecimiento: string;
    fecha: string;
    inconsistencia: string;
    detalle: string;
  }>;
}

type QualitySubTab = 'Redes' | 'Establecimientos' | 'Tipos de inconsistencia' | 'Detalle Id_Cita';
const QUALITY_SUBTABS: QualitySubTab[] = [
  'Redes',
  'Establecimientos',
  'Tipos de inconsistencia',
  'Detalle Id_Cita',
];
const PROGRAMS = ['PP1001', 'PP002', 'PP024', 'PP016', 'PP017', 'PP018', 'PP131', 'OTROS'];

export const QualityControlModule: React.FC<QualityControlModuleProps> = () => {
  const [pp, setPp] = useState('PP1001');
  const [anio, setAnio] = useState('2026');
  const [actividad, setActividad] = useState('Todas las actividades');
  const [microredFilter, setMicroredFilter] = useState('');
  const [estabFilter, setEstabFilter] = useState('');
  const [search, setSearch] = useState('');
  const [activeSubTab, setActiveSubTab] = useState<QualitySubTab>('Redes');

  const [result, setResult] = useState<LiveQualityResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runQuality = useCallback(
    async (opts?: { pp?: string; anio?: string; actividad?: string; microred?: string; estab?: string }) => {
      const p = opts?.pp ?? pp;
      const y = opts?.anio ?? anio;
      const a = opts?.actividad ?? actividad;
      const mr = opts?.microred ?? microredFilter;
      const est = opts?.estab ?? estabFilter;

      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ pp: p, anio: y });
        if (a && a !== 'Todas las actividades') params.set('actividad', a);
        if (mr) params.set('microred', mr);
        if (est) params.set('establecimiento', est);

        const resp = await fetch(`/api/analitico/calidad?${params.toString()}`);
        const json = await resp.json();
        if (!resp.ok) throw new Error(json?.error || 'No se pudo ejecutar el control de calidad.');
        setResult(json as LiveQualityResult);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error consultando el servidor.');
      } finally {
        setLoading(false);
      }
    },
    [pp, anio, actividad, microredFilter, estabFilter]
  );

  // Run automatically on open so Control de Calidad is NEVER blank!
  useEffect(() => {
    void runQuality({ pp: 'PP1001', anio: '2026', actividad: 'Todas las actividades', microred: '', estab: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const microredOptions = useMemo(
    () => Array.from(new Set((result?.redes || []).map((r) => r.microred))).sort(),
    [result]
  );
  const estabOptions = useMemo(
    () =>
      Array.from(
        new Set(
          (result?.establecimientos || [])
            .filter((e) => !microredFilter || e.microred === microredFilter)
            .map((e) => e.establecimiento)
        )
      ).sort(),
    [result, microredFilter]
  );

  const filteredTipos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (result?.tipos || []).filter((t) => {
      if (!q) return true;
      return `${t.actividad} ${t.descripcion} ${t.inconsistencia}`.toLowerCase().includes(q);
    });
  }, [result, search]);

  const filteredDetalle = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (result?.detalle || []).filter((d) => {
      if (!q) return true;
      return `${d.actividad} ${d.id_cita} ${d.establecimiento} ${d.microred} ${d.inconsistencia}`.toLowerCase().includes(q);
    });
  }, [result, search]);

  const handleExportExcel = () => {
    if (!result) return;
    if (activeSubTab === 'Redes') {
      exportRowsToExcel(result.redes, 'Calidad_Microredes', `Control_Calidad_${result.pp}_Redes_SAN_IGNACIO_${result.anio}`);
    } else if (activeSubTab === 'Establecimientos') {
      exportRowsToExcel(result.establecimientos, 'Calidad_EESS', `Control_Calidad_${result.pp}_EESS_SAN_IGNACIO_${result.anio}`);
    } else if (activeSubTab === 'Tipos de inconsistencia') {
      exportRowsToExcel(filteredTipos, 'Tipos_Inconsistencia', `Control_Calidad_${result.pp}_Tipos_SAN_IGNACIO_${result.anio}`);
    } else {
      exportRowsToExcel(filteredDetalle, 'Detalle_Id_Cita', `Control_Calidad_${result.pp}_Detalle_SAN_IGNACIO_${result.anio}`);
    }
  };

  const handleExportPdf = () => {
    if (!result) return;
    exportTableToPdf({
      title: `Control de calidad (${result.pp} · ${result.anio}) – Red SAN IGNACIO`,
      subtitle: `Filas evaluadas: ${result.filasEvaluadas.toLocaleString('es-PE')} · Citas con inconsistencia: ${result.citasInconsistentes.toLocaleString('es-PE')} · Calidad: ${result.porcentajeCalidad.toFixed(2)}%`,
      headers: ['Actividad', 'Id_Cita', 'MicroRed', 'Establecimiento', 'Fecha', 'Inconsistencia'],
      body: filteredDetalle.slice(0, 300).map((d) => [
        d.actividad,
        d.id_cita,
        d.microred,
        d.establecimiento,
        d.fecha,
        d.inconsistencia,
      ]),
      fileName: `Control_Calidad_${result.pp}_SAN_IGNACIO_${result.anio}`,
    });
  };

  const maxMicroEval = (result?.redes || []).reduce((m, r) => Math.max(m, r.evaluadas), 1);

  return (
    <div className="space-y-4 text-[#172033]">
      {/* Origin Hero Banner matching analitico_promsa */}
      <header
        className="rounded-[18px] px-7 py-6 text-white"
        style={{
          background: 'linear-gradient(120deg, #123b5d, #21759b)',
          boxShadow: '0 8px 24px rgba(18, 59, 93, 0.18)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl sm:text-[28px] font-extrabold tracking-tight flex items-center gap-2.5">
              <FlaskConical className="w-6 h-6 text-sky-200" />
              Control de calidad de registros
            </h1>
            <p className="text-sm text-sky-50/90 max-w-3xl">
              Evalúa cada Id_Cita atribuible a una actividad del molde y marca inconsistencias de registro (duplicados, campos obligatorios vacíos, fechas, criterios de cumplimiento y código RENIPRESS). Solo lectura sobre Red SAN IGNACIO.
            </p>
            {result?.fecha_actualizacion && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/20 border border-white/20 px-3 py-1 text-xs font-semibold text-white">
                <Clock className="w-3.5 h-3.5" />
                Datos al {result.fecha_actualizacion} · {result.segundos} s · {result.filasEvaluadas.toLocaleString('es-PE')} filas evaluadas
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!result}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#123b5d] hover:bg-sky-50 px-3 py-2 text-xs font-semibold disabled:opacity-45 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={!result}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/90 text-[#123b5d] hover:bg-white px-3 py-2 text-xs font-semibold disabled:opacity-45 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              PDF
            </button>
          </div>
        </div>
      </header>

      {/* Origin .filtros.filtros-calidad */}
      <section className="rounded-[14px] bg-white border border-[#e2e8f0] p-4 shadow-[0_3px_12px_rgba(15,23,42,0.06)] space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-[#526176]">Programa</label>
            <select
              value={pp}
              onChange={(e) => {
                const next = e.target.value;
                setPp(next);
                setActividad('Todas las actividades');
                setMicroredFilter('');
                setEstabFilter('');
              }}
              className="h-10 rounded-[8px] border border-[#cdd7e3] bg-white px-2.5 text-xs"
            >
              {PROGRAMS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-[#526176]">Año</label>
            <select
              value={anio}
              onChange={(e) => setAnio(e.target.value)}
              className="h-10 rounded-[8px] border border-[#cdd7e3] bg-white px-2.5 text-xs"
            >
              <option value="2026">2026</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-[#526176]">Red</label>
            <select
              value="SAN IGNACIO"
              disabled
              className="h-10 rounded-[8px] border-2 border-[#176b91] bg-white px-2.5 text-xs font-semibold"
            >
              <option value="SAN IGNACIO">SAN IGNACIO</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-[#526176]">Ver detalle de la actividad</label>
            <select
              value={actividad}
              onChange={(e) => setActividad(e.target.value)}
              className="h-10 rounded-[8px] border border-[#cdd7e3] bg-white px-2.5 text-xs"
            >
              <option value="Todas las actividades">Todas las actividades</option>
              {(result?.actividades || []).map((a) => (
                <option key={a.actividad} value={a.actividad}>
                  {a.actividad} — {a.descripcion.slice(0, 60)}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => void runQuality()}
            disabled={loading}
            className="h-10 inline-flex items-center justify-center gap-2 rounded-[8px] bg-[#176b91] hover:bg-[#123b5d] px-4 text-xs font-bold text-white disabled:opacity-60 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            {loading ? 'Ejecutando…' : 'Ejecutar control de calidad'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#eef2f7]">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-[#526176]">MicroRed</label>
            <select
              value={microredFilter}
              onChange={(e) => {
                setMicroredFilter(e.target.value);
                setEstabFilter('');
              }}
              className="h-9 rounded-[8px] border border-[#cdd7e3] bg-[#f8fafc] px-2.5 text-xs"
            >
              <option value="">Todas las microrredes</option>
              {microredOptions.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-[#526176]">Establecimiento</label>
            <select
              value={estabFilter}
              onChange={(e) => setEstabFilter(e.target.value)}
              className="h-9 rounded-[8px] border border-[#cdd7e3] bg-[#f8fafc] px-2.5 text-xs"
            >
              <option value="">Todos los EE.SS.</option>
              {estabOptions.map((e) => (
                <option key={e} value={e}>{e}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-[#526176]">Buscar Id_Cita / inconsistencia</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#526176] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar..."
                className="h-9 w-full rounded-[8px] border border-[#cdd7e3] bg-[#f8fafc] pl-8 pr-2.5 text-xs"
              />
            </div>
          </div>
        </div>
      </section>

      {result && (
        <div
          className={`rounded-[12px] border px-4 py-3 text-xs flex items-start gap-2.5 ${
            result.modoOrigen === 'keycloak_oficial'
              ? 'bg-[#e9f7ee] border-[#cdebd6] text-[#1b6e35]'
              : 'bg-[#edf4fb] border-[#d0e2f2] text-[#123b5d]'
          }`}
        >
          {result.modoOrigen === 'keycloak_oficial' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#16a34a]" />
          ) : (
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#176b91]" />
          )}
          <span>{result.avisoOrigen}</span>
        </div>
      )}

      {error && (
        <div className="rounded-[12px] bg-[#fef2f2] border border-[#fecaca] p-4 text-xs text-[#991b1b] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Origin .metricas.metricas-4 */}
      {result && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-[14px] bg-white border border-[#e2e8f0] p-5 shadow-[0_3px_12px_rgba(15,23,42,0.05)]">
            <span className="text-xs font-medium text-[#526176]">Registros evaluados</span>
            <strong className="block font-display text-[1.8rem] font-extrabold text-[#123b5d] tabular-nums mt-1">
              {result.filasEvaluadas.toLocaleString('es-PE')}
            </strong>
            <span className="text-[11px] text-[#526176]">
              {result.citasUnicas.toLocaleString('es-PE')} citas únicas
            </span>
          </div>

          <div className="rounded-[14px] bg-white border border-[#e2e8f0] p-5 shadow-[0_3px_12px_rgba(15,23,42,0.05)]">
            <span className="text-xs font-medium text-[#526176]">Citas con inconsistencia</span>
            <strong className="block font-display text-[1.8rem] font-extrabold text-[#dc2626] tabular-nums mt-1">
              {result.citasInconsistentes.toLocaleString('es-PE')}
            </strong>
            <span className="text-[11px] text-[#526176]">
              {result.porcentajeInconsistentes.toFixed(2)}% del total evaluado
            </span>
          </div>

          <div className="rounded-[14px] bg-white border border-[#e2e8f0] p-5 shadow-[0_3px_12px_rgba(15,23,42,0.05)]">
            <span className="text-xs font-medium text-[#526176]">% de calidad</span>
            <strong className="block font-display text-[1.8rem] font-extrabold text-[#15803d] tabular-nums mt-1">
              {result.porcentajeCalidad.toFixed(2)}%
            </strong>
            <span className="text-[11px] text-[#526176]">Sin observaciones críticas</span>
          </div>

          <div className="rounded-[14px] bg-white border border-[#e2e8f0] p-5 shadow-[0_3px_12px_rgba(15,23,42,0.05)]">
            <span className="text-xs font-medium text-[#526176]">Establecimientos con obs.</span>
            <strong className="block font-display text-[1.8rem] font-extrabold text-[#176b91] tabular-nums mt-1">
              {result.establecimientosConInconsistencia} / {result.totalEstablecimientos}
            </strong>
            <span className="text-[11px] text-[#526176]">Dentro de Red San Ignacio</span>
          </div>
        </div>
      )}

      {/* Exact Origin Subtabs: Redes | Establecimientos | Tipos de inconsistencia | Detalle Id_Cita */}
      <section className="rounded-[16px] bg-white border border-[#e2e8f0] shadow-[0_3px_12px_rgba(15,23,42,0.06)] overflow-hidden">
        <nav className="flex flex-wrap gap-1 border-b border-[#d5e0ea] bg-[#f8fafc] px-4 pt-3">
          {QUALITY_SUBTABS.map((tab) => {
            const active = activeSubTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveSubTab(tab)}
                className={`rounded-t-[8px] px-4 py-2 text-xs font-semibold cursor-pointer ${
                  active
                    ? 'bg-[#176b91] text-white'
                    : 'bg-[#e8eef5] text-[#172033] hover:bg-[#d8e3ef]'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </nav>

        <div className="p-5">
          {loading ? (
            <div className="rounded-[12px] bg-[#edf4fb] p-6 text-center text-xs font-semibold text-[#123b5d]">
              ⏳ Calculando auditoría de calidad sobre los registros oficiales de San Ignacio…
            </div>
          ) : !result ? (
            <div className="p-6 text-center text-xs text-[#526176]">
              Seleccione el programa y el año, y pulse Ejecutar control de calidad.
            </div>
          ) : (
            <>
              {activeSubTab === 'Redes' && (
                <div className="overflow-auto rounded-[12px] border border-[#e2e8f0]">
                  <table className="w-full border-collapse text-xs">
                    <thead className="bg-[#f3f6fa] border-b border-[#d5e0ea] text-[#172033]">
                      <tr>
                        <th className="px-4 py-3 text-left font-bold">Red</th>
                        <th className="px-4 py-3 text-left font-bold">MicroRed</th>
                        <th className="px-4 py-3 text-right font-bold">Evaluadas</th>
                        <th className="px-4 py-3 text-right font-bold">Inconsistentes</th>
                        <th className="px-4 py-3 text-right font-bold">% Inconsistencia</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef2f7]">
                      {result.redes.map((r) => {
                        const pctBar = Math.min(100, (r.evaluadas / maxMicroEval) * 100);
                        return (
                          <tr key={`${r.red}-${r.microred}`} className="hover:bg-[#f8fafc]">
                            <td className="px-4 py-2.5 font-semibold text-[#123b5d]">{r.red}</td>
                            <td className="px-4 py-2.5 font-medium">{r.microred}</td>
                            <td
                              className="px-4 py-2.5 text-right font-mono tabular-nums"
                              style={{ backgroundImage: `linear-gradient(to left, #dcebf5 ${pctBar}%, transparent ${pctBar}%)` }}
                            >
                              {r.evaluadas.toLocaleString('es-PE')}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-[#dc2626]">
                              {r.inconsistentes.toLocaleString('es-PE')}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-[#176b91]">
                              {r.pct.toFixed(2)}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {activeSubTab === 'Establecimientos' && (
                <div className="max-h-[540px] overflow-auto rounded-[12px] border border-[#e2e8f0]">
                  <table className="w-full border-collapse text-xs">
                    <thead className="sticky top-0 bg-[#f3f6fa] border-b border-[#d5e0ea] text-[#172033]">
                      <tr>
                        <th className="px-4 py-3 text-left font-bold">MicroRed</th>
                        <th className="px-4 py-3 text-left font-bold">Establecimiento</th>
                        <th className="px-4 py-3 text-left font-bold">Distrito</th>
                        <th className="px-4 py-3 text-right font-bold">Evaluadas</th>
                        <th className="px-4 py-3 text-right font-bold">Inconsistentes</th>
                        <th className="px-4 py-3 text-right font-bold">% Inconsistencia</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef2f7]">
                      {result.establecimientos.map((e) => (
                        <tr key={`${e.microred}-${e.establecimiento}`} className="hover:bg-[#f8fafc]">
                          <td className="px-4 py-2.5 text-[#526176]">{e.microred}</td>
                          <td className="px-4 py-2.5 font-semibold text-[#123b5d]">{e.establecimiento}</td>
                          <td className="px-4 py-2.5 text-[#526176]">{e.distrito}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{e.evaluadas.toLocaleString('es-PE')}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-[#dc2626]">{e.inconsistentes.toLocaleString('es-PE')}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-[#176b91]">{e.pct.toFixed(2)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {activeSubTab === 'Tipos de inconsistencia' && (
                filteredTipos.length === 0 ? (
                  <div className="rounded-[12px] bg-[#e9f7ee] border border-[#cdebd6] p-6 text-center text-xs font-semibold text-[#1b6e35]">
                    Sin inconsistencias detectadas en la selección actual.
                  </div>
                ) : (
                  <div className="max-h-[540px] overflow-auto rounded-[12px] border border-[#e2e8f0]">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-[#f3f6fa] border-b border-[#d5e0ea] text-[#172033]">
                        <tr>
                          <th className="px-4 py-3 text-left font-bold">Actividad</th>
                          <th className="px-4 py-3 text-left font-bold">Descripción</th>
                          <th className="px-4 py-3 text-left font-bold">Inconsistencia</th>
                          <th className="px-4 py-3 text-right font-bold">Cantidad</th>
                          <th className="px-4 py-3 text-right font-bold">%</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eef2f7]">
                        {filteredTipos.map((t, i) => (
                          <tr key={`${t.actividad}-${t.inconsistencia}-${i}`} className="hover:bg-[#f8fafc]">
                            <td className="px-4 py-2.5 font-mono font-bold text-[#123b5d] whitespace-nowrap">{t.actividad}</td>
                            <td className="px-4 py-2.5 text-[#526176] max-w-sm truncate">{t.descripcion}</td>
                            <td className="px-4 py-2.5 font-medium text-[#dc2626]">{t.inconsistencia}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold">{t.cantidad.toLocaleString('es-PE')}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">{t.pct.toFixed(2)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              )}

              {activeSubTab === 'Detalle Id_Cita' && (
                filteredDetalle.length === 0 ? (
                  <div className="rounded-[12px] bg-[#e9f7ee] border border-[#cdebd6] p-6 text-center text-xs font-semibold text-[#1b6e35]">
                    Sin inconsistencias para mostrar en Detalle Id_Cita.
                  </div>
                ) : (
                  <div className="max-h-[540px] overflow-auto rounded-[12px] border border-[#e2e8f0]">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-[#f3f6fa] border-b border-[#d5e0ea] text-[#172033]">
                        <tr>
                          <th className="px-3 py-2.5 text-left font-bold">Actividad</th>
                          <th className="px-3 py-2.5 text-left font-bold">Id_Cita</th>
                          <th className="px-3 py-2.5 text-left font-bold">MicroRed</th>
                          <th className="px-3 py-2.5 text-left font-bold">Establecimiento</th>
                          <th className="px-3 py-2.5 text-left font-bold">Fecha</th>
                          <th className="px-3 py-2.5 text-left font-bold">Inconsistencia</th>
                          <th className="px-3 py-2.5 text-left font-bold">Detalle</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eef2f7]">
                        {filteredDetalle.map((d, i) => (
                          <tr key={`${d.id_cita}-${d.actividad}-${i}`} className="hover:bg-[#f8fafc]">
                            <td className="px-3 py-2 font-mono font-bold text-[#123b5d] whitespace-nowrap">{d.actividad}</td>
                            <td className="px-3 py-2 font-mono text-[#176b91] whitespace-nowrap">{d.id_cita}</td>
                            <td className="px-3 py-2 whitespace-nowrap text-[#526176]">{d.microred}</td>
                            <td className="px-3 py-2 whitespace-nowrap">{d.establecimiento}</td>
                            <td className="px-3 py-2 font-mono whitespace-nowrap">{d.fecha}</td>
                            <td className="px-3 py-2 font-medium text-[#dc2626]">{d.inconsistencia}</td>
                            <td className="px-3 py-2 text-[#526176]">{d.detalle}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
};
