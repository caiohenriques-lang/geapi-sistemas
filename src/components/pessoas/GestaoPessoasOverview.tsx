import React, { useMemo, useState } from 'react';
import {
  Search,
  AlertTriangle,
  Eye,
  X,
  Calculator,
} from 'lucide-react';
import type {
  FeriasServidor,
  ServidorUnificado,
} from '../../types/gestaoPessoas';
import { normalizeSearchText } from '../../services/pessoasService';

interface GestaoPessoasOverviewProps {
  servidores: ServidorUnificado[];
  cicloDrhVigenteLabel?: string;
  onSelectServidor: (servidor: ServidorUnificado) => void;
}

function parseNumericBt(bt?: string): number | null {
  const trimmed = String(bt || '').trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = parseInt(trimmed, 10);
  return Number.isNaN(num) ? null : num;
}

export function sortServidoresByNumericBt(
  list: ServidorUnificado[]
): ServidorUnificado[] {
  return [...list].sort((a, b) => {
    const btA = parseNumericBt(a.bt);
    const btB = parseNumericBt(b.bt);

    if (btA !== null && btB !== null) {
      if (btA !== btB) return btA - btB;
      return a.nome.localeCompare(b.nome, 'pt-BR');
    }
    if (btA !== null) return -1;
    if (btB !== null) return 1;
    return a.nome.localeCompare(b.nome, 'pt-BR');
  });
}

