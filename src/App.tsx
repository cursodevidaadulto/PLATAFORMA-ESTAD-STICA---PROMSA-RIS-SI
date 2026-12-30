/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { LayoutShell } from './components/LayoutShell';
import { DataImportDrawer } from './components/DataImportDrawer';
import {
  fetchBudgetRecords,
  fetchDataSources,
  fetchImportBatches,
  fetchPromsaRecords,
  fetchQualityAudits,
  fetchQualityObservations,
  fetchSyncLogs,
  fetchTerritories,
  initializeDefaultDataSources,
} from './services/promsaService';
import type {
  BudgetRecord,
  DataSource,
  ImportBatch,
  LiveSanIgnacioDataset,
  ModuleKey,
  PromsaRecord,
  QualityAudit,
  QualityObservation,
  SourceCheckResult,
  SyncLog,
  Territory,
} from './types/promsa';

// Lazy load independent modules for fast initial paint and modular scalability
const AnalyticalReportModule = React.lazy(() =>
  import('./components/AnalyticalReportModule').then((m) => ({
    default: m.AnalyticalReportModule,
  }))
);
const QualityControlModule = React.lazy(() =>
  import('./components/QualityControlModule').then((m) => ({
    default: m.QualityControlModule,
  }))
);
const BudgetProgramsModule = React.lazy(() =>
  import('./components/BudgetProgramsModule').then((m) => ({
    default: m.BudgetProgramsModule,
  }))
);
const PromoAssistantModule = React.lazy(() =>
  import('./components/PromoAssistantModule').then((m) => ({
    default: m.PromoAssistantModule,
  }))
);
const AdminModule = React.lazy(() =>
  import('./components/AdminModule').then((m) => ({
    default: m.AdminModule,
  }))
);

function ModuleSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Cargando módulo">
      <div className="h-8 w-72 bg-slate-200 rounded-lg" />
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="h-24 bg-white border border-[#DDE4EC] rounded-xl" />
        <div className="h-24 bg-white border border-[#DDE4EC] rounded-xl" />
        <div className="h-24 bg-white border border-[#DDE4EC] rounded-xl" />
        <div className="h-24 bg-white border border-[#DDE4EC] rounded-xl" />
      </div>
      <div className="h-80 bg-white border border-[#DDE4EC] rounded-xl" />
    </div>
  );
}

