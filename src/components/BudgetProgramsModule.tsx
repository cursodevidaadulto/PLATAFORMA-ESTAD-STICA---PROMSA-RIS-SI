import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  Apple,
  HeartPulse,
  ShieldCheck,
  Bug,
  Activity,
  Ribbon,
  Brain,
  Download,
  FileText,
  Upload,
  ExternalLink,
  RotateCcw,
  Search,
  ChevronRight,
  MapPin,
  Minus,
  Plus,
  Compass,
  ArrowLeft,
} from 'lucide-react';
import {
  DISTRITOS_SAN_IGNACIO,
  getMonthLabel,
  getMonthShort,
  MESES_ES,
  REFERENCIAS_OFICIALES,
} from '../data/sanIgnacioCatalog';
import { exportRowsToExcel, exportTableToPdf } from '../lib/exportUtils';
import type { BudgetRecord, LiveProgramSummary, Territory } from '../types/promsa';

interface BudgetProgramsModuleProps {
  records: BudgetRecord[];
  territories: Territory[];
  isAdmin: boolean;
  onOpenImport: () => void;
  livePrograms?: LiveProgramSummary[];
  sirUpdatedAt?: string | null;
}

type CategoryId = 'todas' | 'materno' | 'transmisibles' | 'cronicas' | 'nutricion';

interface OriginProgramMeta {
  id: string;
  code: string;
  name: string;
  desc: string;
  cat: Exclude<CategoryId, 'todas'>;
  tone: 'teal' | 'gold' | 'coral';
  icon: React.ComponentType<{ className?: string }>;
}

// Exact program catalog, order, descriptions, tones and categories from origin indicadores_promsa
const ORIGIN_CATEGORIES: Array<{ id: CategoryId; label: string }> = [
  { id: 'todas', label: 'Todas' },
  { id: 'materno', label: 'Materno neonatal' },
  { id: 'transmisibles', label: 'Transmisibles' },
  { id: 'cronicas', label: 'Crónicas y salud mental' },
  { id: 'nutricion', label: 'Nutrición' },
];

const ORIGIN_PROGRAMS: OriginProgramMeta[] = [
  {
    id: 'ppor1001',
    code: 'PPoR1001',
    name: 'Productos específicos para Desarrollo Infantil Temprano',
    desc: 'Programa orientado a resultados: prácticas saludables de alimentación y cuidado del menor de 36 meses.',
    cat: 'nutricion',
    tone: 'teal',
    icon: Apple,
  },
  {
    id: 'pp002',
    code: 'PP002',
    name: 'Salud Materno Neonatal',
    desc: 'Atención a la gestante y el recién nacido, planificación familiar y reducción de la morbimortalidad materno-neonatal.',
    cat: 'materno',
    tone: 'teal',
    icon: HeartPulse,
  },
  {
    id: 'pp016',
    code: 'PP016',
    name: 'TBC – VIH/SIDA',
    desc: 'Despistaje, tratamiento y control de tuberculosis, VIH/SIDA, hepatitis y sífilis en la población.',
    cat: 'transmisibles',
    tone: 'coral',
    icon: ShieldCheck,
  },
  {
    id: 'pp017',
    code: 'PP017',
    name: 'Enfermedades Metaxénicas y Zoonosis',
    desc: 'Prevención y control de enfermedades transmitidas por vectores y de origen zoonótico.',
    cat: 'transmisibles',
    tone: 'gold',
    icon: Bug,
  },
  {
    id: 'pp018',
    code: 'PP018',
    name: 'Enfermedades No Transmisibles',
    desc: 'Salud ocular, salud bucal, metales pesados y control de enfermedades crónicas no transmisibles.',
    cat: 'cronicas',
    tone: 'teal',
    icon: Activity,
  },
  {
    id: 'pp024',
    code: 'PP024',
    name: 'Prevención y Control del Cáncer',
    desc: 'Diagnóstico, prevención y tratamiento oportuno de los principales tipos de cáncer en la población.',
    cat: 'cronicas',
    tone: 'coral',
    icon: Ribbon,
  },
  {
    id: 'pp0131',
    code: 'PP0131',
    name: 'Control y Prevención en Salud Mental',
    desc: 'Promoción de la convivencia saludable y atención de problemas psicosociales en la familia.',
    cat: 'cronicas',
    tone: 'gold',
    icon: Brain,
  },
];

function getToneAccent(tone: 'teal' | 'gold' | 'coral') {
  if (tone === 'coral') {
    return {
      bar: '#e2624a',
      iconBg: 'bg-[#e2624a]/12 text-[#b9442e]',
      badge: 'text-[#b9442e] bg-[#e2624a]/10 border-[#e2624a]/25',
    };
  }
  if (tone === 'gold') {
    return {
      bar: '#e8a13c',
      iconBg: 'bg-[#e8a13c]/16 text-[#9a6312]',
      badge: 'text-[#9a6312] bg-[#e8a13c]/12 border-[#e8a13c]/30',
    };
  }
  return {
    bar: '#177f74',
    iconBg: 'bg-[#177f74]/12 text-[#0e5c56]',
    badge: 'text-[#0e5c56] bg-[#177f74]/10 border-[#177f74]/25',
  };
}

