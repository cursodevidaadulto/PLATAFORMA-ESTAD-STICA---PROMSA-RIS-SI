import crypto from 'crypto';
import { parquetReadObjects } from 'hyparquet';
import { compressors } from 'hyparquet-compressors';

const BASE_ANALITICO_URL = 'https://sir.diresacajamarca.gob.pe/estadistica/analitico_promsa/';
const PUBLICO_BASE_URL = `${BASE_ANALITICO_URL}publico/`;
const DATA_BASE_URL = `${BASE_ANALITICO_URL}data/`;
const ALLOWED_ANALITICO_HOST = 'sir.diresacajamarca.gob.pe';
const ALLOWED_KC_HOST = 'keycloak.dev.diresacajamarca.gob.pe';

const CACHE_TTL_MS = 15 * 60 * 1000;

export interface SeguimientoConfig {
  Filas?: string[];
  Columnas?: string[];
  Valores?: string[];
  Funciones?: string[];
  FiltrosPorValor?: Record<string, string[] | Record<string, unknown>>;
  OrdenColumnas?: Record<string, string[]>;
  ValoresDentroColumnas?: boolean;
  Requeridos?: Record<string, string[]>;
  ColumnaConsejerias?: string;
}

export interface IndicadorConfig {
  archivo?: string | null;
  rangos?: Record<string, string>;
  error?: string | null;
}

export interface CatalogoItem {
  codigo: string;
  descripcion: string;
  Componente?: string;
  Trazador?: boolean;
  Pagina?: string;
  Filas?: string[];
  Columnas?: string[];
  Valores?: string[];
  Funciones?: string[];
  SoloEstablecimientosMetaPositiva?: boolean;
  EsPersona?: boolean;
  archivo?: string | null;
  registros?: number;
  error?: string | null;
  seguimiento?: SeguimientoConfig | null;
  indicador?: IndicadorConfig | null;
}

export interface CatalogoYear {
  fecha_actualizacion?: string;
  estado?: string;
  metas?: string | null;
  exportado_utc?: string;
  programas?: Record<string, CatalogoItem[]>;
  calidad?: Record<
    string,
    {
      nombre?: string;
      archivo?: string | null;
      descripciones?: Record<string, string>;
      error?: string | null;
    }
  >;
}

export interface AnaliticoCatalogo {
  maestro?: string;
  anios: Record<string, CatalogoYear>;
}

export interface EffectiveCatalogo {
  catalogo: AnaliticoCatalogo;
  baseUrl: string;
  cookie?: string;
  authenticated: boolean;
}

export interface MaestroRow {
  Id_Establecimiento: string;
  Nombre_Establecimiento: string;
  Red: string;
  MicroRed: string;
  Codigo_Unico: string;
  Provincia: string;
  Distrito: string;
  Ubigeo: string;
  Categoria_Establecimiento: string;
}

export type ParquetRow = Record<string, unknown>;

interface CachedEntry<T> {
  value: T;
  fetchedAtMs: number;
}

let effectiveCatalogoCache: CachedEntry<EffectiveCatalogo> | null = null;
const maestroCache = new Map<string, CachedEntry<MaestroRow[]>>();
const metasCache = new Map<string, CachedEntry<Set<string>>>();
const parquetCache = new Map<string, CachedEntry<ParquetRow[]>>();
const inFlightParquet = new Map<string, Promise<ParquetRow[]>>();

// Optional authenticated session cookie if SIR_DIRESA_USERNAME / SIR_DIRESA_PASSWORD exist in env
let kcSessionCookie: { cookie: string; expiresAtMs: number } | null = null;

function cleanId(val: unknown): string {
  return String(val ?? '')
    .trim()
    .replace(/\.0$/, '');
}

function cleanText(val: unknown): string {
  const s = String(val ?? '').trim();
  return s;
}

