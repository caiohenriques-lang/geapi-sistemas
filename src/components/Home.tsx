import React from 'react';
import {
  FileSpreadsheet,
  ClipboardList,
  Users,
  LayoutDashboard,
  ShieldAlert,
  Lock,
  LockOpen,
  ArrowRight,
} from 'lucide-react';

interface HomeProps {
  onSelectModule: (moduleId: 'smv' | 'controle-oficios' | 'gestao-pessoas') => void;
  isOficiosAuthorized?: boolean;
  isGestaoPessoasAuthorized?: boolean;
}

export const Home: React.FC<HomeProps> = ({
  onSelectModule,
  isOficiosAuthorized = false,
  isGestaoPessoasAuthorized = false,
}) => {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8 animate-fadeIn">
      {/* Grade de Cards: Desktop 3 colunas, Tablet 2 colunas, Mobile 1 coluna */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
        {/* Card 1: GESTÃO DE PESSOAS */}
        <div
          onClick={() => onSelectModule('gestao-pessoas')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectModule('gestao-pessoas');
            }
          }}
          className="lg:col-start-1 lg:row-start-1 bg-white hover:bg-slate-50/80 border border-slate-200 hover:border-slate-300 rounded-xl p-4 sm:p-5 shadow-2xs hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between space-y-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs shrink-0">
                <Users className="w-4 h-4" />
              </div>

              <div
                title={isGestaoPessoasAuthorized ? 'Acesso Liberado nesta sessão' : 'Acesso Restrito'}
                className="flex items-center gap-1 shrink-0"
              >
                {isGestaoPessoasAuthorized ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <LockOpen className="w-2.5 h-2.5 stroke-[2.5]" />
                    Liberado
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                    <Lock className="w-2.5 h-2.5 stroke-[2.2]" />
                    Acesso Restrito
                  </span>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-[15px] sm:text-base font-bold text-slate-900 group-hover:text-slate-950 transition-colors leading-snug">
                Gestão de Pessoas
              </h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Consulta integrada de folgas TRE e DRH da equipe.
              </p>
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 group-hover:text-slate-900 transition-colors">
            <span>Acessar Módulo</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        {/* Card 2: PORTAL DE GESTÃO */}
        <a
          href="https://geapife.vercel.app/"
          target="_self"
          className="lg:col-start-2 lg:row-start-1 bg-white hover:bg-slate-50/80 border border-slate-200 hover:border-slate-300 rounded-xl p-4 sm:p-5 shadow-2xs hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between space-y-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 no-underline"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs shrink-0">
                <LayoutDashboard className="w-4 h-4" />
              </div>
            </div>

            <div>
              <h3 className="text-[15px] sm:text-base font-bold text-slate-900 group-hover:text-slate-950 transition-colors leading-snug">
                Portal de Gestão
              </h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Portal de Gestão da GEAPI.
              </p>
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 group-hover:text-slate-900 transition-colors">
            <span>Acessar Portal</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </a>

        {/* Card 3: CONTROLE DE OFÍCIOS */}
        <div
          onClick={() => onSelectModule('controle-oficios')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectModule('controle-oficios');
            }
          }}
          className="lg:col-start-1 lg:row-start-2 bg-white hover:bg-slate-50/80 border border-slate-200 hover:border-slate-300 rounded-xl p-4 sm:p-5 shadow-2xs hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between space-y-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs shrink-0">
                <ClipboardList className="w-4 h-4" />
              </div>

              {/* Indicador de Cadeado: fechado neutro se não autorizado, aberto verde se autorizado */}
              <div
                title={isOficiosAuthorized ? 'Acesso Liberado nesta sessão' : 'Acesso Restrito'}
                className="flex items-center gap-1 shrink-0"
              >
                {isOficiosAuthorized ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <LockOpen className="w-2.5 h-2.5 stroke-[2.5]" />
                    Liberado
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                    <Lock className="w-2.5 h-2.5 stroke-[2.2]" />
                    Acesso Restrito
                  </span>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-[15px] sm:text-base font-bold text-slate-900 group-hover:text-slate-950 transition-colors leading-snug">
                Controle de Ofícios
              </h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Módulo para cadastro de parada e retorno de equipamentos de fiscalização eletrônica.
              </p>
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 group-hover:text-slate-900 transition-colors">
            <span>Acessar Módulo</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        {/* Card 4: SMV */}
        <div
          onClick={() => onSelectModule('smv')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectModule('smv');
            }
          }}
          className="lg:col-start-2 lg:row-start-2 bg-white hover:bg-slate-50/80 border border-slate-200 hover:border-slate-300 rounded-xl p-4 sm:p-5 shadow-2xs hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between space-y-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
            </div>

            <div>
              <h3 className="text-[15px] sm:text-base font-bold text-slate-900 group-hover:text-slate-950 transition-colors leading-snug">
                SMV
              </h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Módulo para confecção de Solicitação de Manutenção de Vias (sinalização vertical/horizontal e poda).
              </p>
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 group-hover:text-slate-900 transition-colors">
            <span>Acessar Módulo</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        {/* Card 5: SAT */}
        <a
          href="https://geapife-sinistros.vercel.app"
          target="_self"
          className="lg:col-start-3 lg:row-start-2 bg-white hover:bg-slate-50/80 border border-slate-200 hover:border-slate-300 rounded-xl p-4 sm:p-5 shadow-2xs hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between space-y-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 no-underline"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs shrink-0">
                <ShieldAlert className="w-4 h-4" />
              </div>
            </div>

            <div>
              <h3 className="text-[15px] sm:text-base font-bold text-slate-900 group-hover:text-slate-950 transition-colors leading-snug">
                SAT
              </h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Sistema de Análise Técnica.
              </p>
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 group-hover:text-slate-900 transition-colors">
            <span>Acessar Sistema</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </a>
      </div>
    </div>
  );
};
