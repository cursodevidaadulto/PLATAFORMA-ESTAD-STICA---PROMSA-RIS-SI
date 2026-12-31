import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import * as XLSX from 'xlsx';
import cron, { type ScheduledTask } from 'node-cron';
import { z } from 'zod';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import {
  getActivityDatos,
  getActivityIndicador,
  getActivitySeguimiento,
  getAnaliticoCatalogoForSanIgnacio,
  queryAnaliticoSanIgnacio,
  runAnaliticoQualityAudit,
} from './server/analiticoEngine';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const app = express();
app.use(express.json({ limit: '2mb' }));

// Strict SSRF allowlist for official reference sources
const ALLOWED_SOURCES = [
  {
    id: 'sir-analitico',
    nombre: 'SIR DIRESA Cajamarca – Reporte Analítico PROMSA',
    url: 'https://sir.diresacajamarca.gob.pe/estadistica/analitico_promsa/publico/catalogo.json',
    tipo: 'analitico' as const,
  },
  {
    id: 'sir-presupuestal',
    nombre: 'SIR DIRESA Cajamarca – API Seguimiento Programas Presupuestales',
    url: 'https://sir.diresacajamarca.gob.pe/indicadores_promsa/api/seguimiento/metadata',
    tipo: 'presupuestal' as const,
  },
  {
    id: 'promo-asistente',
    nombre: 'Asistente Virtual PROMO (MINSA)',
    url: 'https://promo-ia-asistente-de-promoci-n-de-la-salud-minsa.ai.studio/',
    tipo: 'asistente' as const,
  },
];

const ALLOWED_HOSTS = new Set([
  'sir.diresacajamarca.gob.pe',
  'promo-ia-asistente-de-promoci-n-de-la-salud-minsa.ai.studio',
]);

const SIR_PROGRAMS = [
  {
    id: 'ppor1001',
    codigo: 'PPoR1001',
    nombre: 'Productos específicos para Desarrollo Infantil Temprano',
    categoriaAnalitica: 'Desarrollo Infantil Temprano (PPoR 1001)',
  },
  {
    id: 'pp002',
    codigo: 'PP002',
    nombre: 'Salud Materno Neonatal',
    categoriaAnalitica: 'Salud Materno Neonatal (PP 002)',
  },
  {
    id: 'pp016',
    codigo: 'PP016',
    nombre: 'TBC - VIH/SIDA',
    categoriaAnalitica: 'Prevención TBC - VIH/SIDA (PP 016)',
  },
  {
    id: 'pp017',
    codigo: 'PP017',
    nombre: 'Enfermedades Metaxénicas y Zoonóticas',
    categoriaAnalitica: 'Prevención Metaxénicas y Zoonóticas (PP 017)',
  },
  {
    id: 'pp018',
    codigo: 'PP018',
    nombre: 'Enfermedades No Transmisibles',
    categoriaAnalitica: 'Enfermedades No Transmisibles (PP 018)',
  },
  {
    id: 'pp024',
    codigo: 'PP024',
    nombre: 'Prevención y Control del Cáncer',
    categoriaAnalitica: 'Prevención y Control del Cáncer (PP 024)',
  },
  {
    id: 'pp0131',
    codigo: 'PP0131',
    nombre: 'Control y Prevención en Salud Mental',
    categoriaAnalitica: 'Salud Mental y Convivencia Saludable (PP 0131)',
  },
] as const;

const DISTRICT_SLUG_MAP: Record<string, { distrito: string; microred: string }> = {
  'san-ignacio': { distrito: 'SAN IGNACIO', microred: 'MICRORED SAN IGNACIO' },
  chirinos: { distrito: 'CHIRINOS', microred: 'MICRORED CHIRINOS' },
  huarango: { distrito: 'HUARANGO', microred: 'MICRORED HUARANGO' },
  'la-coipa': { distrito: 'LA COIPA', microred: 'MICRORED LA COIPA' },
  namballe: { distrito: 'NAMBALLE', microred: 'MICRORED NAMBALLE' },
  'san-jose-de-lourdes': {
    distrito: 'SAN JOSÉ DE LOURDES',
    microred: 'MICRORED SAN JOSÉ DE LOURDES',
  },
  tabaconas: {
    distrito: 'TABACONAS',
    microred: 'MICRORED TAMBORAPA PUEBLO - TABACONAS',
  },
};

const SAN_IGNACIO_DISTRICTS = [
  'SAN IGNACIO',
  'CHIRINOS',
  'HUARANGO',
  'LA COIPA',
  'NAMBALLE',
  'SAN JOSE DE LOURDES',
  'TABACONAS',
];

const SAN_IGNACIO_ESTABLISHMENTS = [
  'C.S. SAN IGNACIO',
  'P.S. LA JALQUILLA',
  'P.S. PERINGOS',
  'P.S. NUEVA ESPERANZA',
  'P.S. BAJO IHUAMACA',
  'P.S. SAN MARTIN',
  'P.S. SAN ANTONIO',
  'P.S. CHAMANAL',
  'P.S. CHINCHIQUILLA',
  'P.S. MIRAFLORES',
  'P.S. NUEVE DE OCTUBRE',
  'C.S. CHIRINOS',
  'P.S. LAMBAYEQUE',
  'P.S. LAS PIRIAS',
  'C.S. HUARANGO',
  'P.S. PUERTO CIRUELO',
  'P.S. EL PORVENIR',
  'P.S. HUARANDOZA',
  'P.S. HUADUILLO',
  'P.S. LA LIMA',
  'C.S. LA COIPA',
  'P.S. VISTA FLORIDA',
  'P.S. BUENOS AIRES',
  'C.S. NAMBALLE',
  'P.S. LA BALSA',
  'P.S. CESARA',
  'P.S. CHIMARA',
  'P.S. PAMPA VERDE',
  'C.S. SAN JOSE DE LOURDES',
  'P.S. PACAY',
  'P.S. APANGOYA',
  'P.S. HUARANGUILLO',
  'P.S. NARANJOS',
  'P.S. DORADO DEL ORIENTE',
  'P.S. SUPAYAKU',
  'P.S. YARARAHUE',
  'P.S. PUERTO CHIRINOS',
  'P.S. DIAMANTE',
  'P.S. CALABOZO',
  'P.S. SIETE DE AGOSTO',
  'C.S. TABACONAS',
  'P.S. CHURUYACU',
  'P.S. GUAYABAL',
  'P.S. PANCHIA',
];

