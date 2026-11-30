import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshCw,
  Users,
  Vote,
  CalendarDays,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import {
  AcessoGestaoPessoasCard,
  GESTAO_PESSOAS_AUTH_KEY,
} from './AcessoGestaoPessoasCard';
import { GestaoPessoasOverview } from './GestaoPessoasOverview';
import { FolgasTreView } from './FolgasTreView';
import { FolgasDrhView } from './FolgasDrhView';
import { ServidorDrawer } from './ServidorDrawer';
import { fetchGestaoPessoasData } from '../../services/pessoasService';
import type { GestaoPessoasDataset, ServidorUnificado } from '../../types/gestaoPessoas';

type PessoasTab = 'geral' | 'tre' | 'drh';

interface GestaoPessoasModuleProps {
  isAuthorized?: boolean;
  onAuthorized?: () => void;
}

function formatHourMinute(timestamp?: number): string {
  if (!timestamp) return '--:--';
  const d = new Date(timestamp);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const GestaoPessoasModule: React.FC<GestaoPessoasModuleProps> = ({
  isAuthorized: propIsAuthorized,
  onAuthorized: propOnAuthorized,
}) => {
  const getSessionAuth = (): boolean => {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        return sessionStorage.getItem(GESTAO_PESSOAS_AUTH_KEY) === 'true';
      }
    } catch {
      // Ignore
    }
    return false;
  };

  const [internalAuthorized, setInternalAuthorized] = useState<boolean>(() =>
    getSessionAuth()
  );

  const isAuthorized = Boolean(
    propIsAuthorized || internalAuthorized || getSessionAuth()
  );

  useEffect(() => {
    if (getSessionAuth()) {
      if (!internalAuthorized) {
        setInternalAuthorized(true);
      }
      if (!propIsAuthorized) {
        propOnAuthorized?.();
      }
    }
  }, [internalAuthorized, propIsAuthorized, propOnAuthorized]);

  const handleAuthorized = useCallback(() => {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        sessionStorage.setItem(GESTAO_PESSOAS_AUTH_KEY, 'true');
      }
    } catch {
      // Ignore
    }
    setInternalAuthorized(true);
    propOnAuthorized?.();
  }, [propOnAuthorized]);

  const [activeTab, setActiveTab] = useState<PessoasTab>('geral');
  const [dataset, setDataset] = useState<GestaoPessoasDataset | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [selectedServidor, setSelectedServidor] = useState<ServidorUnificado | null>(
    null
  );

  const loadData = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }

    try {
      const result = await fetchGestaoPessoasData(forceRefresh);
      setDataset(result);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthorized && !dataset) {
      loadData(false);
    }
  }, [isAuthorized, dataset, loadData]);

  const servidoresByBt = useMemo(() => {
    const map = new Map<string, ServidorUnificado>();
    if (!dataset) return map;
    for (const srv of dataset.servidores) {
      if (srv.bt) {
        map.set(srv.bt, srv);
      }
    }
    return map;
  }, [dataset]);

  const servidoresById = useMemo(() => {
    const map = new Map<string, ServidorUnificado>();
    if (!dataset) return map;
    for (const srv of dataset.servidores) {
      map.set(srv.id, srv);
    }
    return map;
  }, [dataset]);

  if (!isAuthorized) {
    return <AcessoGestaoPessoasCard onAuthorized={handleAuthorized} />;
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-4 sm:space-y-5 animate-fadeIn">
      {/* Cabeçalho do Módulo */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight uppercase">
                Gestão de Pessoas
              </h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-600 border border-slate-200">
                <ShieldCheck className="w-3 h-3 text-slate-500" />
                Somente leitura
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 leading-normal">
              Consulta integrada de folgas TRE e DRH da equipe.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <span className="text-[11px] font-medium text-slate-500">
              Última atualização: {formatHourMinute(dataset?.updatedAt)}
            </span>
            <button
              type="button"
              onClick={() => loadData(true)}
              disabled={isRefreshing || isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white transition-colors shadow-2xs cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
              />
              {isRefreshing ? 'Atualizando...' : 'Atualizar dados'}
            </button>
          </div>
        </div>

        {/* Subnavegação: Visão Geral | Folgas TRE | Folgas DRH */}
        <div className="pt-2 border-t border-slate-100 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'geral', label: 'Visão Geral', icon: Users },
              { id: 'tre', label: 'Folgas TRE', icon: Vote },
              { id: 'drh', label: 'Folgas DRH', icon: CalendarDays },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer border ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Avisos de falha independente das fontes */}
      {dataset && (!dataset.treStatus.ok || !dataset.drhStatus.ok) && (
        <div className="space-y-2">
          {!dataset.treStatus.ok && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>Fonte Folgas TRE indisponível no momento:</strong>{' '}
                {dataset.treStatus.errorMessage || 'Falha na consulta.'} Os dados de
                Folgas DRH permanecem disponíveis.
              </div>
            </div>
          )}
          {!dataset.drhStatus.ok && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>Fonte Folgas DRH indisponível no momento:</strong>{' '}
                {dataset.drhStatus.errorMessage || 'Falha na consulta.'} Os dados de
                Folgas TRE permanecem disponíveis.
              </div>
            </div>
          )}
        </div>
      )}

      {/* Skeleton de carregamento consistente */}
      {isLoading && !dataset ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 animate-pulse"
              >
                <div className="h-3 w-24 bg-slate-200 rounded" />
                <div className="h-7 w-12 bg-slate-200 rounded" />
                <div className="h-2.5 w-28 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 animate-pulse">
            <div className="h-9 bg-slate-100 rounded-xl" />
            {[1, 2, 3, 4, 5].map((r) => (
              <div key={r} className="h-10 bg-slate-100/80 rounded-lg" />
            ))}
          </div>
        </div>
      ) : dataset ? (
        <>
          {activeTab === 'geral' && (
            <GestaoPessoasOverview
              servidores={dataset.servidores}
              cicloDrhVigenteLabel={dataset.ciclosDrhDisponiveis[0]}
              onSelectServidor={setSelectedServidor}
            />
          )}

          {activeTab === 'tre' && (
            <FolgasTreView
              registros={dataset.treRegistros}
              eleicoesDisponiveis={dataset.eleicoesTreDisponiveis}
              servidoresByBt={servidoresByBt}
              onSelectServidor={setSelectedServidor}
            />
          )}

          {activeTab === 'drh' && (
            <FolgasDrhView
              drhServidores={dataset.drhServidores}
              ciclosDisponiveis={dataset.ciclosDrhDisponiveis}
              servidoresById={servidoresById}
              onSelectServidor={setSelectedServidor}
            />
          )}
        </>
      ) : null}

      {/* Ficha Individual do Servidor */}
      <ServidorDrawer
        servidor={selectedServidor}
        onClose={() => setSelectedServidor(null)}
      />
    </div>
  );
};
