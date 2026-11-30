export interface RegimeHibridoLegendaItem {
  codigo: string;
  descricao: string;
}

export interface RegimeHibridoRegistro {
  id: string;
  dataIso: string; // YYYY-MM-DD
  dataDisplay: string; // DD/MM/YYYY
  mesAnoKey: string; // YYYY-MM
  diaSemana: number; // 0 (Dom) .. 6 (Sáb)
  servidorId: string;
  servidor: string;
  bt?: string;
  btDuplicado?: boolean;
  equipe: string;
  equipeNormalizada: string;
  valorOriginal: string;
  situacao?: string;
  warnings: string[];
}

export interface RegimeHibridoServidor {
  idInterno: string;
  rowNumber: number;
  bt?: string;
  btDuplicado: boolean;
  nomeOriginal: string;
  nomeExibicao: string;
  nomeNormalizado: string;
  equipe: string;
  equipeFiltro: string;
  equipeNormalizada: string;
  registrosPorData: Record<string, RegimeHibridoRegistro>; // chave: YYYY-MM-DD
  warnings: string[];
}

export interface RegimeHibridoDia {
  dataIso: string;
  dataDisplay: string;
  mesAnoKey: string;
  diaSemana: number;
  registros: RegimeHibridoRegistro[];
  contagemPorCodigo: Record<string, number>;
  totalComLancamento: number;
  totalSemLancamento: number;
  warnings: string[];
}

export interface RegimeHibridoStatus {
  ok: boolean;
  loadedAt: string;
  totalServidores: number;
  totalRegistros: number;
  errorType?: 'network' | 'schema' | 'unknown';
  errorMessage?: string;
}

export interface RegimeHibridoDataset {
  servidores: RegimeHibridoServidor[];
  registros: RegimeHibridoRegistro[];
  diasByIso: Record<string, RegimeHibridoDia>;
  legendas: RegimeHibridoLegendaItem[];
  legendasMap: Record<string, string>;
  mesesDisponiveis: string[]; // ['2026-12', '2027-01', ...]
  mesesComLancamentos: string[]; // apenas YYYY-MM com ao menos 1 registro preenchido
  equipesDisponiveis: string[];
  codigosPresentes: string[];
  status: RegimeHibridoStatus;
  updatedAt: number;
}