function norm(val: unknown): string {
  return String(val ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

function cleanStr(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function sha1Short(input: string): string {
  return crypto.createHash('sha1').update(input).digest('hex').slice(0, 24);
}

function isAllowedUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return ALLOWED_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

interface SirApiRecord {
  year: number;
  month: number;
  category: string;
  province: string;
  name?: string;
  district: string;
  completed?: number;
  cumple?: number;
}

interface SirApiTarget {
  year: number;
  category: string;
  province: string;
  district: string;
  target: number;
}

interface SirCodeInfo {
  code: string;
  description: string;
}

interface SirProgramResponse {
  records?: SirApiRecord[];
  codes?: SirCodeInfo[];
  targets?: SirApiTarget[];
  target?: number;
  progress?: number;
  updatedAt?: string;
  metric?: string;
  definition?: string;
}

export interface LiveIndicatorSummary {
  code: string;
  description: string;
  target: number;
  cumple: number;
  completed: number;
  progress: number;
  isTracer: boolean;
}

export interface LiveProgramSummary {
  id: string;
  codigo: string;
  nombre: string;
  updatedAt: string;
  metric?: string;
  definition?: string;
  indicadoresCount: number;
  sanIgnacioRecords: number;
  discardedOtherProvinces: number;
  metaProgramada: number;
  metaEjecutada: number;
  completedTotal: number;
  brecha: number;
  cumplimientoPct: number;
  indicators: LiveIndicatorSummary[];
}

export interface LiveSanIgnacioDataset {
  fetchedAt: string;
  sirUpdatedAt: string;
  catalogoFechaActualizacion: string | null;
  years: number[];
  categories: string[];
  totalDiscardedOtherProvinces: number;
  totalSanIgnacioRows: number;
  programs: LiveProgramSummary[];
  promsaRecords: Array<Record<string, unknown>>;
  budgetRecords: Array<Record<string, unknown>>;
  sourceOrigin: string;
}

let cachedDataset: LiveSanIgnacioDataset | null = null;
let cacheTimestampMs = 0;
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
let inFlightFetch: Promise<LiveSanIgnacioDataset> | null = null;

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 15000): Promise<T> {
  if (!isAllowedUrl(url)) {
    throw new Error(`URL no autorizada: ${url}`);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'PROMSA-RIS-SI/1.0 (+Red Integrada de Salud San Ignacio)',
        Accept: 'application/json',
      },
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} desde ${url}`);
    }
    return (await resp.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchOfficialSanIgnacioDataset(force = false): Promise<LiveSanIgnacioDataset> {
  const now = Date.now();
  if (!force && cachedDataset && now - cacheTimestampMs < CACHE_TTL_MS) {
    return cachedDataset;
  }
  if (inFlightFetch) {
    return inFlightFetch;
  }

  inFlightFetch = (async () => {
    const fetchedAt = new Date().toISOString();

    // Fetch metadata and Analítico public catalog in parallel
    const [metaRes, catRes] = await Promise.allSettled([
      fetchJsonWithTimeout<{ years?: number[]; categories?: string[]; updatedAt?: string }>(
        'https://sir.diresacajamarca.gob.pe/indicadores_promsa/api/seguimiento/metadata',
        10000
      ),
      fetchJsonWithTimeout<{
        anios?: Record<
          string,
          {
            fecha_actualizacion?: string;
            programas?: Record<string, Array<{ codigo?: string; descripcion?: string; Componente?: string; Trazador?: boolean; registros?: number }>>;
          }
        >;
      }>('https://sir.diresacajamarca.gob.pe/estadistica/analitico_promsa/publico/catalogo.json', 10000),
    ]);

    const years =
      metaRes.status === 'fulfilled' && Array.isArray(metaRes.value.years)
        ? metaRes.value.years
        : [2026];
    const categories =
      metaRes.status === 'fulfilled' && Array.isArray(metaRes.value.categories)
        ? metaRes.value.categories
        : ['I-1', 'I-2', 'I-3', 'I-4', 'II-1'];
    let sirUpdatedAt =
      metaRes.status === 'fulfilled' && metaRes.value.updatedAt
        ? metaRes.value.updatedAt
        : fetchedAt;

    // Build lookup of component/metadata from Analítico catalogo.json
    let catalogoFechaActualizacion: string | null = null;
    const catalogMetaByCode = new Map<string, { componente: string; trazador: boolean; descripcion: string }>();
    if (catRes.status === 'fulfilled' && catRes.value.anios) {
      const latestYearKey = Object.keys(catRes.value.anios).sort().reverse()[0];
      if (latestYearKey) {
        const yearObj = catRes.value.anios[latestYearKey];
        catalogoFechaActualizacion = yearObj?.fecha_actualizacion || null;
        if (yearObj?.programas) {
          for (const items of Object.values(yearObj.programas)) {
            if (!Array.isArray(items)) continue;
            for (const item of items) {
              if (item.codigo) {
                catalogMetaByCode.set(item.codigo.trim(), {
                  componente: item.Componente || 'PROMSA',
                  trazador: Boolean(item.Trazador),
                  descripcion: (item.descripcion || '').trim(),
                });
              }
            }
          }
        }
      }
    }

    const promsaRecords: Array<Record<string, unknown>> = [];
    const budgetRecords: Array<Record<string, unknown>> = [];
    const programsSummary: LiveProgramSummary[] = [];
    let totalDiscardedOtherProvinces = 0;

    // Fetch all 7 official programs filtered directly by province=san-ignacio so target & progress match origin 100.0%
    const programPayloads = await Promise.all(
      SIR_PROGRAMS.map(async (prog) => {
        const [summary, summaryAll] = await Promise.all([
          fetchJsonWithTimeout<SirProgramResponse>(
            `https://sir.diresacajamarca.gob.pe/indicadores_promsa/api/seguimiento?program=${encodeURIComponent(prog.id)}&province=san-ignacio`,
            15000
          ),
          fetchJsonWithTimeout<SirProgramResponse>(
            `https://sir.diresacajamarca.gob.pe/indicadores_promsa/api/seguimiento?program=${encodeURIComponent(prog.id)}`,
            15000
          ).catch(() => null),
        ]);
        return { prog, summary, summaryAll };
      })
    );

    for (const { prog, summary, summaryAll } of programPayloads) {
      if (summary.updatedAt && summary.updatedAt > sirUpdatedAt) {
        sirUpdatedAt = summary.updatedAt;
      }
      const codes = summary.codes || [];
      const officialProgramTarget = Number(summary.target ?? 0);
      const officialProgramProgress = Number(summary.progress ?? 0);
      const totalAllRows = summaryAll?.records?.length ?? 0;
      const siSummaryRows = summary.records?.length ?? 0;
      const programDiscardedEstimate = Math.max(0, totalAllRows - siSummaryRows);

      // Fetch per-indicator-code breakdowns directly filtered by province=san-ignacio
      const codeResults = await Promise.all(
        codes.map(async (codeObj) => {
          try {
            const detail = await fetchJsonWithTimeout<SirProgramResponse>(
              `https://sir.diresacajamarca.gob.pe/indicadores_promsa/api/seguimiento?program=${encodeURIComponent(prog.id)}&code=${encodeURIComponent(codeObj.code)}&province=san-ignacio`,
              15000
            );
            return { codeObj, detail };
          } catch {
            return { codeObj, detail: null };
          }
        })
      );

      let progSiRows = 0;
      let progDiscarded = programDiscardedEstimate;
      let progMetaEjec = 0;
      let progCompleted = 0;
      const programIndicators: LiveIndicatorSummary[] = [];

      for (const { codeObj, detail } of codeResults) {
        if (!detail) continue;

        const allRecords = detail.records || [];
        const allTargets = detail.targets || [];
        let indCumple = 0;
        let indCompleted = 0;

        // Map annual San Ignacio targets by district|category so each annual target is assigned ONCE (never double-counted per month)
        const siTargetByKey = new Map<string, number>();
        for (const t of allTargets) {
          if (t.province === 'san-ignacio') {
            const key = `${t.year}|${t.district}|${t.category}`;
            const val = Number(t.target || 0);
            siTargetByKey.set(key, (siTargetByKey.get(key) || 0) + val);
          }
        }

        const assignedTargetKeys = new Set<string>();
        const catInfo = catalogMetaByCode.get(codeObj.code.trim());
        const indicatorDesc = (codeObj.description || catInfo?.descripcion || codeObj.code).trim().slice(0, 240);
        const activityShort = `${codeObj.code} – ${indicatorDesc}`.slice(0, 200);
        const interventionLabel = catInfo
          ? `${catInfo.componente}${catInfo.trazador ? ' · Trazador' : ''}`
          : 'PROMSA SIR Cajamarca';

        // Strict San Ignacio province filter!
        for (const r of allRecords) {
          if (r.province !== 'san-ignacio') {
            progDiscarded += 1;
            continue;
          }

          const mapped = DISTRICT_SLUG_MAP[r.district] || {
            distrito: r.district.replace(/-/g, ' ').toUpperCase(),
            microred: `MICRORED ${r.district.replace(/-/g, ' ').toUpperCase()}`,
          };
          const ejec = Number(r.cumple ?? r.completed ?? 0);
          const comp = Number(r.completed ?? ejec);
          const targetKey = `${r.year}|${r.district}|${r.category}`;

          // Assign annual target ONCE on the first row encountered for that (year, district, category, indicator)
          let metaForRow = 0;
          if (!assignedTargetKeys.has(targetKey)) {
            metaForRow = siTargetByKey.get(targetKey) || 0;
            assignedTargetKeys.add(targetKey);
          }

          const anio = Number(r.year);
          const mes = Number(r.month);
          const periodoKey = `${anio}-${String(mes).padStart(2, '0')}`;
          const estabLabel = `${mapped.distrito} · Cat. ${r.category || 'S/C'}`;
          const hash = sha1Short(`${periodoKey}|${prog.codigo}|${codeObj.code}|${mapped.distrito}|${r.category}`);

          progSiRows += 1;
          progMetaEjec += ejec;
          progCompleted += comp;
          indCumple += ejec;
          indCompleted += comp;

          budgetRecords.push({
            id: `sir-b-${hash}`,
            anio,
            mes,
            periodoKey,
            provincia: 'SAN IGNACIO',
            distrito: mapped.distrito,
            microred: mapped.microred,
            establecimiento: estabLabel,
            programaCodigo: prog.codigo,
            programaNombre: prog.nombre,
            productoCodigo: codeObj.code.split('.')[0].slice(0, 24),
            productoNombre: prog.nombre,
            actividadCodigo: codeObj.code.slice(0, 24),
            actividadNombre: activityShort,
            indicadorNombre: indicatorDesc,
            metaProgramada: metaForRow,
            metaEjecutada: ejec,
            sourceBatchId: 'SIR-LIVE-API',
            recordHash: hash,
            extractedAt: fetchedAt,
            updatedAt: sirUpdatedAt,
            createdBy: 'SIR_DIRESA_CAJAMARCA',
          });

          promsaRecords.push({
            id: `sir-p-${hash}`,
            anio,
            mes,
            periodoKey,
            provincia: 'SAN IGNACIO',
            distrito: mapped.distrito,
            microred: mapped.microred,
            establecimiento: estabLabel,
            categoriaReporte: prog.categoriaAnalitica,
            actividad: activityShort,
            intervencion: interventionLabel,
            indicador: indicatorDesc,
            valor: ejec,
            meta: metaForRow > 0 ? metaForRow : undefined,
            sourceBatchId: 'SIR-LIVE-API',
            recordHash: hash,
            extractedAt: fetchedAt,
            updatedAt: sirUpdatedAt,
            createdBy: 'SIR_DIRESA_CAJAMARCA',
          });
        }

        // Include any San Ignacio targets that had zero executed records yet so Brecha/Meta Programada is 100% honest!
        for (const [key, tVal] of siTargetByKey.entries()) {
          if (tVal > 0 && !assignedTargetKeys.has(key)) {
            const [yearStr, distSlug, cat] = key.split('|');
            const anio = Number(yearStr);
            const mapped = DISTRICT_SLUG_MAP[distSlug] || {
              distrito: distSlug.replace(/-/g, ' ').toUpperCase(),
              microred: `MICRORED ${distSlug.replace(/-/g, ' ').toUpperCase()}`,
            };
            const periodoKey = `${anio}-01`;
            const estabLabel = `${mapped.distrito} · Cat. ${cat || 'S/C'}`;
            const hash = sha1Short(`target-only|${anio}|${prog.codigo}|${codeObj.code}|${mapped.distrito}|${cat}`);

            budgetRecords.push({
              id: `sir-bt-${hash}`,
              anio,
              mes: 1,
              periodoKey,
              provincia: 'SAN IGNACIO',
              distrito: mapped.distrito,
              microred: mapped.microred,
              establecimiento: estabLabel,
              programaCodigo: prog.codigo,
              programaNombre: prog.nombre,
              productoCodigo: codeObj.code.split('.')[0].slice(0, 24),
              productoNombre: prog.nombre,
              actividadCodigo: codeObj.code.slice(0, 24),
              actividadNombre: activityShort,
              indicadorNombre: indicatorDesc,
              metaProgramada: tVal,
              metaEjecutada: 0,
              sourceBatchId: 'SIR-LIVE-API',
              recordHash: hash,
              extractedAt: fetchedAt,
              updatedAt: sirUpdatedAt,
              createdBy: 'SIR_DIRESA_CAJAMARCA',
            });
          }
        }
        const indTarget = Number(detail.target ?? Array.from(siTargetByKey.values()).reduce((s, v) => s + v, 0));
        const indProgress = Number(detail.progress ?? (indTarget > 0 ? Math.round((indCumple / indTarget) * 1000) / 10 : 0));
        programIndicators.push({
          code: codeObj.code,
          description: indicatorDesc,
          target: indTarget,
          cumple: indCumple,
          completed: indCompleted,
          progress: indProgress,
          isTracer: Boolean(catInfo?.trazador),
        });
      }

      totalDiscardedOtherProvinces += progDiscarded;
      const officialTarget = officialProgramTarget;
      const brecha = Math.max(0, officialTarget - progMetaEjec);
      const cumplimientoPct = officialProgramProgress;

      programsSummary.push({
        id: prog.id,
        codigo: prog.codigo,
        nombre: prog.nombre,
        updatedAt: summary.updatedAt || sirUpdatedAt,
        metric: summary.metric,
        definition: summary.definition,
        indicadoresCount: codes.length,
        sanIgnacioRecords: progSiRows,
        discardedOtherProvinces: progDiscarded,
        metaProgramada: officialTarget,
        metaEjecutada: progMetaEjec,
        completedTotal: progCompleted,
        brecha,
        cumplimientoPct,
        indicators: programIndicators,
      });
    }

    const dataset: LiveSanIgnacioDataset = {
      fetchedAt,
      sirUpdatedAt,
      catalogoFechaActualizacion,
      years,
      categories,
      totalDiscardedOtherProvinces,
      totalSanIgnacioRows: promsaRecords.length,
      programs: programsSummary,
      promsaRecords,
      budgetRecords,
      sourceOrigin: 'https://sir.diresacajamarca.gob.pe/indicadores_promsa/api/seguimiento',
    };

    cachedDataset = dataset;
    cacheTimestampMs = Date.now();
    return dataset;
  })();

  try {
    return await inFlightFetch;
  } finally {
    inFlightFetch = null;
  }
}

