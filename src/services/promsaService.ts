import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { ESTABLECIMIENTOS_BASE_SAN_IGNACIO, REFERENCIAS_OFICIALES } from '../data/sanIgnacioCatalog';
import type {
  BudgetRecord,
  DataSource,
  ImportBatch,
  ParseUploadResponse,
  PromsaRecord,
  QualityAudit,
  QualityObservation,
  SyncLog,
  Territory,
  UserProfile,
  UserRole,
} from '../types/promsa';

function safeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}

export async function fetchTerritories(): Promise<Territory[]> {
  const colPath = 'territories';
  try {
    const q = query(
      collection(db, colPath),
      where('provincia', '==', 'SAN IGNACIO'),
      limit(300)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Territory) }))
      .sort((a, b) => a.distrito.localeCompare(b.distrito) || a.establecimiento.localeCompare(b.establecimiento));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function seedSanIgnacioTerritories(): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sesión no iniciada');
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);
  for (const item of ESTABLECIMIENTOS_BASE_SAN_IGNACIO) {
    const ref = doc(db, 'territories', item.renipressCode);
    batch.set(ref, {
      ...item,
      provincia: 'SAN IGNACIO',
      active: true,
      updatedAt: nowIso,
      updatedBy: uid,
    } satisfies Territory);
  }
  try {
    await batch.commit();
    return ESTABLECIMIENTOS_BASE_SAN_IGNACIO.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'territories');
  }
}

export async function fetchPromsaRecords(): Promise<PromsaRecord[]> {
  const colPath = 'promsa_records';
  try {
    const q = query(
      collection(db, colPath),
      where('provincia', '==', 'SAN IGNACIO'),
      limit(2000)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as PromsaRecord) }))
      .sort((a, b) => b.periodoKey.localeCompare(a.periodoKey) || a.establecimiento.localeCompare(b.establecimiento));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function fetchBudgetRecords(): Promise<BudgetRecord[]> {
  const colPath = 'budget_records';
  try {
    const q = query(
      collection(db, colPath),
      where('provincia', '==', 'SAN IGNACIO'),
      limit(2000)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as BudgetRecord) }))
      .sort((a, b) => b.periodoKey.localeCompare(a.periodoKey) || a.programaCodigo.localeCompare(b.programaCodigo));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function fetchImportBatches(): Promise<ImportBatch[]> {
  const colPath = 'import_batches';
  try {
    const q = query(
      collection(db, colPath),
      where('estado', 'in', ['completado', 'con_observaciones', 'fallido']),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as ImportBatch) }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function fetchQualityAudits(): Promise<QualityAudit[]> {
  const colPath = 'quality_audits';
  try {
    const q = query(
      collection(db, colPath),
      where('alcance', 'in', ['analitico', 'presupuestal', 'completo']),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as QualityAudit) }))
      .sort((a, b) => b.executedAt.localeCompare(a.executedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function fetchQualityObservations(): Promise<QualityObservation[]> {
  const colPath = 'quality_observations';
  try {
    const q = query(
      collection(db, colPath),
      where('origen', 'in', ['analitico', 'presupuestal']),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as QualityObservation) }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function resolveQualityObservation(
  obsId: string,
  estado: 'resuelto' | 'descartado',
  notaResolucion: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sesión no iniciada');
  const docPath = `quality_observations/${obsId}`;
  try {
    await updateDoc(doc(db, 'quality_observations', obsId), {
      estado,
      notaResolucion: notaResolucion.trim().slice(0, 360),
      resolvedBy: uid,
      resolvedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function fetchSyncLogs(): Promise<SyncLog[]> {
  const colPath = 'sync_logs';
  try {
    const q = query(
      collection(db, colPath),
      where('tipoDisparo', 'in', ['automatico', 'manual']),
      orderBy('executedAt', 'desc'),
      limit(80)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as SyncLog) }));
  } catch {
    // Fallback without orderBy if composite index not yet created
    try {
      const q = query(
        collection(db, colPath),
        where('tipoDisparo', 'in', ['automatico', 'manual']),
        limit(80)
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as SyncLog) }))
        .sort((a, b) => b.executedAt.localeCompare(a.executedAt));
    } catch (err2) {
      handleFirestoreError(err2, OperationType.LIST, colPath);
    }
  }
}

export async function addSyncLog(log: Omit<SyncLog, 'executedBy'>): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const id = safeId('sync');
  try {
    await setDoc(doc(db, 'sync_logs', id), {
      ...log,
      mensaje: log.mensaje.slice(0, 500),
      fuente: log.fuente.slice(0, 160),
      executedBy: uid,
    } satisfies SyncLog);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `sync_logs/${id}`);
  }
}

