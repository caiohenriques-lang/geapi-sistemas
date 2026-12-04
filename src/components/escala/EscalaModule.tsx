import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  AlertTriangle,
  Loader2,
  CalendarDays,
  Printer,
  FileDown,
} from 'lucide-react';
import { exportEscalaPdf } from './exportEscalaPdf';
import {
  ESCALA_PUBHTML_URL,
  fetchEscalaData,
} from '../../services/escalaService';
import type {
  EscalaDataset,
  EscalaProducaoServidor,
  EscalaServidorRow,
} from '../../types/escala';

const PT_CONNECTORS = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E']);

function normalizeKey(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function normalizeCargoKey(cargo: string): string {
  return normalizeKey(cargo)
    .replace(/[.,;:/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getCargoToneClasses(cargo: string): string {
  const key = normalizeCargoKey(cargo);
  if (
    key === 'TEC ADM' ||
    key.startsWith('TEC ADM ') ||
    key.startsWith('TECNICO ADM')
  ) {
    return 'bg-orange-100 text-slate-900';
  }
  if (
    key === 'TEC TT' ||
    key === 'TEC TRANSP' ||
    key.startsWith('TEC TT ') ||
    key.startsWith('TEC TRANSP ') ||
    key.startsWith('TECNICO TRANSP')
  ) {
    return 'bg-lime-100 text-slate-900';
  }
  if (key === 'GERENTE' || key.startsWith('GERENTE ')) {
    return 'bg-emerald-100 text-slate-900';
  }
  if (key === 'SUPERVISOR' || key.startsWith('SUPERVISOR ')) {
    return 'bg-purple-200 text-slate-900';
  }
  if (key === 'FISCAL' || key.startsWith('FISCAL ')) {
    return 'bg-amber-100 text-slate-900';
  }
  return 'bg-slate-100 text-slate-900';
}

/**
 * Exibe apenas o primeiro nome na coluna NOME centralizada; caso haja empate,
 * acrescenta a inicial do próximo sobrenome significativo.
 */
export function buildEscalaFirstNamesMap(
  servidores: EscalaServidorRow[]
): Map<string, string> {
  const result = new Map<string, string>();
  const groups = new Map<
    string,
    Array<{ id: string; rawTokens: string[]; sigTokens: string[] }>
  >();

  for (const srv of servidores) {
    const rawTokens = srv.nome.trim().split(/\s+/).filter(Boolean);
    const firstRaw = rawTokens[0] || srv.nome;
    const firstNorm = normalizeKey(firstRaw);
    const restTokens = rawTokens.slice(1);
    const significant = restTokens.filter(
      (t) => !PT_CONNECTORS.has(normalizeKey(t))
    );
    const sigTokens = significant.length > 0 ? significant : restTokens;

    if (!groups.has(firstNorm)) {
      groups.set(firstNorm, []);
    }
    groups.get(firstNorm)!.push({
      id: srv.id,
      rawTokens,
      sigTokens,
    });
  }

  for (const entries of groups.values()) {
    if (entries.length === 1) {
      const only = entries[0];
      result.set(only.id, only.rawTokens[0] || '');
      continue;
    }

    const candidates = new Map<string, string>();
    const counts = new Map<string, number>();

    for (const entry of entries) {
      const first = entry.rawTokens[0] || '';
      const nextSig = entry.sigTokens[0];
      const label = nextSig ? `${first} ${nextSig.charAt(0)}.` : first;
      const norm = normalizeKey(label);
      candidates.set(entry.id, label);
      counts.set(norm, (counts.get(norm) || 0) + 1);
    }

    for (const entry of entries) {
      const candidate = candidates.get(entry.id)!;
      if ((counts.get(normalizeKey(candidate)) || 0) === 1) {
        result.set(entry.id, candidate);
      } else {
        const first = entry.rawTokens[0] || '';
        const nextSig = entry.sigTokens[0];
        const secondSig = entry.sigTokens[1];
        result.set(
          entry.id,
          secondSig
            ? `${first} ${nextSig?.charAt(0) || ''}. ${secondSig.charAt(0)}.`
            : nextSig
            ? `${first} ${nextSig}`
            : entry.rawTokens.join(' ')
        );
      }
    }
  }

  return result;
}

function getScheduleCodeClasses(codigo: string): string {
  switch (codigo.toUpperCase()) {
    case 'FR':
      return 'bg-amber-200/90 text-amber-950 border border-amber-300 font-bold';
    case 'PF':
      return 'bg-orange-100 text-orange-900 border border-orange-300 font-bold';
    case 'FE':
      return 'bg-rose-100 text-rose-900 border border-rose-300 font-bold';
    case 'HO':
      return 'bg-slate-200/90 text-slate-800 border border-slate-300 font-bold';
    case 'PR':
      return 'bg-emerald-100/90 text-emerald-900 border border-emerald-300 font-bold';
    case 'OP':
      return 'bg-amber-100 text-amber-900 border border-amber-300 font-bold';
    case 'AT':
      return 'bg-pink-100 text-pink-900 border border-pink-300 font-bold';
    case 'DRH':
      return 'bg-sky-100 text-sky-900 border border-sky-300 font-bold';
    case 'TRE':
      return 'bg-white text-slate-900 border-2 border-slate-700 font-black shadow-2xs';
    case 'PL':
      return 'bg-purple-100 text-purple-900 border border-purple-300 font-bold';
    case 'FO':
      return 'bg-cyan-100 text-cyan-900 border border-cyan-300 font-bold';
    case 'FPL':
      return 'bg-violet-100 text-violet-900 border border-violet-300 font-bold';
    default:
      return 'bg-slate-100 text-slate-800 border border-slate-300 font-bold';
  }
}

/**
 * Cores oficiais da publicação HTML para AUDITORIA (#c9daf8) e TRIAGEM (#d0e0e3).
 */
export function getAtividadeStyle(atividade: string): string {
  const norm = normalizeKey(atividade);
  if (norm === 'AUDITORIA') {
    return 'bg-[#c9daf8]/85 text-slate-900';
  }
  if (norm === 'TRIAGEM') {
    return 'bg-[#d0e0e3]/90 text-slate-900';
  }
  return '';
}

export function formatPtBrNumber(value?: number | null): string {
  if (value === null || value === undefined) return '';
  return value.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
}

function buildCellTooltip(
  srv: EscalaServidorRow,
  dateStr: string,
  weekdayFull: string,
  codigo: string,
  atividade: string,
  legendasMap: Record<string, string>
): string {
  const lines = [
    `${srv.nome}${srv.matricula ? ` (Mat. ${srv.matricula})` : ''}`,
    `${dateStr} (${weekdayFull})`,
  ];

  if (codigo) {
    const desc = legendasMap[codigo];
    lines.push(desc ? `${codigo} — ${desc}` : codigo);
  }

  if (atividade) {
    lines.push(`Atividade: ${atividade}`);
  }

  return lines.join('\n');
}

function getProductionFields(
  prod?: EscalaProducaoServidor | null
): Array<{ key: string; value: string }> {
  return [
    { key: 'koppCev', value: formatPtBrNumber(prod?.koppCev) },
    { key: 'spliceDas', value: formatPtBrNumber(prod?.spliceDas) },
    { key: 'consorcioDas', value: formatPtBrNumber(prod?.consorcioDas) },
    { key: 'consorcioDif', value: formatPtBrNumber(prod?.consorcioDif) },
    {
      key: 'consorcioDifVideo',
      value: formatPtBrNumber(prod?.consorcioDifVideo),
    },
    { key: 'consorcioDcp', value: formatPtBrNumber(prod?.consorcioDcp) },
    { key: 'consorcioDtlp', value: formatPtBrNumber(prod?.consorcioDtlp) },
  ];
}

export const EscalaModule: React.FC = () => {
  const [dataset, setDataset] = useState<EscalaDataset | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const printableAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;

    fetchEscalaData().then((result) => {
      if (!active) return;
      setDataset(result);
      setIsLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const firstNamesMap = useMemo(
    () => buildEscalaFirstNamesMap(dataset?.servidores || []),
    [dataset?.servidores]
  );

  const hasError = Boolean(
    !isLoading &&
      (!dataset || dataset.errorType || dataset.servidores.length === 0)
  );

  const producaoMeta = dataset?.producaoMeta || null;
  const hasProducao = Boolean(producaoMeta);

  const handlePrint = () => {
    window.print();
  };

  const handleExportPdf = async () => {
    if (!dataset || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await exportEscalaPdf({
        dataset,
        firstNamesMap,
      });
    } catch (err: any) {
      console.error('[ESCALA PDF] Falha na exportação do PDF:', err);
      window.alert('Não foi possível exportar o PDF. Verifique o console ou tente novamente.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="max-w-[1540px] mx-auto px-4 sm:px-6 py-3 sm:py-4 space-y-2.5 animate-fadeIn">
      {/* Cabeçalho compacto com forte destaque no período e botões de ação */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 sm:px-5 sm:py-3.5 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 no-print">
        <h1 className="text-base sm:text-lg font-black text-slate-900 tracking-tight uppercase">
          ESCALA DE ATIVIDADES ADMINISTRATIVAS
        </h1>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-700 font-semibold">
            <span>Escala oficial publicada da equipe</span>
            {dataset?.periodoLabel ? (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  &bull;
                </span>
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-lg">
                  <CalendarDays className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                  {dataset.periodoLabel}
                </span>
              </>
            ) : null}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              disabled={isLoading || hasError}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
              title="Imprimir Escala"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              Imprimir
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isLoading || hasError || isExportingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white shadow-2xs transition-colors cursor-pointer"
              title="Exportar arquivo PDF"
            >
              <FileDown className="w-3.5 h-3.5" />
              {isExportingPdf ? 'Gerando PDF...' : 'Exportar PDF'}
            </button>
          </div>
        </div>
      </div>

      {/* Área principal */}
      {isLoading ? (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs p-10 flex flex-col items-center justify-center gap-2.5 text-center">
          <Loader2 className="w-6 h-6 text-slate-600 animate-spin" />
          <p className="text-xs font-medium text-slate-600">
            Carregando escala oficial publicada...
          </p>
        </div>
      ) : hasError ? (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs p-10 flex flex-col items-center justify-center gap-3 text-center">
          <AlertTriangle className="w-6 h-6 text-amber-600" />
          <p className="text-sm font-medium text-slate-700">
            Não foi possível carregar a escala.
          </p>
          <a
            href={ESCALA_PUBHTML_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition-colors shadow-2xs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Abrir escala em nova aba
          </a>
        </div>
      ) : (
        <div ref={printableAreaRef} className="printable-container bg-white rounded-2xl">
          {/* Cabeçalho institucional exclusivo para impressão nativa (@media print) */}
          <div className="hidden print:flex items-center justify-between pb-2 mb-2 border-b border-slate-300">
            <div>
              <h1 className="text-sm font-black tracking-tight uppercase text-slate-900 leading-tight">
                ESCALA DE ATIVIDADES ADMINISTRATIVAS
              </h1>
              <p className="text-[11px] font-bold text-slate-600 leading-tight mt-0.5">
                {dataset?.periodoLabel ? `Período: ${dataset.periodoLabel}` : 'Escala Oficial de Atividades'}
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs font-black tracking-wide text-slate-800 block">
                GEAPI / PBH
              </span>
              <span className="text-[10px] text-slate-600 block">
                Gerência de Apoio à Gestão Integrada
              </span>
            </div>
          </div>

          {/* DESKTOP & TABLET: Tabela unificada com prioridade máxima para a Escala e largura estritamente mínima para a Produção */}
          <div className="hidden md:block bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden print:border-0 print:shadow-none">
            <div className="overflow-x-hidden print:overflow-visible">
              <table className="w-full table-fixed border-separate border-spacing-0 text-center">
                {hasProducao ? (
                  <colgroup>
                    <col style={{ width: '7%' }} />
                    <col style={{ width: '5%' }} />
                    <col style={{ width: '12.6%' }} />
                    <col style={{ width: '12.6%' }} />
                    <col style={{ width: '12.6%' }} />
                    <col style={{ width: '12.6%' }} />
                    <col style={{ width: '12.6%' }} />
                    <col style={{ width: '3.57%' }} />
                    <col style={{ width: '3.57%' }} />
                    <col style={{ width: '3.57%' }} />
                    <col style={{ width: '3.57%' }} />
                    <col style={{ width: '3.57%' }} />
                    <col style={{ width: '3.57%' }} />
                    <col style={{ width: '3.57%' }} />
                  </colgroup>
                ) : (
                  <colgroup>
                    <col style={{ width: '15%' }} />
                    <col style={{ width: '10%' }} />
                    <col style={{ width: '15%' }} />
                    <col style={{ width: '15%' }} />
                    <col style={{ width: '15%' }} />
                    <col style={{ width: '15%' }} />
                    <col style={{ width: '15%' }} />
                  </colgroup>
                )}

                <thead className="sticky top-0 z-25 print:static">
                  {hasProducao && (
                    <tr>
                      <th
                        colSpan={2 + dataset!.days.length}
                        className="bg-slate-50/95 border-b border-slate-200 px-3 py-2 text-xs sm:text-[13px] font-extrabold tracking-wide text-slate-900 text-center align-middle"
                      >
                        ESCALA SEMANAL ({dataset!.periodoLabel})
                      </th>
                      <th
                        colSpan={7}
                        className="bg-slate-100/95 border-b border-l-2 border-l-slate-300 border-b-slate-200 px-2 py-1.5 text-center align-middle"
                      >
                        <div className="flex flex-col items-center justify-center gap-1 w-full">
                          <span className="text-xs sm:text-[12.5px] font-extrabold tracking-wide text-slate-900 leading-tight text-center">
                            {producaoMeta!.titulo}
                          </span>
                          {producaoMeta!.orientacao && (
                            <div className="w-full px-2 py-1 rounded-md bg-amber-300 border border-amber-500 text-slate-950 text-[10.5px] sm:text-[11px] font-extrabold leading-tight text-center whitespace-normal shadow-2xs">
                              {producaoMeta!.orientacao}
                            </div>
                          )}
                        </div>
                      </th>
                    </tr>
                  )}

                  <tr>
                    <th
                      scope="col"
                      rowSpan={hasProducao ? 2 : 1}
                      className="bg-slate-100 border-b border-r border-slate-200 px-1 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-700 text-center align-middle"
                    >
                      NOME
                    </th>
                    <th
                      scope="col"
                      rowSpan={hasProducao ? 2 : 1}
                      className="bg-slate-100 border-b border-r border-slate-300 px-0.5 py-1.5 text-[9px] font-black uppercase tracking-wider text-slate-700 text-center align-middle"
                    >
                      MAT.
                    </th>

                    {dataset!.days.map((day) => (
                      <th
                        key={day.isoDate}
                        scope="col"
                        rowSpan={hasProducao ? 2 : 1}
                        title={`${day.dateStr} (${day.weekdayFull})`}
                        className={`px-1.5 py-1.5 text-center align-middle ${
                          day.isToday
                            ? 'bg-red-600 text-white border-b border-b-red-700 border-l-2 border-r-2 border-l-red-500 border-r-red-500'
                            : 'bg-slate-50 border-b border-r border-slate-200'
                        }`}
                      >
                        <div className="flex flex-col items-center justify-center leading-tight">
                          <span
                            className={`text-[8.5px] font-bold uppercase tracking-wider ${
                              day.isToday ? 'text-red-100' : 'text-slate-500'
                            }`}
                          >
                            {day.weekdayAbbr}
                          </span>
                          <span
                            className={`text-[10.5px] font-black tabular-nums mt-0.5 ${
                              day.isToday ? 'text-white' : 'text-slate-900'
                            }`}
                          >
                            {day.shortDate}
                          </span>
                        </div>
                      </th>
                    ))}

                    {hasProducao && (
                      <>
                        <th
                          scope="colgroup"
                          className="bg-slate-100 border-b border-r border-l-2 border-l-slate-300 border-slate-200 px-0.5 py-1 text-[11px] sm:text-[11.5px] font-black uppercase tracking-wider text-slate-800 text-center align-middle"
                        >
                          KOPP
                        </th>
                        <th
                          scope="colgroup"
                          className="bg-slate-100 border-b border-r border-slate-200 px-0.5 py-1 text-[11px] sm:text-[11.5px] font-black uppercase tracking-wider text-slate-800 text-center align-middle"
                        >
                          SPLICE
                        </th>
                        <th
                          scope="colgroup"
                          colSpan={5}
                          className="bg-slate-100 border-b border-slate-200 px-0.5 py-1 text-[11px] sm:text-[11.5px] font-black uppercase tracking-wider text-slate-800 text-center align-middle"
                        >
                          CONSÓRCIO
                        </th>
                      </>
                    )}
                  </tr>

                  {hasProducao && (
                    <tr>
                      <th
                        scope="col"
                        className="bg-slate-50 border-b border-r border-l-2 border-l-slate-300 border-slate-200 px-0.5 py-1 text-[10px] sm:text-[10.5px] font-black text-slate-800 text-center align-middle whitespace-normal leading-tight"
                      >
                        {producaoMeta!.colunas.koppCev}
                      </th>
                      <th
                        scope="col"
                        className="bg-slate-50 border-b border-r border-slate-200 px-0.5 py-1 text-[10px] sm:text-[10.5px] font-black text-slate-800 text-center align-middle whitespace-normal leading-tight"
                      >
                        {producaoMeta!.colunas.spliceDas}
                      </th>
                      <th
                        scope="col"
                        className="bg-slate-50 border-b border-r border-slate-200 px-0.5 py-1 text-[10px] sm:text-[10.5px] font-black text-slate-800 text-center align-middle whitespace-normal leading-tight"
                      >
                        {producaoMeta!.colunas.consorcioDas}
                      </th>
                      <th
                        scope="col"
                        className="bg-slate-50 border-b border-r border-slate-200 px-0.5 py-1 text-[10px] sm:text-[10.5px] font-black text-slate-800 text-center align-middle whitespace-normal leading-tight"
                      >
                        {producaoMeta!.colunas.consorcioDif}
                      </th>
                      <th
                        scope="col"
                        className="bg-slate-50 border-b border-r border-slate-200 px-0.5 py-1 text-[8.5px] sm:text-[9px] font-black text-slate-800 text-center align-middle whitespace-normal leading-tight"
                      >
                        {producaoMeta!.colunas.consorcioDifVideo}
                      </th>
                      <th
                        scope="col"
                        className="bg-slate-50 border-b border-r border-slate-200 px-0.5 py-1 text-[10px] sm:text-[10.5px] font-black text-slate-800 text-center align-middle whitespace-normal leading-tight"
                      >
                        {producaoMeta!.colunas.consorcioDcp}
                      </th>
                      <th
                        scope="col"
                        className="bg-slate-50 border-b border-slate-200 px-0.5 py-1 text-[10px] sm:text-[10.5px] font-black text-slate-800 text-center align-middle whitespace-normal leading-tight"
                      >
                        {producaoMeta!.colunas.consorcioDtlp}
                      </th>
                    </tr>
                  )}
                </thead>

                <tbody>
                  {dataset!.servidores.map((srv, rowIdx) => {
                    const cargoToneClass = getCargoToneClasses(srv.cargo);
                    const rowBgClass =
                      rowIdx % 2 === 1 ? 'bg-slate-50/45' : 'bg-white';
                    const prodFields = getProductionFields(srv.producao);
                    const firstName = firstNamesMap.get(srv.id) || srv.nome;

                    return (
                      <tr
                        key={srv.id}
                        className="group hover:bg-slate-50/90 transition-colors"
                      >
                        {/* NOME: ~7% */}
                        <td
                          title={`${srv.nome}${srv.matricula ? `\nMatrícula ${srv.matricula}` : ''}`}
                          className={`${cargoToneClass} group-hover:brightness-[0.97] border-b border-r border-slate-200/90 px-1 py-1.5 text-center align-middle`}
                        >
                          <span className="text-[10px] font-bold text-slate-900 block leading-tight text-center whitespace-normal break-words">
                            {firstName}
                          </span>
                        </td>

                        {/* MATRÍCULA: ~5% */}
                        <td
                          title={
                            srv.matricula ? `Matrícula ${srv.matricula}` : undefined
                          }
                          className={`${cargoToneClass} group-hover:brightness-[0.97] border-b border-r border-slate-300/90 px-0.5 py-1.5 text-center align-middle`}
                        >
                          <span className="font-mono text-[9.5px] font-bold text-slate-900 tabular-nums block text-center">
                            {srv.matricula || '—'}
                          </span>
                        </td>

                        {/* DIAS DA ESCALA: ~12.6% cada (~63% no total), espaçoso e confortável */}
                        {dataset!.days.map((day) => {
                          const entry = srv.entriesByIso[day.isoDate];
                          const codigo = entry?.codigo || '';
                          const atividade = entry?.atividade || '';
                          const activityColor = getAtividadeStyle(atividade);

                          const tdBg = activityColor
                            ? activityColor
                            : day.isToday
                            ? 'bg-red-50/75'
                            : rowBgClass;

                          const tdBorder = day.isToday
                            ? 'border-b border-b-slate-200/80 border-l-2 border-r-2 border-l-red-500 border-r-red-500'
                            : 'border-b border-r border-slate-200/80';

                              if (!codigo && !atividade) {
                                return (
                                  <td
                                    key={day.isoDate}
                                    className={`px-1.5 py-1.5 text-center align-middle ${tdBorder} ${tdBg}`}
                                  >
                                    <span className="text-[10.5px] text-slate-300 block text-center">—</span>
                                  </td>
                                );
                              }

                              const tooltip = buildCellTooltip(
                                srv,
                                day.dateStr,
                                day.weekdayFull,
                                codigo,
                                atividade,
                                dataset!.legendasMap
                              );

                              return (
                                <td
                                  key={day.isoDate}
                                  title={tooltip}
                                  className={`px-1.5 py-1.5 text-center align-middle ${tdBorder} ${tdBg}`}
                                >
                                  {codigo && atividade ? (
                                    <div className="flex flex-col items-center justify-center gap-[2.5px] leading-tight text-center">
                                      <span
                                        className={`inline-flex items-center justify-center px-1.5 py-[1px] rounded text-[9.2px] sm:text-[9.5px] font-bold select-none ${getScheduleCodeClasses(
                                          codigo
                                        )}`}
                                      >
                                        {codigo}
                                      </span>
                                      <span
                                        className={`text-[10.5px] sm:text-[11px] whitespace-normal leading-tight text-center break-words ${
                                          activityColor
                                            ? 'font-semibold text-slate-900'
                                            : 'font-medium text-slate-700'
                                        }`}
                                      >
                                        {atividade}
                                      </span>
                                    </div>
                                  ) : codigo ? (
                                    <div className="flex items-center justify-center">
                                      <span
                                        className={`inline-flex items-center justify-center px-1.5 py-[1px] rounded text-[9.2px] sm:text-[9.5px] font-bold select-none ${getScheduleCodeClasses(
                                          codigo
                                        )}`}
                                      >
                                        {codigo}
                                      </span>
                                    </div>
                                  ) : (
                                    <span
                                      className={`text-[10.5px] sm:text-[11px] whitespace-normal leading-tight text-center block break-words ${
                                        activityColor
                                          ? 'font-semibold text-slate-900'
                                          : 'font-medium text-slate-700'
                                      }`}
                                    >
                                      {atividade}
                                    </span>
                                  )}
                                </td>
                              );
                            })}

                            {/* PRODUÇÃO COMPACTA: ~3.57% cada (~25% total) com números 2px menores e sem negrito */}
                            {hasProducao &&
                              prodFields.map((field, idx) => (
                                <td
                                  key={field.key}
                                  title={
                                    field.value
                                      ? `${srv.nome} — ${field.value}`
                                      : undefined
                                  }
                                  className={`px-0.5 py-1.5 text-center align-middle tabular-nums text-[10px] sm:text-[10.5px] font-normal text-slate-900 ${rowBgClass} border-b border-slate-200/80 ${
                                    idx === 0
                                      ? 'border-l-2 border-l-slate-300 border-r border-r-slate-200/80'
                                      : idx < prodFields.length - 1
                                      ? 'border-r border-r-slate-200/80'
                                      : ''
                                  }`}
                                >
                              <span className="block text-center">{field.value}</span>
                            </td>
                          ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* MOBILE / TABLET: Mantém scroll horizontal fluido */}
          <div className="md:hidden space-y-3">
            <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-separate border-spacing-0 text-center">
                  <thead>
                    <tr>
                      <th
                        scope="col"
                        className="sticky left-0 z-20 w-[74px] bg-slate-100 border-b border-r border-slate-200 px-1 py-1 text-[10px] font-black uppercase text-slate-700 text-center align-middle shadow-[2px_0_4px_-2px_rgba(15,23,42,0.12)]"
                      >
                        NOME
                      </th>
                      <th
                        scope="col"
                        className="w-[42px] bg-slate-100 border-b border-r border-slate-300 px-0.5 py-1 text-[9px] font-black uppercase text-slate-700 text-center align-middle"
                      >
                        MAT.
                      </th>
                      {dataset!.days.map((day) => (
                        <th
                          key={day.isoDate}
                          scope="col"
                          className={`min-w-[105px] px-1 py-1 text-center align-middle ${
                            day.isToday
                              ? 'bg-red-600 text-white border-b border-b-red-700 border-l-2 border-r-2 border-l-red-500 border-r-red-500'
                              : 'bg-slate-50 border-b border-r border-slate-200'
                          }`}
                        >
                          <div className="flex flex-col items-center justify-center leading-tight">
                            <span
                              className={`text-[8px] font-bold uppercase ${
                                day.isToday ? 'text-red-100' : 'text-slate-500'
                              }`}
                            >
                              {day.weekdayAbbr}
                            </span>
                            <span
                              className={`text-[10px] font-black tabular-nums mt-0.5 ${
                                day.isToday ? 'text-white' : 'text-slate-900'
                              }`}
                            >
                              {day.shortDate}
                            </span>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {dataset!.servidores.map((srv, rowIdx) => {
                      const cargoToneClass = getCargoToneClasses(srv.cargo);
                      const rowBgClass =
                        rowIdx % 2 === 1 ? 'bg-slate-50/45' : 'bg-white';
                      const firstName = firstNamesMap.get(srv.id) || srv.nome;

                      return (
                        <tr key={srv.id}>
                          <td
                            title={`${srv.nome}${srv.matricula ? `\nMatrícula ${srv.matricula}` : ''}`}
                            className={`sticky left-0 z-10 w-[74px] ${cargoToneClass} border-b border-r border-slate-200/90 px-1 py-1 text-center align-middle shadow-[2px_0_4px_-2px_rgba(15,23,42,0.12)]`}
                          >
                            <span className="text-[10px] font-bold text-slate-900 block text-center whitespace-normal break-words">
                              {firstName}
                            </span>
                          </td>
                          <td
                            className={`${cargoToneClass} border-b border-r border-slate-300/90 px-0.5 py-1 text-center align-middle font-mono text-[9px] font-bold text-slate-900 tabular-nums`}
                          >
                            {srv.matricula || '—'}
                          </td>

                          {dataset!.days.map((day) => {
                            const entry = srv.entriesByIso[day.isoDate];
                            const codigo = entry?.codigo || '';
                            const atividade = entry?.atividade || '';
                            const activityColor = getAtividadeStyle(atividade);
                            const tdBg = activityColor
                              ? activityColor
                              : day.isToday
                              ? 'bg-red-50/75'
                              : rowBgClass;
                            const tdBorder = day.isToday
                              ? 'border-b border-b-slate-200/80 border-l-2 border-r-2 border-l-red-500 border-r-red-500'
                              : 'border-b border-r border-slate-200/80';

                            return (
                              <td
                                key={day.isoDate}
                                className={`px-1 py-1 text-center align-middle ${tdBorder} ${tdBg}`}
                              >
                                {codigo && atividade ? (
                                  <div className="flex flex-col items-center justify-center gap-[2.5px] text-center leading-tight">
                                    <span
                                      className={`inline-flex items-center justify-center px-1.5 py-[0.5px] rounded text-[8.8px] sm:text-[9px] font-bold ${getScheduleCodeClasses(
                                        codigo
                                      )}`}
                                    >
                                      {codigo}
                                    </span>
                                    <span
                                      className={`text-[10px] whitespace-normal break-words text-center ${
                                        activityColor
                                          ? 'font-semibold text-slate-900'
                                          : 'font-medium text-slate-700'
                                      }`}
                                    >
                                      {atividade}
                                    </span>
                                  </div>
                                ) : codigo ? (
                                  <div className="flex items-center justify-center">
                                    <span
                                      className={`inline-flex items-center justify-center px-1.5 py-[0.5px] rounded text-[8.8px] sm:text-[9px] font-bold ${getScheduleCodeClasses(
                                        codigo
                                      )}`}
                                    >
                                      {codigo}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-[10px] text-slate-400 block text-center">
                                    {atividade || '—'}
                                  </span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {hasProducao && (
              <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/80 space-y-1.5 text-center">
                    <h2 className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-slate-900">
                      {producaoMeta!.titulo}
                    </h2>
                    {producaoMeta!.orientacao && (
                      <div className="px-2.5 py-1 rounded-md bg-amber-300 border border-amber-500 text-slate-950 text-[10px] font-extrabold inline-block shadow-2xs">
                        {producaoMeta!.orientacao}
                      </div>
                    )}
                  </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[440px] border-separate border-spacing-0 text-center">
                    <thead>
                      <tr>
                        <th
                          rowSpan={2}
                          className="sticky left-0 z-20 w-[74px] bg-slate-100 border-b border-r border-slate-200 px-1 py-1 text-[9.5px] font-black uppercase text-slate-700 text-center align-middle shadow-[2px_0_4px_-2px_rgba(15,23,42,0.12)]"
                        >
                          NOME
                        </th>
                        <th
                          rowSpan={2}
                          className="w-[40px] bg-slate-100 border-b border-r border-slate-300 px-0.5 py-1 text-[8.5px] font-black uppercase text-slate-700 text-center align-middle"
                        >
                          MAT.
                        </th>
                        <th className="bg-slate-100 border-b border-r border-slate-200 px-0.5 py-1 text-[10.5px] font-black uppercase text-slate-800 text-center align-middle">
                          KOPP
                        </th>
                        <th className="bg-slate-100 border-b border-r border-slate-200 px-0.5 py-1 text-[10.5px] font-black uppercase text-slate-800 text-center align-middle">
                          SPLICE
                        </th>
                        <th
                          colSpan={5}
                          className="bg-slate-100 border-b border-slate-200 px-0.5 py-1 text-[10.5px] font-black uppercase text-slate-800 text-center align-middle"
                        >
                          CONSÓRCIO
                        </th>
                      </tr>
                      <tr>
                        <th className="bg-slate-50 border-b border-r border-slate-200 px-0.5 py-1 text-[9.5px] font-black text-slate-800 text-center align-middle">
                          {producaoMeta!.colunas.koppCev}
                        </th>
                        <th className="bg-slate-50 border-b border-r border-slate-200 px-0.5 py-1 text-[9.5px] font-black text-slate-800 text-center align-middle">
                          {producaoMeta!.colunas.spliceDas}
                        </th>
                        <th className="bg-slate-50 border-b border-r border-slate-200 px-0.5 py-1 text-[9.5px] font-black text-slate-800 text-center align-middle">
                          {producaoMeta!.colunas.consorcioDas}
                        </th>
                        <th className="bg-slate-50 border-b border-r border-slate-200 px-0.5 py-1 text-[9.5px] font-black text-slate-800 text-center align-middle">
                          {producaoMeta!.colunas.consorcioDif}
                        </th>
                        <th className="bg-slate-50 border-b border-r border-slate-200 px-0.5 py-1 text-[8.5px] font-black text-slate-800 text-center align-middle">
                          {producaoMeta!.colunas.consorcioDifVideo}
                        </th>
                        <th className="bg-slate-50 border-b border-r border-slate-200 px-0.5 py-1 text-[9.5px] font-black text-slate-800 text-center align-middle">
                          {producaoMeta!.colunas.consorcioDcp}
                        </th>
                        <th className="bg-slate-50 border-b border-r border-slate-200 px-0.5 py-1 text-[9.5px] font-black text-slate-800 text-center align-middle">
                          {producaoMeta!.colunas.consorcioDtlp}
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {dataset!.servidores.map((srv, rowIdx) => {
                        const cargoToneClass = getCargoToneClasses(srv.cargo);
                        const rowBgClass =
                          rowIdx % 2 === 1 ? 'bg-slate-50/45' : 'bg-white';
                        const prodFields = getProductionFields(srv.producao);
                        const firstName = firstNamesMap.get(srv.id) || srv.nome;

                        return (
                          <tr key={`${srv.id}-prod-mobile`}>
                            <td
                              title={`${srv.nome}${srv.matricula ? `\nMatrícula ${srv.matricula}` : ''}`}
                              className={`sticky left-0 z-10 w-[74px] ${cargoToneClass} border-b border-r border-slate-200/90 px-1 py-1 text-center align-middle shadow-[2px_0_4px_-2px_rgba(15,23,42,0.12)]`}
                            >
                              <span className="text-[10px] font-bold text-slate-900 block text-center whitespace-normal break-words">
                                {firstName}
                              </span>
                            </td>
                            <td
                              className={`${cargoToneClass} border-b border-r border-slate-300/90 px-0.5 py-1 text-center align-middle font-mono text-[9px] font-bold text-slate-900 tabular-nums`}
                            >
                              {srv.matricula || '—'}
                            </td>
                            {prodFields.map((field, idx) => (
                              <td
                                key={field.key}
                                className={`px-0.5 py-1 text-center align-middle tabular-nums text-[10px] sm:text-[10.5px] font-normal text-slate-900 ${rowBgClass} border-b border-slate-200/80 ${
                                  idx < prodFields.length - 1
                                    ? 'border-r border-r-slate-200/80'
                                    : ''
                                }`}
                              >
                                <span className="block text-center">{field.value}</span>
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CSS dedicado para Impressão A4 Landscape em Única Página */}
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 5mm;
          }
          html,
          body {
            height: auto !important;
            min-height: auto !important;
            background-color: #ffffff !important;
            color: #000000 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #main-header,
          #system-navigation,
          #bottom-navigation,
          footer,
          .no-print {
            display: none !important;
          }
          main {
            padding: 0 !important;
            margin: 0 !important;
          }
          .printable-container {
            width: 287mm !important;
            max-width: 287mm !important;
            margin: 0 auto !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          table {
            width: 287mm !important;
            table-layout: fixed !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          tr,
          th,
          td {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            padding-top: 1px !important;
            padding-bottom: 1px !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>
    </div>
  );
};