function normalizeUpper(val: unknown): string {
  return cleanText(val)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

function assertAllowedSirUrl(urlStr: string): void {
  const u = new URL(urlStr);
  if (u.protocol !== 'https:') throw new Error('Protocolo no permitido');
  if (u.hostname !== ALLOWED_ANALITICO_HOST) {
    throw new Error(`Host no autorizado: ${u.hostname}`);
  }
}

async function fetchBuffer(urlStr: string, cookie?: string, timeoutMs = 25000): Promise<ArrayBuffer> {
  assertAllowedSirUrl(urlStr);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = {
      'User-Agent': 'PROMSA-RIS-SI/1.0 (+Red Integrada de Salud San Ignacio)',
    };
    if (cookie) headers.Cookie = cookie;
    const resp = await fetch(urlStr, { signal: controller.signal, headers });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} desde ${urlStr}`);
    }
    return await resp.arrayBuffer();
  } finally {
    clearTimeout(timer);
  }
}

async function loadParquetFromUrl(urlStr: string, cookie?: string): Promise<ParquetRow[]> {
  const key = cookie ? `auth:${urlStr}` : `pub:${urlStr}`;
  const cached = parquetCache.get(key);
  if (cached && Date.now() - cached.fetchedAtMs < CACHE_TTL_MS) {
    return cached.value;
  }
  const existing = inFlightParquet.get(key);
  if (existing) return existing;

  const promise = (async () => {
    const ab = await fetchBuffer(urlStr, cookie);
    const rows = (await parquetReadObjects({ file: ab, compressors })) as ParquetRow[];
    // Keep cache bounded to prevent excess memory usage
    if (parquetCache.size > 90) {
      const oldestKey = parquetCache.keys().next().value;
      if (oldestKey) parquetCache.delete(oldestKey);
    }
    parquetCache.set(key, { value: rows, fetchedAtMs: Date.now() });
    return rows;
  })();

  inFlightParquet.set(key, promise);
  try {
    return await promise;
  } finally {
    inFlightParquet.delete(key);
  }
}

export async function getEffectiveCatalogo(force = false): Promise<EffectiveCatalogo> {
  if (!force && effectiveCatalogoCache && Date.now() - effectiveCatalogoCache.fetchedAtMs < CACHE_TTL_MS) {
    return effectiveCatalogoCache.value;
  }

  // Prefer authenticated official data/catalogo.json (includes seguimiento, indicador, Datos, calidad)
  const sessionCookie = await tryAuthenticateKeycloakSession();
  if (sessionCookie) {
    try {
      const ab = await fetchBuffer(`${DATA_BASE_URL}catalogo.json`, sessionCookie, 20000);
      const parsed = JSON.parse(Buffer.from(ab).toString('utf8')) as AnaliticoCatalogo;
      const eff: EffectiveCatalogo = {
        catalogo: parsed,
        baseUrl: DATA_BASE_URL,
        cookie: sessionCookie,
        authenticated: true,
      };
      effectiveCatalogoCache = { value: eff, fetchedAtMs: Date.now() };
      return eff;
    } catch {
      // Clear stale cookie and retry login once if session expired
      kcSessionCookie = null;
    }
  }

  const ab = await fetchBuffer(`${PUBLICO_BASE_URL}catalogo.json`);
  const parsed = JSON.parse(Buffer.from(ab).toString('utf8')) as AnaliticoCatalogo;
  const eff: EffectiveCatalogo = {
    catalogo: parsed,
    baseUrl: PUBLICO_BASE_URL,
    authenticated: false,
  };
  effectiveCatalogoCache = { value: eff, fetchedAtMs: Date.now() };
  return eff;
}

export async function getAnaliticoCatalogo(force = false): Promise<AnaliticoCatalogo> {
  const eff = await getEffectiveCatalogo(force);
  return eff.catalogo;
}

export async function getMaestroSanIgnacio(force = false): Promise<{
  allById: Map<string, MaestroRow>;
  sanIgnacioEstabs: MaestroRow[];
  sanIgnacioById: Map<string, MaestroRow>;
}> {
  const eff = await getEffectiveCatalogo(force);
  const cacheKey = eff.authenticated ? 'auth' : 'pub';
  let rows: MaestroRow[];
  const cached = maestroCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.fetchedAtMs < CACHE_TTL_MS) {
    rows = cached.value;
  } else {
    const maestroRel = eff.catalogo.maestro || 'maestro_establecimientos.bin';
    const raw = await loadParquetFromUrl(`${eff.baseUrl}${maestroRel}`, eff.cookie);
    rows = raw.map((r) => ({
      Id_Establecimiento: cleanId(r.Id_Establecimiento),
      Nombre_Establecimiento: cleanText(r.Nombre_Establecimiento),
      Red: cleanText(r.Red),
      MicroRed: cleanText(r.MicroRed),
      Codigo_Unico: cleanText(r.Codigo_Unico).replace(/^0+/, '') || cleanText(r.Codigo_Unico),
      Provincia: cleanText(r.Provincia),
      Distrito: cleanText(r.Distrito),
      Ubigeo: cleanText(r.Ubigeo),
      Categoria_Establecimiento: cleanText(r.Categoria_Establecimiento),
    }));
    maestroCache.set(cacheKey, { value: rows, fetchedAtMs: Date.now() });
  }

  const allById = new Map<string, MaestroRow>();
  const sanIgnacioEstabs: MaestroRow[] = [];
  const sanIgnacioById = new Map<string, MaestroRow>();

  for (const row of rows) {
    if (row.Id_Establecimiento) allById.set(row.Id_Establecimiento, row);
    if (normalizeUpper(row.Red) === 'SAN IGNACIO') {
      sanIgnacioEstabs.push(row);
      if (row.Id_Establecimiento) sanIgnacioById.set(row.Id_Establecimiento, row);
    }
  }

  sanIgnacioEstabs.sort((a, b) => a.Nombre_Establecimiento.localeCompare(b.Nombre_Establecimiento, 'es'));
  return { allById, sanIgnacioEstabs, sanIgnacioById };
}

async function getMetasSetForYear(
  year: string,
  metasPath: string | null | undefined,
  eff: EffectiveCatalogo
): Promise<Set<string>> {
  if (!metasPath) return new Set();
  const key = `${eff.authenticated ? 'auth' : 'pub'}:${year}`;
  const cached = metasCache.get(key);
  if (cached && Date.now() - cached.fetchedAtMs < CACHE_TTL_MS) {
    return cached.value;
  }
  const rows = await loadParquetFromUrl(`${eff.baseUrl}${metasPath}`, eff.cookie);
  const set = new Set<string>();
  for (const r of rows) {
    const ren = cleanId(r.Renipress).replace(/^0+/, '') || cleanId(r.Renipress);
    const act = cleanText(r.Actividad).trim();
    if (ren && act) set.add(`${ren}|${act}`);
  }
  metasCache.set(key, { value: set, fetchedAtMs: Date.now() });
  return set;
}

export async function getAnaliticoCatalogoForSanIgnacio(force = false) {
  const [eff, maestro] = await Promise.all([
    getEffectiveCatalogo(force),
    getMaestroSanIgnacio(force),
  ]);
  const catalogo = eff.catalogo;
  const anios = Object.keys(catalogo.anios || {}).sort().reverse();
  const latestYear = anios[0] || '2026';
  const yearObj = catalogo.anios[latestYear] || {};

  const microredes = Array.from(new Set(maestro.sanIgnacioEstabs.map((e) => e.MicroRed).filter(Boolean))).sort(
    (a, b) => a.localeCompare(b, 'es')
  );

  const programasTabs = Object.keys(yearObj.programas || {});
  const programasMeta: Record<
    string,
    {
      count: number;
      escenarios: string[];
      items: Array<{
        codigo: string;
        descripcion: string;
        Componente?: string;
        Trazador?: boolean;
        hasSeguimiento: boolean;
        hasIndicador: boolean;
        esPersona: boolean;
      }>;
    }
  > = {};

  for (const pp of programasTabs) {
    const items = yearObj.programas?.[pp] || [];
    const escenarios = Array.from(
      new Set(items.map((it) => cleanText(it.Componente) || 'S/D'))
    ).sort((a, b) => a.localeCompare(b, 'es'));
    programasMeta[pp] = {
      count: items.length,
      escenarios,
      items: items.map((it) => ({
        codigo: cleanText(it.codigo),
        descripcion: cleanText(it.descripcion),
        Componente: it.Componente,
        Trazador: it.Trazador,
        hasSeguimiento: Boolean(it.seguimiento),
        hasIndicador: Boolean(it.indicador && it.indicador.archivo),
        esPersona: Boolean(it.EsPersona),
      })),
    };
  }

  return {
    anios,
    latestYear,
    fecha_actualizacion: yearObj.fecha_actualizacion || null,
    estado: yearObj.estado || 'COMPLETADO',
    exportado_utc: yearObj.exportado_utc || null,
    red: 'SAN IGNACIO',
    microredes,
    establecimientos: maestro.sanIgnacioEstabs.map((e) => ({
      id: e.Id_Establecimiento,
      nombre: e.Nombre_Establecimiento,
      microred: e.MicroRed,
      distrito: e.Distrito,
      categoria: e.Categoria_Establecimiento,
      codigoUnico: e.Codigo_Unico,
    })),
    programasTabs,
    programas: programasMeta,
    authenticated: eff.authenticated,
    hasAuthCredentials: Boolean(process.env.SIR_DIRESA_USERNAME && process.env.SIR_DIRESA_PASSWORD),
  };
}

export interface PivotResult {
  codigo: string;
  descripcion: string;
  componente: string;
  trazador: boolean;
  pagina: string;
  archivo: string | null;
  error: string | null;
  hasDatos: boolean;
  hasSeguimiento: boolean;
  hasIndicador: boolean;
  esPersona: boolean;
  indicadorRangos?: Record<string, string>;
  indicadorError?: string | null;
  omitidos: string[];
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
    idCitasByCol: Record<string, string[]>;
    rowTotal: number;
    citas?: string[];
  }>;
  colTotals: Record<string, number>;
  grandTotal: number;
  chartSeries: Array<{ label: string; valor: number }>;
  chartByMicrored: Array<{ label: string; valor: number }>;
  chartByEstab: Array<{ label: string; valor: number }>;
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

export interface AnaliticoQueryParams {
  pp: string;
  anio: string;
  microredes?: string[];
  establecimientos?: string[];
  meses?: string[];
  dias?: string[];
  escenarios?: string[];
  codigo?: string;
}

function getFieldValue(row: ParquetRow, estab: MaestroRow, field: string): string {
  if (field === 'Red') return estab.Red || 'S/D';
  if (field === 'MicroRed') return estab.MicroRed || 'S/D';
  if (field === 'Nombre_Establecimiento') return estab.Nombre_Establecimiento || 'S/D';
  if (field === 'Provincia') return estab.Provincia || 'S/D';
  if (field === 'Distrito') return estab.Distrito || 'S/D';
  if (field === 'Categoria_Establecimiento') return estab.Categoria_Establecimiento || 'S/D';
  if (field === 'Codigo_Unico') return estab.Codigo_Unico || 'S/D';
  const raw = row[field];
  if (raw === null || raw === undefined) return '';
  return String(raw).trim();
}

function ageSortValue(label: string): number {
  const m = label.match(/\d+/);
  if (!m) return 9999;
  const n = Number(m[0]);
  if (/recien/i.test(label)) return 0;
  if (/dia/i.test(label)) return 0.5 + n / 100;
  if (/mes/i.test(label)) return 10 + n;
  if (/a[nñ]o/i.test(label)) return 100 + n;
  return 500 + n;
}

function compareColKeys(a: string, b: string): number {
  const aIsAge = /recien|mes|a[nñ]o|dia/i.test(a);
  const bIsAge = /recien|mes|a[nñ]o|dia/i.test(b);
  if (aIsAge && bIsAge) {
    const diff = ageSortValue(a) - ageSortValue(b);
    if (diff !== 0) return diff;
  }
  return a.localeCompare(b, 'es', { numeric: true });
}

function computePivotForItem(
  item: CatalogoItem,
  rawRows: ParquetRow[],
  sanIgnacioById: Map<string, MaestroRow>,
  metasSet: Set<string>,
  params: AnaliticoQueryParams,
  authenticated: boolean
): PivotResult {
  const rowFields = (item.Filas || []).filter(Boolean);
  const colFields = (item.Columnas || []).filter(Boolean);
  const valueFields = (item.Valores || ['Id_Cita']).filter(Boolean);
  const funciones = item.Funciones || ['count'];
  const primaryValueField = valueFields[0] || 'Id_Cita';
  const primaryFunc = (funciones[0] || 'count').toLowerCase();

  const microFilter = params.microredes?.length
    ? new Set(params.microredes.map(normalizeUpper))
    : null;
  const estabFilter = params.establecimientos?.length
    ? new Set(params.establecimientos.map(normalizeUpper))
    : null;
  const mesFilter = params.meses?.length
    ? new Set(params.meses.map((m) => String(Number(m))))
    : null;
  const diaFilter = params.dias?.length
    ? new Set(params.dias.map((d) => String(Number(d))))
    : null;

  const baseActivityCode = cleanText(item.codigo).split('.')[0];
  const filteredRows: Array<{ row: ParquetRow; estab: MaestroRow }> = [];

  for (const row of rawRows) {
    const estId = cleanId(row.Id_Establecimiento);
    const estab = sanIgnacioById.get(estId);
    if (!estab) continue; // STRICT: Red === 'SAN IGNACIO' only!

    if (item.SoloEstablecimientosMetaPositiva && metasSet.size > 0) {
      const ren = estab.Codigo_Unico.replace(/^0+/, '') || estab.Codigo_Unico;
      if (!metasSet.has(`${ren}|${item.codigo}`) && !metasSet.has(`${ren}|${baseActivityCode}`)) {
        continue;
      }
    }

    if (microFilter && !microFilter.has(normalizeUpper(estab.MicroRed))) continue;
    if (estabFilter && !estabFilter.has(normalizeUpper(estab.Nombre_Establecimiento))) continue;

    const rAnio = cleanText(row.Anio);
    if (params.anio && rAnio && rAnio !== params.anio) continue;

    if (mesFilter) {
      const rMes = String(Number(cleanText(row.Mes) || '0'));
      if (!mesFilter.has(rMes)) continue;
    }
    if (diaFilter) {
      const rDia = String(Number(cleanText(row.Dia) || '0'));
      if (!diaFilter.has(rDia)) continue;
    }

    filteredRows.push({ row, estab });
  }

  const citasSet = new Set<string>();
  const estabsSet = new Set<string>();

  // Filter out completely empty row/col fields (exact origin behavior: "Campos omitidos por estar completamente vacíos")
  const omitidos: string[] = [];
  const activeRowFields = rowFields.filter((f) => {
    const hasData = filteredRows.some(({ row, estab }) => getFieldValue(row, estab, f) !== '');
    if (!hasData) omitidos.push(f);
    return hasData;
  });
  const activeColFields = colFields.filter((f) => {
    const hasData = filteredRows.some(({ row, estab }) => getFieldValue(row, estab, f) !== '');
    if (!hasData) omitidos.push(f);
    return hasData;
  });

  const effectiveRowFields = activeRowFields.length ? activeRowFields : rowFields.slice(0, 1);

  const colKeysSet = new Set<string>();
  const rowBucket = new Map<
    string,
    {
      keys: string[];
      values: Record<string, number>;
      idCitasByCol: Record<string, string[]>;
      rowTotal: number;
      citas: string[];
    }
  >();
  const colTotals: Record<string, number> = {};
  const idCitaSample: PivotResult['idCitaSample'] = [];
  const microMap = new Map<string, number>();
  const estabChartMap = new Map<string, number>();
  let grandTotal = 0;

  for (const { row, estab } of filteredRows) {
    const idCita = cleanText(row.Id_Cita);
    if (idCita) citasSet.add(idCita);
    if (estab.Id_Establecimiento) estabsSet.add(estab.Id_Establecimiento);

    const rKeys = effectiveRowFields.map((f) => getFieldValue(row, estab, f) || '(vacío)');
    const rKeyStr = rKeys.join('||');
    const cKey = activeColFields.length
      ? activeColFields.map((f) => getFieldValue(row, estab, f) || '(vacío)').join(' · ')
      : 'Total';

    colKeysSet.add(cKey);

    let metricVal = 1;
    if (primaryFunc === 'sum') {
      const rawNum = Number(String(row[primaryValueField] ?? '0').replace(',', '.'));
      metricVal = Number.isFinite(rawNum) ? rawNum : 0;
    }

    let bucket = rowBucket.get(rKeyStr);
    if (!bucket) {
      bucket = { keys: rKeys, values: {}, idCitasByCol: {}, rowTotal: 0, citas: [] };
      rowBucket.set(rKeyStr, bucket);
    }
    bucket.values[cKey] = (bucket.values[cKey] || 0) + metricVal;
    bucket.rowTotal += metricVal;
    if (idCita) {
      if (!bucket.idCitasByCol[cKey]) bucket.idCitasByCol[cKey] = [];
      if (bucket.idCitasByCol[cKey].length < 80 && !bucket.idCitasByCol[cKey].includes(idCita)) {
        bucket.idCitasByCol[cKey].push(idCita);
      }
      if (bucket.citas.length < 40 && !bucket.citas.includes(idCita)) {
        bucket.citas.push(idCita);
      }
    }

    colTotals[cKey] = (colTotals[cKey] || 0) + metricVal;
    microMap.set(estab.MicroRed || 'S/D', (microMap.get(estab.MicroRed || 'S/D') || 0) + metricVal);
    estabChartMap.set(
      estab.Nombre_Establecimiento || 'S/D',
      (estabChartMap.get(estab.Nombre_Establecimiento || 'S/D') || 0) + metricVal
    );
    grandTotal += metricVal;

    if (idCitaSample.length < 250) {
      idCitaSample.push({
        idCita: idCita || '—',
        fecha: cleanText(row.Fecha) || `${cleanText(row.Anio)}-${cleanText(row.Mes).padStart(2, '0')}-${cleanText(row.Dia).padStart(2, '0')}`,
        microred: estab.MicroRed,
        establecimiento: estab.Nombre_Establecimiento,
        filas: rKeys.join(' · '),
        columna: cKey,
        valor: metricVal,
      });
    }
  }

  const colKeys = Array.from(colKeysSet).sort(compareColKeys);
  const rows = Array.from(rowBucket.values()).sort((a, b) => {
    for (let i = 0; i < a.keys.length; i++) {
      const cmp = a.keys[i].localeCompare(b.keys[i], 'es', { numeric: true });
      if (cmp !== 0) return cmp;
    }
    return 0;
  });

  // Chart series aggregated by first row field (or microred if single row)
  const chartMap = new Map<string, number>();
  if (rows.length > 1) {
    for (const r of rows) {
      const lbl = r.keys[0] || 'Total';
      chartMap.set(lbl, (chartMap.get(lbl) || 0) + r.rowTotal);
    }
  } else {
    for (const ck of colKeys) {
      chartMap.set(ck, colTotals[ck] || 0);
    }
  }
  const chartSeries = Array.from(chartMap.entries())
    .map(([label, valor]) => ({ label, valor }))
    .sort((a, b) => b.valor - a.valor)
    .slice(0, 15);
  const chartByMicrored = Array.from(microMap.entries())
    .map(([label, valor]) => ({ label, valor }))
    .sort((a, b) => b.valor - a.valor)
    .slice(0, 15);
  const chartByEstab = Array.from(estabChartMap.entries())
    .map(([label, valor]) => ({ label, valor }))
    .sort((a, b) => b.valor - a.valor)
    .slice(0, 20);

  return {
    codigo: cleanText(item.codigo),
    descripcion: cleanText(item.descripcion),
    componente: cleanText(item.Componente) || 'S/D',
    trazador: Boolean(item.Trazador),
    pagina: cleanText(item.Pagina),
    archivo: item.archivo || null,
    error: item.error || null,
    hasDatos: authenticated || Boolean(item.archivo),
    hasSeguimiento: Boolean(item.seguimiento),
    hasIndicador: Boolean(item.indicador && item.indicador.archivo),
    esPersona: Boolean(item.EsPersona),
    indicadorRangos: item.indicador?.rangos || undefined,
    indicadorError: item.indicador?.error || null,
    omitidos,
    totalRegistros: filteredRows.length,
    citasUnicas: citasSet.size,
    establecimientos: estabsSet.size,
    rowFields: effectiveRowFields,
    colFields: activeColFields,
    valueFields,
    valueLabel: primaryFunc === 'sum' ? `Suma (${primaryValueField})` : primaryValueField,
    colKeys,
    rows,
    colTotals,
    grandTotal,
    chartSeries,
    chartByMicrored,
    chartByEstab,
    idCitaSample,
  };
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIdx = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIdx < items.length) {
      const current = nextIdx++;
      results[current] = await fn(items[current]);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function queryAnaliticoSanIgnacio(params: AnaliticoQueryParams) {
  const [eff, maestro] = await Promise.all([
    getEffectiveCatalogo(false),
    getMaestroSanIgnacio(false),
  ]);
  const catalogo = eff.catalogo;
  const yearObj = catalogo.anios[params.anio];
  if (!yearObj) {
    throw new Error(`Año ${params.anio} no disponible en el catálogo oficial.`);
  }
  const allItems = yearObj.programas?.[params.pp];
  if (!allItems) {
    throw new Error(`Programa ${params.pp} no encontrado en el catálogo oficial.`);
  }

  const escFilter = params.escenarios?.length
    ? new Set(params.escenarios.map(normalizeUpper))
    : null;

  const items = allItems.filter((it) => {
    if (escFilter && !escFilter.has(normalizeUpper(it.Componente || 'S/D'))) return false;
    if (params.codigo && cleanText(it.codigo) !== params.codigo.trim()) return false;
    return true;
  });

  const metasSet = await getMetasSetForYear(params.anio, yearObj.metas, eff).catch(() => new Set<string>());

  const startedAt = Date.now();
  const resultados = await runWithConcurrency(items, 5, async (item): Promise<PivotResult> => {
    const emptyBase: PivotResult = {
      codigo: cleanText(item.codigo),
      descripcion: cleanText(item.descripcion),
      componente: cleanText(item.Componente) || 'S/D',
      trazador: Boolean(item.Trazador),
      pagina: cleanText(item.Pagina),
      archivo: item.archivo || null,
      error: null,
      hasDatos: eff.authenticated || Boolean(item.archivo),
      hasSeguimiento: Boolean(item.seguimiento),
      hasIndicador: Boolean(item.indicador && item.indicador.archivo),
      esPersona: Boolean(item.EsPersona),
      indicadorRangos: item.indicador?.rangos || undefined,
      indicadorError: item.indicador?.error || null,
      omitidos: [],
      totalRegistros: 0,
      citasUnicas: 0,
      establecimientos: 0,
      rowFields: item.Filas || [],
      colFields: item.Columnas || [],
      valueFields: item.Valores || ['Id_Cita'],
      valueLabel: (item.Valores || ['Id_Cita'])[0],
      colKeys: [],
      rows: [],
      colTotals: {},
      grandTotal: 0,
      chartSeries: [],
      chartByMicrored: [],
      chartByEstab: [],
      idCitaSample: [],
    };

    if (!item.archivo || item.error) {
      return {
        ...emptyBase,
        error: item.error || 'Archivo no disponible en el catálogo oficial',
      };
    }

    try {
      const rows = await loadParquetFromUrl(`${eff.baseUrl}${item.archivo}`, eff.cookie);
      return computePivotForItem(item, rows, maestro.sanIgnacioById, metasSet, params, eff.authenticated);
    } catch (err) {
      return {
        ...emptyBase,
        error: err instanceof Error ? err.message : 'Error leyendo archivo Parquet',
      };
    }
  });

  return {
    pp: params.pp,
    anio: params.anio,
    red: 'SAN IGNACIO',
    authenticated: eff.authenticated,
    fecha_actualizacion: yearObj.fecha_actualizacion || null,
    estado: yearObj.estado || 'COMPLETADO',
    procesados: resultados.length,
    totalItems: items.length,
    segundos: Math.round((Date.now() - startedAt) / 100) / 10,
    resultados,
  };
}

// ---------- SHARED FILTER HELPER FOR DATOS / SEGUIMIENTO ----------
function filterActivityRowsForSanIgnacio(args: {
  item: CatalogoItem;
  rawRows: ParquetRow[];
  sanIgnacioById: Map<string, MaestroRow>;
  metasSet: Set<string>;
  anio: string;
  microredes?: string[];
  establecimientos?: string[];
  meses?: string[];
  dias?: string[];
  dni?: string;
}): Array<{ row: ParquetRow; estab: MaestroRow }> {
  const microFilter = args.microredes?.length ? new Set(args.microredes.map(normalizeUpper)) : null;
  const estabFilter = args.establecimientos?.length
    ? new Set(args.establecimientos.map(normalizeUpper))
    : null;
  const mesFilter = args.meses?.length ? new Set(args.meses.map((m) => String(Number(m)))) : null;
  const diaFilter = args.dias?.length ? new Set(args.dias.map((d) => String(Number(d)))) : null;
  const dniClean = (args.dni || '').replace(/[^0-9]/g, '').slice(0, 8);
  const baseActivityCode = cleanText(args.item.codigo).split('.')[0];

  const out: Array<{ row: ParquetRow; estab: MaestroRow }> = [];
  for (const row of args.rawRows) {
    const estab = args.sanIgnacioById.get(cleanId(row.Id_Establecimiento));
    if (!estab) continue; // STRICT: Red === 'SAN IGNACIO'

    if (args.item.SoloEstablecimientosMetaPositiva && args.metasSet.size > 0) {
      const ren = estab.Codigo_Unico.replace(/^0+/, '') || estab.Codigo_Unico;
      if (!args.metasSet.has(`${ren}|${args.item.codigo}`) && !args.metasSet.has(`${ren}|${baseActivityCode}`)) {
        continue;
      }
    }

    if (microFilter && !microFilter.has(normalizeUpper(estab.MicroRed))) continue;
    if (estabFilter && !estabFilter.has(normalizeUpper(estab.Nombre_Establecimiento))) continue;

    const rAnio = cleanText(row.Anio);
    if (args.anio && rAnio && rAnio !== args.anio) continue;

    if (mesFilter) {
      const rMes = String(Number(cleanText(row.Mes) || '0'));
      if (!mesFilter.has(rMes)) continue;
    }
    if (diaFilter) {
      const rDia = String(Number(cleanText(row.Dia) || '0'));
      if (!diaFilter.has(rDia)) continue;
    }

    if (dniClean && args.item.EsPersona) {
      const doc = cleanText(row.Numero_Documento);
      if (dniClean.length === 8 ? doc !== dniClean : !doc.startsWith(dniClean)) continue;
    }

    out.push({ row, estab });
  }
  return out;
}

function serializeCellValue(val: unknown): string | number {
  if (val === null || val === undefined) return '';
  if (typeof val === 'bigint') return Number(val);
  if (typeof val === 'number') return Number.isFinite(val) ? val : '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'boolean') return val ? 1 : 0;
  return String(val).trim();
}

async function resolveActivityContext(pp: string, anio: string, codigo: string) {
  const [eff, maestro] = await Promise.all([
    getEffectiveCatalogo(false),
    getMaestroSanIgnacio(false),
  ]);
  const yearObj = eff.catalogo.anios[anio];
  if (!yearObj) throw new Error(`Año ${anio} no disponible en el catálogo oficial.`);
  const items = yearObj.programas?.[pp] || [];
  const item = items.find((it) => cleanText(it.codigo) === codigo.trim());
  if (!item) throw new Error(`Actividad ${codigo} no encontrada en ${pp} (${anio}).`);
  const metasSet = await getMetasSetForYear(anio, yearObj.metas, eff).catch(() => new Set<string>());
  return { eff, maestro, yearObj, item, metasSet };
}

// ---------- TAB: DATOS (exact origin SR) ----------
export async function getActivityDatos(params: {
  pp: string;
  anio: string;
  codigo: string;
  page?: number;
  pageSize?: number;
  dni?: string;
  microredes?: string[];
  establecimientos?: string[];
  meses?: string[];
  dias?: string[];
  allForExport?: boolean;
}) {
  const { eff, maestro, item, metasSet } = await resolveActivityContext(params.pp, params.anio, params.codigo);
  if (!item.archivo) throw new Error(`Archivo de datos no disponible para ${params.codigo}.`);

  const rawRows = await loadParquetFromUrl(`${eff.baseUrl}${item.archivo}`, eff.cookie);
  const filtered = filterActivityRowsForSanIgnacio({
    item,
    rawRows,
    sanIgnacioById: maestro.sanIgnacioById,
    metasSet,
    anio: params.anio,
    microredes: params.microredes,
    establecimientos: params.establecimientos,
    meses: params.meses,
    dias: params.dias,
    dni: params.dni,
  });

  const extraCols = ['Red', 'MicroRed', 'Nombre_Establecimiento', 'Codigo_Unico'];
  const rawCols = rawRows.length > 0 ? Object.keys(rawRows[0]).filter((c) => c !== 'Id_Establecimiento') : [];
  const hasDni = rawCols.includes('Numero_Documento') && Boolean(item.EsPersona);
  const columnas = [...extraCols, ...rawCols.filter((c) => !extraCols.includes(c))];

  const total = filtered.length;
  const pageSize = params.allForExport ? Math.min(total || 1, 25000) : Math.min(Math.max(params.pageSize || 50, 10), 200);
  const page = params.allForExport ? 0 : Math.max(params.page || 0, 0);
  const start = page * pageSize;
  const slice = filtered.slice(start, start + pageSize);

  const filas = slice.map(({ row, estab }) => {
    const out: Record<string, string | number> = {
      Red: estab.Red,
      MicroRed: estab.MicroRed,
      Nombre_Establecimiento: estab.Nombre_Establecimiento,
      Codigo_Unico: estab.Codigo_Unico,
    };
    for (const c of rawCols) {
      if (!extraCols.includes(c)) out[c] = serializeCellValue(row[c]);
    }
    return out;
  });

  return {
    codigo: cleanText(item.codigo),
    descripcion: cleanText(item.descripcion),
    authenticated: eff.authenticated,
    hasDni,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    columnas,
    filas,
  };
}

// ---------- TAB: SEGUIMIENTO (exact origin RR / TR) ----------
export async function getActivitySeguimiento(params: {
  pp: string;
  anio: string;
  codigo: string;
  dni?: string;
  microredes?: string[];
  establecimientos?: string[];
  meses?: string[];
  dias?: string[];
}) {
  const { eff, maestro, item, metasSet } = await resolveActivityContext(params.pp, params.anio, params.codigo);
  if (!item.seguimiento) {
    throw new Error(`La actividad ${params.codigo} no tiene pestaña de Seguimiento configurada.`);
  }
  if (!item.archivo) {
    throw new Error(`Archivo de datos no disponible para ${params.codigo}.`);
  }

  const seg = item.seguimiento;
  const rawRows = await loadParquetFromUrl(`${eff.baseUrl}${item.archivo}`, eff.cookie);
  const filtered = filterActivityRowsForSanIgnacio({
    item,
    rawRows,
    sanIgnacioById: maestro.sanIgnacioById,
    metasSet,
    anio: params.anio,
    microredes: params.microredes,
    establecimientos: params.establecimientos,
    meses: params.meses,
    dias: params.dias,
    dni: params.dni,
  });

  const rawCols = rawRows.length > 0 ? new Set(Object.keys(rawRows[0])) : new Set<string>();
  const availableField = (f: string) =>
    ['Red', 'MicroRed', 'Nombre_Establecimiento', 'Provincia', 'Distrito', 'Categoria_Establecimiento', 'Codigo_Unico'].includes(f) ||
    rawCols.has(f);

  const hasDni = Boolean(item.EsPersona) && rawCols.has('Numero_Documento');

  // Exact origin metric: ColumnaConsejerias → cumplenAmbas
  let cumplenAmbas: number | null = null;
  if (seg.ColumnaConsejerias && rawCols.has(seg.ColumnaConsejerias)) {
    const col = seg.ColumnaConsejerias;
    const hasDoc = rawCols.has('Numero_Documento');
    const seen = new Set<string>();
    let count = 0;
    for (const { row } of filtered) {
      const val = cleanText(row[col]);
      if (val.includes(': CUMPLE (') && !val.includes('NO CUMPLE')) {
        if (hasDoc) {
          const doc = cleanText(row.Numero_Documento);
          if (doc) seen.add(doc);
        } else {
          count += 1;
        }
      }
    }
    cumplenAmbas = hasDoc ? seen.size : count;
  }

  const rowCfg = (seg.Filas || []).filter(Boolean);
  const colCfg = (seg.Columnas || []).filter(Boolean);
  const valCfg = (seg.Valores || ['Id_Cita']).filter(Boolean);
  const fnCfg = (seg.Funciones || ['count']).map((x) => String(x).toLowerCase());

  const omitidos: string[] = [];
  const activeRowFields = rowCfg.filter((f) => {
    if (!availableField(f)) {
      omitidos.push(`${f} (no existe)`);
      return false;
    }
    const ok = filtered.some(({ row, estab }) => getFieldValue(row, estab, f) !== '');
    if (!ok) omitidos.push(f);
    return ok;
  });
  const activeColFields = colCfg.filter((f) => {
    if (!availableField(f)) {
      omitidos.push(`${f} (no existe)`);
      return false;
    }
    const ok = filtered.some(({ row, estab }) => getFieldValue(row, estab, f) !== '');
    if (!ok) omitidos.push(f);
    return ok;
  });

  const effectiveRowFields = activeRowFields.length ? activeRowFields : ['Total'];
  const primaryValField = valCfg[0] || 'Id_Cita';
  const primaryFn = fnCfg[0] || 'count';

  // Build ordered column leaves preserving tuple for Requeridos check
  const leafMeta = new Map<string, { tuple: string[]; label: string }>();
  const rowBucket = new Map<string, { keys: string[]; cells: Record<string, string | number> }>();
  const cellSets = new Map<string, Set<string>>();

  for (const { row, estab } of filtered) {
    const rKeys = effectiveRowFields[0] === 'Total'
      ? ['Total']
      : effectiveRowFields.map((f) => getFieldValue(row, estab, f) || '(vacío)');
    const rKeyStr = rKeys.join('||');

    const cTuple = activeColFields.length
      ? activeColFields.map((f) => getFieldValue(row, estab, f) || '')
      : ['Total'];
    const cLabel = activeColFields.length
      ? cTuple.map((x) => x || '(vacío)').join(' · ')
      : 'Total';
    if (!leafMeta.has(cLabel)) leafMeta.set(cLabel, { tuple: cTuple, label: cLabel });

    let bucket = rowBucket.get(rKeyStr);
    if (!bucket) {
      bucket = { keys: rKeys, cells: {} };
      rowBucket.set(rKeyStr, bucket);
    }

    const cellKey = `${rKeyStr}###${cLabel}`;
    if (primaryFn === 'count' || primaryFn === 'nunique' || primaryFn === 'count_distinct') {
      if (primaryFn === 'nunique' || primaryFn === 'count_distinct') {
        const s = cellSets.get(cellKey) || new Set<string>();
        const v = cleanText(row[primaryValField]);
        if (v) s.add(v);
        cellSets.set(cellKey, s);
        bucket.cells[cLabel] = s.size;
      } else {
        bucket.cells[cLabel] = (Number(bucket.cells[cLabel]) || 0) + 1;
      }
    } else if (primaryFn === 'sum') {
      const n = Number(String(row[primaryValField] ?? '0').replace(',', '.'));
      bucket.cells[cLabel] = (Number(bucket.cells[cLabel]) || 0) + (Number.isFinite(n) ? n : 0);
    } else if (primaryFn === 'first' || primaryFn === 'min' || primaryFn === 'max' || primaryFn === 'string_agg' || primaryFn === 'concat') {
      const v = cleanText(row[primaryValField]);
      if (v) {
        const prev = bucket.cells[cLabel];
        if (prev === undefined || prev === '') bucket.cells[cLabel] = v;
        else if (typeof prev === 'string' && !prev.split(' | ').includes(v)) {
          bucket.cells[cLabel] = `${prev} | ${v}`;
        }
      }
    } else {
      bucket.cells[cLabel] = (Number(bucket.cells[cLabel]) || 0) + 1;
    }
  }

  // Sort columns honoring OrdenColumnas from catalog if specified
  const ordenEntries = Object.entries(seg.OrdenColumnas || {})
    .map(([colName, list]) => ({ idx: activeColFields.indexOf(colName), list: list.map(String) }))
    .filter((x) => x.idx >= 0);

  const colLeaves = Array.from(leafMeta.values()).sort((a, b) => {
    for (const oe of ordenEntries) {
      const ai = oe.list.indexOf(a.tuple[oe.idx] ?? '');
      const bi = oe.list.indexOf(b.tuple[oe.idx] ?? '');
      const ra = ai >= 0 ? ai : 9999;
      const rb = bi >= 0 ? bi : 9999;
      if (ra !== rb) return ra - rb;
    }
    return compareColKeys(a.label, b.label);
  });

  // Exact origin TR() Requeridos highlight calculation
  const reqEntries = Object.entries(seg.Requeridos || {})
    .map(([colName, vals]) => [activeColFields.indexOf(colName), new Set(vals.map(String))] as const)
    .filter(([idx]) => idx >= 0);

  const colKeys = colLeaves.map((l) => l.label);
  const requeridas = reqEntries.length
    ? colLeaves.map((l) => reqEntries.every(([idx, set]) => set.has(String(l.tuple[idx] ?? '').trim())))
    : null;

  const rows = Array.from(rowBucket.values()).sort((a, b) => {
    for (let i = 0; i < a.keys.length; i++) {
      const cmp = a.keys[i].localeCompare(b.keys[i], 'es', { numeric: true });
      if (cmp !== 0) return cmp;
    }
    return 0;
  });

  return {
    codigo: cleanText(item.codigo),
    descripcion: cleanText(item.descripcion),
    hasDni,
    totalRegistros: filtered.length,
    cumplenAmbas,
    columnaConsejerias: seg.ColumnaConsejerias || null,
    omitidos,
    rowFields: effectiveRowFields,
    colFields: activeColFields,
    colKeys,
    requeridas: requeridas && requeridas.some(Boolean) ? requeridas : null,
    rows,
  };
}

