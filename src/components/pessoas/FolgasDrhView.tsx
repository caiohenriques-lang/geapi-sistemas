import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  AlertTriangle,
  Eye,
  X,
  Clock,
  Info,
} from 'lucide-react';
import type { DrhServidor, ServidorUnificado } from '../../types/gestaoPessoas';
import {
  isBancoHorasPlusToken,
  normalizeSearchText,
} from '../../services/pessoasService';

interface FolgasDrhViewProps {
  drhServidores: DrhServidor[];
  ciclosDisponiveis: string[];
  servidoresById: Map<string, ServidorUnificado>;
  onSelectServidor: (servidor: ServidorUnificado) => void;
}

export const FolgasDrhView: React.FC<FolgasDrhViewProps> = ({
  drhServidores,
  ciclosDisponiveis,
  servidoresById,
  onSelectServidor,
}) => {
  const [selectedCiclo, setSelectedCiclo] = useState<string>(ciclosDisponiveis[0] || '');
  const [searchTerm, setSearchTerm] = useState('');
  const [cargoFilter, setCargoFilter] = useState<string>('todos');
  const [statusFilter, setStatusFilter] = useState<
    'todos' | 'com-saldo' | 'esgotado' | 'sem-uso' | 'com-bh' | 'com-alerta'
  >('todos');

  useEffect(() => {
    if (ciclosDisponiveis.length > 0 && !ciclosDisponiveis.includes(selectedCiclo)) {
      setSelectedCiclo(ciclosDisponiveis[0]);
    }
  }, [ciclosDisponiveis, selectedCiclo]);

  const cargosDisponiveis = useMemo(() => {
    return Array.from(new Set<string>(drhServidores.map((s) => s.cargo).filter(Boolean))).sort(
      (a, b) => a.localeCompare(b, 'pt-BR')
    );
  }, [drhServidores]);

  const rows = useMemo(() => {
    const q = normalizeSearchText(searchTerm);

    return drhServidores
      .map((srv) => {
        const ciclo =
          srv.ciclos.find((c) => c.ciclo === selectedCiclo) || srv.ciclos[0] || null;
        return { srv, ciclo };
      })
      .filter(({ srv, ciclo }) => {
        if (!ciclo) return false;
        if (cargoFilter !== 'todos' && srv.cargo !== cargoFilter) return false;

        if (statusFilter === 'com-saldo' && ciclo.saldoDisponivel <= 0) return false;
        if (statusFilter === 'esgotado' && ciclo.saldoDisponivel > 0) return false;
        if (statusFilter === 'sem-uso' && ciclo.folgasUtilizadas > 0) return false;
        if (statusFilter === 'com-bh' && ciclo.bancoHoras.length === 0) return false;
        if (
          statusFilter === 'com-alerta' &&
          srv.warnings.length === 0 &&
          ciclo.warnings.length === 0 &&
          srv.observacoesOperacionais.length === 0
        ) {
          return false;
        }

        if (!q) return true;
        const btNorm = srv.bt ? normalizeSearchText(srv.bt) : '';
        const nomeNorm = normalizeSearchText(srv.nomeExibicao);
        const cargoNorm = normalizeSearchText(srv.cargo);
        return btNorm.includes(q) || nomeNorm.includes(q) || cargoNorm.includes(q);
      })
      .sort((a, b) => a.srv.nomeExibicao.localeCompare(b.srv.nomeExibicao, 'pt-BR'));
  }, [drhServidores, selectedCiclo, cargoFilter, statusFilter, searchTerm]);

  const handleOpenFicha = (srv: DrhServidor) => {
    const found = srv.bt
      ? servidoresById.get(`bt:${srv.bt}`)
      : servidoresById.get(`drh:${srv.idInterno}`) ||
        servidoresById.get(`id:${srv.idInterno}`);
    if (found) {
      onSelectServidor(found);
    }
  };

  return (
    <div className="space-y-4">
      {/* Filtros + Seletor Dinâmico de Ciclo */}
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
              value={selectedCiclo}
              onChange={(e) => setSelectedCiclo(e.target.value)}
              className="w-full py-2 px-3 text-sm bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none text-slate-800 font-bold"
              aria-label="Selecionar ciclo DRH"
            >
              {ciclosDisponiveis.length === 0 ? (
                <option value="">Nenhum ciclo &gt;= 2026</option>
              ) : (
                ciclosDisponiveis.map((c) => (
                  <option key={c} value={c}>
                    Ciclo {c}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="sm:col-span-2">
            <select
              value={cargoFilter}
              onChange={(e) => setCargoFilter(e.target.value)}
              className="w-full py-2 px-3 text-sm bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none text-slate-800 font-medium"
              aria-label="Filtrar por cargo"
            >
              <option value="todos">Cargo: Todos</option>
              {cargosDisponiveis.map((cargo) => (
                <option key={cargo} value={cargo}>
                  {cargo}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as
                    | 'todos'
                    | 'com-saldo'
                    | 'esgotado'
                    | 'sem-uso'
                    | 'com-bh'
                    | 'com-alerta'
                )
              }
              className="w-full py-2 px-3 text-sm bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none text-slate-800 font-medium"
              aria-label="Filtrar por status"
            >
              <option value="todos">Status: Todos</option>
              <option value="com-saldo">Com saldo disponível</option>
              <option value="esgotado">Esgotado (5/5)</option>
              <option value="sem-uso">Sem uso (0/5)</option>
              <option value="com-bh">Com BH / BH+</option>
              <option value="com-alerta">Com alerta / observação</option>
            </select>
          </div>
        </div>

        <p className="text-[11px] text-slate-500">
          Exibindo <strong>{rows.length}</strong> de{' '}
          <strong>{drhServidores.length}</strong> servidores no ciclo{' '}
          <strong>{selectedCiclo || '—'}</strong> (somente ciclos a partir de 2026).
        </p>
      </div>

      {/* Tabela Desktop */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4 w-24">BT</th>
                <th className="py-3 px-4">Servidor</th>
                <th className="py-3 px-4">Cargo</th>
                <th className="py-3 px-4">Limite</th>
                <th className="py-3 px-4 text-center">Utilizadas</th>
                <th className="py-3 px-4 text-center">Saldo</th>
                <th className="py-3 px-4">Datas Registradas</th>
                <th className="py-3 px-4 text-right w-28">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    Nenhum registro encontrado no ciclo DRH selecionado.
                  </td>
                </tr>
              ) : (
                rows.map(({ srv, ciclo }) => {
                  if (!ciclo) return null;
                  const allWarnings = Array.from(
                    new Set([...srv.warnings, ...ciclo.warnings])
                  );

                  return (
                    <tr
                      key={srv.idInterno}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-3 px-4 align-middle">
                        {srv.bt ? (
                          <span className="px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-slate-100 text-slate-800 border border-slate-200">
                            {srv.bt}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            SEM BT
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 align-middle">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900">
                            {srv.nomeExibicao}
                          </span>
                          {allWarnings.length > 0 && (
                            <span
                              title={`Informação da fonte requer conferência: ${allWarnings.join(' | ')}`}
                              className="text-amber-600 inline-flex shrink-0"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                        {srv.observacoesOperacionais.length > 0 && (
                          <span className="inline-flex items-center gap-1 mt-0.5 text-[10px] font-semibold text-slate-500">
                            <Info className="w-3 h-3" />
                            CRTT: {srv.observacoesOperacionais.map((o) => o.datas.join(', ')).join(' • ')}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 align-middle text-xs font-medium text-slate-600">
                        {srv.cargo}
                      </td>

                      <td className="py-3 px-4 align-middle text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {ciclo.dataLimiteDisplay || `30/04/${ciclo.anoFim}`}
                        </span>
                      </td>

                      <td className="py-3 px-4 align-middle text-center text-xs font-bold text-slate-800">
                        {ciclo.folgasUtilizadas}/5
                      </td>

                      <td className="py-3 px-4 align-middle text-center">
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-bold border ${
                            ciclo.saldoDisponivel > 0
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {ciclo.saldoDisponivel}
                        </span>
                      </td>

                      <td className="py-3 px-4 align-middle">
                        <div className="flex flex-wrap gap-1">
                          {ciclo.datas.map((d, di) => (
                            <span
                              key={`dt-${di}`}
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[11px] font-medium border ${
                                d.isDuplicate
                                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                                  : 'bg-white text-slate-700 border-slate-200'
                              }`}
                              title={
                                d.isDuplicate
                                  ? 'Data repetida na fonte — conferir.'
                                  : undefined
                              }
                            >
                              {d.isDuplicate && (
                                <AlertTriangle className="w-2.5 h-2.5 text-amber-600" />
                              )}
                              {d.display}
                            </span>
                          ))}

                          {ciclo.bancoHoras.map((bh, bi) => (
                            <span
                              key={`bh-${bi}`}
                              title={
                                isBancoHorasPlusToken(bh.raw)
                                  ? 'Folga convertida em Banco de Horas (consome 1 folga DRH)'
                                  : 'Banco de Horas (não contado como folga DRH)'
                              }
                              className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200"
                            >
                              {bh.display}
                            </span>
                          ))}

                          {ciclo.datas.length === 0 && ciclo.bancoHoras.length === 0 && (
                            <span className="text-xs text-slate-400 italic">
                              Sem lançamentos
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-middle text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenFicha(srv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-700 hover:text-slate-950 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Ver Ficha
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
        {rows.map(({ srv, ciclo }) => {
          if (!ciclo) return null;
          return (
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
                      {srv.cargo}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 mt-1 break-words">
                    {srv.nomeExibicao}
                  </h4>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenFicha(srv)}
                  className="shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-100 text-slate-800 border border-slate-200"
                >
                  Ficha
                </button>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-600 pt-1.5 border-t border-slate-100">
                <span>
                  Limite: <strong>{ciclo.dataLimiteDisplay}</strong>
                </span>
                <span className="font-bold text-emerald-700">
                  Saldo: {ciclo.saldoDisponivel} ({ciclo.folgasUtilizadas}/5)
                </span>
              </div>

              {(ciclo.datas.length > 0 || ciclo.bancoHoras.length > 0) && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {ciclo.datas.map((d, di) => (
                    <span
                      key={di}
                      className={`px-1.5 py-0.5 rounded text-[11px] border ${
                        d.isDuplicate
                          ? 'bg-amber-50 text-amber-800 border-amber-300'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {d.display}
                    </span>
                  ))}
                  {ciclo.bancoHoras.map((bh, bi) => (
                    <span
                      key={bi}
                      className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200"
                    >
                      {bh.display}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
