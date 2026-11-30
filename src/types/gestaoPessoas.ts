export interface EventoTre {
  raw: string;
  display: string;
  isoDate?: string;
  isMultiDay?: boolean;
}

export interface FolgaTre {
  ordem: number;
  raw: string;
  display: string;
  isoDate?: string;
  tipo: 'data' | 'banco_horas' | 'multipla' | 'ruido';
  isValid: boolean;
}

export interface TreSubRegistro {
  rowNumber: number;
  nomeOriginal: string;
  saldoAnterior: number | null;
  reunioes: EventoTre[];
  primeiroTurno: EventoTre[];
  segundoTurno: EventoTre[];
  totalFolgas: number | null;
  folgasGozadas: FolgaTre[];
  folgasRestantesDeclaradas: number | null;
  folgasRestantesCalculadas: number;
  saldoFoiCalculado: boolean;
  warnings: string[];
}

export interface TreRegistro {
  id: string;
  bt: string;
  nomeOriginal: string;
  nomeExibicao: string;
  eleicao: number;
  eleicaoLabel: string;
  blocoTituloOriginal: string;
  saldoCabecalho: string;

  saldoAnterior?: number | null;

  reunioes: EventoTre[];
  primeiroTurno: EventoTre[];
  segundoTurno: EventoTre[];

  totalFolgas?: number | null;
  folgasGozadas: FolgaTre[];

  folgasRestantesDeclaradas?: number | null;
  folgasRestantesCalculadas?: number | null;

  saldoVigenteBloco: number;
  saldoFoiCalculado: boolean;

  linhasConsolidadas: number;
  subRegistros: TreSubRegistro[];

  rawValues: string[];
  warnings: string[];
}

export interface DrhRegistro {
  slot: number;
  raw: string;
  display: string;
  isoDate?: string;
  tipo: 'data' | 'banco_horas' | 'invalido';
  isDuplicate?: boolean;
}

export interface DrhCiclo {
  ciclo: string;
  anoInicio: number;
  anoFim: number;

  dataLimite?: string;
  dataLimiteDisplay?: string;

  registros: DrhRegistro[];
  datas: DrhRegistro[];
  bancoHoras: DrhRegistro[];

  folgasUtilizadas: number;
  saldoDisponivel: number;

  warnings: string[];
}

export interface DrhObservacaoOperacional {
  titulo: string;
  referencia: string;
  datas: string[];
  rawValues: string[];
}

export interface DrhServidor {
  bt?: string;
  idInterno: string;
  nomeOriginal: string;
  nomeExibicao: string;
  cargo: string;
  semBt: boolean;
  ciclos: DrhCiclo[];
  observacoesOperacionais: DrhObservacaoOperacional[];
  warnings: string[];
}

export interface ServidorUnificado {
  id: string;
  bt?: string;
  semBt: boolean;

  nome: string;
  nomeNormalizado: string;
  cargo?: string;
  cargoNormalizado?: string;
  nomesAlternativos: string[];

  possuiTre: boolean;
  possuiDrh: boolean;

  saldoTre?: number;
  saldoTreCalculado: boolean;
  eleicaoVigenteTre?: number;

  cicloDrhAtual?: DrhCiclo;
  saldoDrh?: number;

  treRegistros: TreRegistro[];
  drhCiclos: DrhCiclo[];
  observacoesOperacionais: DrhObservacaoOperacional[];

  inconsistencias: string[];
}

export interface FonteStatus {
  ok: boolean;
  errorMessage?: string;
  loadedAt: string;
  totalRegistros: number;
}

export interface GestaoPessoasDataset {
  servidores: ServidorUnificado[];
  treRegistros: TreRegistro[];
  drhServidores: DrhServidor[];
  ciclosDrhDisponiveis: string[];
  eleicoesTreDisponiveis: number[];
  treStatus: FonteStatus;
  drhStatus: FonteStatus;
  updatedAt: number;
}
