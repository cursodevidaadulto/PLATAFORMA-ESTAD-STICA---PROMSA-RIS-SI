export type UserRole = 'admin' | 'consulta';

export type ModuleKey =
  | 'analitico'
  | 'calidad'
  | 'presupuestal'
  | 'asistente'
  | 'administracion';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  active: boolean;
  area?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Territory {
  id?: string;
  renipressCode: string;
  provincia: 'SAN IGNACIO';
  distrito: string;
  microred: string;
  establecimiento: string;
  categoria: 'I-1' | 'I-2' | 'I-3' | 'I-4' | 'II-1' | 'II-2' | 'S/C';
  active: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface PromsaRecord {
  id?: string;
  anio: number;
  mes: number;
  periodoKey: string;
  provincia: 'SAN IGNACIO';
  distrito: string;
  microred: string;
  establecimiento: string;
  renipressCode?: string;
  categoriaReporte: string;
  actividad: string;
  intervencion?: string;
  indicador: string;
  valor: number;
  meta?: number;
  sourceBatchId: string;
  recordHash: string;
  extractedAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface BudgetRecord {
  id?: string;
  anio: number;
  mes: number;
  periodoKey: string;
  provincia: 'SAN IGNACIO';
  distrito: string;
  microred: string;
  establecimiento: string;
  renipressCode?: string;
  programaCodigo: string;
  programaNombre: string;
  productoCodigo?: string;
  productoNombre: string;
  actividadCodigo?: string;
  actividadNombre: string;
  indicadorNombre: string;
  metaProgramada: number;
  metaEjecutada: number;
  sourceBatchId: string;
  recordHash: string;
  extractedAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface ImportBatch {
  id?: string;
  tipo: 'analitico' | 'presupuestal' | 'establecimientos';
  nombreArchivo: string;
  origen: 'excel_csv' | 'sir_api';
  totalFilas: number;
  filasSanIgnacio: number;
  filasDescartadasOtrasProvincias: number;
  filasValidas: number;
  filasObservadas: number;
  filasDuplicadas: number;
  porcentajeCalidad: number;
  estado: 'completado' | 'con_observaciones' | 'fallido';
  createdAt: string;
  createdBy: string;
  createdByEmail?: string;
}

export interface QualityAudit {
  id?: string;
  batchId?: string;
  alcance: 'analitico' | 'presupuestal' | 'completo';
  registrosProcesados: number;
  registrosValidos: number;
  registrosObservados: number;
  registrosDuplicados: number;
  erroresPendientes: number;
  porcentajeCalidad: number;
  resumen?: string;
  executedAt: string;
  executedBy: string;
}

export type ObservationType =
  | 'duplicado'
  | 'campo_vacio'
  | 'fecha_invalida'
  | 'codigo_invalido'
  | 'establecimiento_no_reconocido'
  | 'inconsistencia'
  | 'otra_provincia_descartada';

export interface QualityObservation {
  id?: string;
  auditId: string;
  batchId?: string;
  origen: 'analitico' | 'presupuestal';
  filaReferencia?: string;
  establecimiento?: string;
  distrito?: string;
  tipoObservacion: ObservationType;
  severidad: 'alta' | 'media' | 'baja';
  campo: string;
  valorOriginal?: string;
  detalle: string;
  estado: 'pendiente' | 'resuelto' | 'descartado';
  notaResolucion?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
  createdBy: string;
}

export interface SyncLog {
  id?: string;
  fuente: string;
  tipoDisparo: 'automatico' | 'manual';
  estado: 'conectado' | 'requiere_autenticacion' | 'sin_api_publica' | 'error';
  httpStatus?: number;
  mensaje: string;
  registrosExtraidos: number;
  executedAt: string;
  executedBy: string;
}

export interface DataSource {
  id?: string;
  nombre: string;
  url: string;
  tipo: 'analitico' | 'presupuestal' | 'asistente';
  habilitada: boolean;
  requiereAutenticacion: boolean;
  cronProgramado?: string;
  ultimoEstado?: string;
  ultimaRevision?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface SourceCheckResult {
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

export interface ParseUploadResponse {
  tipo: 'analitico' | 'presupuestal' | 'establecimientos';
  nombreArchivo: string;
  totalFilas: number;
  filasSanIgnacio: number;
  filasDescartadasOtrasProvincias: number;
  provinciasDescartadas: string[];
  filasValidas: number;
  filasObservadas: number;
  filasDuplicadas: number;
  porcentajeCalidad: number;
  promsaRecords: Omit<PromsaRecord, 'createdBy' | 'sourceBatchId'>[];
  budgetRecords: Omit<BudgetRecord, 'createdBy' | 'sourceBatchId'>[];
  territories: Omit<Territory, 'updatedBy'>[];
  observations: Omit<QualityObservation, 'auditId' | 'createdBy' | 'createdAt'>[];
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
  promsaRecords: PromsaRecord[];
  budgetRecords: BudgetRecord[];
  sourceOrigin: string;
}