export async function fetchDataSources(): Promise<DataSource[]> {
  const colPath = 'data_sources';
  try {
    const q = query(
      collection(db, colPath),
      where('tipo', 'in', ['analitico', 'presupuestal', 'asistente']),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as DataSource) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function initializeDefaultDataSources(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const nowIso = new Date().toISOString();
  const defaults: Array<{ id: string; data: DataSource }> = [
    {
      id: 'sir-analitico',
      data: {
        nombre: 'SIR DIRESA Cajamarca – Reporte Analítico PROMSA',
        url: REFERENCIAS_OFICIALES.analitico,
        tipo: 'analitico',
        habilitada: true,
        requiereAutenticacion: true,
        cronProgramado: '0 */6 * * *',
        ultimoEstado: 'pendiente_verificacion',
        updatedAt: nowIso,
        updatedBy: uid,
      },
    },
    {
      id: 'sir-presupuestal',
      data: {
        nombre: 'SIR DIRESA Cajamarca – Programas Presupuestales',
        url: REFERENCIAS_OFICIALES.presupuestal,
        tipo: 'presupuestal',
        habilitada: true,
        requiereAutenticacion: true,
        cronProgramado: '0 */6 * * *',
        ultimoEstado: 'pendiente_verificacion',
        updatedAt: nowIso,
        updatedBy: uid,
      },
    },
    {
      id: 'promo-asistente',
      data: {
        nombre: 'Asistente Virtual PROMO (MINSA)',
        url: REFERENCIAS_OFICIALES.asistente,
        tipo: 'asistente',
        habilitada: true,
        requiereAutenticacion: false,
        ultimoEstado: 'pendiente_verificacion',
        updatedAt: nowIso,
        updatedBy: uid,
      },
    },
  ];
  const batch = writeBatch(db);
  for (const item of defaults) {
    batch.set(doc(db, 'data_sources', item.id), item.data);
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'data_sources');
  }
}

export async function updateDataSource(
  id: string,
  patch: Partial<Pick<DataSource, 'habilitada' | 'cronProgramado' | 'ultimoEstado' | 'ultimaRevision' | 'requiereAutenticacion'>>
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'data_sources', id), {
      ...patch,
      updatedAt: new Date().toISOString(),
      updatedBy: uid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `data_sources/${id}`);
  }
}

