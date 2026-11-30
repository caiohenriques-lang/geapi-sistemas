import React, { useMemo, useState } from 'react';
import { Search, X, AlertTriangle, Info } from 'lucide-react';
import type {
  RegimeHibridoDataset,
  RegimeHibridoDia,
  RegimeHibridoServidor,
} from '../../types/regimeHibrido';
import { normalizeText } from '../../services/regimeHibridoService';
import {
  getRegimeHibridoGrupo,
  getServidorDisplayPlacement,
  REGIME_HIBRIDO_GROUP_FILTER_OPTIONS,
  REGIME_HIBRIDO_GROUPS,
  sortServidoresEscalaMensal,
  type RegimeHibridoGrupoKey,
} from './regimeHibridoGroups';

interface RegimeHibridoMonthlyGridProps {
  dataset: RegimeHibridoDataset;
  selectedMesAno: string; // YYYY-MM
  onSelectDay: (dia: RegimeHibridoDia) => void;
}

const WEEKDAYS_ABBR = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];

const PT_CONNECTORS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);

interface MonthDayColumn {
  dateIso: string;
  dayNumber: string;
  dataDisplay: string;
  diaSemana: number;
  weekdayAbbr: string;
  isWeekend: boolean;
  isToday: boolean;
}

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildMonthDays(mesAnoKey: string): MonthDayColumn[] {
  const [yStr, mStr] = mesAnoKey.split('-');
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);
  if (!year || !month) return [];

  const daysInMonth = new Date(year, month, 0).getDate();
  const todayIso = getTodayIsoLocal();
  const cols: MonthDayColumn[] = [];

  for (let d = 1; d <= daysInMonth; d++) {
    const mm = String(month).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    const dateIso = `${year}-${mm}-${dd}`;
    const dow = new Date(year, month - 1, d).getDay();

    cols.push({
      dateIso,
      dayNumber: dd,
      dataDisplay: `${dd}/${mm}/${year}`,
      diaSemana: dow,
      weekdayAbbr: WEEKDAYS_ABBR[dow] || '',
      isWeekend: dow === 0 || dow === 6,
      isToday: dateIso === todayIso,
    });
  }

  return cols;
}

/**
 * Gera rótulos compactos dinâmicos para a coluna SERVIDOR:
 * - Usa somente o primeiro nome quando único no conjunto.
 * - Quando há repetição do primeiro nome, acrescenta a inicial (ou trecho mínimo)
 *   do primeiro sobrenome/nome complementar significativo até distinguir todos os servidores.
 */
export function buildCompactServerNamesMap(
  servidores: RegimeHibridoServidor[]
): Map<string, string> {
  const result = new Map<string, string>();
  const groupsByFirstNorm = new Map<
    string,
    Array<{ id: string; rawTokens: string[]; sigTokens: string[] }>
  >();

  for (const srv of servidores) {
    const rawTokens = srv.nomeExibicao
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const firstRaw = rawTokens[0] || srv.nomeExibicao;
    const firstNorm = normalizeText(firstRaw);

    const restTokens = rawTokens.slice(1);
    const significant = restTokens.filter(
      (t) => !PT_CONNECTORS.has(normalizeText(t))
    );
    const sigTokens = significant.length > 0 ? significant : restTokens;

    if (!groupsByFirstNorm.has(firstNorm)) {
      groupsByFirstNorm.set(firstNorm, []);
    }
    groupsByFirstNorm.get(firstNorm)!.push({
      id: srv.idInterno,
      rawTokens,
      sigTokens,
    });
  }

  for (const entries of groupsByFirstNorm.values()) {
    if (entries.length === 1) {
      const only = entries[0];
      result.set(only.id, only.rawTokens[0] || '');
      continue;
    }

    // Passo 1: tentar PrimeiroNome + Inicial. (ex: VÂNIA D., VÂNIA J., FLÁVIO O., FLÁVIO A.)
    const candidateStep1 = new Map<string, string>();
    const countsStep1 = new Map<string, number>();

    for (const entry of entries) {
      const first = entry.rawTokens[0] || '';
      const nextSig = entry.sigTokens[0];
      const label = nextSig ? `${first} ${nextSig.charAt(0)}.` : first;
      const norm = normalizeText(label);
      candidateStep1.set(entry.id, label);
      countsStep1.set(norm, (countsStep1.get(norm) || 0) + 1);
    }

    for (const entry of entries) {
      const label1 = candidateStep1.get(entry.id)!;
      if ((countsStep1.get(normalizeText(label1)) || 0) === 1) {
        result.set(entry.id, label1);
        continue;
      }

      // Passo 2: desempate progressivo usando sobrenome completo ou próximo token
      const first = entry.rawTokens[0] || '';
      const nextSig = entry.sigTokens[0];
      const secondSig = entry.sigTokens[1];
      const fallback2 = secondSig
        ? `${first} ${nextSig?.charAt(0) || ''}. ${secondSig.charAt(0)}.`
        : nextSig
        ? `${first} ${nextSig}`
        : entry.rawTokens.join(' ');
      result.set(entry.id, fallback2);
    }
  }

  return result;
}

