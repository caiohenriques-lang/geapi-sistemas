import React from 'react';
import {
  FileSpreadsheet,
  ClipboardList,
  Users,
  CalendarRange,
  CalendarDays,
  LayoutDashboard,
  ShieldAlert,
  Lock,
  LockOpen,
  ArrowRight,
} from 'lucide-react';

interface HomeProps {
  onSelectModule: (
    moduleId:
      | 'smv'
      | 'controle-oficios'
      | 'gestao-pessoas'
      | 'regime-hibrido'
      | 'escala'
  ) => void;
  isOficiosAuthorized?: boolean;
  isGestaoPessoasAuthorized?: boolean;
}

export const Home: React.FC<HomeProps> = ({
  onSelectModule,
  isOficiosAuthorized = false,
  isGestaoPessoasAuthorized = false,
}) => {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-6 animate-fadeIn">
      {/* Grade de 7 Cards: 1 coluna mobile, 2 tablet, 3 desktop; compacto e altura uniforme */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-3.5 items-stretch">
        {/* 1. ESCALA ADMINISTRATIVO */}
        <div
          onClick={() => onSelectModule('escala')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectModule('escala');
            }
          }}
          className="h-full bg-white hover:bg-slate-50/80 border border-slate-200 hover:border-slate-300 rounded-xl p-3.5 sm:p-4 shadow-2xs hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between space-y-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs shrink-0">
                <CalendarDays className="w-4 h-4" />
              </div>
            </div>

            <div>
              <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 group-hover:text-slate-950 transition-colors leading-snug">
                Escala de Atividades Administrativas
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                Consulta da escala operacional.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 group-hover:text-slate-900 transition-colors">
            <span>Acessar Módulo</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        {/* 2. REGIME HÍBRIDO */}
        <div
          onClick={() => onSelectModule('regime-hibrido')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectModule('regime-hibrido');
            }
          }}
          className="h-full bg-white hover:bg-slate-50/80 border border-slate-200 hover:border-slate-300 rounded-xl p-3.5 sm:p-4 shadow-2xs hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between space-y-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs shrink-0">
                <CalendarRange className="w-4 h-4" />
              </div>
            </div>

            <div>
              <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 group-hover:text-slate-950 transition-colors leading-snug">
                Regime Híbrido
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                Programação e disponibilidade mensal da equipe.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 group-hover:text-slate-900 transition-colors">
            <span>Acessar Módulo</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        {/* 3. GESTÃO DE PESSOAS */}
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
          className="h-full bg-white hover:bg-slate-50/80 border border-slate-200 hover:border-slate-300 rounded-xl p-3.5 sm:p-4 shadow-2xs hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between space-y-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs shrink-0">
                <Users className="w-4 h-4" />
              </div>

              <div
                title={
                  isGestaoPessoasAuthorized
                    ? 'Acesso Liberado nesta sessão'
                    : 'Acesso Restrito'
                }
                className="flex items-center gap-1 shrink-0"
              >
                {isGestaoPessoasAuthorized ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <LockOpen className="w-2.5 h-2.5 stroke-[2.5]" />
                    Liberado
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                    <Lock className="w-2.5 h-2.5 stroke-[2.2]" />
                    Acesso Restrito
                  </span>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 group-hover:text-slate-950 transition-colors leading-snug">
                Gestão de Pessoas
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                Consulta integrada de folgas TRE, DRH e férias da equipe.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 group-hover:text-slate-900 transition-colors">
            <span>Acessar Módulo</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        {/* 4. PORTAL DE GESTÃO GEAPI */}
        <a
          href="https://geapife.vercel.app/"
          target="_self"
          className="h-full bg-white hover:bg-slate-50/80 border border-slate-200 hover:border-slate-300 rounded-xl p-3.5 sm:p-4 shadow-2xs hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between space-y-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 no-underline"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs shrink-0">
                <LayoutDashboard className="w-4 h-4" />
              </div>
            </div>

            <div>
              <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 group-hover:text-slate-950 transition-colors leading-snug">
                Portal de Gestão GEAPI
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                Portal de Gestão Integrada da GEAPI.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 group-hover:text-slate-900 transition-colors">
            <span>Acessar Portal</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </a>

        {/* 5. SMV */}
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
          className="h-full bg-white hover:bg-slate-50/80 border border-slate-200 hover:border-slate-300 rounded-xl p-3.5 sm:p-4 shadow-2xs hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between space-y-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
            </div>

            <div>
              <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 group-hover:text-slate-950 transition-colors leading-snug">
                SMV
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                Solicitação de Manutenção de Vias (sinalização e poda).
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 group-hover:text-slate-900 transition-colors">
            <span>Acessar Módulo</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        {/* 6. SAT */}
        <a
          href="https://geapife-sinistros.vercel.app"
          target="_self"
          className="h-full bg-white hover:bg-slate-50/80 border border-slate-200 hover:border-slate-300 rounded-xl p-3.5 sm:p-4 shadow-2xs hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between space-y-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 no-underline"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs shrink-0">
                <ShieldAlert className="w-4 h-4" />
              </div>
            </div>

            <div>
              <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 group-hover:text-slate-950 transition-colors leading-snug">
                SAT
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                Sistema de Análise Técnica.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 group-hover:text-slate-900 transition-colors">
            <span>Acessar Sistema</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </a>

        {/* 7. CONTROLE DE OFÍCIOS */}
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
          className="h-full bg-white hover:bg-slate-50/80 border border-slate-200 hover:border-slate-300 rounded-xl p-3.5 sm:p-4 shadow-2xs hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between space-y-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs shrink-0">
                <ClipboardList className="w-4 h-4" />
              </div>

              <div
                title={
                  isOficiosAuthorized
                    ? 'Acesso Liberado nesta sessão'
                    : 'Acesso Restrito'
                }
                className="flex items-center gap-1 shrink-0"
              >
                {isOficiosAuthorized ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <LockOpen className="w-2.5 h-2.5 stroke-[2.5]" />
                    Liberado
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                    <Lock className="w-2.5 h-2.5 stroke-[2.2]" />
                    Acesso Restrito
                  </span>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 group-hover:text-slate-950 transition-colors leading-snug">
                Controle de Ofícios
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                Parada e retorno de equipamentos de fiscalização eletrônica.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 group-hover:text-slate-900 transition-colors">
            <span>Acessar Módulo</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>
      </div>
    </div>
  );
};