export async function fetchAllUsers(): Promise<UserProfile[]> {
  const colPath = 'users';
  try {
    const q = query(collection(db, colPath), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function updateUserRole(targetUser: UserProfile, newRole: UserRole, active: boolean): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      role: newRole,
      active,
      updatedAt: nowIso,
    });
    if (newRole === 'admin') {
      await setDoc(doc(db, 'admins', targetUser.uid), {
        uid: targetUser.uid,
        email: targetUser.email,
        grantedAt: nowIso,
        grantedBy: uid,
      });
    } else if (targetUser.uid !== uid) {
      await deleteDoc(doc(db, 'admins', targetUser.uid));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

/**
 * Commit parsed upload strictly in batches of <=400 writes.
 * Checks against existing hashes to guarantee zero duplication in Firestore.
 */
export async function commitParsedUpload(
  parsed: ParseUploadResponse
): Promise<{ batchId: string; inserted: number; skippedDuplicates: number }> {
  const uid = auth.currentUser?.uid;
  const email = auth.currentUser?.email || '';
  if (!uid) throw new Error('Sesión no iniciada');

  const nowIso = new Date().toISOString();
  const batchId = safeId('batch');
  const auditId = safeId('audit');

  let inserted = 0;
  let skippedDuplicates = parsed.filasDuplicadas;

  if (parsed.tipo === 'establecimientos') {
    const chunks: Array<typeof parsed.territories> = [];
    for (let i = 0; i < parsed.territories.length; i += 350) {
      chunks.push(parsed.territories.slice(i, i + 350));
    }
    for (const chunk of chunks) {
      const wb = writeBatch(db);
      for (const t of chunk) {
        wb.set(doc(db, 'territories', t.renipressCode), {
          ...t,
          provincia: 'SAN IGNACIO',
          updatedBy: uid,
        });
        inserted += 1;
      }
      await wb.commit();
    }
  } else if (parsed.tipo === 'analitico') {
    const existing = await fetchPromsaRecords();
    const existingHashes = new Set(existing.map((r) => r.recordHash));
    const uniqueRecords = parsed.promsaRecords.filter((r) => {
      if (existingHashes.has(r.recordHash)) {
        skippedDuplicates += 1;
        return false;
      }
      return true;
    });

    for (let i = 0; i < uniqueRecords.length; i += 350) {
      const wb = writeBatch(db);
      for (const r of uniqueRecords.slice(i, i + 350)) {
        const id = `p-${r.recordHash.slice(0, 18)}`;
        wb.set(doc(db, 'promsa_records', id), {
          ...r,
          provincia: 'SAN IGNACIO',
          sourceBatchId: batchId,
          createdBy: uid,
        });
        inserted += 1;
      }
      await wb.commit();
    }
  } else {
    const existing = await fetchBudgetRecords();
    const existingHashes = new Set(existing.map((r) => r.recordHash));
    const uniqueRecords = parsed.budgetRecords.filter((r) => {
      if (existingHashes.has(r.recordHash)) {
        skippedDuplicates += 1;
        return false;
      }
      return true;
    });

    for (let i = 0; i < uniqueRecords.length; i += 350) {
      const wb = writeBatch(db);
      for (const r of uniqueRecords.slice(i, i + 350)) {
        const id = `b-${r.recordHash.slice(0, 18)}`;
        wb.set(doc(db, 'budget_records', id), {
          ...r,
          provincia: 'SAN IGNACIO',
          sourceBatchId: batchId,
          createdBy: uid,
        });
        inserted += 1;
      }
      await wb.commit();
    }
  }

  // Save import batch metadata
  const importBatch: ImportBatch = {
    tipo: parsed.tipo,
    nombreArchivo: parsed.nombreArchivo.slice(0, 220),
    origen: 'excel_csv',
    totalFilas: parsed.totalFilas,
    filasSanIgnacio: parsed.filasSanIgnacio,
    filasDescartadasOtrasProvincias: parsed.filasDescartadasOtrasProvincias,
    filasValidas: inserted,
    filasObservadas: parsed.filasObservadas,
    filasDuplicadas: skippedDuplicates,
    porcentajeCalidad: parsed.porcentajeCalidad,
    estado: parsed.filasObservadas > 0 || parsed.filasDescartadasOtrasProvincias > 0 ? 'con_observaciones' : 'completado',
    createdAt: nowIso,
    createdBy: uid,
    createdByEmail: email.slice(0, 180),
  };

  try {
    await setDoc(doc(db, 'import_batches', batchId), importBatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `import_batches/${batchId}`);
  }

  // Save quality audit + observations for analitico / presupuestal
  if (parsed.tipo !== 'establecimientos') {
    const pendingObs = parsed.observations.slice(0, 150);
    const auditDoc: QualityAudit = {
      batchId,
      alcance: parsed.tipo,
      registrosProcesados: parsed.totalFilas,
      registrosValidos: inserted,
      registrosObservados: parsed.filasObservadas,
      registrosDuplicados: skippedDuplicates,
      erroresPendientes: pendingObs.length,
      porcentajeCalidad: parsed.porcentajeCalidad,
      resumen: `Importación ${parsed.nombreArchivo}: ${inserted} registros válidos de San Ignacio, ${parsed.filasDescartadasOtrasProvincias} descartados por otra provincia, ${skippedDuplicates} duplicados.`,
      executedAt: nowIso,
      executedBy: uid,
    };

    try {
      await setDoc(doc(db, 'quality_audits', auditId), auditDoc);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `quality_audits/${auditId}`);
    }

    if (pendingObs.length > 0) {
      const wb = writeBatch(db);
      for (const obs of pendingObs) {
        const obsId = safeId('obs');
        wb.set(doc(db, 'quality_observations', obsId), {
          ...obs,
          auditId,
          batchId,
          createdAt: nowIso,
          createdBy: uid,
        });
      }
      try {
        await wb.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'quality_observations');
      }
    }
  }

  return { batchId, inserted, skippedDuplicates };
}

/**
 * Run an independent Quality Control audit directly over the live Firestore database
 * WITHOUT modifying any original record.
 */