interface SourceCheckResult {
  id: string;
  nombre: string;
  url: string;
  tipo: 'analitico' | 'presupuestal' | 'asistente';
  reachable: boolean;
  httpStatus: number;
  estado: 'conectado' | 'requiere_autenticacion' | 'sin_api_publica' | 'error';
  contentType: string;
  iframeAllowed?: boolean;
  frameHeader?: string;
  finalUrl?: string;
  mensaje: string;
  checkedAt: string;
}

async function probeSource(src: (typeof ALLOWED_SOURCES)[number]): Promise<SourceCheckResult> {
  const checkedAt = new Date().toISOString();
  if (!isAllowedUrl(src.url)) {
    return {
      ...src,
      reachable: false,
      httpStatus: 0,
      estado: 'error',
      contentType: '',
      mensaje: 'Host no autorizado por la política de seguridad del servidor.',
      checkedAt,
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const resp = await fetch(src.url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'PROMSA-RIS-SI-Monitor/1.0 (+Red Integrada de Salud San Ignacio)',
        Accept: 'application/json,text/html;q=0.9,*/*;q=0.8',
      },
    });
    const contentType = resp.headers.get('content-type') || '';
    const xFrameOptions = (resp.headers.get('x-frame-options') || '').toLowerCase();
    const csp = resp.headers.get('content-security-policy') || '';
    const frameAncestorsMatch = csp.match(/frame-ancestors\s+([^;]+)/i);
    const frameAncestors = frameAncestorsMatch ? frameAncestorsMatch[1].toLowerCase() : '';

    let iframeAllowed = true;
    let frameHeader = 'Sin restricción explícita';
    if (xFrameOptions.includes('deny') || xFrameOptions.includes('sameorigin')) {
      iframeAllowed = false;
      frameHeader = `X-Frame-Options: ${resp.headers.get('x-frame-options')}`;
    } else if (
      frameAncestors &&
      (frameAncestors.includes("'none'") || frameAncestors.includes("'self'"))
    ) {
      iframeAllowed = false;
      frameHeader = `CSP frame-ancestors: ${frameAncestors.trim()}`;
    }

    if (resp.ok && contentType.includes('application/json')) {
      return {
        ...src,
        reachable: true,
        httpStatus: resp.status,
        estado: 'conectado',
        contentType,
        iframeAllowed,
        frameHeader,
        finalUrl: resp.url || src.url,
        mensaje: 'API oficial DIRESA Cajamarca conectada y devolviendo datos reales filtrados a San Ignacio.',
        checkedAt,
      };
    }

    if (src.tipo === 'asistente') {
      return {
        ...src,
        reachable: resp.ok,
        httpStatus: resp.status,
        estado: resp.ok ? 'conectado' : 'error',
        contentType,
        iframeAllowed,
        frameHeader,
        finalUrl: resp.url || src.url,
        mensaje: resp.ok
          ? iframeAllowed
            ? 'Asistente virtual disponible. Incrustación permitida por cabeceras HTTP.'
            : 'Asistente virtual disponible. El servidor restringe incrustación directa; use el acceso externo integrado.'
          : `Respuesta HTTP ${resp.status} desde el servidor del asistente.`,
        checkedAt,
      };
    }

    return {
      ...src,
      reachable: resp.ok,
      httpStatus: resp.status,
      estado: resp.ok ? 'conectado' : 'error',
      contentType,
      iframeAllowed,
      frameHeader,
      finalUrl: resp.url || src.url,
      mensaje: resp.ok
        ? 'Fuente oficial accesible.'
        : `El servidor remoto devolvió código HTTP ${resp.status}.`,
      checkedAt,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ...src,
      reachable: false,
      httpStatus: 0,
      estado: 'error',
      contentType: '',
      iframeAllowed: src.tipo === 'asistente' ? false : undefined,
      frameHeader: 'No verificable',
      mensaje: isAbort
        ? 'Tiempo de espera agotado (7s) al consultar el servidor externo.'
        : 'No se pudo establecer conexión externa en este momento.',
      checkedAt,
    };
  } finally {
    clearTimeout(timeout);
  }
}