function getTodayIsoLocal(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatIsoDateBR(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const [year, month, day] = parts;
  return `${day}/${month}/${year}`;
}

export interface OverviewVacationPeriodItem {
  ordem: 1 | 2 | 3;
  ciclo: string;
  inicioIso: string;
  terminoIso: string;
  intervalDisplay: string;
  isOngoing: boolean;
  label: string;
}

export function getCurrentAndFutureVacationPeriods(
  feriasServidor?: FeriasServidor,
  todayIso: string = getTodayIsoLocal()
): OverviewVacationPeriodItem[] {
  if (!feriasServidor?.ciclos?.length) return [];

  const collected: Array<{
    ordem: 1 | 2 | 3;
    ciclo: string;
    inicioIso: string;
    terminoIso: string;
  }> = [];

  for (const ciclo of feriasServidor.ciclos) {
    for (const p of ciclo.periodos) {
      if (!p.isValido || !p.inicioIso || !p.terminoIso) continue;
      if (p.terminoIso < todayIso) continue;
      collected.push({
        ordem: p.ordem,
        ciclo: ciclo.ciclo,
        inicioIso: p.inicioIso,
        terminoIso: p.terminoIso,
      });
    }
  }

  collected.sort((a, b) => {
    const cmpStart = a.inicioIso.localeCompare(b.inicioIso);
    if (cmpStart !== 0) return cmpStart;
    const cmpEnd = a.terminoIso.localeCompare(b.terminoIso);
    if (cmpEnd !== 0) return cmpEnd;
    return a.ordem - b.ordem;
  });

  return collected.map((item) => {
    const isOngoing =
      item.inicioIso <= todayIso && item.terminoIso >= todayIso;
    const intervalDisplay = `${formatIsoDateBR(item.inicioIso)} – ${formatIsoDateBR(item.terminoIso)}`;
    const label = isOngoing
      ? `EM FÉRIAS: ${intervalDisplay}`
      : `${item.ordem}º período: ${intervalDisplay}`;

    return {
      ...item,
      intervalDisplay,
      isOngoing,
      label,
    };
  });
}

export const GestaoPessoasOverview: React.FC<GestaoPessoasOverviewProps> = ({
  servidores,
  onSelectServidor,
}) => {
  const todayIso = getTodayIsoLocal();
  const [searchTerm, setSearchTerm] = useState('');
  const [modalidadeFilter, setModalidadeFilter] = useState<
    'todos' | 'tre' | 'drh' | 'ferias' | 'atencao'
  >('todos');

  const filtered = useMemo(() => {
    const q = normalizeSearchText(searchTerm);

    const matching = servidores.filter((s) => {
      if (modalidadeFilter === 'tre' && !s.possuiTre) return false;
      if (modalidadeFilter === 'drh' && !s.possuiDrh) return false;
      if (modalidadeFilter === 'ferias' && !s.possuiFerias) return false;
      if (modalidadeFilter === 'atencao' && s.inconsistencias.length === 0)
        return false;

      if (!q) return true;

      const matchBt = s.bt ? normalizeSearchText(s.bt).includes(q) : false;
      const matchNome = s.nomeNormalizado.includes(q);
      const matchCargo = s.cargoNormalizado
        ? s.cargoNormalizado.includes(q)
        : false;
      const matchEquipe = s.equipeFerias
        ? normalizeSearchText(s.equipeFerias).includes(q)
        : false;
      const matchAlt = s.nomesAlternativos.some((alt) =>
        normalizeSearchText(alt).includes(q)
      );

      return matchBt || matchNome || matchCargo || matchEquipe || matchAlt;
    });

    return sortServidoresByNumericBt(matching);
  }, [servidores, searchTerm, modalidadeFilter]);

  return (
    <div className="space-y-4">
      {/* Barra de Pesquisa Unificada + Filtros Rápidos */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pesquisar servidor por nome, BT, cargo ou equipe..."
              className="w-full pl-9 pr-9 py-2 text-sm bg-slate-50/70 focus:bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none transition-all text-slate-900 placeholder:text-slate-400"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Limpar pesquisa"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'todos', label: 'Todos' },
                { id: 'tre', label: 'Com Folgas TRE' },
                { id: 'drh', label: 'Com Folgas DRH' },
                { id: 'ferias', label: 'Com Férias' },
                { id: 'atencao', label: 'Com Alertas' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setModalidadeFilter(opt.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                  modalidadeFilter === opt.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="text-[11px] text-slate-500 flex items-center justify-between">
          <span>
            Exibindo <strong>{filtered.length}</strong> de{' '}
            <strong>{servidores.length}</strong> registros
          </span>
        </div>
      </div>

      {/* Tabela Desktop */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4 w-24 text-center">BT</th>
                <th className="py-3 px-4 text-left">Servidor</th>
                <th className="py-3 px-4 text-center">Cargo</th>
                <th className="py-3 px-4 text-center">Folgas TRE</th>
                <th className="py-3 px-4 text-center">Folgas DRH</th>
                <th className="py-3 px-4 text-center">Férias</th>
                <th className="py-3 px-4 text-center w-36">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    Nenhum servidor encontrado para os filtros informados.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => {
                  const displayCargo = s.cargo || s.equipeFerias;
                  const vacationPeriods = getCurrentAndFutureVacationPeriods(
                    s.feriasServidor,
                    todayIso
                  );
                  return (
                    <tr
                      key={s.id}
                      className="hover:bg-slate-50/70 transition-colors group"
                    >
                      <td className="py-3 px-4 align-middle text-center">
                        {s.bt ? (
                          <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-slate-100 text-slate-800 border border-slate-200">
                            {s.bt}
                          </span>
                        ) : (
                          <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            SEM BT
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 align-middle text-left">
                        <div className="flex items-center justify-start gap-1.5">
                          <span className="font-bold text-slate-900">{s.nome}</span>
                          {s.inconsistencias.length > 0 && (
                            <span
                              title={`Informação da fonte requer conferência: ${s.inconsistencias.join(' | ')}`}
                              className="inline-flex items-center text-amber-600 shrink-0"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-middle text-center text-xs text-slate-600 font-medium">
                        {displayCargo || <span className="text-slate-400">—</span>}
                      </td>

                      <td className="py-3 px-4 align-middle text-center">
                        {s.possuiTre && s.saldoTre !== undefined ? (
                          <div className="space-y-0.5 flex flex-col items-center">
                            <span
                              className={`text-xs font-bold ${
                                s.saldoTre > 0
                                  ? 'text-indigo-700'
                                  : 'text-slate-600'
                              }`}
                            >
                              {s.saldoTre}{' '}
                              {s.saldoTre === 1 ? 'disponível' : 'disponíveis'}
                            </span>
                            {s.saldoTreCalculado && (
                              <span className="inline-flex items-center justify-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                <Calculator className="w-2.5 h-2.5" />
                                Saldo calculado
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </td>

                      <td className="py-3 px-4 align-middle text-center">
                        {s.possuiDrh && s.cicloDrhAtual ? (
                          <div className="text-center">
                            <span
                              className={`block text-xs font-bold ${
                                s.cicloDrhAtual.saldoDisponivel > 0
                                  ? 'text-emerald-700'
                                  : 'text-slate-600'
                              }`}
                            >
                              {s.cicloDrhAtual.saldoDisponivel > 0
                                ? `${s.cicloDrhAtual.saldoDisponivel} ${
                                    s.cicloDrhAtual.saldoDisponivel === 1
                                      ? 'disponível'
                                      : 'disponíveis'
                                  }`
                                : 'Esgotado'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Não consta no DRH
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 align-middle text-center">
                        {s.possuiFerias ? (
                          <div className="flex items-center justify-center gap-1.5">
                            {vacationPeriods.length > 0 ? (
                              <div className="flex flex-col items-center gap-0.5 text-center">
                                {vacationPeriods.map((vp) => (
                                  <span
                                    key={`${vp.ciclo}-${vp.ordem}-${vp.inicioIso}-${vp.terminoIso}`}
                                    className={`text-[11px] leading-snug whitespace-nowrap ${
                                      vp.isOngoing
                                        ? 'font-bold text-emerald-700'
                                        : 'font-medium text-slate-700'
                                    }`}
                                  >
                                    {vp.label}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">-</span>
                            )}
                            {s.feriasResumo?.hasInconsistency && (
                              <span
                                title={
                                  s.feriasServidor?.warnings.join(' | ') ||
                                  'Data de férias inconsistente na fonte — conferir.'
                                }
                                className="inline-flex items-center text-amber-600 shrink-0"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Não consta
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 align-middle text-center">
                        <button
                          type="button"
                          onClick={() => onSelectServidor(s)}
                          className="inline-flex items-center justify-center px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-700 hover:text-slate-950 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          INFO COMPLETA
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cards Responsivos Mobile */}
      <div className="md:hidden space-y-2.5">
        {filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
            Nenhum servidor encontrado para os filtros informados.
          </div>
        ) : (
          filtered.map((s) => {
            const displayCargo = s.cargo || s.equipeFerias;
            return (
              <div
                key={s.id}
                className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {s.bt ? (
                        <span className="px-1.5 py-0.5 rounded text-[11px] font-mono font-bold bg-slate-100 text-slate-800 border border-slate-200">
                          BT {s.bt}
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          SEM BT
                        </span>
                      )}
                      {displayCargo && (
                        <span className="text-[11px] font-semibold text-slate-500">
                          {displayCargo}
                        </span>
                      )}
                      {s.inconsistencias.length > 0 && (
                        <AlertTriangle
                          className="w-3.5 h-3.5 text-amber-600"
                          aria-label="Informação da fonte requer conferência"
                        />
                      )}
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 mt-1 break-words">
                      {s.nome}
                    </h4>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectServidor(s)}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-800 bg-slate-100 border border-slate-200"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Ver Ficha
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      Folgas TRE
                    </span>
                    {s.possuiTre && s.saldoTre !== undefined ? (
                      <span className="font-bold text-indigo-700">
                        {s.saldoTre} disp.
                        {s.saldoTreCalculado ? ' (calc.)' : ''}
                      </span>
                    ) : (
                      <span className="text-slate-400">Sem reg.</span>
                    )}
                  </div>

                  <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      Folgas DRH
                    </span>
                    {s.possuiDrh && s.cicloDrhAtual ? (
                      <span className="font-bold text-emerald-700">
                        {s.cicloDrhAtual.saldoDisponivel > 0
                          ? `${s.cicloDrhAtual.saldoDisponivel} disp. (${s.cicloDrhAtual.folgasUtilizadas}/5)`
                          : 'Esgotado'}
                      </span>
                    ) : (
                      <span className="text-slate-400">Não consta</span>
                    )}
                  </div>

                  <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      Férias
                    </span>
                    {s.possuiFerias && s.feriasResumo ? (
                      <span
                        className={`font-semibold inline-flex items-center gap-1 ${
                          s.feriasResumo.hasFuturePeriod
                            ? 'text-sky-700'
                            : 'text-slate-500'
                        }`}
                      >
                        <span className="truncate">{s.feriasResumo.label}</span>
                        {s.feriasResumo.hasInconsistency && (
                          <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                        )}
                      </span>
                    ) : (
                      <span className="text-slate-400">Não consta</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