function getSemaforo(pct: number | null) {
  if (pct === null) return { dot: '#94a3b8', label: 'Sin meta', text: 'text-[#4d6a66]' };
  if (pct >= 80) return { dot: '#177f74', label: 'Óptimo', text: 'text-[#0e5c56]' };
  if (pct >= 50) return { dot: '#e8a13c', label: 'En proceso', text: 'text-[#9a6312]' };
  return { dot: '#e2624a', label: 'Crítico', text: 'text-[#b9442e]' };
}

export const BudgetProgramsModule: React.FC<BudgetProgramsModuleProps> = ({
  records,
  territories,
  isAdmin,
  onOpenImport,
  livePrograms = [],
  sirUpdatedAt,
}) => {
  const [category, setCategory] = useState<CategoryId>('todas');
  const [selectedProgramCode, setSelectedProgramCode] = useState<string>('');
  const [anio, setAnio] = useState('');
  const [mes, setMes] = useState('');
  const [distrito, setDistrito] = useState('');
  const [establecimiento, setEstablecimiento] = useState('');
  const [search, setSearch] = useState('');
  const [tableFontScale, setTableFontScale] = useState(100);
  const [chartTab, setChartTab] = useState<'programa' | 'mensual' | 'anual'>('programa');
  const [selectedIndicatorDetail, setSelectedIndicatorDetail] = useState<{
    programCode: string;
    indicadorNombre: string;
  } | null>(null);

  const availableYears = useMemo(
    () => Array.from(new Set(records.map((r) => r.anio))).sort((a, b) => b - a),
    [records]
  );

  const availableEstablishments = useMemo(() => {
    const pool = [
      ...territories.filter((t) => !distrito || t.distrito === distrito).map((t) => t.establecimiento),
      ...records.filter((r) => !distrito || r.distrito === distrito).map((r) => r.establecimiento),
    ];
    return Array.from(new Set(pool)).sort();
  }, [territories, records, distrito]);

  // Program-level KPI cards computed ONLY from San Ignacio live/Firestore records
  const programStatsMap = useMemo(() => {
    const map = new Map<
      string,
      { meta: number; ejecutado: number; brecha: number; pct: number | null; indicadoresCount: number }
    >();

    // Prefer live API rollups when unfiltered
    const isUnfiltered = !anio && !mes && !distrito && !establecimiento;
    if (isUnfiltered && livePrograms.length > 0) {
      for (const lp of livePrograms) {
        map.set(lp.codigo, {
          meta: lp.metaProgramada,
          ejecutado: lp.metaEjecutada,
          brecha: lp.brecha,
          pct: lp.metaProgramada > 0 ? lp.cumplimientoPct : null,
          indicadoresCount: lp.indicadoresCount,
        });
      }
      return map;
    }

    for (const p of ORIGIN_PROGRAMS) {
      const subset = records.filter((r) => {
        if (r.programaCodigo !== p.code) return false;
        if (anio && String(r.anio) !== anio) return false;
        if (mes && String(r.mes) !== mes) return false;
        if (distrito && r.distrito !== distrito) return false;
        if (establecimiento && r.establecimiento !== establecimiento) return false;
        return true;
      });
      const meta = subset.reduce((s, r) => s + r.metaProgramada, 0);
      const ejecutado = subset.reduce((s, r) => s + r.metaEjecutada, 0);
      const brecha = Math.max(0, meta - ejecutado);
      const indSet = new Set(subset.map((r) => r.indicadorNombre));
      map.set(p.code, {
        meta,
        ejecutado,
        brecha,
        pct: meta > 0 ? (ejecutado / meta) * 100 : null,
        indicadoresCount: indSet.size,
      });
    }
    return map;
  }, [records, livePrograms, anio, mes, distrito, establecimiento]);

  const visiblePrograms = useMemo(() => {
    return ORIGIN_PROGRAMS.filter((p) => category === 'todas' || p.cat === category);
  }, [category]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (selectedProgramCode && r.programaCodigo !== selectedProgramCode) return false;
      if (anio && String(r.anio) !== anio) return false;
      if (mes && String(r.mes) !== mes) return false;
      if (distrito && r.distrito !== distrito) return false;
      if (establecimiento && r.establecimiento !== establecimiento) return false;
      if (q) {
        const hay = `${r.programaCodigo} ${r.programaNombre} ${r.productoNombre} ${r.actividadNombre} ${r.indicadorNombre} ${r.distrito} ${r.establecimiento}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, selectedProgramCode, anio, mes, distrito, establecimiento, search]);

  const isUnfiltered = !anio && !mes && !distrito && !establecimiento && !search.trim();

  const summary = useMemo(() => {
    if (isUnfiltered && livePrograms.length > 0) {
      const targetPrograms = selectedProgramCode
        ? livePrograms.filter((lp) => lp.codigo === selectedProgramCode)
        : livePrograms;
      const metaProgramada = targetPrograms.reduce((acc, lp) => acc + lp.metaProgramada, 0);
      const metaEjecutada = targetPrograms.reduce((acc, lp) => acc + lp.metaEjecutada, 0);
      const brecha = Math.max(0, metaProgramada - metaEjecutada);
      const cumplimiento =
        targetPrograms.length === 1
          ? targetPrograms[0].cumplimientoPct
          : metaProgramada > 0
            ? (metaEjecutada / metaProgramada) * 100
            : null;
      return { metaProgramada, metaEjecutada, brecha, cumplimiento };
    }
    const metaProgramada = filtered.reduce((acc, r) => acc + r.metaProgramada, 0);
    const metaEjecutada = filtered.reduce((acc, r) => acc + r.metaEjecutada, 0);
    const brecha = Math.max(0, metaProgramada - metaEjecutada);
    const cumplimiento = metaProgramada > 0 ? (metaEjecutada / metaProgramada) * 100 : null;
    return { metaProgramada, metaEjecutada, brecha, cumplimiento };
  }, [filtered, isUnfiltered, livePrograms, selectedProgramCode]);

  // Grouped table matching origin .si-group / .si-program / .si-indicator
  const groupedByProgram = useMemo(() => {
    const order = ORIGIN_PROGRAMS.map((p) => p.code);
    if (isUnfiltered && livePrograms.length > 0) {
      return livePrograms
        .filter((lp) => !selectedProgramCode || lp.codigo === selectedProgramCode)
        .filter((lp) => lp.indicators && lp.indicators.length > 0)
        .map((lp) => ({
          code: lp.codigo,
          name: ORIGIN_PROGRAMS.find((p) => p.code === lp.codigo)?.name || lp.nombre,
          indicators: lp.indicators.map((ind) => ({
            code: ind.code,
            name: ind.description,
            target: ind.target,
            records: ind.cumple,
            isTracer: ind.isTracer,
          })),
        }))
        .sort((a, b) => {
          const ia = order.indexOf(a.code);
          const ib = order.indexOf(b.code);
          return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
        });
    }

    const pMap = new Map<
      string,
      {
        code: string;
        name: string;
        indicators: Map<
          string,
          { code: string; name: string; target: number; records: number; isTracer: boolean }
        >;
      }
    >();

    for (const r of filtered) {
      let group = pMap.get(r.programaCodigo);
      if (!group) {
        const meta = ORIGIN_PROGRAMS.find((p) => p.code === r.programaCodigo);
        group = {
          code: r.programaCodigo,
          name: meta?.name || r.programaNombre,
          indicators: new Map(),
        };
        pMap.set(r.programaCodigo, group);
      }
      const key = r.indicadorNombre;
      const cur = group.indicators.get(key) || {
        code: r.actividadCodigo || r.productoCodigo || r.programaCodigo,
        name: r.indicadorNombre,
        target: 0,
        records: 0,
        isTracer: /trazador|sesi[oó]n|visita|consejer[ií]a/i.test(r.indicadorNombre),
      };
      cur.target += r.metaProgramada;
      cur.records += r.metaEjecutada;
      group.indicators.set(key, cur);
    }

    return Array.from(pMap.values())
      .map((g) => ({
        ...g,
        indicators: Array.from(g.indicators.values()).sort((a, b) => b.records - a.records),
      }))
      .sort((a, b) => {
        const ia = order.indexOf(a.code);
        const ib = order.indexOf(b.code);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
  }, [filtered, isUnfiltered, livePrograms, selectedProgramCode]);

  // Charts
  const byProgramChart = useMemo(() => {
    if (isUnfiltered && livePrograms.length > 0) {
      return livePrograms
        .filter((lp) => !selectedProgramCode || lp.codigo === selectedProgramCode)
        .map((lp) => ({
          codigo: lp.codigo,
          programada: lp.metaProgramada,
          ejecutada: lp.metaEjecutada,
        }));
    }
    const map = new Map<string, { codigo: string; programada: number; ejecutada: number }>();
    for (const r of filtered) {
      const cur = map.get(r.programaCodigo) || { codigo: r.programaCodigo, programada: 0, ejecutada: 0 };
      cur.programada += r.metaProgramada;
      cur.ejecutada += r.metaEjecutada;
      map.set(r.programaCodigo, cur);
    }
    return Array.from(map.values());
  }, [filtered, isUnfiltered, livePrograms, selectedProgramCode]);

  const monthlyChart = useMemo(() => {
    const map = new Map<string, { periodo: string; label: string; programada: number; ejecutada: number }>();
    for (const r of filtered) {
      const cur = map.get(r.periodoKey) || {
        periodo: r.periodoKey,
        label: `${getMonthShort(r.mes)} ${String(r.anio).slice(2)}`,
        programada: 0,
        ejecutada: 0,
      };
      cur.programada += r.metaProgramada;
      cur.ejecutada += r.metaEjecutada;
      map.set(r.periodoKey, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.periodo.localeCompare(b.periodo));
  }, [filtered]);

  const annualComparison = useMemo(() => {
    const map = new Map<number, { anio: string; programada: number; ejecutada: number }>();
    for (const r of records) {
      if (selectedProgramCode && r.programaCodigo !== selectedProgramCode) continue;
      if (distrito && r.distrito !== distrito) continue;
      const cur = map.get(r.anio) || { anio: String(r.anio), programada: 0, ejecutada: 0 };
      cur.programada += r.metaProgramada;
      cur.ejecutada += r.metaEjecutada;
      map.set(r.anio, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.anio.localeCompare(b.anio));
  }, [records, selectedProgramCode, distrito]);

  const detailRows = useMemo(() => {
    if (!selectedIndicatorDetail) return [];
    return filtered.filter(
      (r) =>
        r.programaCodigo === selectedIndicatorDetail.programCode &&
        r.indicadorNombre === selectedIndicatorDetail.indicadorNombre
    );
  }, [filtered, selectedIndicatorDetail]);

  const activeProgramMeta = ORIGIN_PROGRAMS.find((p) => p.code === selectedProgramCode) || null;

  const resetFilters = () => {
    setSelectedProgramCode('');
    setAnio('');
    setMes('');
    setDistrito('');
    setEstablecimiento('');
    setSearch('');
  };

  const handleExportExcel = () => {
    exportRowsToExcel(
      filtered.map((r) => {
        const brecha = Math.max(0, r.metaProgramada - r.metaEjecutada);
        const pct = r.metaProgramada > 0 ? (r.metaEjecutada / r.metaProgramada) * 100 : 0;
        return {
          Año: r.anio,
          Mes: getMonthLabel(r.mes),
          Provincia: r.provincia,
          Distrito: r.distrito,
          Microred: r.microred,
          Establecimiento: r.establecimiento,
          'Código PP': r.programaCodigo,
          Programa: r.programaNombre,
          Producto: r.productoNombre,
          Actividad: r.actividadNombre,
          Indicador: r.indicadorNombre,
          'Meta Programada': r.metaProgramada,
          'Meta Ejecutada': r.metaEjecutada,
          Brecha: brecha,
          'Cumplimiento (%)': Number(pct.toFixed(1)),
        };
      }),
      'Programas_Presupuestales',
      `tablero_promsa_san_ignacio_${selectedProgramCode || 'todos'}_${new Date().toISOString().slice(0, 10)}`
    );
  };

  const handleExportPdf = () => {
    exportTableToPdf({
      title: `Tablero PROMSA – ${selectedProgramCode || 'Todos los programas'} (San Ignacio)`,
      subtitle: `Meta: ${summary.metaProgramada.toLocaleString('es-PE')} · Avance: ${summary.metaEjecutada.toLocaleString('es-PE')} · Brecha: ${summary.brecha.toLocaleString('es-PE')}`,
      headers: ['Periodo', 'PP', 'Distrito', 'Indicador', 'Meta', 'Avance', 'Brecha', '%'],
      body: filtered.slice(0, 350).map((r) => {
        const brecha = Math.max(0, r.metaProgramada - r.metaEjecutada);
        const pct = r.metaProgramada > 0 ? (r.metaEjecutada / r.metaProgramada) * 100 : 0;
        return [
          r.periodoKey,
          r.programaCodigo,
          r.distrito,
          r.indicadorNombre,
          r.metaProgramada.toLocaleString('es-PE'),
          r.metaEjecutada.toLocaleString('es-PE'),
          brecha.toLocaleString('es-PE'),
          `${pct.toFixed(1)}%`,
        ];
      }),
      fileName: `tablero_promsa_san_ignacio_${selectedProgramCode || 'todos'}_${new Date().toISOString().slice(0, 10)}`,
    });
  };

  return (
    <div
      className="rounded-[22px] bg-[#f5f7f2] border border-[#0b3f3a]/15 p-5 sm:p-7 space-y-7 text-[#0a2623]"
      style={{ fontFamily: 'var(--font-work), "Work Sans", sans-serif' }}
    >
      {/* Breadcrumbs matching origin .ph-breadcrumbs */}
      <nav aria-label="Ruta del tablero" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#4d6a66]">
          <button
            type="button"
            onClick={() => setSelectedProgramCode('')}
            className="hover:text-[#e8a13c] font-medium cursor-pointer"
          >
            Programas
          </button>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="font-semibold text-[#0a2623]">
            {activeProgramMeta ? activeProgramMeta.code : 'Todos los programas'}
          </span>
          <span className="inline-flex items-center gap-1 ml-2 rounded-full bg-[#0b3f3a]/8 px-2.5 py-0.5 text-[11px] font-semibold text-[#0b3f3a]">
            <MapPin className="w-3 h-3 text-[#e8a13c]" />
            SAN IGNACIO
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={REFERENCIAS_OFICIALES.presupuestal}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0b3f3a]/25 bg-white px-3 py-1.5 text-xs font-medium text-[#0a2623] hover:border-[#e8a13c]"
          >
            Portal SIR
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#177f74]/35 bg-white px-3 py-1.5 text-xs font-semibold text-[#0e5c56] hover:bg-[#177f74]/5 disabled:opacity-45 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0b3f3a]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#0a2623] hover:bg-[#f0f4e8] disabled:opacity-45 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            PDF
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0b3f3a] hover:bg-[#0e5c56] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Importar
            </button>
          )}
        </div>
      </nav>

      {/* Origin Numbered Header */}
      <header
        className="rounded-[22px] border border-[#0b3f3a]/15 p-6 sm:p-7 flex flex-col lg:flex-row lg:items-end justify-between gap-5"
        style={{
          background:
            'radial-gradient(ellipse at 85% 0%, rgba(23,127,116,0.14), transparent 52%), linear-gradient(130deg, #ffffff 0%, #f0f4e8 100%)',
        }}
      >
        <div className="space-y-2 max-w-3xl">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0e5c56]">
            <span>01</span>
            <span className="h-px w-6 bg-[#e8a13c]" />
            <span>Desempeño por escenario · Tablero PROMSA</span>
          </div>
          <h1
            className="text-3xl sm:text-[38px] font-semibold leading-[1.12] text-[#0a2623]"
            style={{ fontFamily: 'var(--font-fraunces), "Fraunces", serif' }}
          >
            Indicadores de <em className="italic font-normal text-[#0e5c56]">avance</em>
          </h1>
          <p className="text-sm text-[#4d6a66] leading-relaxed">
            Seguimiento oficial de metas físicas y trazadores por programa presupuestal exclusivo para los 7 distritos de la provincia de San Ignacio – Cajamarca.
          </p>
        </div>

        {/* Summary KPI Strip (.metric-grid) */}
        <div className="grid grid-cols-3 gap-3 shrink-0">
          <div className="rounded-[14px] bg-white border border-[#0b3f3a]/15 px-4 py-3 min-w-[115px]">
            <p className="text-[11px] font-medium text-[#4d6a66]">Meta</p>
            <p className="font-mono tabular-nums text-lg font-bold text-[#0a2623]">
              {summary.metaProgramada.toLocaleString('es-PE')}
            </p>
          </div>
          <div className="rounded-[14px] bg-gradient-to-br from-[#177f74]/12 to-white border border-[#177f74]/25 px-4 py-3 min-w-[115px]">
            <p className="text-[11px] font-medium text-[#0e5c56]">Avance</p>
            <p className="font-mono tabular-nums text-lg font-bold text-[#0e5c56]">
              {summary.metaEjecutada.toLocaleString('es-PE')}
            </p>
          </div>
          <div className="rounded-[14px] bg-white border border-[#e8a13c]/35 px-4 py-3 min-w-[115px]">
            <p className="text-[11px] font-medium text-[#9a6312]">Cumpl.</p>
            <p className="font-mono tabular-nums text-lg font-bold text-[#0a2623]">
              {summary.cumplimiento !== null ? `${summary.cumplimiento.toFixed(1)}%` : '—'}
            </p>
          </div>
        </div>
      </header>

      {/* Origin Category Tabs + 7 Program Cards (.pcard) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {ORIGIN_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0b3f3a] text-white'
                      : 'bg-white border border-[#0b3f3a]/15 text-[#4d6a66] hover:text-[#0a2623] hover:border-[#e8a13c]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
          {selectedProgramCode && (
            <button
              type="button"
              onClick={() => setSelectedProgramCode('')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0e5c56] hover:text-[#e8a13c] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Ver los 7 programas
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {visiblePrograms.map((p) => {
            const Icon = p.icon;
            const tone = getToneAccent(p.tone);
            const stat = programStatsMap.get(p.code);
            const pct = stat?.pct ?? null;
            const barWidth = pct !== null ? Math.min(100, Math.max(0, pct)) : 0;
            const isSelected = selectedProgramCode === p.code;
            const sem = getSemaforo(pct);

            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedProgramCode(isSelected ? '' : p.code)}
                className={`group relative overflow-hidden text-left rounded-[18px] bg-white border p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-22px_rgba(11,63,58,0.45)] cursor-pointer ${
                  isSelected
                    ? 'border-[#e8a13c] ring-2 ring-[#e8a13c]/30'
                    : 'border-[#0b3f3a]/15 hover:border-[#e8a13c]/60'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-6 right-6 h-[2px] opacity-0 group-hover:opacity-100 transition-opacity"
                  style={{ background: 'linear-gradient(90deg, transparent, #e8a13c, transparent)' }}
                />

                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className={`w-10 h-10 rounded-[12px] flex items-center justify-center ${tone.iconBg}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${tone.badge}`}>
                    {p.code}
                  </span>
                </div>

                <h3
                  className="text-[15px] font-semibold text-[#0a2623] leading-snug"
                  style={{ fontFamily: 'var(--font-fraunces), "Fraunces", serif' }}
                >
                  {p.name}
                </h3>
                <p className="text-[11.5px] text-[#4d6a66] mt-1.5 line-clamp-2 leading-relaxed">
                  {p.desc}
                </p>

                <div className="mt-4 pt-3 border-t border-[#0b3f3a]/10 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#4d6a66]">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sem.dot }} />
                      Avance físico
                    </span>
                    <strong className="font-mono tabular-nums text-[#0a2623]">
                      {pct !== null ? `${pct.toFixed(1)}%` : '—'}
                    </strong>
                  </div>
                  <div className="h-2 rounded-full bg-[#e2e8d8] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${barWidth}%`, backgroundColor: tone.bar }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#4d6a66]">
                    <span>Meta: {(stat?.meta ?? 0).toLocaleString('es-PE')}</span>
                    <span>Ejec: <strong className="text-[#0a2623]">{(stat?.ejecutado ?? 0).toLocaleString('es-PE')}</strong></span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Origin .si-scope */}
      <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#4d6a66]">
        <Compass className="w-4 h-4 text-[#e8a13c]" />
        <span>
          Escenario: <strong className="text-[#e8a13c]">{activeProgramMeta ? `${activeProgramMeta.code} – ${activeProgramMeta.name}` : 'Todos los programas presupuestales'}</strong>
        </span>
        <span className="sm:ml-auto text-[11px]">
          Provincia: SAN IGNACIO {sirUpdatedAt ? `· Actualizado ${sirUpdatedAt}` : ''}
        </span>
      </div>

      {/* Origin .si-toolbar */}
      <section className="rounded-[16px] bg-white border border-[#0b3f3a]/15 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-end gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 flex-1">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-[#4d6a66]">Programa presupuestal</label>
            <select
              value={selectedProgramCode}
              onChange={(e) => setSelectedProgramCode(e.target.value)}
              className="h-[42px] rounded-[10px] border border-[#0b3f3a]/25 bg-[#f5f7f2] px-2.5 text-xs text-[#0a2623]"
            >
              <option value="">Todos los programas</option>
              {ORIGIN_PROGRAMS.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.code} – {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-[#4d6a66]">Año</label>
            <select
              value={anio}
              onChange={(e) => setAnio(e.target.value)}
              className="h-[42px] rounded-[10px] border border-[#0b3f3a]/25 bg-[#f5f7f2] px-2.5 text-xs text-[#0a2623]"
            >
              <option value="">Todos</option>
              {availableYears.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-[#4d6a66]">Mes</label>
            <select
              value={mes}
              onChange={(e) => setMes(e.target.value)}
              className="h-[42px] rounded-[10px] border border-[#0b3f3a]/25 bg-[#f5f7f2] px-2.5 text-xs text-[#0a2623]"
            >
              <option value="">Todos los meses</option>
              {MESES_ES.map((m) => (
                <option key={m.value} value={String(m.value)}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-[#4d6a66]">Distrito</label>
            <select
              value={distrito}
              onChange={(e) => {
                setDistrito(e.target.value);
                setEstablecimiento('');
              }}
              className="h-[42px] rounded-[10px] border border-[#0b3f3a]/25 bg-[#f5f7f2] px-2.5 text-xs text-[#0a2623]"
            >
              <option value="">Todos (7 distritos)</option>
              {DISTRITOS_SAN_IGNACIO.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-[#4d6a66]">Establecimiento / Categoría</label>
            <select
              value={establecimiento}
              onChange={(e) => setEstablecimiento(e.target.value)}
              className="h-[42px] rounded-[10px] border border-[#0b3f3a]/25 bg-[#f5f7f2] px-2.5 text-xs text-[#0a2623]"
            >
              <option value="">Todos</option>
              {availableEstablishments.map((est) => (
                <option key={est} value={est}>
                  {est}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#4d6a66] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar indicador..."
              className="h-[42px] w-40 rounded-[8px] border border-[#0b3f3a]/25 bg-[#f5f7f2] pl-8 pr-2.5 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={resetFilters}
            title="Restablecer filtros"
            className="h-[42px] inline-flex items-center gap-1.5 rounded-[8px] border border-[#0b3f3a]/25 bg-[#f5f7f2] hover:bg-[#e2e8d8] px-3 text-xs font-medium text-[#0a2623] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Origin .si-layout Split (1.15fr grouped indicator table | 1fr sticky chart card) */}
      <section className="grid grid-cols-1 xl:grid-cols-[1.15fr_1fr] gap-6 items-start">
        {/* Left: .si-table-card */}
        <div className="rounded-[18px] bg-white border border-[#0b3f3a]/15 shadow-[0_12px_36px_-24px_rgba(11,63,58,0.3)] overflow-hidden min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-[#0b3f3a]/12 bg-[#f0f4e8]/50">
            <h2
              className="text-base font-semibold text-[#0a2623]"
              style={{ fontFamily: 'var(--font-fraunces), "Fraunces", serif' }}
            >
              Indicadores y trazadores · San Ignacio
            </h2>
            <div className="inline-flex items-center gap-1 rounded-lg border border-[#0b3f3a]/20 bg-white p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setTableFontScale((s) => Math.max(85, s - 10))}
                className="p-1 hover:bg-[#f0f4e8] rounded cursor-pointer"
                aria-label="Reducir texto"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="px-1.5 font-mono tabular-nums text-[#4d6a66]">{tableFontScale}%</span>
              <button
                type="button"
                onClick={() => setTableFontScale((s) => Math.min(125, s + 10))}
                className="p-1 hover:bg-[#f0f4e8] rounded cursor-pointer"
                aria-label="Aumentar texto"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[640px] overflow-y-auto">
            <table
              className="w-full border-collapse tabular-nums"
              style={{ fontSize: `${(0.78 * tableFontScale) / 100}rem` }}
            >
              <thead className="sticky top-0 z-10 bg-white border-b border-[#0b3f3a]/20 text-[#4d6a66]">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Indicador</th>
                  <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">Meta</th>
                  <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">
                    Avance
                    <span className="block text-[10px] font-normal">Valor de cumplimiento</span>
                  </th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                    %
                    <span className="block text-[10px] font-normal">Semáforo</span>
                  </th>
                </tr>
              </thead>

              {groupedByProgram.length === 0 ? (
                <tbody>
                  <tr>
                    <td colSpan={4} className="px-4 py-12 text-center text-[#4d6a66]">
                      No existen indicadores registrados para el filtro seleccionado.
                    </td>
                  </tr>
                </tbody>
              ) : (
                groupedByProgram.map((group) => (
                  <tbody key={group.code} className="divide-y divide-[#0b3f3a]/10">
                    <tr className="bg-[#0b3f3a]/6">
                      <th scope="colgroup" colSpan={4} className="px-4 py-2.5 text-left">
                        <button
                          type="button"
                          onClick={() => setSelectedProgramCode(group.code)}
                          className="inline-flex flex-wrap items-baseline gap-2 cursor-pointer hover:text-[#e8a13c]"
                        >
                          <b className="font-mono text-[#0b3f3a]">{group.code}</b>
                          <small className="font-medium text-[#4d6a66]">{group.name}</small>
                        </button>
                      </th>
                    </tr>
                    {group.indicators.map((ind) => {
                      const pct = ind.target > 0 ? (ind.records / ind.target) * 100 : null;
                      const sem = getSemaforo(pct);
                      return (
                        <tr key={`${group.code}-${ind.name}`} className="hover:bg-[#f0f4e8]/60">
                          <th scope="row" className="px-4 py-3 text-left font-normal text-[#0a2623]">
                            <span className="font-medium block leading-snug">{ind.name}</span>
                            <small className="text-[#4d6a66] inline-flex items-center gap-2 mt-0.5">
                              <span>Código {ind.code}</span>
                              {ind.isTracer && (
                                <em className="not-italic rounded bg-[#e8a13c]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#9a6312]">
                                  Trazador
                                </em>
                              )}
                            </small>
                          </th>
                          <td className="px-3 py-3 text-right font-mono text-[#4d6a66] whitespace-nowrap">
                            {ind.target > 0 ? Math.round(ind.target).toLocaleString('es-PE') : 'Sin meta'}
                          </td>
                          <td className="px-3 py-3 text-right font-mono whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedIndicatorDetail({
                                  programCode: group.code,
                                  indicadorNombre: ind.name,
                                })
                              }
                              className="font-semibold text-[#0a2623] underline decoration-dotted underline-offset-4 hover:text-[#e8a13c] cursor-pointer"
                              title="Ver desglose por distrito y categoría"
                            >
                              {Math.round(ind.records).toLocaleString('es-PE')}
                            </button>
                          </td>
                          <td className={`px-4 py-3 text-right font-mono font-semibold whitespace-nowrap ${sem.text}`}>
                            <span className="inline-flex items-center justify-end gap-1.5">
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sem.dot }} />
                              {pct !== null ? `${pct.toFixed(1)}%` : '—'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                ))
              )}
            </table>
          </div>
        </div>

        {/* Right: Sticky .si-chart-card */}
        <div className="xl:sticky xl:top-6 rounded-[18px] bg-white border border-[#0b3f3a]/15 shadow-[0_12px_36px_-24px_rgba(11,63,58,0.3)] overflow-hidden min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-[#0b3f3a]/12">
            <h3
              className="text-lg font-medium text-[#0a2623]"
              style={{ fontFamily: 'var(--font-fraunces), "Fraunces", serif' }}
            >
              Gráfico de avance
            </h3>
            <div className="inline-flex rounded-[10px] bg-[#f5f7f2] border border-[#0b3f3a]/15 p-0.5 text-[11px] font-semibold">
              {(
                [
                  { k: 'programa', label: 'Por PP' },
                  { k: 'mensual', label: 'Mensual' },
                  { k: 'anual', label: 'Anual' },
                ] as Array<{ k: 'programa' | 'mensual' | 'anual'; label: string }>
              ).map((t) => (
                <button
                  key={t.k}
                  type="button"
                  onClick={() => setChartTab(t.k)}
                  className={`rounded-[8px] px-2.5 py-1 cursor-pointer ${
                    chartTab === t.k ? 'bg-white text-[#0b3f3a] shadow-sm' : 'text-[#4d6a66]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[420px] p-4">
            {chartTab === 'programa' && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byProgramChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8d8" />
                  <XAxis dataKey="codigo" tick={{ fontSize: 11, fill: '#4d6a66' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#4d6a66' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="programada" name="Meta" fill="#0b3f3a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="ejecutada" name="Avance" fill="#177f74" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
            {chartTab === 'mensual' && (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlyChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8d8" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#4d6a66' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#4d6a66' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line type="monotone" dataKey="programada" name="Meta" stroke="#e8a13c" strokeWidth={2} strokeDasharray="4 4" />
                  <Line type="monotone" dataKey="ejecutada" name="Avance" stroke="#177f74" strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            )}
            {chartTab === 'anual' && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={annualComparison}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8d8" />
                  <XAxis dataKey="anio" tick={{ fontSize: 11, fill: '#4d6a66' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#4d6a66' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="programada" name="Meta" fill="#0b3f3a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="ejecutada" name="Avance" fill="#e8a13c" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <p className="border-t border-[#0b3f3a]/12 px-5 py-3 text-[11px] text-[#4d6a66] leading-relaxed">
            Datos extraídos exclusivamente para la provincia de <strong>San Ignacio</strong>. Haga clic sobre el valor de cumplimiento de cualquier indicador para inspeccionar su desglose por distrito y establecimiento.
          </p>
        </div>
      </section>

      {/* Drill-down Modal for Indicator Detail */}
      {selectedIndicatorDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06231f]/55 p-4">
          <div className="w-full max-w-3xl max-h-[85vh] flex flex-col bg-white rounded-[20px] border border-[#0b3f3a]/20 shadow-2xl overflow-hidden">
            <div className="flex items-start justify-between gap-3 px-6 py-4 bg-[#f5f7f2] border-b border-[#0b3f3a]/15">
              <div>
                <span className="font-mono text-[11px] font-bold text-[#0e5c56]">
                  {selectedIndicatorDetail.programCode} · SAN IGNACIO
                </span>
                <h3
                  className="text-lg font-semibold text-[#0a2623] mt-0.5"
                  style={{ fontFamily: 'var(--font-fraunces), "Fraunces", serif' }}
                >
                  {selectedIndicatorDetail.indicadorNombre}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIndicatorDetail(null)}
                className="rounded-lg border border-[#0b3f3a]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#0a2623] hover:bg-[#f0f4e8] cursor-pointer"
              >
                Cerrar
              </button>
            </div>
            <div className="overflow-auto flex-1">
              <table className="w-full border-collapse text-xs tabular-nums">
                <thead className="sticky top-0 bg-white border-b border-[#0b3f3a]/15 text-[#4d6a66]">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">Periodo</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Distrito</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Establecimiento / Categoría</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Meta</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Avance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0b3f3a]/10">
                  {detailRows.map((r) => (
                    <tr key={r.id || r.recordHash} className="hover:bg-[#f5f7f2]">
                      <td className="px-4 py-2 font-mono whitespace-nowrap">{r.periodoKey}</td>
                      <td className="px-4 py-2 whitespace-nowrap">{r.distrito}</td>
                      <td className="px-4 py-2">{r.establecimiento}</td>
                      <td className="px-4 py-2 text-right font-mono">{r.metaProgramada.toLocaleString('es-PE')}</td>
                      <td className="px-4 py-2 text-right font-mono font-bold text-[#0e5c56]">
                        {r.metaEjecutada.toLocaleString('es-PE')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
