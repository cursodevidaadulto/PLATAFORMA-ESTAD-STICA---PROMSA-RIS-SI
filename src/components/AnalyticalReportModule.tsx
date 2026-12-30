import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  Download,
  FileText,
  Upload,
  ExternalLink,
  Search,
  Clock,
  FolderOpen,
  Zap,
  CheckCircle2,
  Pin,
  BarChart2,
  Users,
  Building2,
  FlaskConical,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Star,
} from 'lucide-react';
import { REFERENCIAS_OFICIALES } from '../data/sanIgnacioCatalog';
import { exportRowsToExcel, exportTableToPdf } from '../lib/exportUtils';
import type { PromsaRecord, Territory } from '../types/promsa';

interface AnalyticalReportModuleProps {
  records: PromsaRecord[];
  territories: Territory[];
  isAdmin: boolean;
  onOpenImport: () => void;
  sirUpdatedAt?: string | null;
  catalogoFechaActualizacion?: string | null;
  onOpenQualityTab?: () => void;
}

interface CatalogoEstab {
  id: string;
  nombre: string;
  microred: string;
  distrito: string;
  categoria: string;
  codigoUnico: string;
}

interface CatalogoResponse {
  anios: string[];
  latestYear: string;
  fecha_actualizacion: string | null;
  estado: string;
  red: string;
  microredes: string[];
  establecimientos: CatalogoEstab[];
  programasTabs: string[];
  programas: Record<
    string,
    {
      count: number;
      escenarios: string[];
      items: Array<{
        codigo: string;
        descripcion: string;
        Componente?: string;
        Trazador?: boolean;
        hasSeguimiento?: boolean;
        hasIndicador?: boolean;
        esPersona?: boolean;
      }>;
    }
  >;
  authenticated?: boolean;
  hasAuthCredentials: boolean;
}

interface PivotResult {
  codigo: string;
  descripcion: string;
  componente: string;
  trazador: boolean;
  pagina: string;
  archivo: string | null;
  error: string | null;
  hasDatos?: boolean;
  hasSeguimiento?: boolean;
  hasIndicador?: boolean;
  esPersona?: boolean;
  indicadorRangos?: Record<string, string>;
  indicadorError?: string | null;
  omitidos?: string[];
  totalRegistros: number;
  citasUnicas: number;
  establecimientos: number;
  rowFields: string[];
  colFields: string[];
  valueFields: string[];
  valueLabel: string;
  colKeys: string[];
  rows: Array<{
    keys: string[];
    values: Record<string, number>;
    idCitasByCol?: Record<string, string[]>;
    rowTotal: number;
    citas?: string[];
  }>;
  colTotals: Record<string, number>;
  grandTotal: number;
  chartSeries: Array<{ label: string; valor: number }>;
  chartByMicrored?: Array<{ label: string; valor: number }>;
  chartByEstab?: Array<{ label: string; valor: number }>;
  idCitaSample: Array<{
    idCita: string;
    fecha: string;
    microred: string;
    establecimiento: string;
    filas: string;
    columna: string;
    valor: number;
  }>;
}

interface QueryResponse {
  pp: string;
  anio: string;
  red: string;
  authenticated?: boolean;
  fecha_actualizacion: string | null;
  estado: string;
  procesados: number;
  totalItems: number;
  segundos: number;
  resultados: PivotResult[];
}

interface DatosResponse {
  codigo: string;
  descripcion: string;
  authenticated: boolean;
  hasDni: boolean;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  columnas: string[];
  filas: Array<Record<string, string | number>>;
}

interface SeguimientoResponse {
  codigo: string;
  descripcion: string;
  hasDni: boolean;
  totalRegistros: number;
  cumplenAmbas: number | null;
  columnaConsejerias: string | null;
  omitidos: string[];
  rowFields: string[];
  colFields: string[];
  colKeys: string[];
  requeridas: boolean[] | null;
  rows: Array<{ keys: string[]; cells: Record<string, string | number> }>;
}

interface IndicadorResponse {
  codigo: string;
  descripcion: string;
  nivel: 'Red' | 'MicroRed' | 'Establecimiento';
  groupCols: string[];
  estado: string;
  anioCumplimiento: string;
  aniosDisponibles: string[];
  total: {
    ninos: number;
    paquete: number;
    segun_edad: number;
    no_puede: number;
  };
  grupos: Array<{
    Red: string;
    MicroRed?: string;
    Nombre_Establecimiento?: string;
    ninos: number;
    paquete: number;
    segun_edad: number;
    no_puede: number;
  }>;
  porRango: Array<{
    rango: string;
    con_atencion: number;
    cumple_rango: number;
    faltan: number;
  }>;
  detalleTotal: number;
  detalleCols: string[];
  detalle: Array<Record<string, string | number>>;
}

type ItemSubTab = 'Analítico' | 'Id_Cita' | 'Datos' | 'Seguimiento' | 'Indicador' | 'Gráficos';

const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0'));
const ORIGIN_TAB_ORDER = ['PP1001', 'PP002', 'PP024', 'PP016', 'PP017', 'PP018', 'PP131', 'OTROS'];

const INDICADOR_ESTADOS = [
  'Todos',
  'Cumple según edad (paquete 1 y 0)',
  'Cumple según edad - paquete completo (1)',
  'Cumple según edad - paquete en curso (0)',
  'No puede cumplir (oportunidad pasada)',
  'En curso (28 días o menos)',
] as const;

const fmt = (n: number | undefined | null) => Number(n ?? 0).toLocaleString('es-PE');
const pct = (num: number, den: number) => (den > 0 ? Math.round((num / den) * 1000) / 10 : 0);

interface FilterSnapshot {
  microred: string;
  establecimiento: string;
  mes: string;
  dia: string;
}

