import React, { useMemo, useState } from 'react';
import { Search, X, AlertTriangle, User, Info } from 'lucide-react';
import type { RegimeHibridoServidor } from '../../types/regimeHibrido';
import { normalizeText } from '../../services/regimeHibridoService';
import {
  getCodeToneClasses,
  sortCodesExceptionsFirst,
} from './RegimeHibridoDayDrawer';

interface RegimeHibridoServidorViewProps {
  servidores: RegimeHibridoServidor[];
  selectedMesAno: string;
  mesLabel: string;
  legendasMap: Record<string, string>;
  equipesDisponiveis: string[];
}

const WEEKDAYS_ABBR = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];

export const RegimeHibridoServidorView: React.FC<
  RegimeHibridoServidorViewProps
> = ({
  servidores,
  selectedMesAno,
  mesLabel,
  legendasMap,
  equipesDisponiveis,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [equipeFilter, setEquipeFilter] = useState('todas');
  const [selectedServidorId, setSelectedServidorId] = useState<string>(
    servidores[0]?.idInterno || ''
  );

  const filteredServidores = useMemo(() => {
    const q = normalizeText(searchTerm);
    return servidores.filter((srv) => {
      if (equipeFilter !== 'todas' && srv.equipeFiltro !== equipeFilter) {
        return false;
      }
      if (!q) return true;
      const matchNome = srv.nomeNormalizado.includes(q);
      const matchBt = srv.bt ? normalizeText(srv.bt).includes(q) : false;
      const matchEq = normalizeText(srv.equipe).includes(q);
      return matchNome || matchBt || matchEq;
    });
  }, [servidores, searchTerm, equipeFilter]);

  const activeServidor = useMemo(() => {
    return (
      filteredServidores.find((s) => s.idInterno === selectedServidorId) ||
      filteredServidores[0] ||
      servidores.find((s) => s.idInterno === selectedServidorId) ||
      null
    );
  }, [filteredServidores, servidores, selectedServidorId]);

  const monthSchedule = useMemo(() => {
    if (!activeServidor || !selectedMesAno) return [];
    const [yStr, mStr] = selectedMesAno.split('-');
    const year = parseInt(yStr, 10);
    const month = parseInt(mStr, 10);
    if (!year || !month) return [];

    const daysInMonth = new Date(year, month, 0).getDate();
    const list: Array<{
      dateIso: string;
      shortDate: string;
      weekday: string;
      isWeekend: boolean;
      registro: RegimeHibridoServidor['registrosPorData'][string] | null;
    }> = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const dd = String(d).padStart(2, '0');
      const mm = String(month).padStart(2, '0');
      const dateIso = `${year}-${mm}-${dd}`;
      const dow = new Date(year, month - 1, d).getDay();
      list.push({
        dateIso,
        shortDate: `${dd}/${mm}`,
        weekday: WEEKDAYS_ABBR[dow] || '',
        isWeekend: dow === 0 || dow === 6,
        registro: activeServidor.registrosPorData[dateIso] || null,
      });
    }
    return list;
  }, [activeServidor, selectedMesAno]);

  const monthSummary = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of monthSchedule) {
      if (item.registro) {
        const cod = item.registro.valorOriginal;
        counts[cod] = (counts[cod] || 0) + 1;
      }
    }
    return sortCodesExceptionsFirst(Object.keys(counts)).map((codigo) => ({
      codigo,
      descricao: legendasMap[codigo] || 'Sem definição',
      count: counts[codigo],
    }));
  }, [monthSchedule, legendasMap]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Coluna esquerda: Pesquisa e Lista de Servidores */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 shadow-2xs space-y-3">
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pesquisar por nome ou BT..."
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

          <select
            value={equipeFilter}
            onChange={(e) => setEquipeFilter(e.target.value)}
            className="w-full py-2 px-3 text-xs sm:text-sm bg-white border border-slate-200 focus:border-slate-500 rounded-xl outline-none text-slate-800 font-medium"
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

        <p className="text-[11px] text-slate-500">
          <strong>{filteredServidores.length}</strong> servidor(es) encontrado(s)
        </p>

        <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
          {filteredServidores.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Nenhum servidor encontrado.
            </div>
          ) : (
            filteredServidores.map((srv) => {
              const isSelected = activeServidor?.idInterno === srv.idInterno;
              return (
                <button
                  key={srv.idInterno}
                  type="button"
                  onClick={() => setSelectedServidorId(srv.idInterno)}
                  className={`w-full px-3 py-2.5 text-left flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white'
                      : 'bg-white hover:bg-slate-50 text-slate-900'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs sm:text-sm font-bold leading-snug break-words">
                        {srv.nomeExibicao}
                      </span>
                      {srv.btDuplicado && (
                        <AlertTriangle
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected ? 'text-amber-300' : 'text-amber-600'
                          }`}
                        />
                      )}
                    </div>
                    <span
                      className={`block text-[11px] mt-0.5 ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {srv.equipe}
                    </span>
                  </div>

                  {srv.bt && (
                    <span
                      className={`shrink-0 px-1.5 py-0.5 rounded text-[11px] font-mono font-bold border ${
                        isSelected
                          ? 'bg-slate-800 text-slate-100 border-slate-700'
                          : srv.btDuplicado
                          ? 'bg-amber-50 text-amber-900 border-amber-300'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {srv.bt}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Coluna direita: Programação do servidor no mês selecionado */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-4">
        {!activeServidor ? (
          <div className="p-8 text-center text-xs text-slate-500 space-y-1.5">
            <User className="w-5 h-5 text-slate-400 mx-auto" />
            <p>Selecione um servidor para consultar sua programação mensal.</p>
          </div>
        ) : (
          <>
            {/* Identificação do Servidor + Mês */}
            <div className="border-b border-slate-200 pb-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  {activeServidor.bt ? (
                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-mono font-bold border ${
                        activeServidor.btDuplicado
                          ? 'bg-amber-50 text-amber-900 border-amber-300'
                          : 'bg-slate-900 text-white border-slate-900'
                      }`}
                    >
                      BT {activeServidor.bt}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                      SEM BT
                    </span>
                  )}
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    {activeServidor.equipe}
                  </span>
                </div>

                <span className="text-xs font-black uppercase tracking-wider text-slate-700">
                  {mesLabel}
                </span>
              </div>

              <h3 className="text-base sm:text-lg font-black text-slate-900 break-words">
                {activeServidor.nomeExibicao}
              </h3>

              {activeServidor.warnings.length > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{activeServidor.warnings.join(' ')}</span>
                </div>
              )}

              {/* Resumo compacto do mês */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {monthSummary.length === 0 ? (
                  <span className="text-xs text-slate-400 italic inline-flex items-center gap-1">
                    <Info className="w-3.5 h-3.5" />
                    Sem lançamentos neste mês.
                  </span>
                ) : (
                  monthSummary.map((item) => {
                    const tone = getCodeToneClasses(item.codigo);
                    return (
                      <span
                        key={item.codigo}
                        title={item.descricao}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold border tabular-nums ${tone.badge}`}
                      >
                        <span>{item.codigo}</span>
                        <span>{item.count}</span>
                      </span>
                    );
                  })
                )}
              </div>
            </div>

            {/* Programação cronológica dia a dia */}
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {monthSchedule.map((day) => {
                const reg = day.registro;
                const tone = reg ? getCodeToneClasses(reg.valorOriginal) : null;

                return (
                  <div
                    key={day.dateIso}
                    className={`px-3.5 py-2 flex items-center justify-between gap-3 text-xs ${
                      !reg && day.isWeekend ? 'bg-slate-50/70' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                      <span className="font-mono font-bold text-slate-800">
                        {day.shortDate}
                      </span>
                      <span
                        className={`w-8 text-[11px] font-bold ${
                          day.isWeekend ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {day.weekday}
                      </span>
                    </div>

                    {reg && tone ? (
                      <div className="flex items-center gap-2 min-w-0 justify-end">
                        <span className="text-slate-600 truncate text-right hidden sm:inline">
                          {reg.situacao || 'Código sem definição na legenda'}
                        </span>
                        <span
                          title={
                            reg.situacao || 'Código sem definição na legenda'
                          }
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold border shrink-0 ${tone.badge}`}
                        >
                          {reg.valorOriginal}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400 italic">
                        sem lançamento
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