const AuthenticatedWorkspace: React.FC = () => {
  const { user, isAdmin, authReady } = useAuth();
  const [activeModule, setActiveModule] = useState<ModuleKey>('analitico');
  const [loadingData, setLoadingData] = useState(false);

  const [territories, setTerritories] = useState<Territory[]>([]);
  const [dbPromsaRecords, setDbPromsaRecords] = useState<PromsaRecord[]>([]);
  const [dbBudgetRecords, setDbBudgetRecords] = useState<BudgetRecord[]>([]);
  const [liveDataset, setLiveDataset] = useState<LiveSanIgnacioDataset | null>(null);
  const [loadingLive, setLoadingLive] = useState(false);
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [audits, setAudits] = useState<QualityAudit[]>([]);
  const [observations, setObservations] = useState<QualityObservation[]>([]);
  const [syncLogs, setSyncLogs] = useState<SyncLog[]>([]);
  const [dataSources, setDataSources] = useState<DataSource[]>([]);

  const [sourceChecks, setSourceChecks] = useState<SourceCheckResult[]>([]);
  const [checkingSources, setCheckingSources] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importTipo, setImportTipo] = useState<'analitico' | 'presupuestal' | 'establecimientos'>('analitico');

  const fetchLiveSanIgnacio = useCallback(async (force = false) => {
    setLoadingLive(true);
    try {
      const resp = await fetch(`/api/sir/live-san-ignacio${force ? '?refresh=1' : ''}`);
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json?.error || 'No se pudo obtener datos en vivo del SIR.');
      }
      setLiveDataset(json as LiveSanIgnacioDataset);
    } catch {
      // Transient fetch error handled gracefully on module level
    } finally {
      setLoadingLive(false);
    }
  }, []);

  const checkExternalSources = useCallback(async () => {
    setCheckingSources(true);
    try {
      const resp = await fetch('/api/sir/status');
      if (resp.ok) {
        const json = await resp.json();
        if (Array.isArray(json.sources)) {
          setSourceChecks(json.sources as SourceCheckResult[]);
        }
      }
    } catch {
      // Keep previous status if probe fails transiently
    } finally {
      setCheckingSources(false);
    }
  }, []);

  const loadAllData = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      const [terr, promsa, budget, bat, aud, obs, logs, srcs] = await Promise.all([
        fetchTerritories(),
        fetchPromsaRecords(),
        fetchBudgetRecords(),
        fetchImportBatches(),
        fetchQualityAudits(),
        fetchQualityObservations(),
        fetchSyncLogs(),
        fetchDataSources(),
      ]);
      setTerritories(terr);
      setDbPromsaRecords(promsa);
      setDbBudgetRecords(budget);
      setBatches(bat);
      setAudits(aud);
      setObservations(obs);
      setSyncLogs(logs);
      if (srcs.length === 0 && isAdmin) {
        await initializeDefaultDataSources().catch(() => {});
        const reloaded = await fetchDataSources().catch(() => []);
        setDataSources(reloaded);
      } else {
        setDataSources(srcs);
      }
    } finally {
      setLoadingData(false);
    }
  }, [user, isAdmin]);

  useEffect(() => {
    if (authReady && user) {
      void loadAllData();
      void checkExternalSources();
      void fetchLiveSanIgnacio(false);
    }
  }, [authReady, user, loadAllData, checkExternalSources, fetchLiveSanIgnacio]);

  // Merge Firestore manual records + live official SIR San Ignacio records (deduplicated by recordHash)
  const promsaRecords = React.useMemo(() => {
    const map = new Map<string, PromsaRecord>();
    for (const r of liveDataset?.promsaRecords || []) map.set(r.recordHash, r);
    for (const r of dbPromsaRecords) map.set(r.recordHash, r);
    return Array.from(map.values()).sort(
      (a, b) => b.periodoKey.localeCompare(a.periodoKey) || a.distrito.localeCompare(b.distrito)
    );
  }, [liveDataset, dbPromsaRecords]);

  const budgetRecords = React.useMemo(() => {
    const map = new Map<string, BudgetRecord>();
    for (const r of liveDataset?.budgetRecords || []) map.set(r.recordHash, r);
    for (const r of dbBudgetRecords) map.set(r.recordHash, r);
    return Array.from(map.values()).sort(
      (a, b) => b.periodoKey.localeCompare(a.periodoKey) || a.programaCodigo.localeCompare(b.programaCodigo)
    );
  }, [liveDataset, dbBudgetRecords]);

  // Redirect non-admins if somehow on admin tab
  useEffect(() => {
    if (activeModule === 'administracion' && !isAdmin) {
      setActiveModule('analitico');
    }
  }, [activeModule, isAdmin]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7FA]">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-[#0B2545] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-600">
            Iniciando PLATAFORMA ESTADÍSTICA - PROMSA RIS SI...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  const lastUpdatedAt =
    liveDataset?.sirUpdatedAt ||
    batches[0]?.createdAt ||
    syncLogs[0]?.executedAt ||
    audits[0]?.executedAt ||
    null;

  const openImport = (tipo: 'analitico' | 'presupuestal' | 'establecimientos') => {
    setImportTipo(tipo);
    setImportOpen(true);
  };

  return (
    <LayoutShell
      activeModule={activeModule}
      onSelectModule={setActiveModule}
      lastUpdatedAt={lastUpdatedAt}
      onRefreshAll={() => {
        void loadAllData();
        void checkExternalSources();
        void fetchLiveSanIgnacio(true);
      }}
      refreshing={loadingData || checkingSources || loadingLive}
    >
      <Suspense fallback={<ModuleSkeleton />}>
        {activeModule === 'analitico' && (
          <AnalyticalReportModule
            records={promsaRecords}
            territories={territories}
            isAdmin={isAdmin}
            onOpenImport={() => openImport('analitico')}
            sirUpdatedAt={liveDataset?.sirUpdatedAt ?? null}
            catalogoFechaActualizacion={liveDataset?.catalogoFechaActualizacion ?? null}
            onOpenQualityTab={() => setActiveModule('calidad')}
          />
        )}

        {activeModule === 'calidad' && (
          <QualityControlModule
            promsaRecords={promsaRecords}
            budgetRecords={budgetRecords}
            territories={territories}
            audits={audits}
            observations={observations}
            isAdmin={isAdmin}
            onRefresh={loadAllData}
          />
        )}

        {activeModule === 'presupuestal' && (
          <BudgetProgramsModule
            records={budgetRecords}
            territories={territories}
            isAdmin={isAdmin}
            onOpenImport={() => openImport('presupuestal')}
            livePrograms={liveDataset?.programs ?? []}
            sirUpdatedAt={liveDataset?.sirUpdatedAt ?? null}
          />
        )}

        {activeModule === 'asistente' && (
          <PromoAssistantModule
            sourceStatus={sourceChecks.find((s) => s.tipo === 'asistente')}
            onRecheck={() => void checkExternalSources()}
            checking={checkingSources}
          />
        )}

        {activeModule === 'administracion' && isAdmin && (
          <AdminModule
            territories={territories}
            batches={batches}
            syncLogs={syncLogs}
            dataSources={dataSources}
            sourceChecks={sourceChecks}
            onOpenImport={openImport}
            onRefresh={loadAllData}
          />
        )}
      </Suspense>

      {isAdmin && (
        <DataImportDrawer
          open={importOpen}
          defaultTipo={importTipo}
          territories={territories}
          onClose={() => setImportOpen(false)}
          onSuccess={loadAllData}
        />
      )}
    </LayoutShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AuthenticatedWorkspace />
      </AuthProvider>
    </ErrorBoundary>
  );
}
