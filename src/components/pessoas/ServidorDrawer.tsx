import React, { useEffect } from 'react';
import {
  X,
  Vote,
  CalendarDays,
  CalendarRange,
  AlertTriangle,
  Clock,
  Info,
  Calculator,
  CheckCircle2,
} from 'lucide-react';
import type { ServidorUnificado } from '../../types/gestaoPessoas';

interface ServidorDrawerProps {
  servidor: ServidorUnificado | null;
  onClose: () => void;
}

export const ServidorDrawer: React.FC<ServidorDrawerProps> = ({ servidor, onClose }) => {
  useEffect(() => {
    if (!servidor) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [servidor, onClose]);

  if (!servidor) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px] animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="servidor-drawer-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header da Ficha */}
        <div className="px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-200 bg-slate-50/70 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {servidor.bt ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-slate-900 text-white">
                  BT {servidor.bt}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                  <AlertTriangle className="w-3 h-3" />
                  SEM BT
                </span>
              )}

              {(servidor.cargo || servidor.equipeFerias) && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide bg-slate-200/80 text-slate-700">
                  {servidor.cargo || servidor.equipeFerias}
                </span>
              )}
            </div>

            <h2
              id="servidor-drawer-title"
              className="text-lg sm:text-xl font-black text-slate-900 tracking-tight leading-snug break-words"
            >
              {servidor.nome}
            </h2>

            {/* Badges das Fontes */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {servidor.possuiTre && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  <Vote className="w-3 h-3" />
                  Folgas TRE
                </span>
              )}
              {servidor.possuiDrh && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CalendarDays className="w-3 h-3" />
                  Folgas DRH
                </span>
              )}
              {servidor.possuiFerias && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                  <CalendarRange className="w-3 h-3" />
                  Férias
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
            aria-label="Fechar ficha"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Conteúdo Scrollável */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-6">
          {/* Alertas gerais se existirem */}
          {servidor.inconsistencias.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Pontos de Conferência na Fonte</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5 text-xs text-amber-800">
                {servidor.inconsistencias.map((warn, i) => (
                  <li key={i}>{warn}</li>
                ))}
              </ul>
            </div>
          )}

          {/* BLOCO 1: FOLGAS TRE */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center">
                  <Vote className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                    Folgas TRE
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Modalidade eleitoral (blocos com saldo a partir de 2022)
                  </p>
                </div>
              </div>

              {servidor.possuiTre && servidor.saldoTre !== undefined && (
                <div className="text-right shrink-0">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Saldo TRE Atual ({servidor.eleicaoVigenteTre})
                  </span>
                  <div className="flex items-center justify-end gap-1.5 mt-0.5">
                    <span
                      className={`text-base font-black ${
                        servidor.saldoTre > 0 ? 'text-indigo-700' : 'text-slate-600'
                      }`}
                    >
                      {servidor.saldoTre}{' '}
                      {servidor.saldoTre === 1 ? 'disponível' : 'disponíveis'}
                    </span>
                    {servidor.saldoTreCalculado && (
                      <span
                        title="Valor calculado defensivamente porque a célula FOLGAS RESTANTES está vazia na planilha"
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200"
                      >
                        <Calculator className="w-3 h-3" />
                        Saldo calculado
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {!servidor.possuiTre ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
                <Info className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Sem registros de Folgas TRE dentro do recorte vigente (a partir de 2022).</span>
              </div>
            ) : (
              <div className="space-y-3">
                {servidor.treRegistros.map((reg, idx) => {
                  const isVigente = idx === 0;
                  return (
                    <div
                      key={reg.id}
                      className={`rounded-xl border p-4 space-y-3 ${
                        isVigente
                          ? 'bg-indigo-50/30 border-indigo-200'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-slate-900">
                            {reg.eleicaoLabel}
                          </span>
                          {isVigente && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800">
                              Bloco mais recente (saldo vigente)
                            </span>
                          )}
                          {reg.linhasConsolidadas > 1 && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                              {reg.linhasConsolidadas} turnos consolidados
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-md border ${
                              reg.saldoVigenteBloco > 0
                                ? 'bg-white text-indigo-700 border-indigo-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            Restantes: {reg.saldoVigenteBloco}
                          </span>
                          {reg.saldoFoiCalculado && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              Saldo calculado
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Resumo Numérico do Bloco */}
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="bg-white border border-slate-200/80 rounded-lg py-1.5 px-2">
                          <span className="block text-[10px] text-slate-500 uppercase font-semibold">
                            Saldo Ant.
                          </span>
                          <span className="text-xs font-bold text-slate-800">
                            {reg.saldoAnterior ?? '—'}
                          </span>
                        </div>
                        <div className="bg-white border border-slate-200/80 rounded-lg py-1.5 px-2">
                          <span className="block text-[10px] text-slate-500 uppercase font-semibold">
                            Total Bloco
                          </span>
                          <span className="text-xs font-bold text-slate-800">
                            {reg.totalFolgas ?? '—'}
                          </span>
                        </div>
                        <div className="bg-white border border-slate-200/80 rounded-lg py-1.5 px-2">
                          <span className="block text-[10px] text-slate-500 uppercase font-semibold">
                            Gozadas
                          </span>
                          <span className="text-xs font-bold text-slate-800">
                            {reg.folgasGozadas.filter((f) => f.tipo !== 'ruido').length}
                          </span>
                        </div>
                      </div>

                      {/* Dias Trabalhados */}
                      <div className="space-y-1.5 text-xs">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Dias Trabalhados
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {reg.reunioes.map((ev, i) => (
                            <span
                              key={`reuniao-${i}`}
                              className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 text-[11px]"
                            >
                              <strong className="text-slate-500">Reunião:</strong> {ev.display}
                            </span>
                          ))}
                          {reg.primeiroTurno.map((ev, i) => (
                            <span
                              key={`t1-${i}`}
                              className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 text-[11px]"
                            >
                              <strong className="text-slate-500">1º Turno:</strong> {ev.display}
                            </span>
                          ))}
                          {reg.segundoTurno.map((ev, i) => (
                            <span
                              key={`t2-${i}`}
                              className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 text-[11px]"
                            >
                              <strong className="text-slate-500">2º Turno:</strong> {ev.display}
                            </span>
                          ))}
                          {reg.reunioes.length === 0 &&
                            reg.primeiroTurno.length === 0 &&
                            reg.segundoTurno.length === 0 && (
                              <span className="text-[11px] text-slate-400 italic">
                                Sem dias trabalhados detalhados neste bloco
                              </span>
                            )}
                        </div>
                      </div>

                      {/* Folgas Gozadas */}
                      <div className="space-y-1.5 text-xs">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Folgas Gozadas
                        </p>
                        {reg.folgasGozadas.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {reg.folgasGozadas.map((f, fi) => (
                              <span
                                key={`folga-${fi}`}
                                className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                                  f.tipo === 'banco_horas'
                                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                                    : f.tipo === 'ruido'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-white text-slate-700 border-slate-200'
                                }`}
                              >
                                {f.ordem}ª: {f.display}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-slate-400 italic">
                            Nenhuma folga gozada registrada neste bloco.
                          </p>
                        )}
                      </div>

                      {/* Detalhe por sub-linha caso consolidado */}
                      {reg.subRegistros.length > 1 && (
                        <div className="pt-2 border-t border-indigo-200/60 space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            Composição das Linhas Consolidadas
                          </p>
                          {reg.subRegistros.map((sub, si) => (
                            <div
                              key={si}
                              className="flex flex-wrap items-center justify-between text-[11px] bg-white/80 px-2.5 py-1 rounded border border-slate-200/80"
                            >
                              <span className="font-semibold text-slate-800">
                                {sub.nomeOriginal}
                              </span>
                              <span className="text-slate-600">
                                Total: <strong>{sub.totalFolgas ?? '—'}</strong> • Restante:{' '}
                                <strong>{sub.folgasRestantesCalculadas}</strong>
                                {sub.saldoFoiCalculado ? ' (calculado)' : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {reg.warnings.length > 0 && (
                        <div className="flex items-start gap-1.5 text-[11px] text-amber-800 bg-amber-50/80 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                          <span>{reg.warnings.join(' ')}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* BLOCO 2: FOLGAS DRH */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                  <CalendarDays className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                    Folgas DRH
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Modalidade anual por exercício (ciclos a partir de 2026)
                  </p>
                </div>
              </div>
            </div>

            {!servidor.possuiDrh || servidor.drhCiclos.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
                <Info className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Servidor não consta no controle DRH vigente.</span>
              </div>
            ) : (
              <div className="space-y-3">
                {servidor.drhCiclos.map((ciclo, idx) => (
                  <div
                    key={ciclo.ciclo}
                    className={`rounded-xl border p-4 space-y-3 ${
                      idx === 0
                        ? 'bg-emerald-50/25 border-emerald-200'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-slate-900">
                            Ciclo {ciclo.ciclo}
                          </span>
                          {idx === 0 && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              Ciclo Vigente
                            </span>
                          )}
                        </div>
                        {ciclo.dataLimiteDisplay && (
                          <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <Clock className="w-3 h-3" />
                            Limite para gozo: {ciclo.dataLimiteDisplay}
                          </p>
                        )}
                      </div>

                      <div className="text-right">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold border ${
                            ciclo.saldoDisponivel > 0
                              ? 'bg-white text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {ciclo.saldoDisponivel === 0 && <CheckCircle2 className="w-3.5 h-3.5" />}
                          {ciclo.saldoDisponivel > 0
                            ? `${ciclo.saldoDisponivel} ${
                                ciclo.saldoDisponivel === 1 ? 'disponível' : 'disponíveis'
                              }`
                            : 'Esgotado (5/5)'}
                        </span>
                        <span className="block text-[10px] text-slate-500 mt-0.5">
                          {ciclo.folgasUtilizadas}/5 utilizadas
                        </span>
                      </div>
                    </div>

                    {/* Datas Registradas */}
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Datas Registradas (1º ao 5º)
                      </p>
                      {ciclo.datas.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {ciclo.datas.map((d, di) => (
                            <span
                              key={di}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                                d.isDuplicate
                                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                                  : 'bg-white text-slate-700 border-slate-200'
                              }`}
                              title={
                                d.isDuplicate
                                  ? 'Data repetida na fonte — conferir.'
                                  : `Registro ${d.slot}º`
                              }
                            >
                              {d.isDuplicate && (
                                <AlertTriangle className="w-3 h-3 text-amber-600" />
                              )}
                              {d.slot}º: {d.display}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-400 italic">
                          Nenhuma data de folga DRH registrada neste ciclo.
                        </p>
                      )}
                    </div>

                    {/* BH / BH+ */}
                    {ciclo.bancoHoras.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Marcações de Banco de Horas (BH+ consome 1 folga DRH; BH não abate)
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {ciclo.bancoHoras.map((bh, bi) => (
                            <span
                              key={bi}
                              className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200"
                            >
                              {bh.slot}º: {bh.display}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {ciclo.warnings.length > 0 && (
                      <div className="flex items-start gap-1.5 text-[11px] text-amber-800 bg-amber-50/80 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>{ciclo.warnings.join(' ')}</span>
                      </div>
                    )}
                  </div>
                ))}

                {/* Observações operacionais vinculadas (ex: folgas CRTT) */}
                {servidor.observacoesOperacionais.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5 text-slate-500" />
                      Observações Operacionais na Planilha
                    </p>
                    {servidor.observacoesOperacionais.map((obs, oi) => (
                      <div key={oi} className="text-xs text-slate-700">
                        <span className="font-semibold">{obs.titulo}:</span>{' '}
                        {obs.datas.length > 0 ? obs.datas.join(', ') : obs.rawValues.join(' • ')}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* BLOCO 3: FÉRIAS (informação funcional independente) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center">
                  <CalendarRange className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                    Férias
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Gestão funcional de férias por período aquisitivo
                  </p>
                </div>
              </div>
            </div>

            {!servidor.possuiFerias || !servidor.feriasServidor ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
                <Info className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Servidor não consta na planilha de Férias.</span>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Data Direito Férias
                    </span>
                    <span className="text-xs font-mono font-bold text-slate-900 mt-0.5 block">
                      {servidor.feriasServidor.dataDireitoRaw || 'Não informada'}
                    </span>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Equipe (Fonte Férias)
                    </span>
                    <span className="text-xs font-bold text-slate-900 mt-0.5 block">
                      {servidor.feriasServidor.equipe}
                    </span>
                  </div>
                </div>

                {servidor.feriasServidor.ciclos.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
                    <Info className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Nenhum período de férias lançado até o momento.</span>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {servidor.feriasServidor.ciclos.map((ciclo) => (
                      <div
                        key={ciclo.ciclo}
                        className="rounded-xl border border-sky-200/80 bg-sky-50/25 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-slate-900">
                            Ano trabalhado {ciclo.ciclo}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-800">
                            {ciclo.periodos.length}{' '}
                            {ciclo.periodos.length === 1 ? 'período' : 'períodos'}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          {ciclo.periodos.map((p) => (
                            <div
                              key={`${ciclo.ciclo}-${p.ordem}`}
                              className={`flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                                p.isValido
                                  ? 'bg-white border-slate-200 text-slate-800'
                                  : 'bg-amber-50 border-amber-300 text-amber-900'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-500">
                                  {p.ordem}º período:
                                </span>
                                <span className="font-medium">
                                  {p.inicioRaw || '—'} → {p.terminoRaw || '—'}
                                </span>
                              </div>

                              {p.isValido && p.diasCalculados !== undefined ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                                  {p.diasCalculados}{' '}
                                  {p.diasCalculados === 1 ? 'dia' : 'dias'}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                  <AlertTriangle className="w-3 h-3 text-amber-700" />
                                  Conferir datas
                                </span>
                              )}
                            </div>
                          ))}
                        </div>

                        {ciclo.warnings.length > 0 && (
                          <div className="flex items-start gap-1.5 text-[11px] text-amber-800 bg-amber-50/80 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                            <span>{ciclo.warnings.join(' ')}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