interface SchedulerState {
  enabled: boolean;
  cronExpression: string;
  lastRunAt: string | null;
  lastExtractedCount: number;
  lastResults: SourceCheckResult[];
  runCount: number;
}

const schedulerState: SchedulerState = {
  enabled: true,
  cronExpression: '0 */6 * * *',
  lastRunAt: null,
  lastExtractedCount: 0,
  lastResults: [],
  runCount: 0,
};

let activeCronTask: ScheduledTask | null = null;

async function executeScheduledSync(forceDataset = true): Promise<{
  results: SourceCheckResult[];
  extractedCount: number;
  discardedCount: number;
  sirUpdatedAt: string | null;
}> {
  const [results, ds] = await Promise.all([
    Promise.all(ALLOWED_SOURCES.filter((s) => s.tipo !== 'asistente').map((s) => probeSource(s))),
    fetchOfficialSanIgnacioDataset(forceDataset).catch(() => null),
  ]);
  schedulerState.lastRunAt = new Date().toISOString();
  schedulerState.lastResults = results;
  schedulerState.lastExtractedCount = ds?.totalSanIgnacioRows ?? 0;
  schedulerState.runCount += 1;
  return {
    results,
    extractedCount: ds?.totalSanIgnacioRows ?? 0,
    discardedCount: ds?.totalDiscardedOtherProvinces ?? 0,
    sirUpdatedAt: ds?.sirUpdatedAt ?? null,
  };
}

function scheduleCronJob(expression: string, enabled: boolean): boolean {
  if (activeCronTask) {
    activeCronTask.stop();
    activeCronTask = null;
  }
  if (!enabled) {
    schedulerState.enabled = false;
    return true;
  }
  if (!cron.validate(expression)) {
    return false;
  }
  schedulerState.cronExpression = expression;
  schedulerState.enabled = true;
  activeCronTask = cron.schedule(expression, () => {
    void executeScheduledSync(true);
  });
  return true;
}

scheduleCronJob(schedulerState.cronExpression, true);

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'PROMSA RIS SI Backend',
    timestamp: new Date().toISOString(),
  });
});

