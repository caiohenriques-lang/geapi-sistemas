export interface EscalaDayColumn {
  colIndex: number;
  dateStr: string; // DD/MM/AAAA
  shortDate: string; // DD/MM
  isoDate: string; // YYYY-MM-DD
  weekdayFull: string;
  weekdayAbbr: string;
  isToday: boolean;
}

export interface EscalaCellEntry {
  isoDate: string;
  codigo: string;
  atividade: string;
}

export interface EscalaProducaoServidor {
  matricula: string;
  nome: string;
  koppCev: number | null;
  spliceDas: number | null;
  consorcioDas: number | null;
  consorcioDif: number | null;
  consorcioDifVideo: number | null;
  consorcioDcp: number | null;
  consorcioDtlp: number | null;
}

export interface EscalaProducaoMeta {
  titulo: string;
  orientacao: string;
  colunas: {
    koppCev: string;
    spliceDas: string;
    consorcioDas: string;
    consorcioDif: string;
    consorcioDifVideo: string;
    consorcioDcp: string;
    consorcioDtlp: string;
  };
}

export interface EscalaServidorRow {
  id: string;
  nome: string;
  matricula: string;
  cargo: string;
  entriesByIso: Record<string, EscalaCellEntry>;
  producao?: EscalaProducaoServidor | null;
}

export interface EscalaLegendaItem {
  codigo: string;
  descricao: string;
}

export interface EscalaDataset {
  tituloFonte: string;
  periodoLabel: string;
  days: EscalaDayColumn[];
  servidores: EscalaServidorRow[];
  legendas: EscalaLegendaItem[];
  legendasMap: Record<string, string>;
  producaoMeta: EscalaProducaoMeta | null;
  producaoServidores: EscalaProducaoServidor[];
  producaoPorMatricula: Record<string, EscalaProducaoServidor>;
  errorType?: 'network' | 'schema' | 'unknown';
  errorMessage?: string;
}
