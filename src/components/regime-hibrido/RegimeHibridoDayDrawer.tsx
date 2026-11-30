import React, { useEffect, useMemo, useState } from 'react';
import { X, Search, AlertTriangle, Info, Users } from 'lucide-react';
import type {
  RegimeHibridoDia,
  RegimeHibridoRegistro,
  RegimeHibridoServidor,
} from '../../types/regimeHibrido';
import {
  getEquipeFilterSignature,
  normalizeText,
} from '../../services/regimeHibridoService';

interface RegimeHibridoDayDrawerProps {
  dia: RegimeHibridoDia | null;
  servidores: RegimeHibridoServidor[];
  legendasMap: Record<string, string>;
  onClose: () => void;
}

const WEEKDAY_NAMES_FULL = [
  'DOMINGO',
  'SEGUNDA-FEIRA',
  'TERÇA-FEIRA',
  'QUARTA-FEIRA',
  'QUINTA-FEIRA',
  'SEXTA-FEIRA',
  'SÁBADO',
];

export function getCodeToneClasses(codigo: string): {
  badge: string;
  headerBg: string;
} {
  const upper = codigo.toUpperCase();
  if (upper === 'PR') {
    return {
      badge: 'bg-slate-100 text-slate-600 border-slate-200',
      headerBg: 'bg-slate-50 border-slate-200 text-slate-700',
    };
  }
  if (upper === 'HO') {
    return {
      badge: 'bg-sky-50 text-sky-800 border-sky-200',
      headerBg: 'bg-sky-50/70 border-sky-200 text-sky-900',
    };
  }
  if (upper === 'FE') {
    return {
      badge: 'bg-rose-50 text-rose-800 border-rose-200',
      headerBg: 'bg-rose-50/70 border-rose-200 text-rose-900',
    };
  }
  if (upper === 'FR') {
    return {
      badge: 'bg-amber-100 text-amber-900 border-amber-300',
      headerBg: 'bg-amber-50 border-amber-300 text-amber-900',
    };
  }
  if (upper === 'PF') {
    return {
      badge: 'bg-orange-50 text-orange-800 border-orange-200',
      headerBg: 'bg-orange-50/70 border-orange-200 text-orange-900',
    };
  }
  if (upper === 'TRE' || upper === 'DRH' || upper === 'FO' || upper === 'FPL') {
    return {
      badge: 'bg-indigo-50 text-indigo-800 border-indigo-200',
      headerBg: 'bg-indigo-50/70 border-indigo-200 text-indigo-900',
    };
  }
  if (upper === 'AT') {
    return {
      badge: 'bg-purple-50 text-purple-800 border-purple-200',
      headerBg: 'bg-purple-50/70 border-purple-200 text-purple-900',
    };
  }
  if (upper === 'PL' || upper === 'OP' || upper === 'CG' || upper === 'CO') {
    return {
      badge: 'bg-teal-50 text-teal-800 border-teal-200',
      headerBg: 'bg-teal-50/70 border-teal-200 text-teal-900',
    };
  }
  return {
    badge: 'bg-amber-50 text-amber-900 border-amber-300',
    headerBg: 'bg-amber-50/70 border-amber-200 text-amber-900',
  };
}

export function sortCodesExceptionsFirst(codes: string[]): string[] {
  return [...codes].sort((a, b) => {
    const aIsPr = a === 'PR';
    const bIsPr = b === 'PR';
    if (aIsPr && !bIsPr) return 1;
    if (!aIsPr && bIsPr) return -1;
    return a.localeCompare(b, 'pt-BR');
  });
}