// LIVE official San Ignacio dataset directly from DIRESA Cajamarca SIR (zero credentials required!)
app.get('/api/sir/live-san-ignacio', async (req, res) => {
  try {
    const force = req.query.refresh === '1' || req.query.refresh === 'true';
    const dataset = await fetchOfficialSanIgnacioDataset(force);
    res.json(dataset);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error consultando SIR DIRESA Cajamarca.';
    res.status(502).json({ error: message });
  }
});

// LIVE Reporte Analítico PROMSA — Official publico/catalogo.json + maestro_establecimientos.bin (Red SAN IGNACIO only)
app.get('/api/analitico/catalogo', async (req, res) => {
  try {
    const force = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await getAnaliticoCatalogoForSanIgnacio(force);
    res.json(data);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'No se pudo cargar el catálogo oficial del Reporte Analítico.',
    });
  }
});

// LIVE Reporte Analítico PROMSA — Exact Parquet-backed pivot tables strictly for Red SAN IGNACIO
app.get('/api/analitico/query', async (req, res) => {
  try {
    const pp = cleanStr(req.query.pp || 'PP1001', 20);
    const anio = cleanStr(req.query.anio || '2026', 8);
    const toList = (v: unknown): string[] => {
      if (!v) return [];
      const arr = Array.isArray(v) ? v : String(v).split('||');
      return arr.map((x) => String(x).trim()).filter(Boolean);
    };
    const result = await queryAnaliticoSanIgnacio({
      pp,
      anio,
      microredes: toList(req.query.microred),
      establecimientos: toList(req.query.establecimiento),
      meses: toList(req.query.mes),
      dias: toList(req.query.dia),
      escenarios: toList(req.query.escenario),
      codigo: req.query.codigo ? cleanStr(req.query.codigo, 40) : undefined,
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Error procesando archivos Parquet oficiales de DIRESA Cajamarca.',
    });
  }
});

// LIVE Control de Calidad PROMSA — Official Keycloak calidad parquet (if env creds set) OR real row-level Parquet audit
app.get('/api/analitico/calidad', async (req, res) => {
  try {
    const pp = cleanStr(req.query.pp || 'PP1001', 20);
    const anio = cleanStr(req.query.anio || '2026', 8);
    const toList = (v: unknown): string[] => {
      if (!v) return [];
      const arr = Array.isArray(v) ? v : String(v).split('||');
      return arr.map((x) => String(x).trim()).filter(Boolean);
    };
    const result = await runAnaliticoQualityAudit({
      pp,
      anio,
      microredes: toList(req.query.microred),
      establecimientos: toList(req.query.establecimiento),
      actividad: req.query.actividad ? cleanStr(req.query.actividad, 40) : undefined,
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'No se pudo ejecutar el control de calidad en vivo.',
    });
  }
});

// LIVE Reporte Analítico PROMSA — Pestaña Datos (exact origin SR) strictly filtered to Red SAN IGNACIO
app.get('/api/analitico/datos', async (req, res) => {
  try {
    const pp = cleanStr(req.query.pp || 'PP1001', 20);
    const anio = cleanStr(req.query.anio || '2026', 8);
    const codigo = cleanStr(req.query.codigo || '', 40);
    if (!codigo) {
      res.status(400).json({ error: 'Falta el parámetro codigo de actividad.' });
      return;
    }
    const toList = (v: unknown): string[] => {
      if (!v) return [];
      const arr = Array.isArray(v) ? v : String(v).split('||');
      return arr.map((x) => String(x).trim()).filter(Boolean);
    };
    const result = await getActivityDatos({
      pp,
      anio,
      codigo,
      page: req.query.page ? Number(req.query.page) : 0,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 50,
      dni: req.query.dni ? cleanStr(req.query.dni, 12) : undefined,
      microredes: toList(req.query.microred),
      establecimientos: toList(req.query.establecimiento),
      meses: toList(req.query.mes),
      dias: toList(req.query.dia),
      allForExport: req.query.allForExport === '1' || req.query.allForExport === 'true',
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'No se pudieron leer los datos de la actividad.',
    });
  }
});

// LIVE Reporte Analítico PROMSA — Pestaña Seguimiento (exact origin RR / TR) strictly filtered to Red SAN IGNACIO
app.get('/api/analitico/seguimiento', async (req, res) => {
  try {
    const pp = cleanStr(req.query.pp || 'PP1001', 20);
    const anio = cleanStr(req.query.anio || '2026', 8);
    const codigo = cleanStr(req.query.codigo || '', 40);
    if (!codigo) {
      res.status(400).json({ error: 'Falta el parámetro codigo de actividad.' });
      return;
    }
    const toList = (v: unknown): string[] => {
      if (!v) return [];
      const arr = Array.isArray(v) ? v : String(v).split('||');
      return arr.map((x) => String(x).trim()).filter(Boolean);
    };
    const result = await getActivitySeguimiento({
      pp,
      anio,
      codigo,
      dni: req.query.dni ? cleanStr(req.query.dni, 12) : undefined,
      microredes: toList(req.query.microred),
      establecimientos: toList(req.query.establecimiento),
      meses: toList(req.query.mes),
      dias: toList(req.query.dia),
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'No se pudo generar la tabla de seguimiento.',
    });
  }
});

// LIVE Reporte Analítico PROMSA — Pestaña Indicador (exact origin zR / ub / oh / cb) strictly filtered to Red SAN IGNACIO
app.get('/api/analitico/indicador', async (req, res) => {
  try {
    const pp = cleanStr(req.query.pp || 'PP1001', 20);
    const anio = cleanStr(req.query.anio || '2026', 8);
    const codigo = cleanStr(req.query.codigo || '', 40);
    if (!codigo) {
      res.status(400).json({ error: 'Falta el parámetro codigo de actividad.' });
      return;
    }
    const toList = (v: unknown): string[] => {
      if (!v) return [];
      const arr = Array.isArray(v) ? v : String(v).split('||');
      return arr.map((x) => String(x).trim()).filter(Boolean);
    };
    const nivelRaw = cleanStr(req.query.nivel || 'Red', 24);
    const nivel: 'Red' | 'MicroRed' | 'Establecimiento' =
      nivelRaw === 'MicroRed' || nivelRaw === 'Establecimiento' ? nivelRaw : 'Red';
    const result = await getActivityIndicador({
      pp,
      anio,
      codigo,
      nivel,
      estado: req.query.estado ? cleanStr(req.query.estado, 80) : 'Todos',
      anioCumplimiento: req.query.anioCumplimiento ? cleanStr(req.query.anioCumplimiento, 10) : anio,
      microredes: toList(req.query.microred),
      establecimientos: toList(req.query.establecimiento),
      includeAllDetalle: req.query.includeAllDetalle === '1' || req.query.includeAllDetalle === 'true',
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'No se pudo calcular el indicador oficial.',
    });
  }
});