export async function runLiveQualityAudit(
  promsaRecords: PromsaRecord[],
  budgetRecords: BudgetRecord[],
  territories: Territory[]
): Promise<{ audit: QualityAudit; newObservations: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sesión no iniciada');

  const nowIso = new Date().toISOString();
  const auditId = safeId('audit');
  const knownEstabs = new Set(
    (territories.length > 0 ? territories : ESTABLECIMIENTOS_BASE_SAN_IGNACIO).map((t) =>
      t.establecimiento.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase()
    )
  );

  const foundObs: Omit<QualityObservation, 'auditId' | 'createdAt' | 'createdBy'>[] = [];
  const seenPromsa = new Set<string>();
  const seenBudget = new Set<string>();
  let dupCount = 0;

  for (const r of promsaRecords) {
    const estabNorm = r.establecimiento.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
    if (seenPromsa.has(r.recordHash)) {
      dupCount += 1;
      foundObs.push({
        origen: 'analitico',
        filaReferencia: r.id || r.recordHash.slice(0, 8),
        establecimiento: r.establecimiento,
        distrito: r.distrito,
        tipoObservacion: 'duplicado',
        severidad: 'media',
        campo: 'recordHash',
        valorOriginal: `${r.periodoKey} · ${r.indicador}`.slice(0, 240),
        detalle: 'Hash duplicado detectado en Reporte Analítico PROMSA.',
        estado: 'pendiente',
      });
    } else {
      seenPromsa.add(r.recordHash);
    }

    if (!knownEstabs.has(estabNorm)) {
      foundObs.push({
        origen: 'analitico',
        filaReferencia: r.id || r.recordHash.slice(0, 8),
        establecimiento: r.establecimiento,
        distrito: r.distrito,
        tipoObservacion: 'establecimiento_no_reconocido',
        severidad: 'media',
        campo: 'establecimiento',
        valorOriginal: r.establecimiento.slice(0, 240),
        detalle: 'Establecimiento no figura en el catálogo oficial de San Ignacio.',
        estado: 'pendiente',
      });
    }

    if (r.meta !== undefined && r.meta < 0) {
      foundObs.push({
        origen: 'analitico',
        filaReferencia: r.id || r.recordHash.slice(0, 8),
        establecimiento: r.establecimiento,
        distrito: r.distrito,
        tipoObservacion: 'inconsistencia',
        severidad: 'alta',
        campo: 'meta',
        valorOriginal: String(r.meta),
        detalle: 'La meta física registrada es negativa.',
        estado: 'pendiente',
      });
    }
  }

  for (const b of budgetRecords) {
    const estabNorm = b.establecimiento.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
    if (seenBudget.has(b.recordHash)) {
      dupCount += 1;
      foundObs.push({
        origen: 'presupuestal',
        filaReferencia: b.id || b.recordHash.slice(0, 8),
        establecimiento: b.establecimiento,
        distrito: b.distrito,
        tipoObservacion: 'duplicado',
        severidad: 'media',
        campo: 'recordHash',
        valorOriginal: `${b.periodoKey} · ${b.programaCodigo}`.slice(0, 240),
        detalle: 'Hash duplicado detectado en Seguimiento de Programas Presupuestales.',
        estado: 'pendiente',
      });
    } else {
      seenBudget.add(b.recordHash);
    }

    if (!knownEstabs.has(estabNorm)) {
      foundObs.push({
        origen: 'presupuestal',
        filaReferencia: b.id || b.recordHash.slice(0, 8),
        establecimiento: b.establecimiento,
        distrito: b.distrito,
        tipoObservacion: 'establecimiento_no_reconocido',
        severidad: 'media',
        campo: 'establecimiento',
        valorOriginal: b.establecimiento.slice(0, 240),
        detalle: 'Establecimiento no figura en el catálogo oficial de San Ignacio.',
        estado: 'pendiente',
      });
    }

    if (b.metaProgramada === 0 && b.metaEjecutada > 0) {
      foundObs.push({
        origen: 'presupuestal',
        filaReferencia: b.id || b.recordHash.slice(0, 8),
        establecimiento: b.establecimiento,
        distrito: b.distrito,
        tipoObservacion: 'inconsistencia',
        severidad: 'baja',
        campo: 'metaProgramada',
        valorOriginal: `Prog: 0 / Ejec: ${b.metaEjecutada}`,
        detalle: 'Se registra ejecución física sin meta programada asignada.',
        estado: 'pendiente',
      });
    }
  }

  const total = promsaRecords.length + budgetRecords.length;
  const obsCount = foundObs.length;
  const validCount = Math.max(0, total - obsCount);
  const score = total === 0 ? 100 : Math.round((validCount / total) * 1000) / 10;

  const audit: QualityAudit = {
    id: auditId,
    alcance: 'completo',
    registrosProcesados: total,
    registrosValidos: validCount,
    registrosObservados: obsCount,
    registrosDuplicados: dupCount,
    erroresPendientes: obsCount,
    porcentajeCalidad: score,
    resumen:
      total === 0
        ? 'Auditoría ejecutada sin registros cargados todavía en la base de datos.'
        : `Auditoría integral sin alterar datos originales: ${validCount}/${total} registros sin observaciones.`,
    executedAt: nowIso,
    executedBy: uid,
  };

  try {
    const { id: _id, ...auditData } = audit;
    await setDoc(doc(db, 'quality_audits', auditId), auditData);
    const capped = foundObs.slice(0, 120);
    if (capped.length > 0) {
      const wb = writeBatch(db);
      for (const obs of capped) {
        wb.set(doc(db, 'quality_observations', safeId('obs')), {
          ...obs,
          auditId,
          createdAt: nowIso,
          createdBy: uid,
        });
      }
      await wb.commit();
    }
    return { audit, newObservations: capped.length };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'quality_audits');
  }
}
