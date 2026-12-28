export type ActiveModule =
  | 'home'
  | 'smv'
  | 'controle-oficios'
  | 'gestao-pessoas'
  | 'regime-hibrido'
  | 'escala';

export const MODULE_PATHS: Record<ActiveModule, string> = {
  home: '/',
  smv: '/smv',
  'controle-oficios': '/controle-de-oficios',
  'gestao-pessoas': '/gestao-pessoas',
  'regime-hibrido': '/regime-hibrido',
  escala: '/escala-administrativa',
};

const PATH_TO_MODULE: Record<string, ActiveModule> = {
  '/': 'home',
  '/smv': 'smv',
  '/controle-de-oficios': 'controle-oficios',
  '/gestao-pessoas': 'gestao-pessoas',
  '/regime-hibrido': 'regime-hibrido',
  '/escala-administrativa': 'escala',
};

export function isActiveModule(id: string): id is ActiveModule {
  return Object.prototype.hasOwnProperty.call(MODULE_PATHS, id);
}

export function normalizePathname(pathname: string): string {
  const trimmed = (pathname || '/').trim();
  if (!trimmed || trimmed === '/') return '/';
  const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const withoutTrailingSlash = withLeadingSlash.replace(/\/+$/, '');
  return (withoutTrailingSlash || '/').toLowerCase();
}

export function getModuleFromPathname(pathname: string): ActiveModule | null {
  const normalized = normalizePathname(pathname);
  return PATH_TO_MODULE[normalized] ?? null;
}

export function getPathForModule(moduleId: ActiveModule): string {
  return MODULE_PATHS[moduleId] || '/';
}

/**
 * Leitura pura da URL atual sem efeitos colaterais.
 * Usada na inicialização do estado no React.
 */
export function readModuleFromCurrentUrl(): ActiveModule {
  if (typeof window === 'undefined') return 'home';
  return getModuleFromPathname(window.location.pathname) ?? 'home';
}

/**
 * Resolve o módulo ativo a partir da URL atual e normaliza a barra de endereços.
 * - Rotas válidas com barra final ou maiúsculas são canonicalizadas via replaceState.
 * - Rotas inválidas são redirecionadas de forma segura para '/' via replaceState.
 */
export function resolveAndSyncModuleFromUrl(): ActiveModule {
  if (typeof window === 'undefined') return 'home';

  const { pathname, search, hash } = window.location;
  const matched = getModuleFromPathname(pathname);

  if (matched) {
    const canonicalPath = getPathForModule(matched);
    if (pathname !== canonicalPath) {
      window.history.replaceState({ moduleId: matched }, '', `${canonicalPath}${search}${hash}`);
    }
    return matched;
  }

  window.history.replaceState({ moduleId: 'home' }, '', '/');
  return 'home';
}

/**
 * Atualiza a URL do navegador usando History API sem recarregar a aplicação.
 */
export function navigateToModuleUrl(moduleId: ActiveModule, replace = false): void {
  if (typeof window === 'undefined') return;
  const targetPath = getPathForModule(moduleId);

  if (window.location.pathname === targetPath && !window.location.search && !window.location.hash) {
    return;
  }

  if (replace) {
    window.history.replaceState({ moduleId }, '', targetPath);
  } else {
    window.history.pushState({ moduleId }, '', targetPath);
  }
}