// Check reachability of official SIR DIRESA Cajamarca sources & Promo IA
app.get('/api/sir/status', async (_req, res) => {
  try {
    const results = await Promise.all(ALLOWED_SOURCES.map((s) => probeSource(s)));
    res.json({
      checkedAt: new Date().toISOString(),
      sources: results,
      scheduler: {
        enabled: schedulerState.enabled,
        cronExpression: schedulerState.cronExpression,
        lastRunAt: schedulerState.lastRunAt,
        lastExtractedCount: schedulerState.lastExtractedCount,
        runCount: schedulerState.runCount,
      },
    });
  } catch {
    res.status(500).json({ error: 'No se pudo verificar el estado de las fuentes externas.' });
  }
});

// Manual live sync trigger pulling real San Ignacio records directly from SIR DIRESA Cajamarca
app.post('/api/sir/sync', async (req, res) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Se requiere sesión autenticada para ejecutar sincronización.' });
    return;
  }
  try {
    const outcome = await executeScheduledSync(true);
    res.json({
      executedAt: schedulerState.lastRunAt,
      results: outcome.results,
      extractedCount: outcome.extractedCount,
      discardedCount: outcome.discardedCount,
      sirUpdatedAt: outcome.sirUpdatedAt,
      note: `Sincronización completada con SIR DIRESA Cajamarca: ${outcome.extractedCount.toLocaleString('es-PE')} registros reales de San Ignacio obtenidos y ${outcome.discardedCount.toLocaleString('es-PE')} registros de otras provincias descartados automáticamente.`,
    });
  } catch {
    res.status(500).json({ error: 'Error al ejecutar la tarea de sincronización.' });
  }
});

app.get('/api/scheduler/status', (_req, res) => {
  res.json(schedulerState);
});

const schedulerSchema = z.object({
  enabled: z.boolean(),
  cronExpression: z.string().min(5).max(64),
});

app.post('/api/scheduler/configure', (req, res) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Se requiere sesión autenticada.' });
    return;
  }
  const parsed = schedulerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Parámetros de programación inválidos.' });
    return;
  }
  const ok = scheduleCronJob(parsed.data.cronExpression.trim(), parsed.data.enabled);
  if (!ok) {
    res.status(400).json({ error: 'La expresión cron no es válida. Ejemplo: 0 */6 * * *' });
    return;
  }
  res.json({
    ok: true,
    enabled: schedulerState.enabled,
    cronExpression: schedulerState.cronExpression,
    lastRunAt: schedulerState.lastRunAt,
  });
});

