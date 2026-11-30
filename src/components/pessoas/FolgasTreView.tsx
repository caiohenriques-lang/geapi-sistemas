import React, { useMemo, useState } from 'react';
import {
  Search,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Eye,
  X,
  Calculator,
} from 'lucide-react';
import type { ServidorUnificado, TreRegistro } from '../../types/gestaoPessoas';
import { normalizeSearchText } from '../../services/pessoasService';

interface FolgasTreViewProps {
  registros: TreRegistro[];
  eleicoesDisponiveis: number[];
  servidoresByBt: Map<string, ServidorUnificado>;
  onSelectServidor: (servidor: ServidorUnificado) => void;
}

export const FolgasTreView: React.FC<FolgasTreViewProps> = ({
  registros,
  eleicoesDisponiveis,
  servidoresByBt,
  onSelectServidor,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [eleicaoFilter, setEleicaoFilter] = useState<string>('todas');
  const [situacaoFilter, setSituacaoFilter] = useState<
    'todas' | 'com-saldo' | 'quitadas' | 'calculado'
  >('todas');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(searchTerm);

    return registros
      .filter((r) => {
        if (eleicaoFilter !== 'todas' && String(r.eleicao) !== eleicaoFilter) {
          return false;
        }
        if (situacaoFilter === 'com-saldo' && r.saldoVigenteBloco <= 0) return false;
        if (situacaoFilter === 'quitadas' && r.saldoVigenteBloco > 0) return false;
        if (situacaoFilter === 'calculado' && !r.saldoFoiCalculado) return false;

        if (!q) return true;
        const btNorm = normalizeSearchText(r.bt);
        const nomeNorm = normalizeSearchText(r.nomeExibicao);
        const origNorm = normalizeSearchText(r.nomeOriginal);
        const canonicalNome = r.bt
          ? normalizeSearchText(servidoresByBt.get(r.bt)?.nome || '')
          : '';
        return (
          btNorm.includes(q) ||
          nomeNorm.includes(q) ||
          origNorm.includes(q) ||
          canonicalNome.includes(q)
        );
      })
      .sort((a, b) => {
        if (b.eleicao !== a.eleicao) return b.eleicao - a.eleicao;
        return a.nomeExibicao.localeCompare(b.nomeExibicao, 'pt-BR');
      });
  }, [registros, searchTerm, eleicaoFilter, situacaoFilter, servidoresByBt]);

  const handleOpenFicha = (r: TreRegistro) => {
    const match = r.bt ? servidoresByBt.get(r.bt) : undefined;
    if (match) {
      onSelectServidor(match);
    }
  };

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="relative sm:col-span-5">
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
              value={eleicaoFilter}
              onChange={(e) => setEleicaoFilter(e.target.value)}
              className="w-full py-2 px-3 text-sm bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none text-slate-800 font-medium"
              aria-label="Filtrar por eleição"
            >
              <option value="todas">Eleição: Todas ({eleicoesDisponiveis.join(', ')})</option>
              {eleicoesDisponiveis.map((ano) => (
                <option key={ano} value={String(ano)}>
                  Eleições {ano}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-4">
            <select
              value={situacaoFilter}
              onChange={(e) =>
                setSituacaoFilter(
                  e.target.value as 'todas' | 'com-saldo' | 'quitadas' | 'calculado'
                )
              }
              className="w-full py-2 px-3 text-sm bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none text-slate-800 font-medium"
              aria-label="Filtrar por situação"
            >
              <option value="todas">Situação: Todas</option>
              <option value="com-saldo">Com saldo restante</option>
              <option value="quitadas">Quitadas (0 restante)</option>
              <option value="calculado">Saldo calculado</option>
            </select>
          </div>
        </div>

        <p className="text-[11px] text-slate-500">
          Exibindo <strong>{filtered.length}</strong> lançamentos no recorte TRE (a partir do
          marco 2016 a 2022).
        </p>
      </div>

      {/* Tabela Desktop */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4 w-20">BT</th>
                <th className="py-3 px-4">Servidor</th>
                <th className="py-3 px-4">Eleição</th>
                <th className="py-3 px-4">Dias Trabalhados</th>
                <th className="py-3 px-4 text-center">Total</th>
                <th className="py-3 px-4 text-center">Gozadas</th>
                <th className="py-3 px-4 text-center">Restantes</th>
                <th className="py-3 px-4 text-right w-40">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    Nenhum registro de Folgas TRE encontrado para os filtros atuais.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const isExpanded = expandedId === r.id;
                  const canonicalName =
                    (r.bt && servidoresByBt.get(r.bt)?.nome) || r.nomeExibicao;
                  const workedCount =
                    r.reunioes.length + r.primeiroTurno.length + r.segundoTurno.length;
                  const gozadasCount = r.folgasGozadas.filter(
                    (f) => f.tipo !== 'ruido'
                  ).length;

                  return (
                    <React.Fragment key={r.id}>
                      <tr className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 align-middle">
                          <span className="px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-slate-100 text-slate-800 border border-slate-200">
                            {r.bt || '—'}
                          </span>
                        </td>

                        <td className="py-3 px-4 align-middle">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900">
                              {canonicalName}
                            </span>
                            {r.linhasConsolidadas > 1 && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                {r.linhasConsolidadas} turnos
                              </span>
                            )}
                            {r.warnings.length > 0 && (
                              <span
                                title={r.warnings.join(' | ')}
                                className="text-amber-600 inline-flex"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-4 align-middle text-xs font-bold text-slate-700">
                          {r.eleicao}
                        </td>

                        <td className="py-3 px-4 align-middle text-xs text-slate-600">
                          {workedCount > 0 ? `${workedCount} registro(s)` : 'Não detalhado'}
                        </td>

                        <td className="py-3 px-4 align-middle text-center font-bold text-slate-800">
                          {r.totalFolgas ?? '—'}
                        </td>

                        <td className="py-3 px-4 align-middle text-center font-semibold text-slate-700">
                          {gozadasCount}
                        </td>

                        <td className="py-3 px-4 align-middle text-center">
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span
                              className={`px-2 py-0.5 rounded-md text-xs font-bold border ${
                                r.saldoVigenteBloco > 0
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              {r.saldoVigenteBloco}
                            </span>
                            {r.saldoFoiCalculado && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700">
                                <Calculator className="w-2.5 h-2.5" />
                                Calculado
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-4 align-middle text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setExpandedId(isExpanded ? null : r.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
                            >
                              Detalhes
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                            {r.bt && servidoresByBt.has(r.bt) && (
                              <button
                                type="button"
                                onClick={() => handleOpenFicha(r)}
                                title="Abrir Ficha do Servidor"
                                className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/60">
                          <td colSpan={8} className="p-4 border-t border-slate-200/70">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                              <div className="space-y-1.5">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                  Dias Trabalhados
                                </p>
                                <div className="space-y-1 text-slate-700">
                                  <p>
                                    <strong>Reuniões:</strong>{' '}
                                    {r.reunioes.length > 0
                                      ? r.reunioes.map((e) => e.display).join(', ')
                                      : '—'}
                                  </p>
                                  <p>
                                    <strong>1º Turno:</strong>{' '}
                                    {r.primeiroTurno.length > 0
                                      ? r.primeiroTurno.map((e) => e.display).join(', ')
                                      : '—'}
                                  </p>
                                  <p>
                                    <strong>2º Turno:</strong>{' '}
                                    {r.segundoTurno.length > 0
                                      ? r.segundoTurno.map((e) => e.display).join(', ')
                                      : '—'}
                                  </p>
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                  Folgas Gozadas (1ª a 12ª)
                                </p>
                                {r.folgasGozadas.length > 0 ? (
                                  <div className="flex flex-wrap gap-1.5">
                                    {r.folgasGozadas.map((f, fi) => (
                                      <span
                                        key={fi}
                                        className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-medium text-slate-700"
                                      >
                                        {f.ordem}ª: {f.display}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-slate-400 italic">
                                    Nenhuma folga gozada registrada.
                                  </p>
                                )}
                              </div>

                              <div className="space-y-1.5">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                  Apuração do Bloco
                                </p>
                                <div className="space-y-1 text-slate-700">
                                  <p>
                                    <strong>Saldo Anterior:</strong>{' '}
                                    {r.saldoAnterior ?? '—'}
                                  </p>
                                  <p>
                                    <strong>Total de Folgas:</strong>{' '}
                                    {r.totalFolgas ?? '—'}
                                  </p>
                                  <p>
                                    <strong>Saldo Restante:</strong>{' '}
                                    {r.saldoVigenteBloco}
                                    {r.saldoFoiCalculado ? ' (Saldo calculado)' : ''}
                                  </p>
                                </div>

                                {r.warnings.length > 0 && (
                                  <div className="mt-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] flex items-start gap-1.5">
                                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                                    <span>{r.warnings.join(' ')}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cards Responsivos Mobile */}
      <div className="md:hidden space-y-2.5">
        {filtered.map((r) => {
          const isExpanded = expandedId === r.id;
          const canonicalName =
            (r.bt && servidoresByBt.get(r.bt)?.nome) || r.nomeExibicao;
          const gozadasCount = r.folgasGozadas.filter((f) => f.tipo !== 'ruido').length;

          return (
            <div
              key={r.id}
              className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-1.5 py-0.5 rounded text-[11px] font-mono font-bold bg-slate-100 text-slate-800 border border-slate-200">
                      BT {r.bt}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {r.eleicao}
                    </span>
                    {r.saldoFoiCalculado && (
                      <span className="text-[10px] font-bold text-amber-700">
                        Saldo calculado
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 mt-1">
                    {canonicalName}
                  </h4>
                </div>

                <span
                  className={`px-2 py-0.5 rounded-md text-xs font-bold border ${
                    r.saldoVigenteBloco > 0
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  Rest: {r.saldoVigenteBloco}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-600 pt-1.5 border-t border-slate-100">
                <span>
                  Total: <strong>{r.totalFolgas ?? '—'}</strong> • Gozadas:{' '}
                  <strong>{gozadasCount}</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : r.id)}
                    className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold text-[11px] border border-slate-200"
                  >
                    {isExpanded ? 'Ocultar' : 'Detalhes'}
                  </button>
                  {r.bt && servidoresByBt.has(r.bt) && (
                    <button
                      type="button"
                      onClick={() => handleOpenFicha(r)}
                      className="px-2 py-1 rounded-lg bg-slate-900 text-white font-bold text-[11px]"
                    >
                      Ficha
                    </button>
                  )}
                </div>
              </div>

              {isExpanded && (
                <div className="pt-2 border-t border-slate-100 text-[11px] space-y-1.5 text-slate-700">
                  <p>
                    <strong>Reuniões:</strong>{' '}
                    {r.reunioes.map((e) => e.display).join(', ') || '—'}
                  </p>
                  <p>
                    <strong>1º Turno:</strong>{' '}
                    {r.primeiroTurno.map((e) => e.display).join(', ') || '—'}
                  </p>
                  <p>
                    <strong>2º Turno:</strong>{' '}
                    {r.segundoTurno.map((e) => e.display).join(', ') || '—'}
                  </p>
                  <p>
                    <strong>Folgas Gozadas:</strong>{' '}
                    {r.folgasGozadas.map((f) => `${f.ordem}ª: ${f.display}`).join(', ') ||
                      'Nenhuma'}
                  </p>
                  {r.warnings.length > 0 && (
                    <p className="text-amber-700 font-medium">{r.warnings.join(' ')}</p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
