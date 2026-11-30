import React, { useMemo } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import type { RegimeHibridoDia } from '../../types/regimeHibrido';
import {
  getCodeToneClasses,
  sortCodesExceptionsFirst,
} from './RegimeHibridoDayDrawer';

interface RegimeHibridoCalendarViewProps {
  selectedMesAno: string; // YYYY-MM
  diasByIso: Record<string, RegimeHibridoDia>;
  legendasMap: Record<string, string>;
  onSelectDay: (dia: RegimeHibridoDia) => void;
}

const WEEKDAYS_SHORT = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM'];

function buildMonthGridDays(
  mesAnoKey: string,
  diasByIso: Record<string, RegimeHibridoDia>
): Array<{
  dateIso: string;
  dayNumber: number;
  isWeekend: boolean;
  diaData: RegimeHibridoDia | null;
} | null> {
  const [yStr, mStr] = mesAnoKey.split('-');
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);
  if (!year || !month) return [];

  const firstDay = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  // Monday = 0, Tuesday = 1, ..., Sunday = 6
  const startOffset = (firstDay.getDay() + 6) % 7;

  const cells: Array<{
    dateIso: string;
    dayNumber: number;
    isWeekend: boolean;
    diaData: RegimeHibridoDia | null;
  } | null> = [];

  for (let i = 0; i < startOffset; i++) {
    cells.push(null);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const mm = String(month).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    const dateIso = `${year}-${mm}-${dd}`;
    const dow = new Date(year, month - 1, d).getDay();
    const isWeekend = dow === 0 || dow === 6;

    cells.push({
      dateIso,
      dayNumber: d,
      isWeekend,
      diaData: diasByIso[dateIso] || null,
    });
  }

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return cells;
}

export const RegimeHibridoCalendarView: React.FC<
  RegimeHibridoCalendarViewProps
> = ({ selectedMesAno, diasByIso, legendasMap, onSelectDay }) => {
  const cells = useMemo(
    () => buildMonthGridDays(selectedMesAno, diasByIso),
    [selectedMesAno, diasByIso]
  );

  const monthHasEntries = useMemo(() => {
    return cells.some(
      (c) => c !== null && c.diaData && c.diaData.totalComLancamento > 0
    );
  }, [cells]);

  const handleOpenCell = (
    cell: NonNullable<(typeof cells)[number]>
  ) => {
    if (cell.diaData) {
      onSelectDay(cell.diaData);
      return;
    }

    const [yyyy, mm, dd] = cell.dateIso.split('-');
    const dow = new Date(
      parseInt(yyyy, 10),
      parseInt(mm, 10) - 1,
      parseInt(dd, 10)
    ).getDay();

    onSelectDay({
      dataIso: cell.dateIso,
      dataDisplay: `${dd}/${mm}/${yyyy}`,
      mesAnoKey: selectedMesAno,
      diaSemana: dow,
      registros: [],
      contagemPorCodigo: {},
      totalComLancamento: 0,
      totalSemLancamento: 0,
      warnings: [],
    });
  };

  return (
    <div className="space-y-3">
      {!monthHasEntries && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
          <Info className="w-4 h-4 text-slate-400 shrink-0" />
          <span>Não há programação publicada para este mês.</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
        {/* Cabeçalho dos dias da semana (SEG -> DOM) */}
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/90">
          {WEEKDAYS_SHORT.map((wd, idx) => (
            <div
              key={wd}
              className={`py-2 px-1 text-center text-[10px] sm:text-[11px] font-bold uppercase tracking-wider ${
                idx >= 5 ? 'text-slate-400' : 'text-slate-600'
              }`}
            >
              {wd}
            </div>
          ))}
        </div>

        {/* Grade de dias */}
        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
          {cells.map((cell, idx) => {
            if (!cell) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="min-h-[72px] sm:min-h-[96px] bg-slate-50/50"
                />
              );
            }

            const dia = cell.diaData;
            const hasEntries = Boolean(dia && dia.totalComLancamento > 0);
            const orderedCodes = dia
              ? sortCodesExceptionsFirst(Object.keys(dia.contagemPorCodigo))
              : [];
            const exceptionCodes = orderedCodes.filter((c) => c !== 'PR');
            const prCount = dia?.contagemPorCodigo['PR'] || 0;
            const hasWarnings = Boolean(dia && dia.warnings.length > 0);

            return (
              <button
                key={cell.dateIso}
                type="button"
                onClick={() => handleOpenCell(cell)}
                className={`min-w-0 min-h-[72px] sm:min-h-[96px] p-1 sm:p-2 text-left flex flex-col justify-between transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-500 ${
                  hasEntries
                    ? 'bg-white hover:bg-slate-50/90'
                    : cell.isWeekend
                    ? 'bg-slate-50/70 hover:bg-slate-100/70'
                    : 'bg-slate-50/30 hover:bg-slate-50'
                }`}
                aria-label={`Ver dia ${cell.dateIso}`}
              >
                {/* Linha superior do quadrinho: número do dia */}
                <div className="flex items-center justify-between gap-1 w-full">
                  <span
                    className={`text-[11px] sm:text-xs font-black tabular-nums leading-none ${
                      hasEntries
                        ? 'text-slate-900'
                        : cell.isWeekend
                        ? 'text-slate-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {cell.dayNumber}
                  </span>

                  {hasWarnings && (
                    <span
                      title={dia?.warnings.join(' | ')}
                      className="text-amber-600 shrink-0"
                    >
                      <AlertTriangle className="w-3 h-3" />
                    </span>
                  )}
                </div>

                {/* Conteúdo compacto: exceções primeiro, PR por último */}
                {!hasEntries ? (
                  <div className="pt-1">
                    <span className="hidden sm:inline text-[10px] text-slate-400 italic">
                      Sem registros
                    </span>
                  </div>
                ) : (
                  <div className="space-y-1 pt-1 w-full overflow-hidden">
                    {exceptionCodes.length > 0 && (
                      <div className="flex flex-wrap gap-0.5 sm:gap-1">
                        {exceptionCodes.map((cod) => {
                          const tone = getCodeToneClasses(cod);
                          const count = dia!.contagemPorCodigo[cod];
                          return (
                            <span
                              key={cod}
                              title={`${cod}: ${
                                legendasMap[cod] || 'Sem definição na legenda'
                              } (${count})`}
                              className={`inline-flex items-center gap-0.5 max-w-full px-0.5 sm:px-1.5 py-0.5 rounded text-[8.5px] sm:text-[10px] font-bold border leading-none tabular-nums ${tone.badge}`}
                            >
                              <span className="truncate">{cod}</span>
                              <span>{count}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {prCount > 0 && (
                      <div className="flex">
                        <span
                          title={`PR: ${
                            legendasMap['PR'] || 'PRESENCIAL CETAI'
                          } (${prCount})`}
                          className="inline-flex items-center gap-0.5 max-w-full px-0.5 sm:px-1.5 py-0.5 rounded text-[8.5px] sm:text-[10px] font-medium border leading-none tabular-nums bg-slate-50 text-slate-500 border-slate-200/80"
                        >
                          <span>PR</span>
                          <span>{prCount}</span>
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