const ActivityCard: React.FC<{
  item: PivotResult;
  pp: string;
  anio: string;
  filters: FilterSnapshot;
}> = ({ item, pp, anio, filters }) => {
  // Exact origin tab order: Analítico | Id_Cita | Datos | Seguimiento? | Indicador? | Gráficos
  const availableTabs = useMemo<ItemSubTab[]>(() => {
    const tabs: ItemSubTab[] = ['Analítico', 'Id_Cita'];
    if (item.hasDatos !== false) {
      tabs.push('Datos');
      if (item.hasSeguimiento) tabs.push('Seguimiento');
    }
    if (item.hasIndicador) tabs.push('Indicador');
    tabs.push('Gráficos');
    return tabs;
  }, [item.hasDatos, item.hasSeguimiento, item.hasIndicador]);

  const [subTab, setSubTab] = useState<ItemSubTab>('Analítico');
  const [citaSearch, setCitaSearch] = useState('');
  const [citaMode, setCitaMode] = useState<'pivote' | 'lista'>('pivote');
  const [chartGroup, setChartGroup] = useState<'fila' | 'microred' | 'estab'>('fila');

  // Datos tab state
  const [datosDni, setDatosDni] = useState('');
  const [datosPage, setDatosPage] = useState(0);
  const [datosData, setDatosData] = useState<DatosResponse | null>(null);
  const [datosLoading, setDatosLoading] = useState(false);
  const [datosError, setDatosError] = useState<string | null>(null);
  const [datosExporting, setDatosExporting] = useState(false);

  // Seguimiento tab state
  const [segDni, setSegDni] = useState('');
  const [segData, setSegData] = useState<SeguimientoResponse | null>(null);
  const [segLoading, setSegLoading] = useState(false);
  const [segError, setSegError] = useState<string | null>(null);

  // Indicador tab state
  const [indNivel, setIndNivel] = useState<'Red' | 'MicroRed' | 'Establecimiento'>('Red');
  const [indEstado, setIndEstado] = useState<string>('Todos');
  const [indAnioCump, setIndAnioCump] = useState<string>(String(anio));
  const [indData, setIndData] = useState<IndicadorResponse | null>(null);
  const [indLoading, setIndLoading] = useState(false);
  const [indError, setIndError] = useState<string | null>(null);
  const [indExporting, setIndExporting] = useState(false);

  const buildBaseParams = useCallback(() => {
    const params = new URLSearchParams({ pp, anio, codigo: item.codigo });
    if (filters.microred) params.set('microred', filters.microred);
    if (filters.establecimiento) params.set('establecimiento', filters.establecimiento);
    if (filters.mes) params.set('mes', filters.mes);
    if (filters.dia) params.set('dia', filters.dia);
    return params;
  }, [pp, anio, item.codigo, filters.microred, filters.establecimiento, filters.mes, filters.dia]);

  // Reset child tab states when base filters or year change
  useEffect(() => {
    setDatosPage(0);
    setIndAnioCump(String(anio));
    setDatosData(null);
    setSegData(null);
    setIndData(null);
  }, [anio, filters.microred, filters.establecimiento, filters.mes, filters.dia, item.codigo]);

  // Load Datos tab on demand
  useEffect(() => {
    if (subTab !== 'Datos') return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setDatosLoading(true);
      setDatosError(null);
      try {
        const params = buildBaseParams();
        params.set('page', String(datosPage));
        params.set('pageSize', '50');
        if (datosDni) params.set('dni', datosDni);
        const resp = await fetch(`/api/analitico/datos?${params.toString()}`);
        const json = await resp.json();
        if (!resp.ok) throw new Error(json?.error || 'No se pudieron cargar los datos.');
        if (!cancelled) setDatosData(json as DatosResponse);
      } catch (err) {
        if (!cancelled) setDatosError(err instanceof Error ? err.message : 'Error leyendo datos.');
      } finally {
        if (!cancelled) setDatosLoading(false);
      }
    }, datosDni ? 250 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [subTab, datosPage, datosDni, buildBaseParams]);

  // Load Seguimiento tab on demand
  useEffect(() => {
    if (subTab !== 'Seguimiento' || !item.hasSeguimiento) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSegLoading(true);
      setSegError(null);
      try {
        const params = buildBaseParams();
        if (segDni) params.set('dni', segDni);
        const resp = await fetch(`/api/analitico/seguimiento?${params.toString()}`);
        const json = await resp.json();
        if (!resp.ok) throw new Error(json?.error || 'No se pudo generar el seguimiento.');
        if (!cancelled) setSegData(json as SeguimientoResponse);
      } catch (err) {
        if (!cancelled) setSegError(err instanceof Error ? err.message : 'Error generando seguimiento.');
      } finally {
        if (!cancelled) setSegLoading(false);
      }
    }, segDni ? 250 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [subTab, item.hasSeguimiento, segDni, buildBaseParams]);

  // Load Indicador tab on demand
  useEffect(() => {
    if (subTab !== 'Indicador' || !item.hasIndicador) return;
    let cancelled = false;
    (async () => {
      setIndLoading(true);
      setIndError(null);
      try {
        const params = buildBaseParams();
        params.set('nivel', indNivel);
        params.set('estado', indEstado);
        params.set('anioCumplimiento', indAnioCump);
        const resp = await fetch(`/api/analitico/indicador?${params.toString()}`);
        const json = await resp.json();
        if (!resp.ok) throw new Error(json?.error || 'No se pudo calcular el indicador.');
        if (!cancelled) setIndData(json as IndicadorResponse);
      } catch (err) {
        if (!cancelled) setIndError(err instanceof Error ? err.message : 'Error calculando indicador.');
      } finally {
        if (!cancelled) setIndLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [subTab, item.hasIndicador, indNivel, indEstado, indAnioCump, buildBaseParams]);

  const filteredCitas = useMemo(() => {
    const q = citaSearch.trim().toLowerCase();
    if (!q) return item.idCitaSample;
    return item.idCitaSample.filter(
      (c) =>
        c.idCita.toLowerCase().includes(q) ||
        c.establecimiento.toLowerCase().includes(q) ||
        c.microred.toLowerCase().includes(q)
    );
  }, [item.idCitaSample, citaSearch]);

  const activeChartSeries = useMemo(() => {
    if (chartGroup === 'microred' && item.chartByMicrored?.length) return item.chartByMicrored;
    if (chartGroup === 'estab' && item.chartByEstab?.length) return item.chartByEstab;
    return item.chartSeries;
  }, [chartGroup, item.chartSeries, item.chartByMicrored, item.chartByEstab]);

  const handleExportItemExcel = () => {
    const rows = item.rows.map((r) => {
      const obj: Record<string, string | number> = {};
      item.rowFields.forEach((f, idx) => {
        obj[f] = r.keys[idx] || '';
      });
      for (const ck of item.colKeys) {
        obj[ck] = r.values[ck] || 0;
      }
      obj.Total = r.rowTotal;
      return obj;
    });
    exportRowsToExcel(rows, item.codigo.slice(0, 31), `${pp}_${item.codigo}_SAN_IGNACIO_${anio}`);
  };

  const handleExportItemPdf = () => {
    exportTableToPdf({
      title: `${item.codigo} – ${item.descripcion}`,
      subtitle: `Red: SAN IGNACIO · Año: ${anio} · Registros: ${fmt(item.totalRegistros)} · Citas únicas: ${fmt(item.citasUnicas)} · Establecimientos: ${item.establecimientos}`,
      headers: [...item.rowFields, ...item.colKeys, 'Total'],
      body: item.rows.map((r) => [
        ...r.keys,
        ...item.colKeys.map((ck) => fmt(r.values[ck] || 0)),
        fmt(r.rowTotal),
      ]),
      fileName: `${pp}_${item.codigo}_SAN_IGNACIO_${anio}`,
    });
  };

  const handleExportDatosExcel = async () => {
    setDatosExporting(true);
    try {
      const params = buildBaseParams();
      params.set('allForExport', '1');
      if (datosDni) params.set('dni', datosDni);
      const resp = await fetch(`/api/analitico/datos?${params.toString()}`);
      const json = (await resp.json()) as DatosResponse;
      if (!resp.ok) throw new Error('Error exportando datos.');
      exportRowsToExcel(json.filas, item.codigo.slice(0, 31), `${item.codigo}_DATOS_${anio}`);
    } catch {
      setDatosError('No se pudo descargar el Excel completo.');
    } finally {
      setDatosExporting(false);
    }
  };

  const handleExportSeguimientoExcel = () => {
    if (!segData) return;
    const rows = segData.rows.map((r) => {
      const obj: Record<string, string | number> = {};
      segData.rowFields.forEach((f, idx) => {
        obj[f] = r.keys[idx] || '';
      });
      for (const ck of segData.colKeys) {
        const val = r.cells[ck];
        obj[ck] = val === undefined || val === '' ? '❌' : val;
      }
      return obj;
    });
    exportRowsToExcel(rows, `SEG_${item.codigo}`.slice(0, 31), `${item.codigo}_SEGUIMIENTO_${anio}`);
  };

  const handleExportIndicadorExcel = async () => {
    setIndExporting(true);
    try {
      const params = buildBaseParams();
      params.set('nivel', indNivel);
      params.set('estado', indEstado);
      params.set('anioCumplimiento', indAnioCump);
      params.set('includeAllDetalle', '1');
      const resp = await fetch(`/api/analitico/indicador?${params.toString()}`);
      const json = (await resp.json()) as IndicadorResponse;
      if (!resp.ok) throw new Error('Error exportando indicador.');
      exportRowsToExcel(json.detalle, `IND_${item.codigo}`.slice(0, 31), `${item.codigo}_INDICADOR_${indAnioCump}`);
    } catch {
      setIndError('No se pudo descargar el Excel del indicador.');
    } finally {
      setIndExporting(false);
    }
  };

  return (
    <article
      className={`rounded-[16px] bg-white p-5 space-y-3.5 shadow-[0_3px_12px_rgba(15,23,42,0.06)] ${
        item.trazador ? 'border-2 border-[#f0c75e]' : 'border border-[#e2e8f0]'
      }`}
    >
      {item.trazador && (
        <div className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#fdeec2] border border-[#f0c75e] px-3 py-1 text-[11px] font-extrabold text-[#92400e] tracking-wide">
          <Star className="w-3.5 h-3.5 fill-[#d97706] text-[#d97706]" />
          ACTIVIDAD TRAZADORA
        </div>
      )}

      {/* Title matching origin screenshot */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="flex items-start gap-2 text-[15px] font-bold text-[#172033] leading-snug">
          <Pin className="w-4 h-4 text-[#dc2626] shrink-0 mt-0.5 rotate-45" />
          <span>
            {item.codigo} - {item.descripcion}
          </span>
        </h3>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleExportItemExcel}
            disabled={item.rows.length === 0}
            className="inline-flex items-center gap-1 rounded-[7px] border border-[#cdd7e3] bg-white hover:bg-[#f3f6fa] px-2.5 py-1 text-[11px] font-semibold text-[#123b5d] disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            Excel
          </button>
          <button
            type="button"
            onClick={handleExportItemPdf}
            disabled={item.rows.length === 0}
            className="inline-flex items-center gap-1 rounded-[7px] border border-[#cdd7e3] bg-white hover:bg-[#f3f6fa] px-2.5 py-1 text-[11px] font-semibold text-[#123b5d] disabled:opacity-40 cursor-pointer"
          >
            <FileText className="w-3 h-3" />
            PDF
          </button>
        </div>
      </div>

      {/* Green completion bar */}
      {item.error ? (
        <div className="flex items-center gap-2 rounded-[10px] bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2 text-xs font-medium text-[#991b1b]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            {item.codigo}: {item.error}
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-[10px] bg-[#e9f7ee] border border-[#cdebd6] px-3.5 py-2 text-xs font-medium text-[#1b6e35]">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#16a34a]" />
          <span>{item.codigo} completado</span>
        </div>
      )}

      {/* Exact Origin Subtabs per activity: Analítico | Id_Cita | Datos | Seguimiento? | Indicador? | Gráficos */}
      <nav className="flex flex-wrap gap-1 border-b border-[#d5e0ea]">
        {availableTabs.map((tab) => {
          const active = subTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setSubTab(tab)}
              className={`rounded-t-[8px] px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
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

      {/* Subtab 1: Analítico */}
      {subTab === 'Analítico' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="rounded-[14px] bg-white border border-[#e2e8f0] px-5 py-4 shadow-[0_3px_12px_rgba(15,23,42,0.05)]">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#526176]">
                <BarChart2 className="w-3.5 h-3.5 text-[#176b91]" />
                <span>Total Registros</span>
              </div>
              <strong className="block font-display text-[1.85rem] font-extrabold text-[#172033] tabular-nums mt-1 leading-tight">
                {fmt(item.totalRegistros)}
              </strong>
            </div>

            <div className="rounded-[14px] bg-white border border-[#e2e8f0] px-5 py-4 shadow-[0_3px_12px_rgba(15,23,42,0.05)]">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#526176]">
                <Users className="w-3.5 h-3.5 text-[#123b5d]" />
                <span>Citas únicas</span>
              </div>
              <strong className="block font-display text-[1.85rem] font-extrabold text-[#172033] tabular-nums mt-1 leading-tight">
                {fmt(item.citasUnicas)}
              </strong>
            </div>

            <div className="rounded-[14px] bg-white border border-[#e2e8f0] px-5 py-4 shadow-[0_3px_12px_rgba(15,23,42,0.05)]">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#526176]">
                <Building2 className="w-3.5 h-3.5 text-[#dc2626]" />
                <span>Establecimientos</span>
              </div>
              <strong className="block font-display text-[1.85rem] font-extrabold text-[#172033] tabular-nums mt-1 leading-tight">
                {fmt(item.establecimientos)}
              </strong>
            </div>
          </div>

          {item.omitidos && item.omitidos.length > 0 && (
            <p className="text-[11px] text-[#526176]">
              Campos omitidos por estar completamente vacíos: {item.omitidos.join(', ')}
            </p>
          )}

          <div className="rounded-[12px] border border-[#e2e8f0] overflow-hidden">
            <div className="max-h-[460px] overflow-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-[#f3f6fa] text-[#172033]">
                  {item.colKeys.length > 0 && (
                    <tr className="border-b border-[#d5e0ea]">
                      {item.rowFields.map((f) => (
                        <th
                          key={f}
                          rowSpan={2}
                          className="px-4 py-2.5 text-left font-bold border-r border-[#e2e8f0] whitespace-nowrap align-bottom bg-[#f3f6fa]"
                        >
                          {f}
                        </th>
                      ))}
                      <th
                        colSpan={item.colKeys.length}
                        className="px-3 py-2 text-center font-bold border-b border-r border-[#d5e0ea] bg-[#f3f6fa]"
                      >
                        {item.valueLabel}
                      </th>
                      <th
                        rowSpan={2}
                        className="px-4 py-2.5 text-right font-bold bg-[#fdeec2] border-l border-[#f6c343] whitespace-nowrap align-bottom"
                      >
                        Total
                      </th>
                    </tr>
                  )}
                  <tr className="border-b border-[#d5e0ea]">
                    {item.colKeys.length === 0 ? (
                      item.rowFields.map((f) => (
                        <th key={f} className="px-4 py-2.5 text-left font-bold">
                          {f}
                        </th>
                      ))
                    ) : (
                      item.colKeys.map((ck) => (
                        <th
                          key={ck}
                          className="px-3 py-2 text-right font-bold whitespace-nowrap border-r border-[#e2e8f0]"
                        >
                          {ck}
                        </th>
                      ))
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2f7]">
                  {item.rows.map((row, idx) => (
                    <tr key={`${row.keys.join('|')}-${idx}`} className="hover:bg-[#f8fafc]">
                      {row.keys.map((val, ki) => (
                        <td
                          key={ki}
                          className="px-4 py-2.5 font-medium text-[#172033] border-r border-[#eef2f7] whitespace-nowrap"
                        >
                          {val}
                        </td>
                      ))}
                      {item.colKeys.map((ck) => (
                        <td
                          key={ck}
                          className="px-3 py-2.5 text-right font-mono tabular-nums text-[#172033] border-r border-[#eef2f7] whitespace-nowrap"
                        >
                          {fmt(row.values[ck] || 0)}
                        </td>
                      ))}
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-[#123b5d] bg-[#fffcf2] border-l border-[#f6c343]/50 whitespace-nowrap">
                        {fmt(row.rowTotal)}
                      </td>
                    </tr>
                  ))}
                  {item.rows.length === 0 && (
                    <tr>
                      <td
                        colSpan={item.rowFields.length + item.colKeys.length + 1}
                        className="px-4 py-8 text-center text-[#526176]"
                      >
                        Sin registros en Red San Ignacio para los filtros seleccionados.
                      </td>
                    </tr>
                  )}
                </tbody>
                {item.rows.length > 0 && (
                  <tfoot>
                    <tr className="bg-[#f3f6fa] border-t-2 border-[#d5e0ea] font-bold text-[#123b5d]">
                      <td
                        colSpan={item.rowFields.length}
                        className="px-4 py-2.5 border-r border-[#d5e0ea]"
                      >
                        Total general
                      </td>
                      {item.colKeys.map((ck) => (
                        <td
                          key={ck}
                          className="px-3 py-2.5 text-right font-mono tabular-nums border-r border-[#e2e8f0]"
                        >
                          {fmt(item.colTotals[ck] || 0)}
                        </td>
                      ))}
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums bg-[#fdeec2] border-l border-[#f6c343]">
                        {fmt(item.grandTotal)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Subtab 2: Id_Cita (exact origin pivot matrix with concatenated IDs + optional flat detail list) */}
      {subTab === 'Id_Cita' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCitaMode('pivote')}
                className={`rounded-[7px] px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                  citaMode === 'pivote'
                    ? 'bg-[#176b91] text-white'
                    : 'bg-[#e8eef5] text-[#172033] hover:bg-[#d8e3ef]'
                }`}
              >
                Matriz con Id_Cita
              </button>
              <button
                type="button"
                onClick={() => setCitaMode('lista')}
                className={`rounded-[7px] px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                  citaMode === 'lista'
                    ? 'bg-[#176b91] text-white'
                    : 'bg-[#e8eef5] text-[#172033] hover:bg-[#d8e3ef]'
                }`}
              >
                Listado por cita
              </button>
            </div>

            {citaMode === 'lista' && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#526176] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={citaSearch}
                  onChange={(e) => setCitaSearch(e.target.value)}
                  placeholder="Buscar Id_Cita o EE.SS."
                  className="h-8 rounded-[8px] border border-[#cdd7e3] bg-white pl-8 pr-2.5 text-xs"
                />
              </div>
            )}
          </div>

          {citaMode === 'pivote' ? (
            <div className="max-h-[460px] overflow-auto rounded-[12px] border border-[#e2e8f0]">
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-[#f3f6fa] text-[#172033]">
                  <tr className="border-b border-[#d5e0ea]">
                    {item.rowFields.map((f) => (
                      <th
                        key={f}
                        rowSpan={2}
                        className="px-4 py-2 text-left font-bold border-r border-[#e2e8f0] whitespace-nowrap align-bottom"
                      >
                        {f}
                      </th>
                    ))}
                    {item.colKeys.map((ck) => (
                      <th
                        key={ck}
                        colSpan={2}
                        className="px-3 py-1.5 text-center font-bold border-b border-r border-[#d5e0ea] whitespace-nowrap"
                      >
                        {ck}
                      </th>
                    ))}
                    <th
                      rowSpan={2}
                      className="px-3 py-2 text-right font-bold bg-[#fdeec2] border-l border-[#f6c343] whitespace-nowrap align-bottom"
                    >
                      Total
                    </th>
                  </tr>
                  <tr className="border-b border-[#d5e0ea]">
                    {item.colKeys.map((ck) => (
                      <React.Fragment key={ck}>
                        <th className="px-2.5 py-1.5 text-right font-semibold border-r border-[#e2e8f0] whitespace-nowrap">
                          {item.valueLabel}
                        </th>
                        <th className="px-2.5 py-1.5 text-left font-semibold border-r border-[#d5e0ea] whitespace-nowrap">
                          Id_Cita
                        </th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2f7]">
                  {item.rows.map((row, idx) => (
                    <tr key={`${row.keys.join('|')}-${idx}`} className="hover:bg-[#f8fafc] align-top">
                      {row.keys.map((val, ki) => (
                        <td
                          key={ki}
                          className="px-4 py-2 font-medium text-[#172033] border-r border-[#eef2f7] whitespace-nowrap"
                        >
                          {val}
                        </td>
                      ))}
                      {item.colKeys.map((ck) => {
                        const ids = row.idCitasByCol?.[ck] || [];
                        return (
                          <React.Fragment key={ck}>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums border-r border-[#eef2f7] whitespace-nowrap">
                              {fmt(row.values[ck] || 0)}
                            </td>
                            <td className="px-2.5 py-2 font-mono text-[10px] text-[#526176] border-r border-[#d5e0ea] max-w-[260px] break-words">
                              {ids.length > 0 ? ids.join(', ') : '—'}
                            </td>
                          </React.Fragment>
                        );
                      })}
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-[#123b5d] bg-[#fffcf2] border-l border-[#f6c343]/50 whitespace-nowrap">
                        {fmt(row.rowTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-[#526176]">
                Mostrando {filteredCitas.length} citas de muestra (máx. 250) de un total de{' '}
                <strong className="text-[#123b5d]">{fmt(item.citasUnicas)}</strong> citas únicas en San Ignacio.
              </p>
              <div className="max-h-[420px] overflow-auto rounded-[12px] border border-[#e2e8f0]">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#f3f6fa] border-b border-[#d5e0ea] text-[#172033]">
                    <tr>
                      <th className="px-3 py-2 text-left font-bold">Id_Cita</th>
                      <th className="px-3 py-2 text-left font-bold">Fecha</th>
                      <th className="px-3 py-2 text-left font-bold">MicroRed</th>
                      <th className="px-3 py-2 text-left font-bold">Establecimiento</th>
                      <th className="px-3 py-2 text-left font-bold">Desglose</th>
                      <th className="px-3 py-2 text-left font-bold">Columna</th>
                      <th className="px-3 py-2 text-right font-bold">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef2f7]">
                    {filteredCitas.map((c, i) => (
                      <tr key={`${c.idCita}-${i}`} className="hover:bg-[#f8fafc]">
                        <td className="px-3 py-2 font-mono font-semibold text-[#176b91] whitespace-nowrap">{c.idCita}</td>
                        <td className="px-3 py-2 font-mono whitespace-nowrap">{c.fecha}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-[#526176]">{c.microred}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{c.establecimiento}</td>
                        <td className="px-3 py-2 text-[#526176]">{c.filas}</td>
                        <td className="px-3 py-2 text-[#526176]">{c.columna}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-bold">{c.valor}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Subtab 3: Datos (exact origin SR) */}
      {subTab === 'Datos' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {(item.esPersona || datosData?.hasDni) && (
                <label className="flex items-center gap-2 text-xs font-medium text-[#526176]">
                  DNI del paciente
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="Buscar por DNI"
                    value={datosDni}
                    onChange={(e) => {
                      setDatosDni(e.target.value.replace(/[^0-9]/g, '').slice(0, 8));
                      setDatosPage(0);
                    }}
                    className="h-8 w-36 rounded-[8px] border border-[#cdd7e3] bg-white px-2.5 text-xs font-mono text-[#172033]"
                  />
                </label>
              )}
              {datosData && (
                <span className="text-xs text-[#526176]">
                  <strong className="text-[#123b5d]">{fmt(datosData.total)}</strong> registros en San Ignacio
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleExportDatosExcel()}
              disabled={datosExporting || !datosData || datosData.total === 0}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#176b91] hover:bg-[#123b5d] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-45 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {datosExporting ? 'Generando Excel...' : 'Descargar Excel'}
            </button>
          </div>

          {datosLoading && (
            <p className="rounded-[10px] bg-[#edf4fb] border border-[#d0e2f2] px-3.5 py-2 text-xs text-[#123b5d]">
              Cargando datos oficiales de {item.codigo}...
            </p>
          )}
          {datosError && (
            <p className="rounded-[10px] bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2 text-xs text-[#991b1b]">
              {datosError}
            </p>
          )}

          {!datosLoading && datosData && (
            <>
              <div className="max-h-[440px] overflow-auto rounded-[12px] border border-[#e2e8f0]">
                <table className="w-full border-collapse text-[11px]">
                  <thead className="sticky top-0 z-10 bg-[#f3f6fa] border-b border-[#d5e0ea] text-[#172033]">
                    <tr>
                      {datosData.columnas.map((col) => (
                        <th key={col} className="px-3 py-2 text-left font-bold whitespace-nowrap border-r border-[#e2e8f0]">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef2f7]">
                    {datosData.filas.map((row, ri) => (
                      <tr key={ri} className="hover:bg-[#f8fafc]">
                        {datosData.columnas.map((col) => (
                          <td key={col} className="px-3 py-1.5 whitespace-nowrap border-r border-[#eef2f7] text-[#172033]">
                            {String(row[col] ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                    {datosData.filas.length === 0 && (
                      <tr>
                        <td colSpan={Math.max(1, datosData.columnas.length)} className="px-4 py-8 text-center text-[#526176]">
                          Sin registros para el filtro aplicado.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between text-xs text-[#526176]">
                <span>
                  Página <strong className="text-[#172033]">{datosData.page + 1}</strong> de{' '}
                  <strong className="text-[#172033]">{datosData.totalPages}</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={datosPage <= 0}
                    onClick={() => setDatosPage((p) => Math.max(0, p - 1))}
                    className="inline-flex items-center gap-1 rounded-[7px] border border-[#cdd7e3] bg-white px-2.5 py-1 font-semibold text-[#123b5d] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Anterior
                  </button>
                  <button
                    type="button"
                    disabled={datosPage + 1 >= datosData.totalPages}
                    onClick={() => setDatosPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 rounded-[7px] border border-[#cdd7e3] bg-white px-2.5 py-1 font-semibold text-[#123b5d] disabled:opacity-40 cursor-pointer"
                  >
                    Siguiente
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Subtab 4: Seguimiento (exact origin RR / TR) */}
      {subTab === 'Seguimiento' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {(item.esPersona || segData?.hasDni) && (
                <label className="flex items-center gap-2 text-xs font-medium text-[#526176]">
                  DNI del paciente
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="Buscar por DNI"
                    value={segDni}
                    onChange={(e) => setSegDni(e.target.value.replace(/[^0-9]/g, '').slice(0, 8))}
                    className="h-8 w-36 rounded-[8px] border border-[#cdd7e3] bg-white px-2.5 text-xs font-mono text-[#172033]"
                  />
                </label>
              )}
              <span className="text-[11px] text-[#526176]">
                ❌ Actividad no registrada
                {segData?.requeridas ? ' · Columnas resaltadas = requeridas' : ''}
              </span>
            </div>

            <button
              type="button"
              onClick={handleExportSeguimientoExcel}
              disabled={!segData || segData.rows.length === 0}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#176b91] hover:bg-[#123b5d] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-45 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar Excel
            </button>
          </div>

          {segLoading && (
            <p className="rounded-[10px] bg-[#edf4fb] border border-[#d0e2f2] px-3.5 py-2 text-xs text-[#123b5d]">
              Calculando seguimiento…
            </p>
          )}
          {segError && (
            <p className="rounded-[10px] bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2 text-xs text-[#991b1b]">
              {segError}
            </p>
          )}

          {!segLoading && segData && (
            <>
              {segData.omitidos.length > 0 && (
                <p className="text-[11px] text-[#526176]">
                  Campos omitidos por estar completamente vacíos: {segData.omitidos.join(', ')}
                </p>
              )}

              {segData.cumplenAmbas !== null && (
                <div className="inline-block rounded-[14px] bg-white border border-[#e2e8f0] px-5 py-3.5 shadow-[0_3px_12px_rgba(15,23,42,0.05)]">
                  <span className="block text-xs font-medium text-[#526176]">
                    Personas que cumplen ambas consejerías
                  </span>
                  <strong className="block font-display text-[1.7rem] font-extrabold text-[#16a34a] tabular-nums">
                    {fmt(segData.cumplenAmbas)}
                  </strong>
                </div>
              )}

              {segData.rows.length === 0 ? (
                <p className="text-xs text-[#526176] py-6 text-center">
                  Sin registros para el filtro aplicado.
                </p>
              ) : (
                <div className="max-h-[460px] overflow-auto rounded-[12px] border border-[#e2e8f0]">
                  <table className="w-full border-collapse text-xs">
                    <thead className="sticky top-0 z-10 bg-[#f3f6fa] border-b border-[#d5e0ea] text-[#172033]">
                      <tr>
                        {segData.rowFields.map((f) => (
                          <th key={f} className="px-3.5 py-2.5 text-left font-bold whitespace-nowrap border-r border-[#e2e8f0]">
                            {f}
                          </th>
                        ))}
                        {segData.colKeys.map((ck, ci) => {
                          const isReq = segData.requeridas?.[ci];
                          return (
                            <th
                              key={ck}
                              className={`px-3 py-2.5 text-center font-bold whitespace-nowrap border-r border-[#e2e8f0] ${
                                isReq ? 'bg-[#fdeec2] border-b-2 border-b-[#f6c343] text-[#123b5d]' : ''
                              }`}
                            >
                              {ck}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef2f7]">
                      {segData.rows.map((r, ri) => (
                        <tr key={ri} className="hover:bg-[#f8fafc]">
                          {r.keys.map((k, ki) => (
                            <td key={ki} className="px-3.5 py-2 font-medium text-[#172033] whitespace-nowrap border-r border-[#eef2f7]">
                              {k}
                            </td>
                          ))}
                          {segData.colKeys.map((ck, ci) => {
                            const val = r.cells[ck];
                            const missing = val === undefined || val === '';
                            const isReq = segData.requeridas?.[ci];
                            return (
                              <td
                                key={ck}
                                className={`px-3 py-2 text-center whitespace-nowrap border-r border-[#eef2f7] ${
                                  isReq ? 'bg-[#fff6dc]/70' : ''
                                } ${missing ? 'text-[#dc2626]' : 'font-mono tabular-nums text-[#172033]'}`}
                              >
                                {missing ? '❌' : typeof val === 'number' ? fmt(val) : val}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Subtab 5: Indicador (exact origin zR / ub / oh / cb / fb) */}
      {subTab === 'Indicador' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-[11px] font-medium text-[#526176]">
                Nivel
                <select
                  value={indNivel}
                  onChange={(e) => setIndNivel(e.target.value as 'Red' | 'MicroRed' | 'Establecimiento')}
                  className="h-9 rounded-[8px] border border-[#cdd7e3] bg-white px-2.5 text-xs text-[#172033]"
                >
                  <option value="Red">Red</option>
                  <option value="MicroRed">MicroRed</option>
                  <option value="Establecimiento">Establecimiento</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-[11px] font-medium text-[#526176]">
                Año de cumplimiento
                <select
                  value={indAnioCump}
                  onChange={(e) => setIndAnioCump(e.target.value)}
                  className="h-9 rounded-[8px] border border-[#cdd7e3] bg-white px-2.5 text-xs text-[#172033]"
                >
                  <option value={String(anio)}>{anio}</option>
                  <option value={String(Number(anio) - 1)}>{Number(anio) - 1}</option>
                  <option value="Todos">Todos</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-[11px] font-medium text-[#526176]">
                Estado (detalle)
                <select
                  value={indEstado}
                  onChange={(e) => setIndEstado(e.target.value)}
                  className="h-9 rounded-[8px] border border-[#cdd7e3] bg-white px-2.5 text-xs text-[#172033]"
                >
                  {INDICADOR_ESTADOS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="button"
              onClick={() => void handleExportIndicadorExcel()}
              disabled={indExporting || !indData || indData.detalleTotal === 0}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#176b91] hover:bg-[#123b5d] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-45 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {indExporting ? 'Generando Excel...' : 'Exportar Indicador'}
            </button>
          </div>

          {indLoading && (
            <p className="rounded-[10px] bg-[#edf4fb] border border-[#d0e2f2] px-3.5 py-2 text-xs text-[#123b5d]">
              Calculando indicador oficial…
            </p>
          )}
          {indError && (
            <p className="rounded-[10px] bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2 text-xs text-[#991b1b]">
              {indError}
            </p>
          )}

          {!indLoading && indData && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
                  <span className="text-[11px] font-medium text-[#526176]">Niños evaluados</span>
                  <strong className="block font-display text-2xl font-extrabold text-[#172033] tabular-nums">
                    {fmt(indData.total.ninos)}
                  </strong>
                </div>
                <div className="rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
                  <span className="text-[11px] font-medium text-[#526176]">Paquete completo</span>
                  <strong className="block font-display text-2xl font-extrabold text-[#176b91] tabular-nums">
                    {fmt(indData.total.paquete)}{' '}
                    <span className="text-xs font-semibold text-[#526176]">
                      ({pct(indData.total.paquete, indData.total.ninos)}%)
                    </span>
                  </strong>
                </div>
                <div className="rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
                  <span className="text-[11px] font-medium text-[#526176]">Cumple según edad</span>
                  <strong className="block font-display text-2xl font-extrabold text-[#16a34a] tabular-nums">
                    {fmt(indData.total.segun_edad)}{' '}
                    <span className="text-xs font-semibold text-[#526176]">
                      ({pct(indData.total.segun_edad, indData.total.ninos)}%)
                    </span>
                  </strong>
                </div>
                <div className="rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-3 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
                  <span className="text-[11px] font-medium text-[#526176]">No puede cumplir</span>
                  <strong className="block font-display text-2xl font-extrabold text-[#dc2626] tabular-nums">
                    {fmt(indData.total.no_puede)}{' '}
                    <span className="text-xs font-semibold text-[#526176]">
                      ({pct(indData.total.no_puede, indData.total.ninos)}%)
                    </span>
                  </strong>
                </div>
              </div>

              {/* Grouped compliance table */}
              <div className="max-h-[300px] overflow-auto rounded-[12px] border border-[#e2e8f0]">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#f3f6fa] border-b border-[#d5e0ea] text-[#172033]">
                    <tr>
                      {indData.groupCols.map((gc) => (
                        <th key={gc} className="px-3 py-2 text-left font-bold whitespace-nowrap">{gc}</th>
                      ))}
                      <th className="px-3 py-2 text-right font-bold">Niños</th>
                      <th className="px-3 py-2 text-right font-bold">Paquete completo</th>
                      <th className="px-3 py-2 text-right font-bold">% Paquete</th>
                      <th className="px-3 py-2 text-right font-bold">Cumple según edad</th>
                      <th className="px-3 py-2 text-right font-bold">% Según edad</th>
                      <th className="px-3 py-2 text-right font-bold">No puede cumplir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef2f7]">
                    {indData.grupos.map((g, gi) => (
                      <tr key={gi} className="hover:bg-[#f8fafc]">
                        <td className="px-3 py-2 whitespace-nowrap font-medium">{g.Red}</td>
                        {indNivel !== 'Red' && (
                          <td className="px-3 py-2 whitespace-nowrap">{g.MicroRed}</td>
                        )}
                        {indNivel === 'Establecimiento' && (
                          <td className="px-3 py-2 whitespace-nowrap">{g.Nombre_Establecimiento}</td>
                        )}
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{fmt(g.ninos)}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{fmt(g.paquete)}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#176b91]">
                          {pct(g.paquete, g.ninos)}%
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{fmt(g.segun_edad)}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#16a34a]">
                          {pct(g.segun_edad, g.ninos)}%
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-[#dc2626]">{fmt(g.no_puede)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Per-age range breakdown */}
              {indData.porRango.length > 0 && (
                <div className="rounded-[12px] border border-[#e2e8f0] overflow-hidden">
                  <div className="bg-[#f3f6fa] px-4 py-2 text-xs font-bold text-[#123b5d] border-b border-[#d5e0ea]">
                    Desglose por rango de edad
                  </div>
                  <table className="w-full border-collapse text-xs">
                    <thead className="bg-[#fafcfe] border-b border-[#e2e8f0]">
                      <tr>
                        <th className="px-4 py-2 text-left font-bold">Rango</th>
                        <th className="px-4 py-2 text-right font-bold">Con atención</th>
                        <th className="px-4 py-2 text-right font-bold">Cumple rango</th>
                        <th className="px-4 py-2 text-right font-bold">Faltan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef2f7]">
                      {indData.porRango.map((r) => (
                        <tr key={r.rango} className="hover:bg-[#f8fafc]">
                          <td className="px-4 py-2 font-medium">{r.rango}</td>
                          <td className="px-4 py-2 text-right font-mono tabular-nums">{fmt(r.con_atencion)}</td>
                          <td className="px-4 py-2 text-right font-mono tabular-nums text-[#16a34a] font-semibold">
                            {fmt(r.cumple_rango)}
                          </td>
                          <td className="px-4 py-2 text-right font-mono tabular-nums text-[#dc2626]">
                            {fmt(r.faltan)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Detail rows */}
              <div className="space-y-1.5">
                <p className="text-xs text-[#526176]">
                  Detalle nominal ({indEstado}): mostrando{' '}
                  <strong className="text-[#123b5d]">{indData.detalle.length}</strong> de{' '}
                  <strong className="text-[#123b5d]">{fmt(indData.detalleTotal)}</strong> niños.
                </p>
                <div className="max-h-[380px] overflow-auto rounded-[12px] border border-[#e2e8f0]">
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="sticky top-0 z-10 bg-[#f3f6fa] border-b border-[#d5e0ea]">
                      <tr>
                        {indData.detalleCols.map((c) => (
                          <th key={c} className="px-3 py-2 text-left font-bold whitespace-nowrap border-r border-[#e2e8f0]">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef2f7]">
                      {indData.detalle.map((d, di) => (
                        <tr key={di} className="hover:bg-[#f8fafc]">
                          {indData.detalleCols.map((c) => (
                            <td key={c} className="px-3 py-1.5 whitespace-nowrap border-r border-[#eef2f7]">
                              {String(d[c] ?? '')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Subtab 6: Gráficos */}
      {subTab === 'Gráficos' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#526176]">Agrupar por:</span>
            {[
              { id: 'fila' as const, label: item.rowFields[0] || 'Categoría' },
              { id: 'microred' as const, label: 'MicroRed' },
              { id: 'estab' as const, label: 'Establecimiento' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setChartGroup(opt.id)}
                className={`rounded-[7px] px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                  chartGroup === opt.id
                    ? 'bg-[#176b91] text-white'
                    : 'bg-[#e8eef5] text-[#172033] hover:bg-[#d8e3ef]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="h-[320px] w-full rounded-[12px] border border-[#e2e8f0] bg-[#fafcfe] p-4">
            {activeChartSeries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#526176]">
                Sin datos para graficar.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activeChartSeries} layout="vertical" margin={{ left: 16, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#526176' }} />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={190}
                    tick={{ fontSize: 10, fill: '#172033' }}
                  />
                  <Tooltip />
                  <Bar dataKey="valor" name={item.valueLabel} fill="#176b91" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      )}
    </article>
  );
};

export const AnalyticalReportModule: React.FC<AnalyticalReportModuleProps> = ({
  isAdmin,
  onOpenImport,
  catalogoFechaActualizacion,
  onOpenQualityTab,
}) => {
  const [catalogo, setCatalogo] = useState<CatalogoResponse | null>(null);
  const [catError, setCatError] = useState<string | null>(null);

  const [activePP, setActivePP] = useState<string>('PP1001');
  const [microred, setMicrored] = useState<string>('');
  const [establecimiento, setEstablecimiento] = useState<string>('');
  const [anio, setAnio] = useState<string>('2026');
  const [mes, setMes] = useState<string>('');
  const [dia, setDia] = useState<string>('');
  const [escenario, setEscenario] = useState<string>('');

  const [queryResult, setQueryResult] = useState<QueryResponse | null>(null);
  const [loadingQuery, setLoadingQuery] = useState(false);
  const [queryError, setQueryError] = useState<string | null>(null);

  const runSearch = useCallback(
    async (opts?: {
      pp?: string;
      anio?: string;
      microred?: string;
      establecimiento?: string;
      mes?: string;
      dia?: string;
      escenario?: string;
    }) => {
      const pp = opts?.pp ?? activePP;
      const yr = opts?.anio ?? anio;
      const mr = opts?.microred ?? microred;
      const est = opts?.establecimiento ?? establecimiento;
      const m = opts?.mes ?? mes;
      const d = opts?.dia ?? dia;
      const esc = opts?.escenario ?? escenario;

      setLoadingQuery(true);
      setQueryError(null);
      try {
        const params = new URLSearchParams({ pp, anio: yr });
        if (mr) params.set('microred', mr);
        if (est) params.set('establecimiento', est);
        if (m) params.set('mes', m);
        if (d) params.set('dia', d);
        if (esc) params.set('escenario', esc);

        const resp = await fetch(`/api/analitico/query?${params.toString()}`);
        const json = await resp.json();
        if (!resp.ok) throw new Error(json?.error || 'Error consultando datos oficiales.');
        setQueryResult(json as QueryResponse);
      } catch (err) {
        setQueryError(err instanceof Error ? err.message : 'Error consultando el servidor.');
      } finally {
        setLoadingQuery(false);
      }
    },
    [activePP, anio, microred, establecimiento, mes, dia, escenario]
  );

  // Load official catalogo.json + maestro_establecimientos.bin strictly for Red SAN IGNACIO
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const resp = await fetch('/api/analitico/catalogo');
        const json = await resp.json();
        if (!resp.ok) throw new Error(json?.error || 'Error cargando catálogo oficial.');
        if (!active) return;
        setCatalogo(json as CatalogoResponse);
        const yr = json.latestYear || '2026';
        setAnio(yr);
        void runSearch({
          pp: 'PP1001',
          anio: yr,
          microred: '',
          establecimiento: '',
          mes: '',
          dia: '',
          escenario: '',
        });
      } catch (err) {
        if (!active) return;
        setCatError(err instanceof Error ? err.message : 'No se pudo conectar con DIRESA Cajamarca.');
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tabs = useMemo(() => {
    if (!catalogo?.programasTabs?.length) return ORIGIN_TAB_ORDER;
    return [
      ...ORIGIN_TAB_ORDER.filter((t) => catalogo.programasTabs.includes(t)),
      ...catalogo.programasTabs.filter((t) => !ORIGIN_TAB_ORDER.includes(t)),
    ];
  }, [catalogo]);

  const availableEstabs = useMemo(() => {
    const list = catalogo?.establecimientos || [];
    return microred ? list.filter((e) => e.microred === microred) : list;
  }, [catalogo, microred]);

  const availableEscenarios = useMemo(
    () => catalogo?.programas?.[activePP]?.escenarios || [],
    [catalogo, activePP]
  );

  const handleTabClick = (pp: string) => {
    setActivePP(pp);
    setEscenario('');
    void runSearch({ pp, anio, microred, establecimiento, mes, dia, escenario: '' });
  };

  const handleExportAllExcel = () => {
    if (!queryResult) return;
    const summaryRows = queryResult.resultados.map((it) => ({
      Programa: queryResult.pp,
      Código: it.codigo,
      Descripción: it.descripcion,
      Escenario: it.componente,
      Trazador: it.trazador ? 'SÍ' : 'NO',
      'Total Registros': it.totalRegistros,
      'Citas Únicas': it.citasUnicas,
      Establecimientos: it.establecimientos,
      Estado: it.error ? `Error: ${it.error}` : 'COMPLETADO',
    }));
    exportRowsToExcel(
      summaryRows,
      `${queryResult.pp}_Resumen`,
      `Reporte_Analitico_${queryResult.pp}_SAN_IGNACIO_${queryResult.anio}`
    );
  };

  const fechaAct =
    queryResult?.fecha_actualizacion ||
    catalogo?.fecha_actualizacion ||
    catalogoFechaActualizacion ||
    '—';
  const estadoAct = queryResult?.estado || catalogo?.estado || 'COMPLETADO';

  const filterSnapshot: FilterSnapshot = { microred, establecimiento, mes, dia };

  return (
    <div className="space-y-4 text-[#172033]">
      {/* Exact Origin Hero Banner */}
      <header
        className="rounded-[18px] px-7 py-6 text-white"
        style={{
          background: 'linear-gradient(120deg, #123b5d, #21759b)',
          boxShadow: '0 8px 24px rgba(18, 59, 93, 0.18)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl sm:text-[30px] font-extrabold tracking-tight flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-white/15">
                <BarChart2 className="w-5 h-5 text-white" />
              </span>
              Reporte Analítico PROMSA
            </h1>
            <p className="text-sm text-sky-50/90">
              Seguimiento, análisis y consolidación de actividades de promoción de la salud
            </p>
            <div className="pt-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/20 border border-white/20 px-3.5 py-1 text-xs font-semibold text-white">
                <Clock className="w-3.5 h-3.5 text-sky-100" />
                Última actualización: {fechaAct} · Estado: {estadoAct}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={REFERENCIAS_OFICIALES.analitico}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Portal SIR
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={handleExportAllExcel}
              disabled={!queryResult}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#123b5d] hover:bg-sky-50 px-3 py-1.5 text-xs font-semibold disabled:opacity-45 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar PP
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenImport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#f6c343] text-[#123b5d] hover:bg-amber-300 px-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Importar
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Exact Origin Tabs Strip */}
      <nav
        aria-label="Programas presupuestales"
        className="flex flex-wrap items-end gap-1.5 border-b-2 border-[#d5e0ea]"
      >
        {tabs.map((pp) => {
          const active = pp === activePP;
          return (
            <button
              key={pp}
              type="button"
              onClick={() => handleTabClick(pp)}
              className={`rounded-t-[10px] px-4 py-2.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#176b91] text-white'
                  : 'bg-[#e8eef5] text-[#172033] hover:bg-[#d8e3ef]'
              }`}
            >
              {pp}
            </button>
          );
        })}

        {onOpenQualityTab && (
          <button
            type="button"
            onClick={onOpenQualityTab}
            className="inline-flex items-center gap-1.5 rounded-t-[10px] px-4 py-2.5 text-xs font-bold bg-[#e8eef5] text-[#172033] hover:bg-[#d8e3ef] cursor-pointer whitespace-nowrap"
          >
            <FlaskConical className="w-3.5 h-3.5 text-[#176b91]" />
            Control de calidad
          </button>
        )}
      </nav>

      {catError && (
        <div className="rounded-[12px] bg-[#fef2f2] border border-[#fecaca] p-4 text-xs text-[#991b1b]">
          ⚠️ {catError}
        </div>
      )}

      {/* Exact 7-Column Filter Bar */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#172033]">
          <FolderOpen className="w-5 h-5 text-[#d97706]" />
          {activePP}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-[#526176]">Red ({activePP})</label>
            <select
              value="SAN IGNACIO"
              disabled
              className="h-10 rounded-[8px] border-2 border-[#176b91] bg-white px-2.5 text-xs font-semibold text-[#172033]"
            >
              <option value="SAN IGNACIO">SAN IGNACIO</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-[#526176]">MicroRed ({activePP})</label>
            <select
              value={microred}
              onChange={(e) => {
                setMicrored(e.target.value);
                setEstablecimiento('');
              }}
              className="h-10 rounded-[8px] border border-[#cdd7e3] bg-white px-2.5 text-xs text-[#172033]"
            >
              <option value="">Todos</option>
              {(catalogo?.microredes || []).map((mr) => (
                <option key={mr} value={mr}>
                  {mr}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-[#526176]">Establecimiento ({activePP})</label>
            <select
              value={establecimiento}
              onChange={(e) => setEstablecimiento(e.target.value)}
              className="h-10 rounded-[8px] border border-[#cdd7e3] bg-white px-2.5 text-xs text-[#172033]"
            >
              <option value="">Todos</option>
              {availableEstabs.map((est) => (
                <option key={est.id} value={est.nombre}>
                  {est.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-[#526176]">Año</label>
            <select
              value={anio}
              onChange={(e) => setAnio(e.target.value)}
              className="h-10 rounded-[8px] border border-[#cdd7e3] bg-white px-2.5 text-xs text-[#172033]"
            >
              {(catalogo?.anios || ['2026']).map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-[#526176]">Mes</label>
            <select
              value={mes}
              onChange={(e) => setMes(e.target.value)}
              className="h-10 rounded-[8px] border border-[#cdd7e3] bg-white px-2.5 text-xs text-[#172033]"
            >
              <option value="">Todos</option>
              {MONTHS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-[#526176]">Día</label>
            <select
              value={dia}
              onChange={(e) => setDia(e.target.value)}
              className="h-10 rounded-[8px] border border-[#cdd7e3] bg-white px-2.5 text-xs text-[#172033]"
            >
              <option value="">Todos</option>
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-[#526176]">Escenario</label>
            <select
              value={escenario}
              onChange={(e) => setEscenario(e.target.value)}
              className="h-10 rounded-[8px] border border-[#cdd7e3] bg-white px-2.5 text-xs text-[#172033]"
            >
              <option value="">Todos</option>
              {availableEscenarios.map((esc) => (
                <option key={esc} value={esc}>
                  {esc}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void runSearch()}
            disabled={loadingQuery}
            className="inline-flex items-center gap-2 rounded-[10px] bg-[#176b91] hover:bg-[#123b5d] px-5 py-2.5 text-xs font-bold text-white shadow-sm disabled:opacity-60 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            {loadingQuery ? `Consultando ${activePP}...` : `Buscar ${activePP}`}
          </button>
          {queryResult && (
            <span className="text-[11px] text-[#526176]">
              Datos oficiales Apache Parquet leídos en vivo desde DIRESA Cajamarca ({queryResult.segundos} s) · Red SAN IGNACIO
            </span>
          )}
        </div>
      </section>

      {/* Progress Bar & ⚡ Procesados X/X */}
      <div className="space-y-2.5">
        <div className="h-2 w-full rounded-full bg-[#e2e8f0] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              loadingQuery ? 'bg-[#21759b] animate-pulse w-2/3' : 'bg-[#176b91] w-full'
            }`}
          />
        </div>

        <div className="flex items-center gap-2 rounded-[10px] bg-[#edf4fb] border border-[#d0e2f2] px-4 py-2.5 text-xs font-semibold text-[#123b5d]">
          <Zap className="w-4 h-4 text-[#d97706] shrink-0" />
          {loadingQuery ? (
            <span>Procesando archivos oficiales de {activePP} ({anio}) para Red SAN IGNACIO...</span>
          ) : queryResult ? (
            <span>
              Procesados {queryResult.procesados}/{queryResult.totalItems}
            </span>
          ) : (
            <span>Listo para consultar {activePP}</span>
          )}
        </div>
      </div>

      {queryError && (
        <div className="rounded-[12px] bg-[#fef2f2] border border-[#fecaca] p-4 text-xs text-[#991b1b]">
          ⚠️ {queryError}
        </div>
      )}

      {/* Exact Individual Activity Cards */}
      {!loadingQuery && queryResult && (
        <div className="space-y-5">
          {queryResult.resultados.map((item) => (
            <ActivityCard
              key={`${queryResult.pp}-${item.codigo}`}
              item={item}
              pp={queryResult.pp}
              anio={queryResult.anio}
              filters={filterSnapshot}
            />
          ))}
        </div>
      )}
    </div>
  );
};