// Download real Excel (.xlsx) import templates matching official SIR/MINSA columns
app.get('/api/templates/:type', (req, res) => {
  const type = req.params.type;
  const wb = XLSX.utils.book_new();

  if (type === 'analitico') {
    const headers = [
      [
        'ANIO',
        'MES',
        'PROVINCIA',
        'DISTRITO',
        'MICRORED',
        'ESTABLECIMIENTO',
        'CODIGO_RENIPRESS',
        'CATEGORIA_REPORTE',
        'ACTIVIDAD',
        'INTERVENCION',
        'INDICADOR',
        'VALOR',
        'META',
      ],
    ];
    const ws = XLSX.utils.aoa_to_sheet(headers);
    ws['!cols'] = headers[0].map(() => ({ wch: 22 }));
    XLSX.utils.book_append_sheet(wb, ws, 'Analitico_PROMSA');
  } else if (type === 'presupuestal') {
    const headers = [
      [
        'ANIO',
        'MES',
        'PROVINCIA',
        'DISTRITO',
        'MICRORED',
        'ESTABLECIMIENTO',
        'CODIGO_RENIPRESS',
        'PROGRAMA_CODIGO',
        'PROGRAMA_NOMBRE',
        'PRODUCTO_CODIGO',
        'PRODUCTO_NOMBRE',
        'ACTIVIDAD_CODIGO',
        'ACTIVIDAD_NOMBRE',
        'INDICADOR',
        'META_PROGRAMADA',
        'META_EJECUTADA',
      ],
    ];
    const ws = XLSX.utils.aoa_to_sheet(headers);
    ws['!cols'] = headers[0].map(() => ({ wch: 24 }));
    XLSX.utils.book_append_sheet(wb, ws, 'Programas_Presupuestales');
  } else if (type === 'establecimientos') {
    const headers = [
      ['CODIGO_RENIPRESS', 'PROVINCIA', 'DISTRITO', 'MICRORED', 'ESTABLECIMIENTO', 'CATEGORIA'],
    ];
    const ws = XLSX.utils.aoa_to_sheet(headers);
    ws['!cols'] = headers[0].map(() => ({ wch: 24 }));
    XLSX.utils.book_append_sheet(wb, ws, 'Padron_IPRESS_SanIgnacio');
  } else {
    res.status(404).json({ error: 'Tipo de plantilla no reconocido.' });
    return;
  }

  const refSheet = XLSX.utils.aoa_to_sheet([
    ['INSTRUCCIONES DE IMPORTACIÓN – PROMSA RIS SAN IGNACIO'],
    ['1. Complete los datos a partir de la fila 2 sin modificar los encabezados.'],
    ['2. Solo se incorporarán registros cuya columna PROVINCIA sea SAN IGNACIO.'],
    ['3. Los registros de otras provincias serán descartados automáticamente y auditados.'],
    ['4. Los campos ANIO (2015-2035) y MES (1-12) son obligatorios para trazabilidad histórica.'],
    [''],
    ['DISTRITOS AUTORIZADOS DE LA PROVINCIA DE SAN IGNACIO'],
    ...SAN_IGNACIO_DISTRICTS.map((d) => [d]),
  ]);
  refSheet['!cols'] = [{ wch: 76 }];
  XLSX.utils.book_append_sheet(wb, refSheet, 'Instrucciones');

  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="plantilla_promsa_${type}_san_ignacio.xlsx"`);
  res.send(buffer);
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext === '.xlsx' || ext === '.xls' || ext === '.csv') {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten archivos Excel (.xlsx, .xls) o CSV (.csv).'));
    }
  },
});

function pickField(row: Record<string, unknown>, aliases: string[]): unknown {
  const normalizedEntries = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    normalizedEntries.set(norm(k).replace(/[^A-Z0-9]/g, ''), v);
  }
  for (const alias of aliases) {
    const key = norm(alias).replace(/[^A-Z0-9]/g, '');
    if (normalizedEntries.has(key)) {
      return normalizedEntries.get(key);
    }
  }
  return undefined;
}

function parseNumberStrict(val: unknown): number | null {
  if (val === null || val === undefined || String(val).trim() === '') return null;
  const cleaned = String(val).replace(/,/g, '.').replace(/[^0-9.\-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

app.post('/api/parse-upload', (req, res) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Se requiere sesión autenticada para procesar archivos.' });
    return;
  }

  upload.single('file')(req, res, (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr.message || 'Error al cargar el archivo.' });
      return;
    }

    const file = req.file;
    const tipo = String(req.body?.tipo || 'analitico') as
      | 'analitico'
      | 'presupuestal'
      | 'establecimientos';

    if (!['analitico', 'presupuestal', 'establecimientos'].includes(tipo)) {
      res.status(400).json({ error: 'Tipo de importación inválido.' });
      return;
    }
    if (!file) {
      res.status(400).json({ error: 'Adjunte un archivo Excel o CSV.' });
      return;
    }

    const knownEstabs = new Set(SAN_IGNACIO_ESTABLISHMENTS.map(norm));
    if (typeof req.body?.knownEstablishments === 'string') {
      try {
        const parsed = JSON.parse(req.body.knownEstablishments);
        if (Array.isArray(parsed)) {
          for (const e of parsed) {
            if (typeof e === 'string' && e.trim()) knownEstabs.add(norm(e));
          }
        }
      } catch {
        // Ignore malformed optional list
      }
    }

    try {
      const workbook = XLSX.read(file.buffer, { type: 'buffer', raw: false });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        res.status(400).json({ error: 'El archivo no contiene hojas de datos.' });
        return;
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        workbook.Sheets[firstSheetName],
        { defval: '' }
      );

      if (rawRows.length === 0) {
        res.status(400).json({ error: 'La hoja principal no contiene filas de datos.' });
        return;
      }
      if (rawRows.length > 5000) {
        res.status(400).json({ error: 'Máximo 5,000 filas por archivo para garantizar estabilidad.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const seenHashes = new Set<string>();
      const provinciasDescartadas = new Set<string>();
      let filasSanIgnacio = 0;
      let filasDescartadasOtrasProvincias = 0;
      let filasDuplicadas = 0;
      let filasObservadas = 0;

      const observations: Array<Record<string, unknown>> = [];
      const promsaRecords: Array<Record<string, unknown>> = [];
      const budgetRecords: Array<Record<string, unknown>> = [];
      const territories: Array<Record<string, unknown>> = [];

      const validCategories = new Set(['I-1', 'I-2', 'I-3', 'I-4', 'II-1', 'II-2', 'S/C']);

      rawRows.forEach((row, index) => {
        const filaNum = String(index + 2);
        const provRaw = cleanStr(pickField(row, ['PROVINCIA', 'PROV', 'RED_SALUD', 'RED']), 80);
        const provNorm = norm(provRaw);
        const distRaw = cleanStr(pickField(row, ['DISTRITO', 'DIST']), 80);
        const distNorm = norm(distRaw);
        const microredRaw = cleanStr(pickField(row, ['MICRORED', 'MICRO_RED', 'MR']), 100);
        const estabRaw = cleanStr(
          pickField(row, ['ESTABLECIMIENTO', 'IPRESS', 'EESS', 'NOMBRE_ESTABLECIMIENTO']),
          160
        );
        const renipressRaw = cleanStr(
          pickField(row, ['CODIGO_RENIPRESS', 'RENIPRESS', 'COD_IPRESS', 'CODIGO_ESTABLECIMIENTO']),
          20
        );

        const isSanIgnacioProv =
          provNorm === 'SAN IGNACIO' ||
          provNorm.includes('SAN IGNACIO') ||
          (!provNorm && SAN_IGNACIO_DISTRICTS.includes(distNorm));

        if (!isSanIgnacioProv) {
          filasDescartadasOtrasProvincias += 1;
          provinciasDescartadas.add(provRaw || 'SIN PROVINCIA');
          if (observations.length < 300) {
            observations.push({
              origen: tipo === 'presupuestal' ? 'presupuestal' : 'analitico',
              filaReferencia: `Fila ${filaNum}`,
              establecimiento: estabRaw || 'No especificado',
              distrito: distRaw || 'No especificado',
              tipoObservacion: 'otra_provincia_descartada',
              severidad: 'alta',
              campo: 'PROVINCIA',
              valorOriginal: provRaw || '(vacío)',
              detalle: 'Registro descartado automáticamente por no pertenecer a la provincia de San Ignacio.',
              estado: 'pendiente',
            });
          }
          return;
        }

        filasSanIgnacio += 1;

        if (tipo === 'establecimientos') {
          const catRaw = norm(pickField(row, ['CATEGORIA', 'NIVEL', 'CAT']) || 'S/C');
          const categoria = validCategories.has(catRaw) ? catRaw : 'S/C';
          const codeSanitized = (renipressRaw || `SI-${sha1Short(estabRaw).slice(0, 8)}`)
            .replace(/[^a-zA-Z0-9_\-]/g, '-')
            .slice(0, 20);
          if (!estabRaw || !distRaw) {
            filasObservadas += 1;
            return;
          }
          territories.push({
            renipressCode: codeSanitized,
            provincia: 'SAN IGNACIO',
            distrito: distRaw.toUpperCase(),
            microred: (microredRaw || `MICRORED ${distRaw}`).toUpperCase(),
            establecimiento: estabRaw.toUpperCase(),
            categoria,
            active: true,
            updatedAt: nowIso,
          });
          return;
        }

        const anioNum = parseNumberStrict(pickField(row, ['ANIO', 'AÑO', 'YEAR']));
        const mesNum = parseNumberStrict(pickField(row, ['MES', 'MONTH']));
        let rowHasIssue = false;

        if (!anioNum || !Number.isInteger(anioNum) || anioNum < 2015 || anioNum > 2035) {
          rowHasIssue = true;
          observations.push({
            origen: tipo === 'presupuestal' ? 'presupuestal' : 'analitico',
            filaReferencia: `Fila ${filaNum}`,
            establecimiento: estabRaw || 'No especificado',
            distrito: distRaw || 'No especificado',
            tipoObservacion: 'fecha_invalida',
            severidad: 'alta',
            campo: 'ANIO',
            valorOriginal: String(pickField(row, ['ANIO', 'AÑO', 'YEAR']) ?? ''),
            detalle: 'El año es obligatorio y debe estar comprendido entre 2015 y 2035.',
            estado: 'pendiente',
          });
        }

        if (!mesNum || !Number.isInteger(mesNum) || mesNum < 1 || mesNum > 12) {
          rowHasIssue = true;
          observations.push({
            origen: tipo === 'presupuestal' ? 'presupuestal' : 'analitico',
            filaReferencia: `Fila ${filaNum}`,
            establecimiento: estabRaw || 'No especificado',
            distrito: distRaw || 'No especificado',
            tipoObservacion: 'fecha_invalida',
            severidad: 'alta',
            campo: 'MES',
            valorOriginal: String(pickField(row, ['MES', 'MONTH']) ?? ''),
            detalle: 'El mes es obligatorio y debe ser un número entero entre 1 y 12.',
            estado: 'pendiente',
          });
        }

        if (!estabRaw || !distRaw) {
          rowHasIssue = true;
          observations.push({
            origen: tipo === 'presupuestal' ? 'presupuestal' : 'analitico',
            filaReferencia: `Fila ${filaNum}`,
            establecimiento: estabRaw || '(vacío)',
            distrito: distRaw || '(vacío)',
            tipoObservacion: 'campo_vacio',
            severidad: 'alta',
            campo: !estabRaw ? 'ESTABLECIMIENTO' : 'DISTRITO',
            valorOriginal: '(vacío)',
            detalle: 'El establecimiento de salud y el distrito son obligatorios.',
            estado: 'pendiente',
          });
        } else if (!knownEstabs.has(norm(estabRaw))) {
          observations.push({
            origen: tipo === 'presupuestal' ? 'presupuestal' : 'analitico',
            filaReferencia: `Fila ${filaNum}`,
            establecimiento: estabRaw,
            distrito: distRaw,
            tipoObservacion: 'establecimiento_no_reconocido',
            severidad: 'media',
            campo: 'ESTABLECIMIENTO',
            valorOriginal: estabRaw,
            detalle: 'Establecimiento no encontrado en el padrón base cargado de San Ignacio.',
            estado: 'pendiente',
          });
        }

        if (tipo === 'analitico') {
          const categoriaReporte = cleanStr(
            pickField(row, ['CATEGORIA_REPORTE', 'CATEGORIA', 'GRUPO', 'LINEA']),
            120
          );
          const actividad = cleanStr(pickField(row, ['ACTIVIDAD', 'SUBPRODUCTO', 'ACCION']), 200);
          const intervencion = cleanStr(pickField(row, ['INTERVENCION', 'ESTRATEGIA', 'COMPONENT']), 200);
          const indicador = cleanStr(pickField(row, ['INDICADOR', 'DESCRIPCION_INDICADOR']), 240);
          const valorNum = parseNumberStrict(pickField(row, ['VALOR', 'CANTIDAD', 'AVANCE', 'EJECUTADO']));
          const metaNum = parseNumberStrict(pickField(row, ['META', 'META_FISICA', 'PROGRAMADO']));

          if (!actividad || !indicador || !categoriaReporte || valorNum === null || valorNum < 0) {
            rowHasIssue = true;
          }
          if (rowHasIssue) {
            filasObservadas += 1;
            return;
          }
          const periodoKey = `${anioNum}-${String(mesNum).padStart(2, '0')}`;
          const recordHash = sha1Short(
            `${periodoKey}|${norm(distRaw)}|${norm(estabRaw)}|${norm(categoriaReporte)}|${norm(actividad)}|${norm(indicador)}`
          );
          if (seenHashes.has(recordHash)) {
            filasDuplicadas += 1;
            return;
          }
          seenHashes.add(recordHash);

          const rec: Record<string, unknown> = {
            anio: anioNum,
            mes: mesNum,
            periodoKey,
            provincia: 'SAN IGNACIO',
            distrito: distRaw.toUpperCase(),
            microred: (microredRaw || `MICRORED ${distRaw}`).toUpperCase(),
            establecimiento: estabRaw.toUpperCase(),
            categoriaReporte,
            actividad,
            indicador,
            valor: valorNum,
            recordHash,
            extractedAt: nowIso,
            updatedAt: nowIso,
          };
          if (renipressRaw) rec.renipressCode = renipressRaw.slice(0, 20);
          if (intervencion) rec.intervencion = intervencion;
          if (metaNum !== null && metaNum >= 0) rec.meta = metaNum;
          promsaRecords.push(rec);
        } else {
          const programaCodigo = cleanStr(pickField(row, ['PROGRAMA_CODIGO', 'COD_PROGRAMA', 'PP']), 20);
          const programaNombre = cleanStr(pickField(row, ['PROGRAMA_NOMBRE', 'PROGRAMA']), 160);
          const productoCodigo = cleanStr(pickField(row, ['PRODUCTO_CODIGO', 'COD_PRODUCTO']), 24);
          const productoNombre = cleanStr(pickField(row, ['PRODUCTO_NOMBRE', 'PRODUCTO']), 220);
          const actividadCodigo = cleanStr(pickField(row, ['ACTIVIDAD_CODIGO', 'COD_ACTIVIDAD']), 24);
          const actividadNombre = cleanStr(pickField(row, ['ACTIVIDAD_NOMBRE', 'ACTIVIDAD']), 220);
          const indicadorNombre = cleanStr(pickField(row, ['INDICADOR', 'INDICADOR_NOMBRE']), 240);
          const metaProgramada = parseNumberStrict(pickField(row, ['META_PROGRAMADA', 'PROGRAMADO', 'META']));
          const metaEjecutada = parseNumberStrict(pickField(row, ['META_EJECUTADA', 'EJECUTADO', 'AVANCE']));

          if (
            !programaCodigo ||
            !programaNombre ||
            !productoNombre ||
            !actividadNombre ||
            !indicadorNombre ||
            metaProgramada === null ||
            metaProgramada < 0 ||
            metaEjecutada === null ||
            metaEjecutada < 0
          ) {
            rowHasIssue = true;
          }
          if (rowHasIssue) {
            filasObservadas += 1;
            return;
          }
          const periodoKey = `${anioNum}-${String(mesNum).padStart(2, '0')}`;
          const recordHash = sha1Short(
            `${periodoKey}|${norm(distRaw)}|${norm(estabRaw)}|${norm(programaCodigo)}|${norm(productoNombre)}|${norm(actividadNombre)}|${norm(indicadorNombre)}`
          );
          if (seenHashes.has(recordHash)) {
            filasDuplicadas += 1;
            return;
          }
          seenHashes.add(recordHash);

          const rec: Record<string, unknown> = {
            anio: anioNum,
            mes: mesNum,
            periodoKey,
            provincia: 'SAN IGNACIO',
            distrito: distRaw.toUpperCase(),
            microred: (microredRaw || `MICRORED ${distRaw}`).toUpperCase(),
            establecimiento: estabRaw.toUpperCase(),
            programaCodigo: programaCodigo.toUpperCase(),
            programaNombre,
            productoNombre,
            actividadNombre,
            indicadorNombre,
            metaProgramada,
            metaEjecutada,
            recordHash,
            extractedAt: nowIso,
            updatedAt: nowIso,
          };
          if (renipressRaw) rec.renipressCode = renipressRaw.slice(0, 20);
          if (productoCodigo) rec.productoCodigo = productoCodigo;
          if (actividadCodigo) rec.actividadCodigo = actividadCodigo;
          budgetRecords.push(rec);
        }
      });

      const filasValidas =
        tipo === 'analitico'
          ? promsaRecords.length
          : tipo === 'presupuestal'
            ? budgetRecords.length
            : territories.length;
      const denominator = filasSanIgnacio > 0 ? filasSanIgnacio : 1;
      const porcentajeCalidad =
        filasSanIgnacio === 0 ? 0 : Math.round((filasValidas / denominator) * 1000) / 10;

      res.json({
        tipo,
        nombreArchivo: cleanStr(file.originalname, 220),
        totalFilas: rawRows.length,
        filasSanIgnacio,
        filasDescartadasOtrasProvincias,
        provinciasDescartadas: Array.from(provinciasDescartadas),
        filasValidas,
        filasObservadas,
        filasDuplicadas,
        porcentajeCalidad,
        promsaRecords,
        budgetRecords,
        territories,
        observations: observations.slice(0, 250),
      });
    } catch {
      res.status(400).json({
        error: 'No se pudo leer el archivo. Verifique que sea un Excel (.xlsx/.xls) o CSV válido.',
      });
    }
  });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PROMSA RIS SI server listening on port ${PORT}`);
  });
}

void startServer();
