import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  AlertTriangle,
  Loader2,
  Printer,
  FileDown,
  ImageDown,
} from 'lucide-react';
import {
  captureEscalaCanvas,
  computeProducaoTotals,
  computeRowProducaoTotal,
  exportEscalaImage,
  exportEscalaPdf,
} from './exportEscalaPdf';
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

function formatPtBrProductionCell(value?: number | null): {
  value: string;
  isEmpty: boolean;
} {
  if (value === null || value === undefined) {
    return { value: '-', isEmpty: true };
  }
  return { value: formatPtBrNumber(value), isEmpty: false };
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
): Array<{ key: string; value: string; isEmpty?: boolean; isTotal?: boolean }> {
  return [
    { key: 'koppCev', ...formatPtBrProductionCell(prod?.koppCev) },
    { key: 'spliceDas', ...formatPtBrProductionCell(prod?.spliceDas) },
    { key: 'consorcioDas', ...formatPtBrProductionCell(prod?.consorcioDas) },
    { key: 'consorcioDif', ...formatPtBrProductionCell(prod?.consorcioDif) },
    {
      key: 'consorcioDifVideo',
      ...formatPtBrProductionCell(prod?.consorcioDifVideo),
    },
    { key: 'consorcioDcp', ...formatPtBrProductionCell(prod?.consorcioDcp) },
    { key: 'consorcioDtlp', ...formatPtBrProductionCell(prod?.consorcioDtlp) },
    {
      key: 'total',
      value: formatPtBrNumber(computeRowProducaoTotal(prod)),
      isEmpty: false,
      isTotal: true,
    },
  ];
}

