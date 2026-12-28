import React, { useCallback, useEffect, useState } from 'react';
import { Header } from './components/Header';
import { NavigationTabs } from './components/NavigationTabs';
import { BottomNavigation } from './components/BottomNavigation';
import { Home } from './components/Home';
import { SmvForm } from './components/SmvForm';
import { ControleOficiosModule } from './components/oficios/ControleOficiosModule';
import { STORAGE_AUTH_KEY } from './components/oficios/AcessoRestritoCard';
import { GestaoPessoasModule } from './components/pessoas/GestaoPessoasModule';
import { GESTAO_PESSOAS_AUTH_KEY } from './components/pessoas/AcessoGestaoPessoasCard';
import { RegimeHibridoModule } from './components/regime-hibrido/RegimeHibridoModule';
import { EscalaModule } from './components/escala/EscalaModule';
import {
  type ActiveModule,
  isActiveModule,
  navigateToModuleUrl,
  readModuleFromCurrentUrl,
  resolveAndSyncModuleFromUrl,
} from './lib/router';

export type { ActiveModule };

function readSessionAuth(key: string): boolean {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return sessionStorage.getItem(key) === 'true';
    }
  } catch {
    // Ignore storage access errors
  }
  return false;
}

export default function App() {
  const [activeModule, setActiveModule] = useState<ActiveModule>(() =>
    readModuleFromCurrentUrl()
  );
  const [isOficiosAuthorized, setIsOficiosAuthorized] = useState<boolean>(() =>
    readSessionAuth(STORAGE_AUTH_KEY)
  );
  const [isGestaoPessoasAuthorized, setIsGestaoPessoasAuthorized] = useState<boolean>(() =>
    readSessionAuth(GESTAO_PESSOAS_AUTH_KEY)
  );

  const syncAuthFromSession = useCallback(() => {
    setIsOficiosAuthorized(readSessionAuth(STORAGE_AUTH_KEY));
    setIsGestaoPessoasAuthorized(readSessionAuth(GESTAO_PESSOAS_AUTH_KEY));
  }, []);

  // Sincroniza URL, histórico do navegador e autorização ao trocar de módulo
  const handleSelectModule = useCallback(
    (id: string) => {
      syncAuthFromSession();

      if (!isActiveModule(id)) return;

      navigateToModuleUrl(id);
      setActiveModule(id);
    },
    [syncAuthFromSession]
  );

  // Callback acionado após sucesso na inserção da senha do Controle de Ofícios
  const handleAuthorizeOficios = useCallback(() => {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        sessionStorage.setItem(STORAGE_AUTH_KEY, 'true');
      }
    } catch {
      // Ignore storage access errors
    }
    setIsOficiosAuthorized(true);
  }, []);

  // Callback acionado após sucesso na inserção da senha de Gestão de Pessoas
  const handleAuthorizeGestaoPessoas = useCallback(() => {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        sessionStorage.setItem(GESTAO_PESSOAS_AUTH_KEY, 'true');
      }
    } catch {
      // Ignore storage access errors
    }
    setIsGestaoPessoasAuthorized(true);
  }, []);

  // Mantém a URL como fonte principal da verdade (carregamento inicial, rotas inválidas, Voltar/Avançar)
  useEffect(() => {
    const syncFromUrl = () => {
      syncAuthFromSession();
      const resolved = resolveAndSyncModuleFromUrl();
      setActiveModule(resolved);
    };

    syncFromUrl();

    window.addEventListener('popstate', syncFromUrl);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
    };
  }, [syncAuthFromSession]);

  // Garante sincronização se o usuário alternar abas, retornar de links externos (SAT, Portal de Gestão) ou focar a janela
  useEffect(() => {
    window.addEventListener('focus', syncAuthFromSession);
    window.addEventListener('pageshow', syncAuthFromSession);
    return () => {
      window.removeEventListener('focus', syncAuthFromSession);
      window.removeEventListener('pageshow', syncAuthFromSession);
    };
  }, [syncAuthFromSession]);

  return (
    <div className="min-h-screen bg-slate-50 text-[#2F2F2F] font-sans flex flex-col antialiased">
      {/* Institutional Top Header (Clicar na marca/identidade retorna à HOME) */}
      <Header onGoHome={() => handleSelectModule('home')} />

      {/* Desktop Horizontal Navigation Menu (Oculto na HOME para evitar redundância) */}
      {activeModule !== 'home' && (
        <NavigationTabs
          activeModuleId={activeModule}
          onSelectModule={handleSelectModule}
          isOficiosAuthorized={isOficiosAuthorized}
          isGestaoPessoasAuthorized={isGestaoPessoasAuthorized}
        />
      )}

      {/* Main Container - Renders Active Module with safe bottom padding for mobile bottom nav when active */}
      <main className={`flex-1 ${activeModule !== 'home' ? 'pb-24 sm:pb-16' : 'pb-10 sm:pb-14'}`}>
        {activeModule === 'home' && (
          <Home
            onSelectModule={(mod) => handleSelectModule(mod)}
            isOficiosAuthorized={isOficiosAuthorized}
            isGestaoPessoasAuthorized={isGestaoPessoasAuthorized}
          />
        )}
        {activeModule === 'smv' && <SmvForm />}
        {activeModule === 'controle-oficios' && (
          <ControleOficiosModule
            isAuthorized={isOficiosAuthorized}
            onAuthorized={handleAuthorizeOficios}
          />
        )}
        {activeModule === 'gestao-pessoas' && (
          <GestaoPessoasModule
            isAuthorized={isGestaoPessoasAuthorized}
            onAuthorized={handleAuthorizeGestaoPessoas}
          />
        )}
        {activeModule === 'regime-hibrido' && <RegimeHibridoModule />}
        {activeModule === 'escala' && <EscalaModule />}
      </main>

      {/* Institutional Minimalist Footer */}
      <footer
        className={`bg-white text-[#6B7280] py-6 border-t border-[#E5E7EB] text-center text-xs ${
          activeModule !== 'home' ? 'mb-14 sm:mb-0' : ''
        }`}
      >
        <div className="max-w-5xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="font-medium text-[#454545]">
            Gerência de Análise e Processamento de Infrações - GEAPI &bull; PBH
          </p>
          <p className="text-[#6B7280] text-[11px]">
            Desenvolvido por Caio Henriques de O. L. Cordeiro
          </p>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar (Oculto na HOME, visível nos módulos internos) */}
      {activeModule !== 'home' && (
        <BottomNavigation
          activeModuleId={activeModule}
          onSelectModule={handleSelectModule}
          isOficiosAuthorized={isOficiosAuthorized}
          isGestaoPessoasAuthorized={isGestaoPessoasAuthorized}
        />
      )}
    </div>
  );
}