function getMatrixCodeStyle(codigo: string, isKnown: boolean): string {
  const upper = codigo.toUpperCase();
  if (!isKnown) {
    return 'bg-slate-100 text-slate-800 border border-dashed border-slate-400 font-bold';
  }
  switch (upper) {
    case 'PR':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200/90 font-semibold';
    case 'HO':
      return 'bg-slate-200/85 text-slate-800 border border-slate-300 font-bold';
    case 'FE':
      return 'bg-rose-100/90 text-rose-900 border border-rose-200 font-bold';
    case 'FR':
      return 'bg-amber-200/80 text-amber-950 border border-amber-300 font-bold';
    case 'PF':
      return 'bg-orange-100 text-orange-900 border border-orange-300 font-bold';
    case 'TRE':
      return 'bg-white text-slate-900 border-2 border-slate-700 font-black shadow-2xs';
    case 'AT':
      return 'bg-pink-100 text-pink-900 border border-pink-300 font-bold';
    case 'DRH':
      return 'bg-sky-100 text-sky-900 border border-sky-300 font-bold';
    case 'PL':
      return 'bg-purple-100 text-purple-900 border border-purple-300 font-bold';
    case 'CG':
      return 'bg-indigo-100 text-indigo-900 border border-indigo-300 font-bold';
    case 'FO':
      return 'bg-cyan-100 text-cyan-900 border border-cyan-300 font-bold';
    case 'OP':
      return 'bg-amber-100 text-amber-900 border border-amber-300 font-bold';
    case 'FPL':
      return 'bg-violet-100 text-violet-900 border border-violet-300 font-bold';
    case 'CO':
      return 'bg-fuchsia-100 text-fuchsia-900 border border-fuchsia-300 font-bold';
    default:
      return 'bg-slate-100 text-slate-800 border border-slate-300 font-bold';
  }
}

function buildServerTooltip(
  srv: RegimeHibridoServidor,
  grupo: { key: RegimeHibridoGrupoKey; label: string }
): string {
  const lines = [
    srv.nomeExibicao,
    srv.bt ? `BT ${srv.bt}` : 'SEM BT',
    srv.equipe,
  ];
  if (grupo.key !== 'outros') {
    lines.push(grupo.label);
  }
  return lines.join('\n');
}

function buildCellTooltip(
  srv: RegimeHibridoServidor,
  grupoLabel: string,
  day: MonthDayColumn,
  codigo: string,
  descricao?: string
): string {
  const btLine = srv.bt ? `BT ${srv.bt}` : 'SEM BT';
  const descLine = descricao
    ? `${codigo} — ${descricao}`
    : `${codigo} — Código sem definição na legenda da planilha`;

  return `${srv.nomeExibicao}\n${btLine}\n${srv.equipe} • ${grupoLabel}\n${day.dataDisplay}\n${descLine}`;
}

export const RegimeHibridoMonthlyGrid: React.FC<
  RegimeHibridoMonthlyGridProps
