import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshCw,
  CalendarDays,
  UserSearch,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Info,
  ExternalLink,
} from 'lucide-react';
import { RegimeHibridoMonthlyGrid } from './RegimeHibridoMonthlyGrid';
import { RegimeHibridoDayDrawer } from './RegimeHibridoDayDrawer';
import { RegimeHibridoServidorView } from './RegimeHibridoServidorView';
import { fetchRegimeHibridoData } from '../../services/regimeHibridoService';
import type {
  RegimeHibridoDataset,
  RegimeHibridoDia,
} from '../../types/regimeHibrido';

type HibridoTab = 'calendario' | 'servidor';

const MONTH_NAMES_PT = [
  'JANEIRO',
  'FEVEREIRO',
  'MARÇO',
  'ABRIL',
  'MAIO',
  'JUNHO',
  'JULHO',
  'AGOSTO',
  'SETEMBRO',
  'OUTUBRO',
  'NOVEMBRO',
  'DEZEMBRO',
];

function formatMesAnoLabel(mesAnoKey: string): string {
  const [yStr, mStr] = mesAnoKey.split('-');
  const m = parseInt(mStr, 10);
  const name = MONTH_NAMES_PT[m - 1] || mStr;
  return `${name} ${yStr}`;
}

function formatHourMinute(timestamp?: number): string {
  if (!timestamp) return '--:--';
  const d = new Date(timestamp);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function getCurrentMesAnoKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export const RegimeHibridoModule: React.FC = () => {
  const [activeTab, setActiveTab] = useState<HibridoTab>('calendario');
  const [dataset, setDataset] = useState<RegimeHibridoDataset | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedMesAno, setSelectedMesAno] = useState<string>('');
  const [hojeNotice, setHojeNotice] = useState<string | null>(null);
  const [selectedDia, setSelectedDia] = useState<RegimeHibridoDia | null>(null);

  const resolveInitialMesAno = useCallback((ds: RegimeHibridoDataset): string => {
    const todayMes = getCurrentMesAnoKey();
    if (ds.mesesComLancamentos.includes(todayMes)) {
      return todayMes;
    }
    return ds.mesesComLancamentos[0] || ds.mesesDisponiveis[0] || '';
  }, []);

  const loadData = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      try {
        const result = await fetchRegimeHibridoData(forceRefresh);
        setDataset(result);
        setSelectedMesAno((prev) => {
          if (prev && result.mesesDisponiveis.includes(prev)) {
            return prev;
          }
          return resolveInitialMesAno(result);
        });
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [resolveInitialMesAno]
  );

  useEffect(() => {
    if (!dataset) {
      loadData(false);
    }
  }, [dataset, loadData]);

  const mesesDisponiveis = useMemo(
    () => dataset?.mesesDisponiveis || [],
    [dataset]
  );

  const currentMonthIndex = useMemo(() => {
    if (!selectedMesAno) return -1;
    return mesesDisponiveis.indexOf(selectedMesAno);
  }, [mesesDisponiveis, selectedMesAno]);

  const handlePrevMonth = () => {
    if (currentMonthIndex > 0) {
      setSelectedMesAno(mesesDisponiveis[currentMonthIndex - 1]);
      setHojeNotice(null);
    }
  };

  const handleNextMonth = () => {
    if (
      currentMonthIndex !== -1 &&
      currentMonthIndex < mesesDisponiveis.length - 1
    ) {
      setSelectedMesAno(mesesDisponiveis[currentMonthIndex + 1]);
      setHojeNotice(null);
    }
  };

  const handleGoHoje = () => {
    if (!dataset) return;
    const todayMes = getCurrentMesAnoKey();
    if (dataset.mesesComLancamentos.includes(todayMes)) {
      setSelectedMesAno(todayMes);
      setHojeNotice(null);
    } else {
      setHojeNotice('Não há programação publicada para este mês.');
    }
  };

  const isSchemaError = dataset?.status.errorType === 'schema';

  return (
    <div className="max-w-[1500px] mx-auto px-4 sm:px-6 py-4 sm:py-5 space-y-3 animate-fadeIn">
      {/* Cabeçalho do Módulo */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:px-4 sm:py-3 shadow-2xs space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
            <h1 className="m-0 leading-none inline-flex">
              <a
                href="https://docs.google.com/spreadsheets/d/1K34RcjqKS_vEu1gcorTHe8t62YCQD4eZrxl9gao3a5Q/edit?usp=sharing"
                target="_blank"
                rel="noopener noreferrer"
                title="Abrir planilha de Regime Híbrido"
                className="inline-flex items-center justify-center gap-3 px-[22px] py-2.5 rounded-xl text-[18.5px] leading-tight font-bold uppercase tracking-wide bg-emerald-700 hover:bg-emerald-800 text-white shadow-2xs transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>REGIME HÍBRIDO</span>
                <ExternalLink className="w-[22px] h-[22px] shrink-0" />
              </a>
            </h1>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#FEF2F2] text-[#DC7777] border border-[#FECACA]">
              <ShieldCheck className="w-3 h-3 text-[#DC7777]" />
              APENAS CONSULTA
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <span className="text-[11px] font-medium text-slate-500 tabular-nums">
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

        {/* Subnavegação + Controle Mensal */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveTab('calendario')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer border ${
                activeTab === 'calendario'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Escala Mensal
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('servidor')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer border ${
                activeTab === 'servidor'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <UserSearch className="w-3.5 h-3.5" />
              Por Servidor
            </button>
          </div>

          {/* Seletor de Mês: [ < ] [ MÊS/ANO ] [ > ] [ HOJE ] */}
          {mesesDisponiveis.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handlePrevMonth}
                disabled={currentMonthIndex <= 0}
                className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 cursor-pointer"
                aria-label="Mês anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <select
                value={selectedMesAno}
                onChange={(e) => {
                  setSelectedMesAno(e.target.value);
                  setHojeNotice(null);
                }}
                aria-label="Selecionar mês e ano"
                className="px-4 py-2 rounded-xl border-2 border-slate-900 bg-slate-900 text-white text-sm sm:text-base font-black uppercase tracking-wider shadow-xs outline-none focus:ring-2 focus:ring-slate-400 cursor-pointer"
              >
                {mesesDisponiveis.map((mKey) => (
                  <option
                    key={mKey}
                    value={mKey}
                    className="bg-white text-slate-900 font-bold"
                  >
                    {formatMesAnoLabel(mKey)}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleNextMonth}
                disabled={
                  currentMonthIndex === -1 ||
                  currentMonthIndex >= mesesDisponiveis.length - 1
                }
                className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 cursor-pointer"
                aria-label="Próximo mês"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleGoHoje}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Hoje
              </button>
            </div>
          )}
        </div>

        {hojeNotice && (
          <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
            <Info className="w-4 h-4 text-slate-400 shrink-0" />
            <span>{hojeNotice}</span>
          </div>
        )}
      </div>

      {/* Erro de estrutura ou rede */}
      {dataset && !dataset.status.ok && (
        <div
          className={`p-3.5 rounded-xl flex items-start gap-2.5 text-xs border ${
            isSchemaError
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {isSchemaError ? (
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div>
            <strong className="font-bold">
              {isSchemaError
                ? 'Estrutura incompatível na planilha:'
                : 'Planilha temporariamente indisponível:'}
            </strong>{' '}
            {dataset.status.errorMessage ||
              'Não foi possível carregar os dados do Regime Híbrido.'}
          </div>
        </div>
      )}

      {/* Skeleton de carregamento */}
      {isLoading && !dataset ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 animate-pulse">
          <div className="h-9 bg-slate-100 rounded-xl" />
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 14 }).map((_, i) => (
              <div key={i} className="h-20 bg-slate-100/80 rounded-lg" />
            ))}
          </div>
        </div>
      ) : dataset && dataset.status.ok ? (
        <>
          {activeTab === 'calendario' && (
            <RegimeHibridoMonthlyGrid
              dataset={dataset}
              selectedMesAno={selectedMesAno}
              onSelectDay={setSelectedDia}
            />
          )}

          {activeTab === 'servidor' && (
            <RegimeHibridoServidorView
              servidores={dataset.servidores}
              selectedMesAno={selectedMesAno}
              mesLabel={formatMesAnoLabel(selectedMesAno)}
              legendasMap={dataset.legendasMap}
              equipesDisponiveis={dataset.equipesDisponiveis}
            />
          )}

          {/* Legenda dinâmica lida da planilha */}
          {dataset.legendas.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 shadow-2xs space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Legenda oficial da planilha
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600">
                {dataset.legendas.map((leg) => (
                  <span key={leg.codigo} className="inline-flex items-baseline gap-1">
                    <strong className="font-mono text-slate-900">
                      {leg.codigo}
                    </strong>
                    <span aria-hidden="true">·</span>
                    <span>{leg.descricao}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      ) : null}

      {/* Detalhe do Dia */}
      <RegimeHibridoDayDrawer
        dia={selectedDia}
        servidores={dataset?.servidores || []}
        legendasMap={dataset?.legendasMap || {}}
        onClose={() => setSelectedDia(null)}
      />
    </div>
  );
};
