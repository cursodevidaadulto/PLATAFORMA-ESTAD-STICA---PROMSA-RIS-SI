import React, { useEffect, useState } from 'react';
import {
  RefreshCw,
  Upload,
  Database,
  Users,
  Clock,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  addSyncLog,
  fetchAllUsers,
  seedSanIgnacioTerritories,
  updateDataSource,
  updateUserRole,
} from '../services/promsaService';
import type {
  DataSource,
  ImportBatch,
  SourceCheckResult,
  SyncLog,
  Territory,
  UserProfile,
  UserRole,
} from '../types/promsa';

interface AdminModuleProps {
  territories: Territory[];
  batches: ImportBatch[];
  syncLogs: SyncLog[];
  dataSources: DataSource[];
  sourceChecks: SourceCheckResult[];
  onOpenImport: (tipo: 'analitico' | 'presupuestal' | 'establecimientos') => void;
  onRefresh: () => Promise<void>;
}

type AdminTab = 'fuentes' | 'importaciones' | 'usuarios';

export const AdminModule: React.FC<AdminModuleProps> = ({
  territories,
  batches,
  syncLogs,
  dataSources,
  sourceChecks,
  onOpenImport,
  onRefresh,
}) => {
  const { user, getIdToken } = useAuth();
  const [tab, setTab] = useState<AdminTab>('fuentes');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [cronExpression, setCronExpression] = useState('0 */6 * * *');
  const [schedulerEnabled, setSchedulerEnabled] = useState(true);
  const [schedulerMsg, setSchedulerMsg] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedMsg, setSeedMsg] = useState<string | null>(null);

  useEffect(() => {
    void fetch('/api/scheduler/status')
      .then((r) => r.json())
      .then((d) => {
        if (typeof d?.cronExpression === 'string') setCronExpression(d.cronExpression);
        if (typeof d?.enabled === 'boolean') setSchedulerEnabled(d.enabled);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (tab === 'usuarios') {
      setLoadingUsers(true);
      void fetchAllUsers()
        .then(setUsers)
        .finally(() => setLoadingUsers(false));
    }
  }, [tab]);

  const handleSaveScheduler = async () => {
    setSchedulerMsg(null);
    const token = await getIdToken();
    if (!token) return;
    try {
      const resp = await fetch('/api/scheduler/configure', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ enabled: schedulerEnabled, cronExpression }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json?.error || 'Error guardando programación.');
      setSchedulerMsg(`Tarea programada actualizada (${json.cronExpression}).`);
    } catch (err) {
      setSchedulerMsg(err instanceof Error ? err.message : 'Error al configurar.');
    }
  };

  const handleManualSync = async () => {
    setSyncing(true);
    setSchedulerMsg(null);
    const token = await getIdToken();
    if (!token) return;
    try {
      const resp = await fetch('/api/sir/sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json?.error || 'No se pudo ejecutar la sincronización.');

      const results = (json.results || []) as SourceCheckResult[];
      for (const r of results) {
        await addSyncLog({
          fuente: r.nombre,
          tipoDisparo: 'manual',
          estado: r.estado,
          httpStatus: r.httpStatus,
          mensaje: r.mensaje,
          registrosExtraidos: 0,
          executedAt: r.checkedAt,
        });
        await updateDataSource(r.id, {
          ultimoEstado: r.estado,
          ultimaRevision: r.checkedAt,
        }).catch(() => {});
      }
      setSchedulerMsg(json.note || 'Verificación ejecutada y registrada en la bitácora.');
      await onRefresh();
    } catch (err) {
      setSchedulerMsg(err instanceof Error ? err.message : 'Error durante la sincronización.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSeedTerritories = async () => {
    setSeeding(true);
    setSeedMsg(null);
    try {
      const count = await seedSanIgnacioTerritories();
      setSeedMsg(`Se registró el catálogo base de ${count} establecimientos de la provincia de San Ignacio.`);
      await onRefresh();
    } catch (err) {
      setSeedMsg(err instanceof Error ? err.message : 'No se pudo cargar el padrón.');
    } finally {
      setSeeding(false);
    }
  };

  const handleRoleToggle = async (target: UserProfile, newRole: UserRole) => {
    await updateUserRole(target, newRole, target.active);
    const refreshed = await fetchAllUsers();
    setUsers(refreshed);
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-[#0F766E]">Administración y Seguridad</p>
        <h1 className="font-display text-2xl font-bold text-[#0B2545] mt-1">
          Configuración, Automatización y Usuarios
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Acceso restringido a administradores autorizados. Gestione fuentes SIR, tareas programadas, cargas manuales y permisos.
        </p>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#E9EEF4] rounded-lg">
        {(
          [
            { key: 'fuentes', label: 'Fuentes y automatización', icon: RefreshCw },
            { key: 'importaciones', label: 'Importaciones y padrón', icon: Database },
            { key: 'usuarios', label: 'Usuarios y roles', icon: Users },
          ] as Array<{ key: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === t.key ? 'bg-white text-[#0B2545] shadow-sm' : 'text-slate-600 hover:text-[#0B2545]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'fuentes' && (
        <div className="space-y-6">
          {/* Scheduler Card */}
          <section className="bg-white border border-[#DDE4EC] rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-bold text-[#0B2545]">
                  Motor de extracción y tarea programada en servidor
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Verifica periódicamente la accesibilidad de las fuentes autorizadas del SIR DIRESA Cajamarca sin almacenar credenciales en el navegador.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleManualSync()}
                disabled={syncing}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B2545] hover:bg-[#134074] rounded-lg disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Verificando...' : 'Ejecutar sincronización ahora'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-[#EDF1F5]">
              <label className="flex items-center gap-2.5 text-xs font-medium text-[#0F1E33] cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedulerEnabled}
                  onChange={(e) => setSchedulerEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-[#0B2545]"
                />
                Habilitar verificación automática
              </label>

              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Frecuencia (expresión cron)</label>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={cronExpression}
                    onChange={(e) => setCronExpression(e.target.value)}
                    className="w-full px-3 py-1.5 font-mono text-xs bg-[#FAFBFD] border border-[#CBD5E1] rounded-lg"
                  />
                </div>
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => void handleSaveScheduler()}
                  className="px-4 py-1.5 text-xs font-semibold text-[#134074] bg-[#F4F7FA] hover:bg-[#E7EEF5] border border-[#DDE4EC] rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Guardar programación
                </button>
              </div>
            </div>

            {schedulerMsg && (
              <p className="text-xs text-[#0F766E] bg-teal-50 border border-teal-200 rounded-lg px-3.5 py-2.5">
                {schedulerMsg}
              </p>
            )}
          </section>

          {/* Configured Sources */}
          <section className="bg-white border border-[#DDE4EC] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DDE4EC]">
              <h2 className="font-display text-sm font-bold text-[#0B2545]">
                Fuentes configuradas ({dataSources.length || sourceChecks.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#DDE4EC] text-slate-600 font-semibold">
                    <th className="px-6 py-3">Fuente</th>
                    <th className="px-4 py-3">URL autorizada</th>
                    <th className="px-4 py-3">Autenticación</th>
                    <th className="px-6 py-3">Último estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1F5]">
                  {(dataSources.length > 0 ? dataSources : sourceChecks.map((s) => ({
                    id: s.id,
                    nombre: s.nombre,
                    url: s.url,
                    tipo: s.tipo,
                    habilitada: true,
                    requiereAutenticacion: s.estado === 'requiere_autenticacion',
                    ultimoEstado: s.estado,
                    updatedAt: s.checkedAt,
                    updatedBy: '',
                  }))).map((ds) => (
                    <tr key={ds.id || ds.url}>
                      <td className="px-6 py-3 font-medium text-[#0F1E33]">{ds.nombre}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600 break-all">{ds.url}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {ds.requiereAutenticacion ? 'Institucional (Keycloak)' : 'Pública'}
                      </td>
                      <td className="px-6 py-3 whitespace-nowrap font-medium text-slate-700">
                        {ds.ultimoEstado || 'Pendiente'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Sync Logs */}
          <section className="bg-white border border-[#DDE4EC] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DDE4EC]">
              <h2 className="font-display text-sm font-bold text-[#0B2545]">
                Historial de actualizaciones y errores ({syncLogs.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#DDE4EC] text-slate-600 font-semibold">
                    <th className="px-6 py-3">Fecha y hora</th>
                    <th className="px-4 py-3">Fuente</th>
                    <th className="px-4 py-3">Disparo</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">HTTP</th>
                    <th className="px-6 py-3">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1F5]">
                  {syncLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-6 py-2.5 font-mono tabular-nums whitespace-nowrap">
                        {new Date(l.executedAt).toLocaleString('es-PE', { timeZone: 'America/Lima' })}
                      </td>
                      <td className="px-4 py-2.5">{l.fuente}</td>
                      <td className="px-4 py-2.5 capitalize">{l.tipoDisparo}</td>
                      <td className="px-4 py-2.5 font-semibold whitespace-nowrap">{l.estado}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{l.httpStatus || '—'}</td>
                      <td className="px-6 py-2.5 text-slate-600 max-w-md">{l.mensaje}</td>
                    </tr>
                  ))}
                  {syncLogs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                        Sin eventos de sincronización registrados todavía. Pulse "Ejecutar sincronización ahora".
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'importaciones' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-[#DDE4EC] rounded-xl p-6 space-y-3">
              <h2 className="font-display text-base font-bold text-[#0B2545]">
                Carga manual de archivos Excel / CSV
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Importe reportes oficiales descargados del SIR DIRESA Cajamarca. El servidor filtra estrictamente por <strong>SAN IGNACIO</strong> y audita duplicados e inconsistencias.
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenImport('analitico')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0B2545] hover:bg-[#134074] rounded-lg cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Importar Analítico
                </button>
                <button
                  type="button"
                  onClick={() => onOpenImport('presupuestal')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#134074] hover:bg-[#0B2545] rounded-lg cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Importar Presupuestal
                </button>
                <button
                  type="button"
                  onClick={() => onOpenImport('establecimientos')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B2545] bg-[#F4F7FA] hover:bg-[#E7EEF5] border border-[#DDE4EC] rounded-lg cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Padrón RENIPRESS
                </button>
              </div>
            </div>

            <div className="bg-white border border-[#DDE4EC] rounded-xl p-6 space-y-3">
              <h2 className="font-display text-base font-bold text-[#0B2545]">
                Padrón territorial de San Ignacio ({territories.length} IPRESS)
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Cargue el catálogo base de referencia de los 7 distritos, 7 microrredes y establecimientos de salud de la RIS San Ignacio para habilitar la validación automática de IPRESS.
              </p>
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeedTerritories()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D9488] rounded-lg disabled:opacity-60 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {seeding ? 'Registrando catálogo...' : 'Cargar padrón base San Ignacio'}
              </button>
              {seedMsg && <p className="text-xs text-[#0F766E]">{seedMsg}</p>}
            </div>
          </div>

          <section className="bg-white border border-[#DDE4EC] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DDE4EC]">
              <h2 className="font-display text-sm font-bold text-[#0B2545]">
                Historial de lotes importados ({batches.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#DDE4EC] text-slate-600 font-semibold">
                    <th className="px-6 py-3">Fecha</th>
                    <th className="px-4 py-3">Archivo</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">San Ignacio</th>
                    <th className="px-4 py-3 text-right">Descartadas</th>
                    <th className="px-4 py-3 text-right">Duplicadas</th>
                    <th className="px-6 py-3 text-right">Calidad %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1F5]">
                  {batches.map((b) => (
                    <tr key={b.id}>
                      <td className="px-6 py-2.5 font-mono tabular-nums whitespace-nowrap">
                        {new Date(b.createdAt).toLocaleString('es-PE', { timeZone: 'America/Lima' })}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-[#0F1E33]">{b.nombreArchivo}</td>
                      <td className="px-4 py-2.5 capitalize">{b.tipo}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{b.totalFilas}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#166534] font-semibold">{b.filasValidas}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#991B1B]">{b.filasDescartadasOtrasProvincias}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#92400E]">{b.filasDuplicadas}</td>
                      <td className="px-6 py-2.5 text-right font-mono tabular-nums font-semibold text-[#0F766E]">
                        {b.porcentajeCalidad.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                  {batches.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-6 py-8 text-center text-slate-500">
                        Aún no se ha importado ningún archivo.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'usuarios' && (
        <section className="bg-white border border-[#DDE4EC] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#DDE4EC] flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#0B2545]">
              Gestión de usuarios y permisos ({users.length})
            </h2>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <AlertTriangle className="w-3.5 h-3.5 text-[#D97706]" />
              Solo administradores pueden modificar roles
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#DDE4EC] text-slate-600 font-semibold">
                  <th className="px-6 py-3">Usuario</th>
                  <th className="px-4 py-3">Correo institucional</th>
                  <th className="px-4 py-3">Rol actual</th>
                  <th className="px-6 py-3 text-right">Asignación de rol</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF1F5]">
                {loadingUsers && (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-slate-500">
                      Cargando usuarios...
                    </td>
                  </tr>
                )}
                {!loadingUsers &&
                  users.map((u) => {
                    const isSelf = u.uid === user?.uid;
                    return (
                      <tr key={u.uid}>
                        <td className="px-6 py-3 font-medium text-[#0F1E33]">{u.displayName}</td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-600">{u.email}</td>
                        <td className="px-4 py-3 font-semibold text-[#0B2545]">
                          {u.role === 'admin' ? 'Administrador' : 'Consulta'}
                        </td>
                        <td className="px-6 py-3 text-right">
                          {isSelf ? (
                            <span className="text-[11px] text-slate-400">Sesión actual</span>
                          ) : (
                            <select
                              value={u.role}
                              onChange={(e) => void handleRoleToggle(u, e.target.value as UserRole)}
                              className="px-2.5 py-1 text-xs border border-[#CBD5E1] rounded-md bg-white"
                            >
                              <option value="consulta">Consulta</option>
                              <option value="admin">Administrador</option>
                            </select>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