> = ({ dataset, selectedMesAno, onSelectDay }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [equipeFilter, setEquipeFilter] = useState('todas');
  const [grupoFilter, setGrupoFilter] = useState<
    'todos' | RegimeHibridoGrupoKey
  >('todos');
  const [situacaoFilter, setSituacaoFilter] = useState('todas');

  const monthDays = useMemo(
    () => buildMonthDays(selectedMesAno),
    [selectedMesAno]
  );

  const monthHasEntries = useMemo(() => {
    return monthDays.some(
      (d) => (dataset.diasByIso[d.dateIso]?.totalComLancamento || 0) > 0
    );
  }, [monthDays, dataset.diasByIso]);

  const codigosNoMes = useMemo(() => {
    const counts = new Set<string>();
    for (const day of monthDays) {
      const dia = dataset.diasByIso[day.dateIso];
      if (!dia) continue;
      for (const cod of Object.keys(dia.contagemPorCodigo)) {
        counts.add(cod);
      }
    }
    return Array.from(counts).sort((a, b) => {
      if (a === 'PR' && b !== 'PR') return -1;
      if (b === 'PR' && a !== 'PR') return 1;
      return a.localeCompare(b, 'pt-BR');
    });
  }, [monthDays, dataset.diasByIso]);

  const effectiveSituacaoFilter =
    situacaoFilter === 'todas' || codigosNoMes.includes(situacaoFilter)
      ? situacaoFilter
      : 'todas';

  const orderedServidores = useMemo(
    () => sortServidoresEscalaMensal(dataset.servidores),
    [dataset.servidores]
  );

  const compactNamesMap = useMemo(
    () => buildCompactServerNamesMap(orderedServidores),
    [orderedServidores]
  );

  const serverPlacementMap = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof getServidorDisplayPlacement>
    >();
    for (const srv of orderedServidores) {
      map.set(srv.idInterno, getServidorDisplayPlacement(srv));
    }
    return map;
  }, [orderedServidores]);

  const serverGroupMap = useMemo(() => {
    const map = new Map<
      string,
      { key: RegimeHibridoGrupoKey; label: string }
    >();
    for (const srv of orderedServidores) {
      map.set(srv.idInterno, getRegimeHibridoGrupo(srv));
    }
    return map;
  }, [orderedServidores]);

  const filteredServidores = useMemo(() => {
    const q = normalizeText(searchTerm);

    return orderedServidores.filter((srv) => {
      if (equipeFilter !== 'todas' && srv.equipeFiltro !== equipeFilter) {
        return false;
      }

      if (grupoFilter !== 'todos') {
        const srvGroup = serverGroupMap.get(srv.idInterno);
        if (!srvGroup || srvGroup.key !== grupoFilter) {
          return false;
        }
      }

      if (effectiveSituacaoFilter !== 'todas') {
        const hasCodeInMonth = monthDays.some(
          (day) =>
            srv.registrosPorData[day.dateIso]?.valorOriginal ===
            effectiveSituacaoFilter
        );
        if (!hasCodeInMonth) return false;
      }

      if (!q) return true;
      const matchNome = srv.nomeNormalizado.includes(q);
      const matchBt = srv.bt ? normalizeText(srv.bt).includes(q) : false;
      const matchEq = normalizeText(srv.equipe).includes(q);
      return matchNome || matchBt || matchEq;
    });
  }, [
    orderedServidores,
    searchTerm,
    equipeFilter,
    grupoFilter,
    serverGroupMap,
    effectiveSituacaoFilter,
    monthDays,
  ]);

  // Totais diários de PR (geral + por grupo operacional) calculados sempre sobre o dataset completo, independentemente de filtros
  const footerPrCounts = useMemo(() => {
    const totalByDate: Record<string, number> = {};
    const leoByDate: Record<string, number> = {};
    const jonathanByDate: Record<string, number> = {};

    for (const day of monthDays) {
      let totalPr = 0;
      let leoPr = 0;
      let jonathanPr = 0;

      for (const srv of dataset.servidores) {
        if (srv.registrosPorData[day.dateIso]?.valorOriginal === 'PR') {
          totalPr++;
          const grp = serverGroupMap.get(srv.idInterno)?.key;
          if (grp === 'leo-maier') {
            leoPr++;
          } else if (grp === 'jonathan-duarte') {
            jonathanPr++;
          }
        }
      }

      totalByDate[day.dateIso] = totalPr;
      leoByDate[day.dateIso] = leoPr;
      jonathanByDate[day.dateIso] = jonathanPr;
    }

    return { totalByDate, leoByDate, jonathanByDate };
  }, [monthDays, dataset.servidores, serverGroupMap]);

  const handleOpenDayHeader = (day: MonthDayColumn) => {
    const existing = dataset.diasByIso[day.dateIso];
    if (existing) {
      onSelectDay(existing);
      return;
    }

    onSelectDay({
      dataIso: day.dateIso,
      dataDisplay: day.dataDisplay,
      mesAnoKey: selectedMesAno,
      diaSemana: day.diaSemana,
      registros: [],
      contagemPorCodigo: {},
      totalComLancamento: 0,
      totalSemLancamento: dataset.servidores.length,
      warnings: [],
    });
  };

  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    equipeFilter !== 'todas' ||
    grupoFilter !== 'todos' ||
    effectiveSituacaoFilter !== 'todas';

  return (
    <div className="space-y-3">
      {/* Barra compacta de filtros da Escala Mensal */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-3.5 shadow-2xs space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="relative sm:col-span-4">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pesquisar servidor por nome ou BT..."
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-slate-50/70 focus:bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none transition-all text-slate-900 placeholder:text-slate-400"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Limpar busca"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="sm:col-span-2">
            <select
              value={equipeFilter}
              onChange={(e) => setEquipeFilter(e.target.value)}
              className="w-full py-2 px-2.5 text-xs sm:text-sm bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none text-slate-800 font-medium cursor-pointer"
              aria-label="Filtrar por equipe"
            >
              <option value="todas">Todas as equipes</option>
              {dataset.equipesDisponiveis.map((eq) => (
                <option key={eq} value={eq}>
                  {eq}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              value={grupoFilter}
              onChange={(e) =>
                setGrupoFilter(
                  e.target.value as 'todos' | RegimeHibridoGrupoKey
                )
              }
              className="w-full py-2 px-2.5 text-xs sm:text-sm bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none text-slate-800 font-medium cursor-pointer"
              aria-label="Filtrar por grupo operacional"
            >
              {REGIME_HIBRIDO_GROUP_FILTER_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              value={effectiveSituacaoFilter}
              onChange={(e) => setSituacaoFilter(e.target.value)}
              className="w-full py-2 px-2.5 text-xs sm:text-sm bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none text-slate-800 font-medium cursor-pointer"
              aria-label="Filtrar por situação no mês"
            >
              <option value="todas">Todas as situações</option>
              {codigosNoMes.map((cod) => (
                <option key={cod} value={cod}>
                  {cod} — {dataset.legendasMap[cod] || 'Sem definição'}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            Exibindo{' '}
            <strong className="text-slate-800">
              {filteredServidores.length}
            </strong>{' '}
            de{' '}
            <strong className="text-slate-800">
              {dataset.servidores.length}
            </strong>{' '}
            servidores &bull; Clique no dia para detalhar a equipe
          </span>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setEquipeFilter('todas');
                setGrupoFilter('todos');
                setSituacaoFilter('todas');
              }}
              className="font-bold text-slate-700 hover:text-slate-900 underline underline-offset-2 cursor-pointer"
            >
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      {!monthHasEntries && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
          <Info className="w-4 h-4 text-slate-400 shrink-0" />
          <span>Não há programação publicada para este mês.</span>
        </div>
      )}

      {/* Container isolado da Escala Mensal compacta (scroll horizontal e vertical apenas aqui) */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
        <div className="overflow-x-auto overflow-y-auto max-h-[68vh] sm:max-h-[72vh]">
          <table className="w-max min-w-full border-separate border-spacing-0 text-left">
            <thead>
              <tr>
                {/* Coluna 1: SERVIDOR (96px, sempre sticky) */}
                <th
                  scope="col"
                  className="sticky top-0 left-0 z-40 w-[96px] min-w-[96px] max-w-[96px] bg-slate-100 border-b border-r border-slate-200 px-1.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-700 shadow-[2px_0_4px_-2px_rgba(15,23,42,0.12)] sm:shadow-none"
                >
                  SERVIDOR
                </th>

                {/* Coluna 2: BT (46px, sticky no desktop após SERVIDOR) */}
                <th
                  scope="col"
                  className="sticky top-0 sm:left-[96px] z-20 sm:z-40 w-[46px] min-w-[46px] max-w-[46px] bg-slate-100 border-b border-r border-slate-300 px-1 py-1.5 text-center text-[10px] font-black uppercase tracking-wider text-slate-700 sm:shadow-[2px_0_4px_-2px_rgba(15,23,42,0.12)]"
                >
                  BT
                </th>

                {/* Colunas dos dias do mês selecionado (36px compactos) */}
                {monthDays.map((day) => {
                  const hasWarnings =
                    (dataset.diasByIso[day.dateIso]?.warnings.length || 0) > 0;

                  return (
                    <th
                      key={day.dateIso}
                      scope="col"
                      className={`sticky top-0 z-20 w-[36px] min-w-[36px] max-w-[36px] p-0 border-b border-r border-slate-200 text-center align-middle ${
                        day.isToday
                          ? 'bg-slate-200 border-t-2 border-t-slate-900'
                          : day.isWeekend
                          ? 'bg-slate-200/80'
                          : 'bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenDayHeader(day)}
                        title={`Abrir detalhamento de ${day.dataDisplay}`}
                        className={`w-full min-h-[38px] px-0.5 py-0.5 flex flex-col items-center justify-center leading-none transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-600 ${
                          day.isWeekend
                            ? 'hover:bg-slate-300/70'
                            : 'hover:bg-slate-200/70'
                        }`}
                      >
                        <span className="text-[8.5px] sm:text-[9px] font-bold uppercase tracking-tighter text-slate-500 leading-none">
                          {day.weekdayAbbr}
                        </span>
                        <span
                          className={`text-[10px] sm:text-[11px] font-black tabular-nums leading-none mt-0.5 flex items-center gap-0.5 ${
                            day.isToday
                              ? 'text-slate-950 underline decoration-2 underline-offset-2'
                              : day.isWeekend
                              ? 'text-slate-600'
                              : 'text-slate-900'
                          }`}
                        >
                          {day.dayNumber}
                          {hasWarnings && (
                            <span
                              className="w-1 h-1 rounded-full bg-amber-500 inline-block"
                              aria-hidden="true"
                            />
                          )}
                        </span>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {filteredServidores.length === 0 ? (
                <tr>
                  <td
                    colSpan={2 + monthDays.length}
                    className="px-4 py-8 text-center text-xs text-slate-500 bg-white border-b border-slate-100"
                  >
                    Nenhum servidor encontrado com os filtros aplicados neste
                    mês.
                  </td>
                </tr>
              ) : (
                filteredServidores.map((srv, rowIdx) => {
                  const placement = serverPlacementMap.get(srv.idInterno);
                  const prevSrv =
                    rowIdx > 0 ? filteredServidores[rowIdx - 1] : null;
                  const prevPlacement = prevSrv
                    ? serverPlacementMap.get(prevSrv.idInterno)
                    : null;
                  const isNewBlockStart = Boolean(
                    rowIdx > 0 &&
                      placement &&
                      prevPlacement &&
                      placement.blockId !== prevPlacement.blockId
                  );
                  const isLeader = Boolean(placement?.isLeader);

                  const grupo = serverGroupMap.get(srv.idInterno) || {
                    key: 'outros' as const,
                    label: 'Outros',
                  };
                  const compactName =
                    compactNamesMap.get(srv.idInterno) || srv.nomeExibicao;
                  const serverTooltip = buildServerTooltip(srv, grupo);

                  const rowBgClass =
                    rowIdx % 2 === 1 ? 'bg-slate-50/40' : 'bg-white';
                  const stickyRowBg = isLeader
                    ? 'bg-slate-100/95'
                    : rowIdx % 2 === 1
                    ? 'bg-slate-50'
                    : 'bg-white';
                  const blockTopBorderClass = isNewBlockStart
                    ? 'border-t-2 border-t-slate-300'
                    : '';

                  return (
                    <tr
                      key={srv.idInterno}
                      className="group hover:bg-slate-50/90 transition-colors"
                    >
                      {/* SERVIDOR (nome compacto, 96px, sticky left-0) */}
                      <td
                        title={serverTooltip}
                        className={`sticky left-0 z-10 w-[96px] min-w-[96px] max-w-[96px] ${stickyRowBg} group-hover:bg-slate-100/80 ${blockTopBorderClass} border-b border-r border-slate-200 px-1.5 py-0.5 h-[31px] align-middle shadow-[2px_0_4px_-2px_rgba(15,23,42,0.12)] sm:shadow-none`}
                      >
                        <div className="flex items-center justify-between gap-1 min-w-0">
                          <span
                            className={`text-[10px] sm:text-[10.5px] leading-tight truncate block ${
                              isLeader
                                ? 'font-extrabold text-slate-950'
                                : 'font-semibold text-slate-900'
                            }`}
                          >
                            {compactName}
                          </span>
                          {srv.warnings.length > 0 && (
                            <span
                              title={srv.warnings.join(' | ')}
                              className="text-amber-600 shrink-0"
                            >
                              <AlertTriangle className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                      </td>

                      {/* BT (somente número, 46px, sticky no desktop) */}
                      <td
                        className={`sm:sticky sm:left-[96px] sm:z-10 w-[46px] min-w-[46px] max-w-[46px] ${stickyRowBg} group-hover:bg-slate-100/80 ${blockTopBorderClass} border-b border-r border-slate-300 px-1 py-0.5 h-[31px] text-center align-middle sm:shadow-[2px_0_4px_-2px_rgba(15,23,42,0.12)]`}
                      >
                        {srv.bt ? (
                          <span
                            title={
                              srv.btDuplicado
                                ? 'BT duplicado na planilha — conferir.'
                                : `BT ${srv.bt}`
                            }
                            className={`inline-flex items-center justify-center gap-0.5 font-mono text-[10px] font-bold leading-none px-0.5 py-0.5 rounded ${
                              srv.btDuplicado
                                ? 'bg-amber-50 text-amber-900 border border-amber-300'
                                : 'text-slate-700'
                            }`}
                          >
                            <span>{srv.bt}</span>
                            {srv.btDuplicado && (
                              <AlertTriangle className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                            )}
                          </span>
                        ) : (
                          <span
                            title="Registro sem BT na planilha — conferir."
                            className="text-[10px] font-bold text-amber-700"
                          >
                            —
                          </span>
                        )}
                      </td>

                      {/* Células diárias (36px x 31px) */}
                      {monthDays.map((day) => {
                        const reg = srv.registrosPorData[day.dateIso];
                        const tdBg = day.isWeekend
                          ? 'bg-slate-200/65'
                          : day.isToday
                          ? 'bg-sky-50/40'
                          : rowBgClass;

                        if (!reg) {
                          return (
                            <td
                              key={day.dateIso}
                              className={`w-[36px] min-w-[36px] max-w-[36px] h-[31px] p-[2px] ${blockTopBorderClass} border-b border-r border-slate-200/80 text-center align-middle ${tdBg} ${
                                day.isToday
                                  ? 'ring-1 ring-inset ring-slate-300'
                                  : ''
                              }`}
                            />
                          );
                        }

                        const codigo = reg.valorOriginal;
                        const descricao = dataset.legendasMap[codigo];
                        const isKnown = Boolean(descricao);
                        const codeClass = getMatrixCodeStyle(codigo, isKnown);
                        const tooltipText = buildCellTooltip(
                          srv,
                          grupo.label,
                          day,
                          codigo,
                          descricao
                        );
                        const isThreeLetters = codigo.length >= 3;

                        return (
                          <td
                            key={day.dateIso}
                            title={tooltipText}
                            className={`w-[36px] min-w-[36px] max-w-[36px] h-[31px] p-[2px] ${blockTopBorderClass} border-b border-r border-slate-200/80 text-center align-middle ${tdBg} ${
                              day.isToday
                                ? 'ring-1 ring-inset ring-slate-400/70'
                                : ''
                            }`}
                          >
                            <span
                              className={`inline-flex items-center justify-center w-full h-[23px] px-0.5 rounded leading-none select-none ${
                                isThreeLetters
                                  ? 'text-[8.5px] sm:text-[9px] tracking-tighter'
                                  : 'text-[9.5px] sm:text-[10px] tracking-tight'
                              } ${codeClass}`}
                            >
                              {codigo}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* Rodapé operacional ajustado para SERVIDOR + BT (colSpan=2 = 142px) */}
            <tfoot className="sm:sticky sm:bottom-0 sm:z-30">
              <tr>
                <td
                  colSpan={2}
                  title="Quantidade total de servidores com situação PR neste dia (todos os servidores, independente de filtros)"
                  className="sticky left-0 z-30 sm:z-40 w-[142px] min-w-[142px] max-w-[142px] bg-slate-900 text-white border-t border-r border-slate-700 px-2 py-1.5 text-[9.5px] sm:text-[10px] font-black uppercase tracking-tight whitespace-nowrap shadow-[2px_0_4px_-2px_rgba(15,23,42,0.25)]"
                >
                  PRESENCIAIS CETAI
                </td>

                {monthDays.map((day) => {
                  const prCount = footerPrCounts.totalByDate[day.dateIso] || 0;
                  return (
                    <td
                      key={day.dateIso}
                      title={`${day.dataDisplay}: ${prCount} servidor(es) em PR (Total Geral)`}
                      className={`w-[36px] min-w-[36px] max-w-[36px] border-t border-r border-slate-700 px-0.5 py-1.5 text-center text-[10px] sm:text-[11px] font-black tabular-nums ${
                        day.isWeekend
                          ? 'bg-slate-800 text-slate-300'
                          : day.isToday
                          ? 'bg-slate-950 text-white'
                          : 'bg-slate-900 text-emerald-300'
                      }`}
                    >
                      {prCount}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td
                  colSpan={2}
                  title={`Quantidade de integrantes do grupo ${REGIME_HIBRIDO_GROUPS.leoMaier.label} em PR neste dia`}
                  className="sticky left-0 z-30 sm:z-40 w-[142px] min-w-[142px] max-w-[142px] bg-slate-100 text-slate-800 border-t border-r border-slate-300 px-2 py-1.5 text-[9px] sm:text-[9.5px] font-extrabold uppercase tracking-tight whitespace-nowrap shadow-[2px_0_4px_-2px_rgba(15,23,42,0.18)]"
                >
                  {REGIME_HIBRIDO_GROUPS.leoMaier.shortLabel}
                </td>

                {monthDays.map((day) => {
                  const prCount = footerPrCounts.leoByDate[day.dateIso] || 0;
                  return (
                    <td
                      key={day.dateIso}
                      title={`${day.dataDisplay}: ${prCount} integrante(s) da ${REGIME_HIBRIDO_GROUPS.leoMaier.label} em PR`}
                      className={`w-[36px] min-w-[36px] max-w-[36px] border-t border-r border-slate-200 px-0.5 py-1.5 text-center text-[10px] sm:text-[11px] font-bold tabular-nums ${
                        day.isWeekend
                          ? 'bg-slate-200 text-slate-600'
                          : day.isToday
                          ? 'bg-sky-50 text-slate-900'
                          : 'bg-slate-100 text-slate-800'
                      }`}
                    >
                      {prCount}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td
                  colSpan={2}
                  title={`Quantidade de integrantes do grupo ${REGIME_HIBRIDO_GROUPS.jonathanDuarte.label} em PR neste dia`}
                  className="sticky left-0 z-30 sm:z-40 w-[142px] min-w-[142px] max-w-[142px] bg-slate-50 text-slate-800 border-t border-r border-slate-300 px-2 py-1.5 text-[8.5px] sm:text-[9px] font-extrabold uppercase tracking-tight whitespace-nowrap shadow-[2px_0_4px_-2px_rgba(15,23,42,0.18)]"
                >
                  {REGIME_HIBRIDO_GROUPS.jonathanDuarte.shortLabel}
                </td>

                {monthDays.map((day) => {
                  const prCount =
                    footerPrCounts.jonathanByDate[day.dateIso] || 0;
                  return (
                    <td
                      key={day.dateIso}
                      title={`${day.dataDisplay}: ${prCount} integrante(s) da ${REGIME_HIBRIDO_GROUPS.jonathanDuarte.label} em PR`}
                      className={`w-[36px] min-w-[36px] max-w-[36px] border-t border-r border-slate-200 px-0.5 py-1.5 text-center text-[10px] sm:text-[11px] font-bold tabular-nums ${
                        day.isWeekend
                          ? 'bg-slate-200/85 text-slate-600'
                          : day.isToday
                          ? 'bg-sky-50/70 text-slate-900'
                          : 'bg-slate-50 text-slate-800'
                      }`}
                    >
                      {prCount}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