export const RegimeHibridoDayDrawer: React.FC<RegimeHibridoDayDrawerProps> = ({
  dia,
  servidores,
  legendasMap,
  onClose,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [codigoFilter, setCodigoFilter] = useState<string>('todos');
  const [equipeFilter, setEquipeFilter] = useState<string>('todas');

  useEffect(() => {
    setSearchTerm('');
    setCodigoFilter('todos');
    setEquipeFilter('todas');
  }, [dia?.dataIso]);

  useEffect(() => {
    if (!dia) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dia, onClose]);

  const codigosNoDia = useMemo(() => {
    if (!dia) return [];
    return sortCodesExceptionsFirst(Object.keys(dia.contagemPorCodigo));
  }, [dia]);

  const equipesNoDia = useMemo(() => {
    if (!dia) return [];
    const map = new Map<string, string>();
    for (const reg of dia.registros) {
      const info = getEquipeFilterSignature(reg.equipe);
      map.set(info.key, info.label);
    }
    return Array.from(map.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  }, [dia]);

  const filteredRegistros = useMemo(() => {
    if (!dia) return [];
    const q = normalizeText(searchTerm);

    return dia.registros.filter((reg) => {
      if (codigoFilter !== 'todos' && reg.valorOriginal !== codigoFilter) {
        return false;
      }
      if (
        equipeFilter !== 'todas' &&
        reg.equipeNormalizada !== equipeFilter
      ) {
        return false;
      }
      if (!q) return true;
      const nomeMatch = normalizeText(reg.servidor).includes(q);
      const btMatch = reg.bt ? normalizeText(reg.bt).includes(q) : false;
      const eqMatch = normalizeText(reg.equipe).includes(q);
      const sitMatch = reg.situacao
        ? normalizeText(reg.situacao).includes(q)
        : false;
      return nomeMatch || btMatch || eqMatch || sitMatch;
    });
  }, [dia, searchTerm, codigoFilter, equipeFilter]);

  const groupedRegistros = useMemo(() => {
    const groups = new Map<string, RegimeHibridoRegistro[]>();
    for (const reg of filteredRegistros) {
      if (!groups.has(reg.valorOriginal)) {
        groups.set(reg.valorOriginal, []);
      }
      groups.get(reg.valorOriginal)!.push(reg);
    }

    const orderedCodes = sortCodesExceptionsFirst(Array.from(groups.keys()));
    return orderedCodes.map((codigo) => {
      const items = (groups.get(codigo) || []).slice().sort((a, b) =>
        a.servidor.localeCompare(b.servidor, 'pt-BR')
      );
      return {
        codigo,
        descricao: legendasMap[codigo] || 'Código sem definição na legenda',
        isKnown: Boolean(legendasMap[codigo]),
        items,
      };
    });
  }, [filteredRegistros, legendasMap]);

  if (!dia) return null;

  const weekdayName = WEEKDAY_NAMES_FULL[dia.diaSemana] || '';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px] animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-drawer-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho do Dia */}
        <div className="px-5 py-4 sm:px-6 border-b border-slate-200 bg-slate-50/80 flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {weekdayName}
            </span>
            <h2
              id="day-drawer-title"
              className="text-lg sm:text-xl font-black text-slate-900 tracking-tight tabular-nums"
            >
              {dia.dataDisplay}
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 pt-0.5">
              <span className="inline-flex items-center gap-1 font-semibold">
                <Users className="w-3.5 h-3.5 text-slate-500" />
                <strong className="tabular-nums">{dia.totalComLancamento}</strong>{' '}
                com lançamento
              </span>
              {dia.totalSemLancamento > 0 && (
                <span className="text-slate-500 tabular-nums">
                  · {dia.totalSemLancamento} sem lançamento
                </span>
              )}
              {servidores.length > 0 && (
                <span className="text-slate-400 tabular-nums">
                  (total equipe: {servidores.length})
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
            aria-label="Fechar detalhes do dia"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filtros internos do dia */}
        {dia.registros.length > 0 && (
          <div className="px-5 py-3 sm:px-6 border-b border-slate-200 bg-white space-y-2.5 shrink-0">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="relative sm:col-span-5">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar nome ou BT..."
                  className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-slate-50 focus:bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none text-slate-900 placeholder:text-slate-400"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Limpar busca"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="sm:col-span-4">
                <select
                  value={codigoFilter}
                  onChange={(e) => setCodigoFilter(e.target.value)}
                  className="w-full py-2 px-2.5 text-xs sm:text-sm bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none text-slate-800 font-medium"
                  aria-label="Filtrar por situação"
                >
                  <option value="todos">Situação: Todas</option>
                  {codigosNoDia.map((cod) => (
                    <option key={cod} value={cod}>
                      {cod} — {legendasMap[cod] || 'Sem definição'} (
                      {dia.contagemPorCodigo[cod]})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <select
                  value={equipeFilter}
                  onChange={(e) => setEquipeFilter(e.target.value)}
                  className="w-full py-2 px-2.5 text-xs sm:text-sm bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none text-slate-800 font-medium"
                  aria-label="Filtrar por equipe"
                >
                  <option value="todas">Equipe: Todas</option>
                  {equipesNoDia.map((eq) => (
                    <option key={eq.key} value={eq.key}>
                      {eq.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Lista agrupada por situação (exceções antes de PR) */}
        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-5">
          {dia.registros.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-1.5">
              <Info className="w-5 h-5 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-700">
                Sem lançamentos neste dia
              </p>
              <p className="text-xs text-slate-500">
                Não há registros preenchidos na planilha para {dia.dataDisplay}.
              </p>
            </div>
          ) : groupedRegistros.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
              Nenhum servidor encontrado com os filtros selecionados neste dia.
            </div>
          ) : (
            groupedRegistros.map((group) => {
              const tone = getCodeToneClasses(group.codigo);
              return (
                <section key={group.codigo} className="space-y-2">
                  <div
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${tone.headerBg}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold border shrink-0 ${tone.badge}`}
                      >
                        {group.codigo}
                      </span>
                      <h3 className="text-xs font-extrabold uppercase tracking-wide truncate">
                        {group.descricao}
                      </h3>
                    </div>
                    <span className="text-xs font-black tabular-nums shrink-0">
                      {group.items.length}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
                    {group.items.map((reg) => (
                      <div
                        key={reg.id}
                        className="px-3.5 py-2.5 flex items-start justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs sm:text-sm font-bold text-slate-900 break-words">
                              {reg.servidor}
                            </span>
                            {reg.warnings.length > 0 && (
                              <span
                                title={reg.warnings.join(' | ')}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200"
                              >
                                <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                                Conferir
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                            <span>{reg.equipe}</span>
                            {reg.warnings.length > 0 && (
                              <span className="text-amber-700">
                                · {reg.warnings.join(' ')}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0">
                          {reg.bt ? (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-mono font-bold border ${
                                reg.btDuplicado
                                  ? 'bg-amber-50 text-amber-900 border-amber-300'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              BT {reg.bt}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              SEM BT
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