// ---------- TAB: INDICADOR (exact origin zR / jR / ub / oh / cb / fb) ----------
const INDICADOR_PRIORITY_COLS = [
  'Red',
  'MicroRed',
  'Nombre_Establecimiento',
  'Codigo_Unico',
  'Numero_Documento',
  'Fecha_Nacimiento',
  'Edad_Actual_Meses',
  'Edad_Actual_Dias',
  'Estado_Indicador',
  'Cumple',
  'Fecha_Cumplimiento',
  'Valor_Cumplimiento',
  'Cumple_Segun_Edad',
  'Cumple_Paquete_Completo',
  'No_Puede_Cumplir',
];

function numOrZero(val: unknown): number {
  const n = Number(val ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function matchesIndicadorEstado(row: ParquetRow, estado: string): boolean {
  switch (estado) {
    case 'Cumple según edad (paquete 1 y 0)':
      return numOrZero(row.Cumple_Segun_Edad) === 1;
    case 'Cumple según edad - paquete completo (1)':
      return numOrZero(row.Cumple_Segun_Edad) === 1 && numOrZero(row.Cumple_Paquete_Completo) === 1;
    case 'Cumple según edad - paquete en curso (0)':
      return numOrZero(row.Cumple_Segun_Edad) === 1 && numOrZero(row.Cumple_Paquete_Completo) === 0;
    case 'No puede cumplir (oportunidad pasada)':
      return numOrZero(row.No_Puede_Cumplir) === 1;
    case 'En curso (28 días o menos)':
      return cleanText(row.Estado_Indicador) === 'EN CURSO (28 días o menos)';
    case 'Todos':
    default:
      return true;
  }
}

export async function getActivityIndicador(params: {
  pp: string;
  anio: string;
  codigo: string;
  nivel?: 'Red' | 'MicroRed' | 'Establecimiento';
  estado?: string;
  anioCumplimiento?: string;
  microredes?: string[];
  establecimientos?: string[];
  includeAllDetalle?: boolean;
}) {
  const { eff, maestro, item } = await resolveActivityContext(params.pp, params.anio, params.codigo);
  if (!item.indicador?.archivo) {
    throw new Error(item.indicador?.error || `La actividad ${params.codigo} no tiene archivo de Indicador configurado.`);
  }

  const ind = item.indicador;
  const nivel = params.nivel === 'MicroRed' || params.nivel === 'Establecimiento' ? params.nivel : 'Red';
  const estado = params.estado || 'Todos';
  const anioCump = params.anioCumplimiento || String(params.anio);

  const rawRows = await loadParquetFromUrl(`${eff.baseUrl}${ind.archivo}`, eff.cookie);
  const microFilter = params.microredes?.length ? new Set(params.microredes.map(normalizeUpper)) : null;
  const estabFilter = params.establecimientos?.length
    ? new Set(params.establecimientos.map(normalizeUpper))
    : null;

  const joined: Array<{ row: ParquetRow; estab: MaestroRow }> = [];
  for (const row of rawRows) {
    const estab = maestro.sanIgnacioById.get(cleanId(row.Id_Establecimiento));
    if (!estab) continue; // STRICT: Red === 'SAN IGNACIO'
    if (microFilter && !microFilter.has(normalizeUpper(estab.MicroRed))) continue;
    if (estabFilter && !estabFilter.has(normalizeUpper(estab.Nombre_Establecimiento))) continue;

    if (anioCump && anioCump !== 'Todos') {
      const fc = serializeCellValue(row.Fecha_Cumplimiento);
      if (String(fc).slice(0, 4) !== anioCump) continue;
    }
    joined.push({ row, estab });
  }

  // Exact origin ub summary metrics
  let totalPaquete = 0;
  let totalSegunEdad = 0;
  let totalNoPuede = 0;
  const groupCols =
    nivel === 'Establecimiento'
      ? ['Red', 'MicroRed', 'Nombre_Establecimiento']
      : nivel === 'MicroRed'
        ? ['Red', 'MicroRed']
        : ['Red'];

  const grpMap = new Map<
    string,
    { Red: string; MicroRed?: string; Nombre_Establecimiento?: string; ninos: number; paquete: number; segun_edad: number; no_puede: number }
  >();

  for (const { row, estab } of joined) {
    const p = numOrZero(row.Cumple_Paquete_Completo);
    const se = numOrZero(row.Cumple_Segun_Edad);
    const np = numOrZero(row.No_Puede_Cumplir);
    totalPaquete += p;
    totalSegunEdad += se;
    totalNoPuede += np;

    const gKey =
      nivel === 'Establecimiento'
        ? `${estab.Red}||${estab.MicroRed}||${estab.Nombre_Establecimiento}`
        : nivel === 'MicroRed'
          ? `${estab.Red}||${estab.MicroRed}`
          : estab.Red;
    let g = grpMap.get(gKey);
    if (!g) {
      g = {
        Red: estab.Red,
        ...(nivel !== 'Red' ? { MicroRed: estab.MicroRed } : {}),
        ...(nivel === 'Establecimiento' ? { Nombre_Establecimiento: estab.Nombre_Establecimiento } : {}),
        ninos: 0,
        paquete: 0,
        segun_edad: 0,
        no_puede: 0,
      };
      grpMap.set(gKey, g);
    }
    g.ninos += 1;
    g.paquete += p;
    g.segun_edad += se;
    g.no_puede += np;
  }

  const rangosEntries = Object.entries(ind.rangos || {});
  const porRango = rangosEntries
    .map(([et, dt]) => {
      let conAtencion = 0;
      let cumpleRango = 0;
      let faltan = 0;
      const atCol = `${et}_Atenciones`;
      const cuCol = `${et}_Cumple`;
      for (const { row } of joined) {
        if (numOrZero(row[atCol]) > 0) conAtencion += 1;
        if (numOrZero(row[cuCol]) === 1) cumpleRango += 1;
        if (cleanText(row.Rangos_Faltantes_Edad).includes(dt)) faltan += 1;
      }
      return { rango: dt, con_atencion: conAtencion, cumple_rango: cumpleRango, faltan };
    })
    .sort((a, b) => a.rango.localeCompare(b.rango, 'es'));

  // Exact origin detalle columns (fb priority + remaining non-internal columns)
  const rawCols = rawRows.length > 0 ? Object.keys(rawRows[0]) : [];
  const allPossible = Array.from(new Set([...['Red', 'MicroRed', 'Nombre_Establecimiento', 'Codigo_Unico'], ...rawCols]));
  const detalleCols = [
    ...INDICADOR_PRIORITY_COLS.filter((c) => allPossible.includes(c)),
    ...allPossible.filter(
      (c) =>
        !INDICADOR_PRIORITY_COLS.includes(c) &&
        c !== 'Id_Establecimiento' &&
        !c.endsWith('_Atenciones') &&
        !c.endsWith('_Cumple')
    ),
  ];

  const matchingRows = joined.filter(({ row }) => matchesIndicadorEstado(row, estado));
  const maxDetalle = params.includeAllDetalle ? 20000 : 500;
  const detalle = matchingRows.slice(0, maxDetalle).map(({ row, estab }) => {
    const out: Record<string, string | number> = {};
    for (const c of detalleCols) {
      if (c === 'Red') out[c] = estab.Red;
      else if (c === 'MicroRed') out[c] = estab.MicroRed;
      else if (c === 'Nombre_Establecimiento') out[c] = estab.Nombre_Establecimiento;
      else if (c === 'Codigo_Unico') out[c] = estab.Codigo_Unico;
      else out[c] = serializeCellValue(row[c]);
    }
    return out;
  });

  return {
    codigo: cleanText(item.codigo),
    descripcion: cleanText(item.descripcion),
    nivel,
    groupCols,
    estado,
    anioCumplimiento: anioCump,
    aniosDisponibles: [String(params.anio), String(Number(params.anio) - 1), 'Todos'],
    total: {
      ninos: joined.length,
      paquete: totalPaquete,
      segun_edad: totalSegunEdad,
      no_puede: totalNoPuede,
    },
    grupos: Array.from(grpMap.values()).sort((a, b) =>
      `${a.Red}|${a.MicroRed || ''}|${a.Nombre_Establecimiento || ''}`.localeCompare(
        `${b.Red}|${b.MicroRed || ''}|${b.Nombre_Establecimiento || ''}`,
        'es'
      )
    ),
    porRango,
    detalleTotal: matchingRows.length,
    detalleCols,
    detalle,
  };
}

// Optional Keycloak PKCE login strictly using server-side env vars (never hardcoded)
function parseCookiesFromHeaders(headers: Headers): Record<string, string> {
  const rawList = typeof (headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === 'function'
    ? (headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
    : [];
  const out: Record<string, string> = {};
  for (const line of rawList) {
    const pair = line.split(';')[0];
    const eq = pair.indexOf('=');
    if (eq > 0) {
      out[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
    }
  }
  return out;
}

async function tryAuthenticateKeycloakSession(): Promise<string | null> {
  const username = process.env.SIR_DIRESA_USERNAME;
  const password = process.env.SIR_DIRESA_PASSWORD;
  if (!username || !password) return null;

  if (kcSessionCookie && Date.now() < kcSessionCookie.expiresAtMs) {
    return kcSessionCookie.cookie;
  }

  try {
    const cookieJar: Record<string, string> = {};
    const mergeCookies = (res: Response) => {
      Object.assign(cookieJar, parseCookiesFromHeaders(res.headers));
    };
    const cookieHeader = () =>
      Object.entries(cookieJar)
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');

    // Step 1: start OIDC PKCE flow on SIR
    const loginStart = await fetch(`${BASE_ANALITICO_URL}auth/login`, {
      redirect: 'manual',
    });
    mergeCookies(loginStart);
    const kcAuthUrl = loginStart.headers.get('location');
    if (!kcAuthUrl) return null;
    const parsedKc = new URL(kcAuthUrl);
    if (parsedKc.hostname !== ALLOWED_KC_HOST) return null;

    // Step 2: load Keycloak login form
    const formRes = await fetch(kcAuthUrl, { redirect: 'manual' });
    mergeCookies(formRes);
    const formHtml = await formRes.text();
    const actionMatch = formHtml.match(/action="([^"]+)"/);
    if (!actionMatch) return null;
    const actionUrl = actionMatch[1].replace(/&amp;/g, '&');
    const parsedAction = new URL(actionUrl);
    if (parsedAction.hostname !== ALLOWED_KC_HOST) return null;

    // Step 3: POST credentials from process.env ONLY
    const body = new URLSearchParams({
      username,
      password,
      credentialId: '',
    });
    const postRes = await fetch(actionUrl, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: cookieHeader(),
      },
      body: body.toString(),
    });
    mergeCookies(postRes);
    const cbUrl = postRes.headers.get('location');
    if (!cbUrl || !cbUrl.includes('oauth2callback')) return null;

    // Step 4: hit oauth2callback on SIR to obtain authenticated session cookie
    const cbRes = await fetch(cbUrl, {
      redirect: 'manual',
      headers: { Cookie: cookieHeader() },
    });
    mergeCookies(cbRes);
    const finalCookie = cookieHeader();
    if (!finalCookie) return null;

    kcSessionCookie = { cookie: finalCookie, expiresAtMs: Date.now() + 20 * 60 * 1000 };
    return finalCookie;
  } catch {
    return null;
  }
}

export interface QualityControlResult {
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

export async function runAnaliticoQualityAudit(params: {
  pp: string;
  anio: string;
  microredes?: string[];
  establecimientos?: string[];
  actividad?: string;
}): Promise<QualityControlResult> {
  const startedAt = Date.now();
  const [catalogo, maestro] = await Promise.all([
    getAnaliticoCatalogo(false),
    getMaestroSanIgnacio(false),
  ]);
  const yearObj = catalogo.anios[params.anio];
  if (!yearObj) {
    throw new Error(`Año ${params.anio} no disponible en el catálogo oficial.`);
  }

  // Attempt authenticated official DIRESA calidad parquet if env credentials are configured
  const sessionCookie = await tryAuthenticateKeycloakSession();
  if (sessionCookie) {
    try {
      const authCatBuf = await fetchBuffer(`${BASE_ANALITICO_URL}data/catalogo.json`, sessionCookie, 15000);
      const authCat = JSON.parse(Buffer.from(authCatBuf).toString('utf8')) as AnaliticoCatalogo;
      const calEntry = authCat.anios?.[params.anio]?.calidad?.[params.pp];
      if (calEntry?.archivo) {
        const calRows = await loadParquetFromUrl(
          `${BASE_ANALITICO_URL}data/${calEntry.archivo}`,
          sessionCookie
        );
        const microFilter = params.microredes?.length
          ? new Set(params.microredes.map(normalizeUpper))
          : null;
        const estabFilter = params.establecimientos?.length
          ? new Set(params.establecimientos.map(normalizeUpper))
          : null;

        const siCalRows = calRows.filter((r) => {
          if (normalizeUpper(r.red) !== 'SAN IGNACIO') return false;
          if (microFilter && !microFilter.has(normalizeUpper(r.microred))) return false;
          if (estabFilter && !estabFilter.has(normalizeUpper(r.establecimiento))) return false;
          if (params.actividad && params.actividad !== 'Todas las actividades' && cleanText(r.actividad) !== params.actividad) {
            return false;
          }
          return true;
        });

        const descMap = new Map<string, string>();
        for (const it of authCat.anios?.[params.anio]?.programas?.[params.pp] || []) {
          descMap.set(cleanText(it.codigo), cleanText(it.descripcion));
        }
        for (const [k, v] of Object.entries(calEntry.descripciones || {})) {
          if (!descMap.has(k)) descMap.set(k, String(v));
        }

        return aggregateQualityRows({
          pp: params.pp,
          anio: params.anio,
          fecha_actualizacion: authCat.anios?.[params.anio]?.fecha_actualizacion || yearObj.fecha_actualizacion || null,
          modoOrigen: 'keycloak_oficial',
          avisoOrigen: 'Conectado directamente al archivo oficial de Control de Calidad de DIRESA Cajamarca (Keycloak).',
          startedAt,
          rows: siCalRows.map((r) => ({
            actividad: cleanText(r.actividad),
            descripcion: descMap.get(cleanText(r.actividad)) || cleanText(r.actividad),
            id_cita: cleanText(r.id_cita),
            red: cleanText(r.red),
            microred: cleanText(r.microred),
            establecimiento: cleanText(r.establecimiento),
            distrito: '',
            fecha: `${cleanText(r.anio)}-${cleanText(r.mes).padStart(2, '0')}-${cleanText(r.dia).padStart(2, '0')}`,
            inconsistencia: cleanText(r.inconsistencia),
            detalle: cleanText(r.inconsistencia)
              ? `LAB: ${[r.valor_lab1, r.valor_lab2, r.valor_lab3].filter(Boolean).join(' / ') || 'Sin LAB'}`
              : '',
          })),
        });
      }
    } catch {
      // Fall back smoothly to live row-level audit on public official Parquet cubes
    }
  }

  // Real row-level quality audit directly on the official San Ignacio Parquet cubes
  const items = (yearObj.programas?.[params.pp] || []).filter((it) => it.archivo && !it.error);
  const targetItems =
    params.actividad && params.actividad !== 'Todas las actividades'
      ? items.filter((it) => cleanText(it.codigo) === params.actividad)
      : items;

  const microFilter = params.microredes?.length
    ? new Set(params.microredes.map(normalizeUpper))
    : null;
  const estabFilter = params.establecimientos?.length
    ? new Set(params.establecimientos.map(normalizeUpper))
    : null;

  const auditRows: RawAuditRow[] = [];

  await runWithConcurrency(targetItems, 5, async (item) => {
    if (!item.archivo) return;
    let rows: ParquetRow[] = [];
    try {
      rows = await loadParquetFromUrl(`${PUBLICO_BASE_URL}${item.archivo}`);
    } catch {
      return;
    }

    const seenCitaCount = new Map<string, number>();
    for (const r of rows) {
      const est = maestro.sanIgnacioById.get(cleanId(r.Id_Establecimiento));
      if (!est) continue;
      const cid = cleanText(r.Id_Cita);
      if (cid) seenCitaCount.set(cid, (seenCitaCount.get(cid) || 0) + 1);
    }

    for (const r of rows) {
      const est = maestro.sanIgnacioById.get(cleanId(r.Id_Establecimiento));
      if (!est) continue;
      if (microFilter && !microFilter.has(normalizeUpper(est.MicroRed))) continue;
      if (estabFilter && !estabFilter.has(normalizeUpper(est.Nombre_Establecimiento))) continue;

      const rAnio = cleanText(r.Anio);
      if (params.anio && rAnio && rAnio !== params.anio) continue;

      const idCita = cleanText(r.Id_Cita);
      const fecha =
        cleanText(r.Fecha) ||
        `${rAnio}-${cleanText(r.Mes).padStart(2, '0')}-${cleanText(r.Dia).padStart(2, '0')}`;
      const issues: string[] = [];

      if (idCita && (seenCitaCount.get(idCita) || 0) > 1) {
        issues.push('Id_Cita duplicado en la misma actividad');
      }
      if (!cleanText(r.Lugar) && (item.Filas || []).includes('Lugar')) {
        issues.push('Campo obligatorio vacío: Lugar');
      }
      if (!cleanText(r.Tematica) && (item.Filas || []).includes('Tematica')) {
        issues.push('Campo obligatorio vacío: Tematica');
      }
      if (!cleanText(r.Rango_Edad) && (item.Columnas || []).includes('Rango_Edad')) {
        issues.push('Campo obligatorio vacío: Rango_Edad');
      }
      if ('Criterio_Cumplimiento' in r) {
        const crit = cleanText(r.Criterio_Cumplimiento);
        if (!crit) {
          issues.push('Criterio de cumplimiento vacío');
        } else if (/no\s*cumple|inconsist|observ/i.test(crit)) {
          issues.push(`Criterio observado: ${crit}`);
        }
      }
      if ('Numero_Documento' in r && !cleanText(r.Numero_Documento)) {
        issues.push('Documento de persona vacío');
      }
      const mesNum = Number(cleanText(r.Mes));
      const diaNum = Number(cleanText(r.Dia));
      if (!Number.isFinite(mesNum) || mesNum < 1 || mesNum > 12 || !Number.isFinite(diaNum) || diaNum < 1 || diaNum > 31) {
        issues.push('Fecha de atención inválida');
      }
      if (!est.Codigo_Unico) {
        issues.push('Establecimiento sin código RENIPRESS');
      }

      const detalleParts = [
        cleanText(r.Lugar),
        cleanText(r.Tematica),
        cleanText(r.Rango_Edad),
        cleanText(r.Item1_Valor_Lab1),
      ].filter(Boolean);

      auditRows.push({
        actividad: cleanText(item.codigo),
        descripcion: cleanText(item.descripcion),
        id_cita: idCita || '—',
        red: est.Red,
        microred: est.MicroRed,
        establecimiento: est.Nombre_Establecimiento,
        distrito: est.Distrito,
        fecha,
        inconsistencia: issues.length ? issues.join(' | ') : '',
        detalle: detalleParts.join(' · '),
      });
    }
  });

  return aggregateQualityRows({
    pp: params.pp,
    anio: params.anio,
    fecha_actualizacion: yearObj.fecha_actualizacion || null,
    modoOrigen: 'auditoria_parquet_en_vivo',
    avisoOrigen: process.env.SIR_DIRESA_USERNAME
      ? 'No se pudo iniciar sesión en Keycloak; mostrando auditoría en vivo sobre los archivos oficiales Parquet de San Ignacio.'
      : 'Auditoría en vivo sobre los archivos oficiales Parquet de DIRESA Cajamarca (Red San Ignacio). Para conectar también el archivo privado de reglas LAB de Keycloak, configure SIR_DIRESA_USERNAME y SIR_DIRESA_PASSWORD en Secrets.',
    startedAt,
    rows: auditRows,
  });
}

interface RawAuditRow {
  actividad: string;
  descripcion: string;
  id_cita: string;
  red: string;
  microred: string;
  establecimiento: string;
  distrito: string;
  fecha: string;
  inconsistencia: string;
  detalle: string;
}

function aggregateQualityRows(args: {
  pp: string;
  anio: string;
  fecha_actualizacion: string | null;
  modoOrigen: QualityControlResult['modoOrigen'];
  avisoOrigen: string;
  startedAt: number;
  rows: RawAuditRow[];
}): QualityControlResult {
  const citasSet = new Set<string>();
  const citasIncSet = new Set<string>();
  const estabsSet = new Set<string>();
  const estabsIncSet = new Set<string>();

  const actMap = new Map<string, { descripcion: string; evaluadas: number; inconsistentes: number }>();
  const redMap = new Map<string, { red: string; microred: string; evaluadas: number; inconsistentes: number }>();
  const estabMap = new Map<
    string,
    { microred: string; establecimiento: string; distrito: string; evaluadas: number; inconsistentes: number }
  >();
  const tipoMap = new Map<string, { actividad: string; descripcion: string; inconsistencia: string; cantidad: number }>();
  const detalle: QualityControlResult['detalle'] = [];

  for (const r of args.rows) {
    const hasIssue = r.inconsistencia !== '';
    if (r.id_cita) {
      citasSet.add(r.id_cita);
      if (hasIssue) citasIncSet.add(r.id_cita);
    }
    if (r.establecimiento) {
      estabsSet.add(r.establecimiento);
      if (hasIssue) estabsIncSet.add(r.establecimiento);
    }

    const a = actMap.get(r.actividad) || { descripcion: r.descripcion, evaluadas: 0, inconsistentes: 0 };
    a.evaluadas += 1;
    if (hasIssue) a.inconsistentes += 1;
    actMap.set(r.actividad, a);

    const rmKey = `${r.red}||${r.microred}`;
    const rm = redMap.get(rmKey) || { red: r.red, microred: r.microred, evaluadas: 0, inconsistentes: 0 };
    rm.evaluadas += 1;
    if (hasIssue) rm.inconsistentes += 1;
    redMap.set(rmKey, rm);

    const emKey = `${r.microred}||${r.establecimiento}`;
    const em = estabMap.get(emKey) || {
      microred: r.microred,
      establecimiento: r.establecimiento,
      distrito: r.distrito,
      evaluadas: 0,
      inconsistentes: 0,
    };
    em.evaluadas += 1;
    if (hasIssue) em.inconsistentes += 1;
    estabMap.set(emKey, em);

    if (hasIssue) {
      for (const issuePart of r.inconsistencia.split(' | ')) {
        const tk = `${r.actividad}||${issuePart}`;
        const t = tipoMap.get(tk) || {
          actividad: r.actividad,
          descripcion: r.descripcion,
          inconsistencia: issuePart,
          cantidad: 0,
        };
        t.cantidad += 1;
        tipoMap.set(tk, t);
      }

      if (detalle.length < 500) {
        detalle.push({
          actividad: r.actividad,
          descripcion: r.descripcion,
          id_cita: r.id_cita,
          microred: r.microred,
          establecimiento: r.establecimiento,
          fecha: r.fecha,
          inconsistencia: r.inconsistencia,
          detalle: r.detalle,
        });
      }
    }
  }

  const totalEval = args.rows.length;
  const totalInc = args.rows.filter((r) => r.inconsistencia !== '').length;
  const pctInc = totalEval > 0 ? Math.round((totalInc / totalEval) * 10000) / 100 : 0;
  const pctCalidad = totalEval > 0 ? Math.round(((totalEval - totalInc) / totalEval) * 10000) / 100 : 100;

  return {
    pp: args.pp,
    anio: args.anio,
    red: 'SAN IGNACIO',
    modoOrigen: args.modoOrigen,
    avisoOrigen: args.avisoOrigen,
    fecha_actualizacion: args.fecha_actualizacion,
    segundos: Math.round((Date.now() - args.startedAt) / 100) / 10,
    filasEvaluadas: totalEval,
    citasUnicas: citasSet.size,
    citasInconsistentes: citasIncSet.size,
    porcentajeInconsistentes: pctInc,
    porcentajeCalidad: pctCalidad,
    establecimientosConInconsistencia: estabsIncSet.size,
    totalEstablecimientos: estabsSet.size,
    actividades: Array.from(actMap.entries())
      .map(([actividad, s]) => ({
        actividad,
        descripcion: s.descripcion,
        evaluadas: s.evaluadas,
        inconsistentes: s.inconsistentes,
        pct: s.evaluadas > 0 ? Math.round((s.inconsistentes / s.evaluadas) * 10000) / 100 : 0,
      }))
      .sort((a, b) => b.inconsistentes - a.inconsistentes || b.evaluadas - a.evaluadas),
    redes: Array.from(redMap.values())
      .map((r) => ({
        ...r,
        pct: r.evaluadas > 0 ? Math.round((r.inconsistentes / r.evaluadas) * 10000) / 100 : 0,
      }))
      .sort((a, b) => b.inconsistentes - a.inconsistentes || b.evaluadas - a.evaluadas),
    establecimientos: Array.from(estabMap.values())
      .map((e) => ({
        ...e,
        pct: e.evaluadas > 0 ? Math.round((e.inconsistentes / e.evaluadas) * 10000) / 100 : 0,
      }))
      .sort((a, b) => b.inconsistentes - a.inconsistentes || b.evaluadas - a.evaluadas),
    tipos: Array.from(tipoMap.values())
      .map((t) => ({
        ...t,
        pct: totalEval > 0 ? Math.round((t.cantidad / totalEval) * 10000) / 100 : 0,
      }))
      .sort((a, b) => b.cantidad - a.cantidad),
    detalle,
  };
}
