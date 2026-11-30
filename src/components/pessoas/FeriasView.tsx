import React, { useMemo, useState } from 'react';
import {
  Search,
  AlertTriangle,
  Eye,
  X,
  CalendarRange,
} from 'lucide-react';
import type { FeriasServidor, ServidorUnificado } from '../../types/gestaoPessoas';
import { normalizeSearchText } from '../../services/pessoasService';

interface FeriasViewProps {
  feriasServidores: FeriasServidor[];
  periodosAquisitivosDisponiveis: string[];
  servidoresById: Map<string, ServidorUnificado>;
  onSelectServidor: (servidor: ServidorUnificado) => void;
}

export const FeriasView: React.FC<FeriasViewProps> = ({
  feriasServidores,
  periodosAquisitivosDisponiveis,
  servidoresById,
  onSelectServidor,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [equipeFilter, setEquipeFilter] = useState<string>('todas');
  const [periodoFilter, setPeriodoFilter] = useState<string>('todos');
  const [statusFilter, setStatusFilter] = useState<
    'todos' | 'com-periodos' | 'sem-periodos' | 'com-inconsistencia'
  >('todos');

  const equipesDisponiveis = useMemo(() => {
    return Array.from(
      new Set<string>(feriasServidores.map((s) => s.equipe).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [feriasServidores]);

  const rows = useMemo(() => {
    const q = normalizeSearchText(searchTerm);

    return feriasServidores
      .map((srv) => {
        const ciclosVisiveis =
          periodoFilter === 'todos'
            ? srv.ciclos
            : srv.ciclos.filter((c) => c.ciclo === periodoFilter);
        return { srv, ciclosVisiveis };
      })
      .filter(({ srv, ciclosVisiveis }) => {
        if (equipeFilter !== 'todos' && srv.equipe !== equipeFilter) {
          return false;
        }

        if (periodoFilter !== 'todos' && ciclosVisiveis.length === 0) {
          return false;
        }

        const totalPeriodos = ciclosVisiveis.reduce(
          (acc, c) => acc + c.periodos.length,
          0
        );

        if (statusFilter === 'com-periodos' && totalPeriodos === 0) {
          return false;
        }
        if (statusFilter === 'sem-periodos' && totalPeriodos > 0) {
          return false;
        }
        if (statusFilter === 'com-inconsistencia' && srv.warnings.length === 0) {
          return false;
        }

        if (!q) return true;
        const btNorm = srv.bt ? normalizeSearchText(srv.bt) : '';
        const nomeNorm = normalizeSearchText(srv.nomeExibicao);
        const equipeNorm = normalizeSearchText(srv.equipe);
        return (
          btNorm.includes(q) || nomeNorm.includes(q) || equipeNorm.includes(q)
        );
      })
      .sort((a, b) =>
        a.srv.nomeExibicao.localeCompare(b.srv.nomeExibicao, 'pt-BR')
      );
  }, [feriasServidores, searchTerm, equipeFilter, periodoFilter, statusFilter]);

  const handleOpenFicha = (srv: FeriasServidor) => {
    const key = srv.bt ? `bt:${srv.bt}` : `ferias:${srv.idInterno}`;
    const match = servidoresById.get(key);
    if (match) {
      onSelectServidor(match);
    }
  };

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="relative sm:col-span-4">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por nome ou BT..."
              className="w-full pl-9 pr-8 py-2 text-sm bg-slate-50/70 focus:bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none transition-all text-slate-900 placeholder:text-slate-400"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Limpar busca"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="sm:col-span-3">
            <select
              value={equipeFilter}
              onChange={(e) => setEquipeFilter(e.target.value)}
              className="w-full py-2 px-3 text-sm bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none text-slate-800 font-medium"
              aria-label="Filtrar por equipe"
            >
              <option value="todas">Equipe: Todas</option>
              {equipesDisponiveis.map((eq) => (
                <option key={eq} value={eq}>
                  {eq}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              value={periodoFilter}
              onChange={(e) => setPeriodoFilter(e.target.value)}
              className="w-full py-2 px-3 text-sm bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none text-slate-800 font-medium"
              aria-label="Filtrar por período aquisitivo"
            >
              <option value="todos">Período Aquisitivo: Todos</option>
              {periodosAquisitivosDisponiveis.map((ciclo) => (
                <option key={ciclo} value={ciclo}>
                  {ciclo}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as
                    | 'todos'
                    | 'com-periodos'
                    | 'sem-periodos'
                    | 'com-inconsistencia'
                )
              }
              className="w-full py-2 px-3 text-sm bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none text-slate-800 font-medium"
              aria-label="Filtrar por situação"
            >
              <option value="todos">Todos</option>
              <option value="com-periodos">Com períodos</option>
              <option value="sem-periodos">Sem períodos</option>
              <option value="com-inconsistencia">Com inconsistência</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
          <span className="inline-flex items-center gap-1.5">
            <CalendarRange className="w-3.5 h-3.5 text-sky-600" />
            <span>
              <strong>{rows.length}</strong> servidor(es) exibido(s)
            </span>
          </span>
          <span>
            Registros sem inferência de status por cor (apenas dados da fonte)
          </span>
        </div>
      </div>

      {/* Tabela Desktop */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4 w-20">BT</th>
                <th className="py-3 px-4">Servidor</th>
                <th className="py-3 px-4">Equipe</th>
                <th className="py-3 px-4 w-28">Data Direito</th>
                <th className="py-3 px-4">Período Aquisitivo</th>
                <th className="py-3 px-4">Períodos de Férias</th>
                <th className="py-3 px-4 w-24">Alertas</th>
                <th className="py-3 px-4 text-right w-24">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    Nenhum registro de Férias encontrado para os filtros informados.
                  </td>
                </tr>
              ) : (
                rows.map(({ srv, ciclosVisiveis }) => (
                  <tr
                    key={srv.idInterno}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="py-3 px-4 align-top">
                      {srv.bt ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-slate-100 text-slate-800 border border-slate-200">
                          {srv.bt}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          SEM BT
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 align-top">
                      <span className="font-bold text-slate-900 text-sm">
                        {srv.nomeExibicao}
                      </span>
                    </td>

                    <td className="py-3 px-4 align-top text-slate-600 font-medium">
                      {srv.equipe}
                    </td>

                    <td className="py-3 px-4 align-top font-mono text-slate-700">
                      {srv.dataDireitoRaw || (
                        <span className="text-slate-400 font-sans">—</span>
                      )}
                    </td>

                    <td className="py-3 px-4 align-top">
                      {ciclosVisiveis.length === 0 ? (
                        <span className="text-slate-400">Sem períodos</span>
                      ) : (
                        <div className="space-y-2">
                          {ciclosVisiveis.map((c) => (
                            <div key={c.ciclo} className="leading-snug">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-sky-50 text-sky-800 border border-sky-200 whitespace-nowrap">
                                {c.ciclo}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 align-top">
                      {ciclosVisiveis.length === 0 ? (
                        <span className="text-slate-400">Nenhum período lançado</span>
                      ) : (
                        <div className="space-y-2">
                          {ciclosVisiveis.map((c) => (
                            <div key={c.ciclo} className="flex flex-wrap gap-1.5">
                              {c.periodos.map((p) => (
                                <div
                                  key={`${c.ciclo}-${p.ordem}`}
                                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] border ${
                                    p.isValido
                                      ? 'bg-slate-50 text-slate-800 border-slate-200'
                                      : 'bg-amber-50 text-amber-900 border-amber-300'
                                  }`}
                                >
                                  <span className="font-bold text-slate-500">
                                    {p.ordem}º:
                                  </span>
                                  <span className="font-medium">
                                    {p.inicioRaw || '—'} → {p.terminoRaw || '—'}
                                  </span>
                                  {p.isValido && p.diasCalculados !== undefined ? (
                                    <span className="text-[10px] font-bold text-sky-700 bg-sky-50 px-1 rounded">
                                      {p.diasCalculados}d
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-800">
                                      <AlertTriangle className="w-3 h-3 text-amber-600" />
                                      Conferir datas
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 align-top">
                      {srv.warnings.length > 0 ? (
                        <span
                          title={srv.warnings.join(' | ')}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200"
                        >
                          <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                          Conferir
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    <td className="py-3 px-4 align-top text-right">
                      <button
                        type="button"
                        onClick={() => handleOpenFicha(srv)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-700 hover:text-slate-950 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Ficha
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cards Mobile */}
      <div className="md:hidden space-y-2.5">
        {rows.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
            Nenhum registro de Férias encontrado para os filtros informados.
          </div>
        ) : (
          rows.map(({ srv, ciclosVisiveis }) => (
            <div
              key={srv.idInterno}
              className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {srv.bt ? (
                      <span className="px-1.5 py-0.5 rounded text-[11px] font-mono font-bold bg-slate-100 text-slate-800 border border-slate-200">
                        BT {srv.bt}
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                        SEM BT
                      </span>
                    )}
                    <span className="text-[11px] font-semibold text-slate-500">
                      {srv.equipe}
                    </span>
                    {srv.dataDireitoRaw && (
                      <span className="text-[11px] font-mono text-slate-500">
                        • Dir.: {srv.dataDireitoRaw}
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 mt-1 break-words">
                    {srv.nomeExibicao}
                  </h4>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenFicha(srv)}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-800 bg-slate-100 border border-slate-200"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Ficha
                </button>
              </div>

              {ciclosVisiveis.length === 0 ? (
                <p className="text-[11px] text-slate-400 italic pt-1 border-t border-slate-100">
                  Nenhum período de férias lançado.
                </p>
              ) : (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  {ciclosVisiveis.map((c) => (
                    <div key={c.ciclo} className="space-y-1">
                      <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-sky-800 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-200">
                        {c.ciclo}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {c.periodos.map((p) => (
                          <span
                            key={`${c.ciclo}-${p.ordem}`}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border ${
                              p.isValido
                                ? 'bg-slate-50 text-slate-800 border-slate-200'
                                : 'bg-amber-50 text-amber-900 border-amber-300'
                            }`}
                          >
                            <strong>{p.ordem}º:</strong> {p.inicioRaw || '—'} →{' '}
                            {p.terminoRaw || '—'}
                            {p.isValido && p.diasCalculados !== undefined ? (
                              <span className="text-[10px] font-bold text-sky-700">
                                ({p.diasCalculados}d)
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-amber-800">
                                (Conferir datas)
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {srv.warnings.length > 0 && (
                <div className="flex items-start gap-1.5 text-[11px] text-amber-800 bg-amber-50 rounded-lg px-2 py-1 border border-amber-200">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>{srv.warnings.join(' ')}</span>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