export const EscalaModule: React.FC = () => {
  const [dataset, setDataset] = useState<EscalaDataset | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [isExportingImage, setIsExportingImage] = useState<boolean>(false);
  const [isPreparingPrint, setIsPreparingPrint] = useState<boolean>(false);
  const [printSnapshotUrl, setPrintSnapshotUrl] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const exportRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintSnapshotUrl(null);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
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

  const producaoTotalFields = useMemo(() => {
    if (!hasProducao || !dataset?.servidores) return null;
    const totals = computeProducaoTotals(dataset.servidores);
    return [
      { key: 'koppCev', value: formatPtBrNumber(totals.koppCev) },
      { key: 'spliceDas', value: formatPtBrNumber(totals.spliceDas) },
      { key: 'consorcioDas', value: formatPtBrNumber(totals.consorcioDas) },
      { key: 'consorcioDif', value: formatPtBrNumber(totals.consorcioDif) },
      {
        key: 'consorcioDifVideo',
        value: formatPtBrNumber(totals.consorcioDifVideo),
      },
      { key: 'consorcioDcp', value: formatPtBrNumber(totals.consorcioDcp) },
      { key: 'consorcioDtlp', value: formatPtBrNumber(totals.consorcioDtlp) },
      {
        key: 'totalGeral',
        value: '',
        isTotal: true,
      },
    ];
  }, [hasProducao, dataset?.servidores]);

  const handlePrint = async () => {
    if (!dataset || !exportRef.current || isPreparingPrint) return;
    setExportError(null);
    setIsPreparingPrint(true);
    try {
      const canvas = await captureEscalaCanvas(exportRef.current);
      const dataUrl = canvas.toDataURL('image/png', 1.0);
      const img = new Image();
      img.src = dataUrl;
      await img.decode().catch(() => {});

      setPrintSnapshotUrl(dataUrl);
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );
      window.print();
    } catch (err) {
      console.error('[ESCALA PRINT] Falha ao preparar impressão:', err);
      window.print();
    } finally {
      setIsPreparingPrint(false);
    }
  };

  const handleExportImage = async () => {
    if (!dataset || !exportRef.current || isExportingImage) return;
    setExportError(null);
    setIsExportingImage(true);
    try {
      await exportEscalaImage({
        element: exportRef.current,
        dataset,
      });
    } catch (err) {
      console.error('[ESCALA IMAGE] Falha na exportação da imagem:', err);
      setExportError('Não foi possível exportar a imagem. Tente novamente.');
    } finally {
      setIsExportingImage(false);
    }
  };

  const handleExportPdf = async () => {
    if (!dataset || !exportRef.current || isExportingPdf) return;
    setExportError(null);
    setIsExportingPdf(true);
    try {
      await exportEscalaPdf({
        element: exportRef.current,
        dataset,
      });
    } catch (err) {
      console.error('[ESCALA PDF] Falha na exportação do PDF:', err);
      setExportError('Não foi possível exportar o PDF. Tente novamente.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const moduleHeaderBlock = (
    <>
      <div className="relative bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 min-h-[64px] shadow-2xs flex items-center justify-center">
        <h1 className="text-center text-base sm:text-lg font-black text-slate-900 tracking-tight uppercase leading-tight">
          ESCALA DE ATIVIDADES ADMINISTRATIVAS
        </h1>

        {/* Timbre institucional superior direito: oculto na tela normal (evita duplicidade com o Header global), visível apenas nas exportações e impressão sem deslocar o título do centro */}
        <div
          data-export-only="true"
          className="hidden print:flex items-center gap-2.5 text-right shrink-0 sm:absolute sm:right-5 sm:top-1/2 sm:-translate-y-1/2"
        >
          <div className="text-right">
            <span className="text-xs sm:text-[13px] font-black tracking-wide text-slate-900 uppercase block leading-tight">
              GEAPI / PBH
            </span>
            <span className="text-[10px] sm:text-[10.5px] font-semibold text-slate-600 block leading-tight mt-0.5">
              Gerência de Análise e Processamento de Infrações
            </span>
          </div>
          <img
            src="/logo_pbh_bhtrans.png"
            alt="Prefeitura de Belo Horizonte / BHTRANS"
            className="h-7 sm:h-8 w-auto object-contain shrink-0"
          />
        </div>
      </div>

      <div
        data-export-hide="true"
        className="w-full flex flex-wrap justify-end items-center gap-2 no-print"
      >
        <button
          type="button"
          onClick={handlePrint}
          disabled={isLoading || hasError || isPreparingPrint}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
          title="Imprimir Escala"
        >
          <Printer className="w-3.5 h-3.5 text-slate-600" />
          {isPreparingPrint ? 'Preparando...' : 'Imprimir'}
        </button>

        <button
          type="button"
          onClick={handleExportImage}
          disabled={isLoading || hasError || isExportingImage}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
          title="Exportar imagem PNG"
        >
          <ImageDown className="w-3.5 h-3.5 text-slate-600" />
          {isExportingImage ? 'Gerando imagem...' : 'Exportar imagem'}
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
    </>
  );

  return (
    <div className="max-w-[1540px] mx-auto px-4 sm:px-6 py-3 sm:py-4 space-y-2.5 animate-fadeIn escala-module-shell">
      {exportError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold px-4 py-2.5 rounded-xl flex items-center justify-between gap-2 no-print">
          <span>{exportError}</span>
          <button
            type="button"
            onClick={() => setExportError(null)}
            className="text-rose-700 hover:text-rose-950 font-bold cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Área principal */}
      {isLoading ? (
        <>
          {moduleHeaderBlock}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs p-10 flex flex-col items-center justify-center gap-2.5 text-center">
            <Loader2 className="w-6 h-6 text-slate-600 animate-spin" />
            <p className="text-xs font-medium text-slate-600">
              Carregando escala oficial publicada...
            </p>
          </div>
        </>
      ) : hasError ? (
        <>
          {moduleHeaderBlock}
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
        </>
      ) : (
        <>
          <div
            ref={exportRef}
            className={`printable-container bg-transparent print:bg-white rounded-2xl space-y-2 ${
              printSnapshotUrl ? 'print:hidden print-hidden-snapshot' : ''
            }`}
          >
            {moduleHeaderBlock}

            {/* DESKTOP & TABLET: Tabela unificada com prioridade máxima para a Escala e largura estritamente mínima para a Produção */}
            <div
              data-export-desktop="true"
              className="hidden md:block print:block bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden print:shadow-none"
            >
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
                    <col style={{ width: '3.07%' }} />
                    <col style={{ width: '3.07%' }} />
                    <col style={{ width: '3.07%' }} />
                    <col style={{ width: '3.07%' }} />
                    <col style={{ width: '3.07%' }} />
                    <col style={{ width: '3.07%' }} />
                    <col style={{ width: '3.07%' }} />
                    <col style={{ width: '3.51%' }} />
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
                        PERÍODO: {dataset!.periodoLabel}
                      </th>
                      <th
                        colSpan={8}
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
                            ? 'bg-red-400 text-white border-b border-b-red-400 border-l-2 border-r-2 border-l-red-300 border-r-red-300'
                            : 'bg-slate-50 border-b border-r border-slate-200'
                        }`}
                      >
                        <div className="flex flex-col items-center justify-center leading-tight">
                          <span
                            className={`text-[8.5px] font-bold uppercase tracking-wider ${
                              day.isToday ? 'text-red-50' : 'text-slate-500'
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
                        <th
                          scope="col"
                          rowSpan={2}
                          className="bg-slate-100 border-b border-l border-l-slate-300 border-slate-200 px-0.5 py-1 text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider text-slate-900 text-center align-middle"
                        >
                          TOTAL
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
                        className="h-[56px] group hover:bg-slate-50/90 transition-colors"
                      >
                        {/* NOME: ~7% */}
                        <td
                          title={`${srv.nome}${srv.matricula ? `\nMatrícula ${srv.matricula}` : ''}`}
                          className={`${cargoToneClass} group-hover:brightness-[0.97] border-b border-r border-slate-200/90 px-1 py-0 text-center align-middle`}
                        >
                          <span className="text-[12px] font-bold text-slate-900 block leading-tight text-center whitespace-normal break-words">
                            {firstName}
                          </span>
                        </td>

                        {/* MATRÍCULA: ~5% */}
                        <td
                          title={
                            srv.matricula ? `Matrícula ${srv.matricula}` : undefined
                          }
                          className={`${cargoToneClass} group-hover:brightness-[0.97] border-b border-r border-slate-300/90 px-0.5 py-0 text-center align-middle`}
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
                            ? 'bg-red-50/70'
                            : rowBgClass;

                          const tdBorder = day.isToday
                            ? 'border-b border-b-slate-200/80 border-l-2 border-r-2 border-l-red-300 border-r-red-300'
                            : 'border-b border-r border-slate-200/80';

                          const hasAnyContent = Boolean(codigo || atividade);
                          const tooltip = hasAnyContent
                            ? buildCellTooltip(
                                srv,
                                day.dateStr,
                                day.weekdayFull,
                                codigo,
                                atividade,
                                dataset!.legendasMap
                              )
                            : undefined;

                          return (
                            <td
                              key={day.isoDate}
                              title={tooltip}
                              className={`px-1 py-0 text-center align-middle ${tdBorder} ${tdBg}`}
                            >
                              <div
                                data-escala-cell="true"
                                className="w-full h-[56px] min-h-[56px] flex flex-col items-center justify-center gap-[4px] text-center"
                              >
                                {codigo && (
                                  <span
                                    data-escala-badge="true"
                                    className={`h-[18px] min-h-[18px] px-1.5 rounded inline-flex items-center justify-center leading-none text-[9.2px] sm:text-[9.5px] font-bold select-none ${getScheduleCodeClasses(
                                      codigo
                                    )}`}
                                  >
                                    {codigo}
                                  </span>
                                )}

                                {atividade && (
                                  <span
                                    className={`text-[10.5px] sm:text-[11px] whitespace-normal leading-[1.05] text-center break-words ${
                                      activityColor
                                        ? 'font-semibold text-slate-900'
                                        : 'font-medium text-slate-700'
                                    }`}
                                  >
                                    {atividade}
                                  </span>
                                )}

                                {!codigo && !atividade && (
                                  <span className="text-[10.5px] text-slate-300 leading-none">
                                    —
                                  </span>
                                )}
                              </div>
                            </td>
                          );
                        })}

                        {/* PRODUÇÃO COMPACTA (~25% total) incluindo coluna horizontal TOTAL */}
                        {hasProducao &&
                          prodFields.map((field, idx) => (
                            <td
                              key={field.key}
                              title={
                                !field.isEmpty && field.value
                                  ? `${srv.nome} — ${field.value}`
                                  : undefined
                              }
                              className={`px-0.5 py-0 text-center align-middle tabular-nums text-[9.5px] sm:text-[10px] border-b border-slate-200/80 ${
                                field.isTotal
                                  ? 'bg-slate-100/75 font-bold text-slate-900 border-l border-l-slate-300'
                                  : `${
                                      field.isEmpty
                                        ? 'font-normal text-slate-400'
                                        : 'font-normal text-slate-900'
                                    } ${rowBgClass} ${
                                      idx === 0
                                        ? 'border-l-2 border-l-slate-300 border-r border-r-slate-200/80'
                                        : idx < prodFields.length - 2
                                        ? 'border-r border-r-slate-200/80'
                                        : ''
                                    }`
                              }`}
                            >
                              <span className="block text-center whitespace-nowrap">
                                {field.value}
                              </span>
                            </td>
                          ))}
                      </tr>
                    );
                  })}
                </tbody>

                {hasProducao && producaoTotalFields && (
                  <tfoot>
                    <tr
                      data-producao-total="desktop"
                      className="h-[34px] bg-slate-100"
                    >
                      <td
                        colSpan={2 + dataset!.days.length}
                        className="bg-slate-100 border-t-2 border-t-slate-300 px-3 py-1 text-right align-middle text-[11px] font-extrabold uppercase tracking-wider text-slate-900"
                      >
                        TOTAL
                      </td>
                      {producaoTotalFields.map((field, idx) => (
                        <td
                          key={field.key}
                          className={`bg-slate-100 border-t-2 border-t-slate-300 px-0.5 py-1 text-center align-middle tabular-nums text-[10px] sm:text-[10.5px] font-extrabold text-slate-900 ${
                            field.isTotal
                              ? 'border-l border-l-slate-300'
                              : idx === 0
                              ? 'border-l-2 border-l-slate-300 border-r border-r-slate-200/90'
                              : idx < producaoTotalFields.length - 2
                              ? 'border-r border-r-slate-200/90'
                              : ''
                          }`}
                        >
                          <span className="block text-center whitespace-nowrap">
                            {field.value}
                          </span>
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          {/* MOBILE / TABLET: Mantém scroll horizontal fluido */}
          <div data-export-mobile="true" className="md:hidden print:hidden space-y-3">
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
                              ? 'bg-red-400 text-white border-b border-b-red-400 border-l-2 border-r-2 border-l-red-300 border-r-red-300'
                              : 'bg-slate-50 border-b border-r border-slate-200'
                          }`}
                        >
                          <div className="flex flex-col items-center justify-center leading-tight">
                            <span
                              className={`text-[8px] font-bold uppercase ${
                                day.isToday ? 'text-red-50' : 'text-slate-500'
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
                        <tr key={srv.id} className="h-[48px]">
                          <td
                            title={`${srv.nome}${srv.matricula ? `\nMatrícula ${srv.matricula}` : ''}`}
                            className={`sticky left-0 z-10 w-[74px] ${cargoToneClass} border-b border-r border-slate-200/90 px-1 py-0 text-center align-middle shadow-[2px_0_4px_-2px_rgba(15,23,42,0.12)]`}
                          >
                            <span className="text-[11.5px] font-bold text-slate-900 block leading-tight text-center whitespace-normal break-words">
                              {firstName}
                            </span>
                          </td>
                          <td
                            className={`${cargoToneClass} border-b border-r border-slate-300/90 px-0.5 py-0 text-center align-middle font-mono text-[9px] font-bold text-slate-900 tabular-nums`}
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
                              ? 'bg-red-50/70'
                              : rowBgClass;
                            const tdBorder = day.isToday
                              ? 'border-b border-b-slate-200/80 border-l-2 border-r-2 border-l-red-300 border-r-red-300'
                              : 'border-b border-r border-slate-200/80';

                            return (
                              <td
                                key={day.isoDate}
                                className={`px-1 py-0 text-center align-middle ${tdBorder} ${tdBg}`}
                              >
                                <div
                                  data-escala-cell="true"
                                  className="w-full h-[48px] min-h-[48px] flex flex-col items-center justify-center gap-[4px] text-center"
                                >
                                  {codigo && (
                                    <span
                                      data-escala-badge="true"
                                      className={`h-[18px] min-h-[18px] px-1.5 rounded inline-flex items-center justify-center leading-none text-[8.8px] sm:text-[9px] font-bold select-none ${getScheduleCodeClasses(
                                        codigo
                                      )}`}
                                    >
                                      {codigo}
                                    </span>
                                  )}

                                  {atividade && (
                                    <span
                                      className={`text-[10px] whitespace-normal leading-[1.05] text-center break-words ${
                                        activityColor
                                          ? 'font-semibold text-slate-900'
                                          : 'font-medium text-slate-700'
                                      }`}
                                    >
                                      {atividade}
                                    </span>
                                  )}

                                  {!codigo && !atividade && (
                                    <span className="text-[10px] text-slate-300 leading-none">
                                      —
                                    </span>
                                  )}
                                </div>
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
                  <table className="w-full min-w-[490px] border-separate border-spacing-0 text-center">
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
                        <th
                          rowSpan={2}
                          className="bg-slate-100 border-b border-l border-l-slate-300 border-slate-200 px-1 py-1 text-[10px] font-black uppercase text-slate-900 text-center align-middle"
                        >
                          TOTAL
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
                        <th className="bg-slate-50 border-b border-slate-200 px-0.5 py-1 text-[9.5px] font-black text-slate-800 text-center align-middle">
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
                              <span className="text-[11.5px] font-bold text-slate-900 block leading-tight text-center whitespace-normal break-words">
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
                                className={`px-1 py-1 text-center align-middle tabular-nums text-[10px] sm:text-[10.5px] border-b border-slate-200/80 ${
                                  field.isTotal
                                    ? 'bg-slate-100/75 font-bold text-slate-900 border-l border-l-slate-300'
                                    : `${
                                        field.isEmpty
                                          ? 'font-normal text-slate-400'
                                          : 'font-normal text-slate-900'
                                      } ${rowBgClass} ${
                                        idx < prodFields.length - 2
                                          ? 'border-r border-r-slate-200/80'
                                          : ''
                                      }`
                                }`}
                              >
                                <span className="block text-center whitespace-nowrap">
                                  {field.value}
                                </span>
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>

                    {producaoTotalFields && (
                      <tfoot>
                        <tr
                          data-producao-total="mobile"
                          className="bg-slate-100"
                        >
                          <td
                            colSpan={2}
                            className="sticky left-0 z-10 bg-slate-100 border-t-2 border-t-slate-300 border-r border-r-slate-300 px-1.5 py-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-900 text-center align-middle shadow-[2px_0_4px_-2px_rgba(15,23,42,0.12)]"
                          >
                            TOTAL
                          </td>
                          {producaoTotalFields.map((field, idx) => (
                            <td
                              key={field.key}
                              className={`bg-slate-100 border-t-2 border-t-slate-300 px-1 py-1.5 text-center align-middle tabular-nums text-[10.5px] font-extrabold text-slate-900 ${
                                field.isTotal
                                  ? 'border-l border-l-slate-300'
                                  : idx < producaoTotalFields.length - 2
                                  ? 'border-r border-r-slate-200/90'
                                  : ''
                              }`}
                            >
                              <span className="block text-center whitespace-nowrap">
                                {field.value}
                              </span>
                            </td>
                          ))}
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            )}
          </div>
          </div>

          {/* Snapshot em alta resolução exclusivo para impressão em 1 única página A4 paisagem */}
          {printSnapshotUrl && (
            <div className="hidden print:flex print-snapshot-sheet items-center justify-center bg-white">
              <img
                src={printSnapshotUrl}
                alt="Escala de Atividades Administrativas"
                className="max-w-full max-h-full w-auto h-auto object-contain"
              />
            </div>
          )}
        </>
      )}

      {/* CSS dedicado para Impressão A4 Landscape em Única Página */}
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 4mm;
          }
          html,
          body {
            width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            background-color: #ffffff !important;
            color: #000000 !important;
            overflow: hidden !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .min-h-screen {
            min-height: 0 !important;
            height: auto !important;
          }
          #main-header,
          #system-navigation,
          #bottom-navigation,
          footer,
          .no-print {
            display: none !important;
          }
          main,
          .escala-module-shell {
            padding: 0 !important;
            margin: 0 !important;
            max-width: none !important;
            width: 100% !important;
          }
          .print-snapshot-sheet {
            display: flex !important;
            width: 289mm !important;
            height: 198mm !important;
            max-width: 289mm !important;
            max-height: 198mm !important;
            margin: 0 auto !important;
            padding: 0 !important;
            overflow: hidden !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          .printable-container.print-hidden-snapshot {
            display: none !important;
          }
          .printable-container {
            width: 1360px !important;
            max-width: none !important;
            margin: 0 auto !important;
            padding: 0 !important;
            zoom: 0.72;
            max-height: 198mm !important;
            overflow: hidden !important;
            box-shadow: none !important;
            border: none !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          tr,
          th,
          td {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>
    </div>
  );
};
