import Papa from 'papaparse';
import type {
  DrhCiclo,
  DrhObservacaoOperacional,
  DrhRegistro,
  DrhServidor,
  EventoTre,
  FeriasCicloAquisitivo,
  FeriasPeriodo,
  FeriasResumo,
  FeriasServidor,
  FolgaTre,
  FonteStatus,
  GestaoPessoasDataset,
  ServidorUnificado,
  TreRegistro,
  TreSubRegistro,
} from '../types/gestaoPessoas';

export const TRE_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vRVa3w3YvCvNDuSBn5zMMA7HNvqDdsC-SFiK26N59uzSBaFKTDm9ZasQvCi4kIoDg/pub?gid=59393423&single=true&output=csv';

export const DRH_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vRVa3w3YvCvNDuSBn5zMMA7HNvqDdsC-SFiK26N59uzSBaFKTDm9ZasQvCi4kIoDg/pub?gid=276065995&single=true&output=csv';

export const FERIAS_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vRVa3w3YvCvNDuSBn5zMMA7HNvqDdsC-SFiK26N59uzSBaFKTDm9ZasQvCi4kIoDg/pub?gid=764725419&single=true&output=csv';

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutos
export const SESSION_CACHE_KEY = 'geapi_gestao_pessoas_dataset_v2';
const LEGACY_SESSION_CACHE_KEY = 'geapi_gestao_pessoas_dataset_v1';

export type FonteNome = 'TRE' | 'DRH' | 'Férias';

export class SourceSchemaError extends Error {
  public readonly source: FonteNome;
  public readonly expected: string[];
  public readonly found: string[];

  constructor(
    source: FonteNome,
    message: string,
    expected: string[],
    found: string[]
  ) {
    super(message);
    this.name = 'SourceSchemaError';
    this.source = source;
    this.expected = expected;
    this.found = found;
  }
}

interface CacheEnvelope {
  timestamp: number;
  data: GestaoPessoasDataset;
}

let memoryCache: CacheEnvelope | null = null;
let inflightPromise: Promise<GestaoPessoasDataset> | null = null;

/**
 * Normaliza texto para busca e comparação (minúsculas, sem acentos, espaços colapsados).
 */
export function normalizeSearchText(text: string): string {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Normaliza siglas de cargo/equipe para comparação sem falsos positivos de pontuação.
 */
function normalizeRoleSignature(text: string): string {
  return normalizeSearchText(text)
    .replace(/\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Limpa múltiplos espaços internos mantendo a grafia original legível.
 */
export function cleanDisplayName(text: string): string {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseCsvMatrix(csvText: string): string[][] {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const parsed = Papa.parse<string[]>(cleanText, {
    skipEmptyLines: false,
  });
  return Array.isArray(parsed.data) ? parsed.data : [];
}

function isValidCalendarDate(day: number, month: number, year: number): boolean {
  if (year < 2000 || year > 2050 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(year, month - 1, day);
  return (
    dt.getFullYear() === year &&
    dt.getMonth() + 1 === month &&
    dt.getDate() === day
  );
}

function formatBRDate(
  day: number,
  month: number,
  year: number
): { display: string; iso: string } {
  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  const yyyy = String(year);
  return {
    display: `${dd}/${mm}/${yyyy}`,
    iso: `${yyyy}-${mm}-${dd}`,
  };
}

function formatIsoToBR(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function parseFlexibleBRDate(
  raw: string,
  fallbackYear?: number
): { display: string; iso?: string; year?: number; timestamp?: number; isValid: boolean } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { display: '', isValid: false };

  // Trata casos como "24/04//25" preservando rastreio, mas tentando extrair data
  const normalizedSlash = trimmed.replace(/\/{2,}/g, '/');
  const fullMatch = normalizedSlash.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (fullMatch) {
    const day = parseInt(fullMatch[1], 10);
    const month = parseInt(fullMatch[2], 10);
    const rawYear = fullMatch[3];
    // Não converter ano de 4 dígitos como "0926" para 2026: 4 dígitos deve ser literal
    const year =
      rawYear.length === 2 ? 2000 + parseInt(rawYear, 10) : parseInt(rawYear, 10);
    if (isValidCalendarDate(day, month, year)) {
      const fmt = formatBRDate(day, month, year);
      const dt = new Date(year, month - 1, day);
      return {
        display: fmt.display,
        iso: fmt.iso,
        year,
        timestamp: dt.getTime(),
        isValid: true,
      };
    }
    return { display: trimmed, isValid: false };
  }

  // Sem ano (ex: "30/04")
  const shortMatch = normalizedSlash.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (shortMatch && fallbackYear) {
    const day = parseInt(shortMatch[1], 10);
    const month = parseInt(shortMatch[2], 10);
    if (isValidCalendarDate(day, month, fallbackYear)) {
      const fmt = formatBRDate(day, month, fallbackYear);
      const dt = new Date(fallbackYear, month - 1, day);
      return {
        display: fmt.display,
        iso: fmt.iso,
        year: fallbackYear,
        timestamp: dt.getTime(),
        isValid: true,
      };
    }
  }

  return { display: trimmed, isValid: false };
}

export function isBancoHorasPlusToken(raw: string): boolean {
  const compact = normalizeSearchText(raw).replace(/\s+/g, '');
  return compact === 'bh+';
}

function isBancoHorasToken(raw: string): boolean {
  const norm = normalizeSearchText(raw);
  return (
    norm === 'bh' ||
    norm === 'banco de horas' ||
    isBancoHorasPlusToken(raw)
  );
}

function extractYearsFromTreCell(raw: string): number[] {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return [];
  const years: number[] = [];

  const match = trimmed.match(/\/(\d{1,2})\/(\d{2,4})\b/);
  if (match) {
    const yRaw = match[2];
    const y = yRaw.length === 2 ? 2000 + parseInt(yRaw, 10) : parseInt(yRaw, 10);
    if (y >= 2000 && y <= 2100) {
      years.push(y);
    }
  }

  return years;
}

function parseTreWorkedCell(raw: string): EventoTre[] {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return [];

  const isMulti = /\be\b|,/i.test(trimmed);
  if (!isMulti) {
    const parsed = parseFlexibleBRDate(trimmed);
    if (parsed.isValid && parsed.iso) {
      return [
        {
          raw: trimmed,
          display: parsed.display,
          isoDate: parsed.iso,
          isMultiDay: false,
        },
      ];
    }
  }

  return [
    {
      raw: trimmed,
      display: trimmed.replace(/\s+/g, ' '),
      isMultiDay: isMulti,
    },
  ];
}

function parseTreFolgaCell(raw: string, ordem: number): FolgaTre | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  if (isBancoHorasToken(trimmed)) {
    return {
      ordem,
      raw: trimmed,
      display: trimmed.toUpperCase(),
      tipo: 'banco_horas',
      isValid: true,
    };
  }

  // Ruído textual conhecido (ex: "\\\\")
  if (/^[\\/_-]+$/.test(trimmed)) {
    return {
      ordem,
      raw: trimmed,
      display: trimmed,
      tipo: 'ruido',
      isValid: false,
    };
  }

  if (/\be\b|,/i.test(trimmed)) {
    return {
      ordem,
      raw: trimmed,
      display: trimmed.replace(/\s+/g, ' '),
      tipo: 'multipla',
      isValid: true,
    };
  }

  const parsed = parseFlexibleBRDate(trimmed);
  if (parsed.isValid && parsed.iso) {
    return {
      ordem,
      raw: trimmed,
      display: parsed.display,
      isoDate: parsed.iso,
      tipo: 'data',
      isValid: true,
    };
  }

  return {
    ordem,
    raw: trimmed,
    display: trimmed,
    tipo: 'ruido',
    isValid: false,
  };
}

function parseOptionalInt(raw: string): number | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  if (!/^-?\d+$/.test(trimmed)) return null;
  const n = parseInt(trimmed, 10);
  return Number.isNaN(n) ? null : n;
}

// ============================================================================
// TRE — VALIDAÇÃO DE CONTRATO + DESCOBERTA SEMÂNTICA
// ============================================================================

export interface TreBlockSchema {
  mainHeaderRowIndex: number;
  subHeaderRowIndex: number;
  dataStartRowIndex: number;
  dataEndRowIndex: number;
  nomeCol: number;
  btCol: number;
  saldoAnteriorCol: number;
  eleicaoTituloCol: number;
  reunioesCol: number | null;
  primeiroTurnoCol: number | null;
  segundoTurnoCol: number | null;
  totalFolgasCol: number | null;
  folgasCols: Array<{ ordem: number; col: number }>;
  restantesCol: number;
  saldoCabecalho: string;
  eleicaoTitulo: string;
  saldoEndYear: number | null;
}

function isTreMainHeaderRow(row: string[]): boolean {
  const norms = row.map((c) => normalizeSearchText(c || ''));
  const hasNome = norms.some((n) => n === 'nomes' || n === 'nome');
  const hasBt = norms.some((n) => n === 'bt');
  const hasSaldo = norms.some((n) => n.includes('folgas restantes de eleicoes'));
  return hasNome && hasBt && hasSaldo;
}

function extractTreSaldoEndYear(saldoHeader: string): number | null {
  const norm = normalizeSearchText(saldoHeader);
  const rangeMatch = norm.match(/\b20\d{2}\s*(?:a|-|ate)\s*(20\d{2})\b/);
  if (rangeMatch) {
    return parseInt(rangeMatch[1], 10);
  }
  const trailingMatch = norm.match(/\b(20\d{2})\s*$/);
  if (trailingMatch) {
    return parseInt(trailingMatch[1], 10);
  }
  return null;
}

function buildTreBlockSchema(
  matrix: string[][],
  mainIdx: number,
  nextMainIdx: number
): TreBlockSchema {
  const mainRow = matrix[mainIdx] || [];
  const mainNorms = mainRow.map((c) => normalizeSearchText(c || ''));

  const nomeCol = mainNorms.findIndex((n) => n === 'nomes' || n === 'nome');
  const btCol = mainNorms.findIndex((n) => n === 'bt');
  const saldoAnteriorCol = mainNorms.findIndex((n) =>
    n.includes('folgas restantes de eleicoes')
  );
  const eleicaoTituloCol = mainNorms.findIndex(
    (n) => n.includes('eleicoes') && !n.includes('folgas restantes')
  );

  // Localiza linha secundária nas próximas até 3 linhas
  let subHeaderRowIndex = -1;
  for (
    let r = mainIdx + 1;
    r <= Math.min(nextMainIdx - 1, mainIdx + 3);
    r++
  ) {
    const subNorms = (matrix[r] || []).map((c) => normalizeSearchText(c || ''));
    const hasRestantes = subNorms.some((n) => n === 'restantes');
    const hasOrd = subNorms.some((n) => /^1[ªa°o]?$/.test(n) || n === '1ª' || n === '1a');
    const hasTurnoOrReun = subNorms.some(
      (n) => n.includes('reunioes') || n.includes('turno')
    );
    if (hasRestantes && (hasOrd || hasTurnoOrReun)) {
      subHeaderRowIndex = r;
      break;
    }
  }

  const foundHeaders = [
    ...mainRow.filter((v) => String(v || '').trim()),
    ...(subHeaderRowIndex !== -1
      ? (matrix[subHeaderRowIndex] || []).filter((v) => String(v || '').trim())
      : []),
  ];

  if (
    nomeCol === -1 ||
    btCol === -1 ||
    saldoAnteriorCol === -1 ||
    subHeaderRowIndex === -1
  ) {
    throw new SourceSchemaError(
      'TRE',
      'A estrutura da fonte TRE foi alterada e requer atualização do sistema.',
      ['NOMES', 'BT', 'FOLGAS RESTANTES DE ELEIÇÕES...', 'REUNIÕES / 1º TURNO / RESTANTES'],
      foundHeaders
    );
  }

  const subRow = matrix[subHeaderRowIndex] || [];
  const subNorms = subRow.map((c) => normalizeSearchText(c || ''));

  const findSubCol = (pred: (norm: string, mainNorm: string, col: number) => boolean): number | null => {
    for (let c = 0; c < Math.max(subNorms.length, mainNorms.length); c++) {
      if (pred(subNorms[c] || '', mainNorms[c] || '', c)) return c;
    }
    return null;
  };

  const reunioesCol = findSubCol((s) => s.includes('reunioes') || s === 'reuniao');
  const primeiroTurnoCol = findSubCol((s) => /^1[º°o]?\s*turno$/.test(s));
  const segundoTurnoCol = findSubCol((s) => /^2[º°o]?\s*turno$/.test(s));

  const restantesCol = findSubCol((s) => s === 'restantes');

  // Identifica colunas ordinais de folgas gozadas (1ª..12ª)
  const folgasCols: Array<{ ordem: number; col: number }> = [];
  for (let c = 0; c < subNorms.length; c++) {
    const m = subNorms[c].match(/^(\d{1,2})[ªa]$/);
    if (m) {
      const ord = parseInt(m[1], 10);
      if (ord >= 1 && ord <= 20) {
        folgasCols.push({ ordem: ord, col: c });
      }
    }
  }
  folgasCols.sort((a, b) => a.ordem - b.ordem);

  // Total de folgas: coluna marcada com "TOTAIS DE" no cabeçalho principal ou "FOLGAS" no subcabeçalho (diferente de restantes)
  const totalFolgasCol = findSubCol(
    (s, m, c) =>
      c !== restantesCol &&
      c !== saldoAnteriorCol &&
      (m.includes('totais') || s === 'folgas' || s.includes('total'))
  );

  const missing: string[] = [];
  if (restantesCol === null) missing.push('RESTANTES');
  if (folgasCols.length === 0) missing.push('FOLGAS CORRESPONDENTES (1ª..12ª)');
  if (totalFolgasCol === null) missing.push('TOTAIS DE FOLGAS');
  if (reunioesCol === null && primeiroTurnoCol === null && segundoTurnoCol === null) {
    missing.push('REUNIÕES / 1º TURNO / 2º TURNO');
  }

  if (missing.length > 0 || restantesCol === null) {
    throw new SourceSchemaError(
      'TRE',
      'A estrutura da fonte TRE foi alterada e requer atualização do sistema.',
      ['NOMES', 'BT', 'FOLGAS RESTANTES...', 'TOTAIS DE FOLGAS', '1ª..12ª', 'RESTANTES'],
      foundHeaders
    );
  }

  const saldoCabecalho = (mainRow[saldoAnteriorCol] || '').trim();
  const eleicaoTitulo =
    eleicaoTituloCol !== -1 ? (mainRow[eleicaoTituloCol] || '').trim() : '';

  return {
    mainHeaderRowIndex: mainIdx,
    subHeaderRowIndex,
    dataStartRowIndex: subHeaderRowIndex + 1,
    dataEndRowIndex: nextMainIdx - 1,
    nomeCol,
    btCol,
    saldoAnteriorCol,
    eleicaoTituloCol: eleicaoTituloCol !== -1 ? eleicaoTituloCol : (reunioesCol ?? saldoAnteriorCol + 1),
    reunioesCol,
    primeiroTurnoCol,
    segundoTurnoCol,
    totalFolgasCol,
    folgasCols,
    restantesCol,
    saldoCabecalho,
    eleicaoTitulo,
    saldoEndYear: extractTreSaldoEndYear(saldoCabecalho),
  };
}

export function validateTreSchema(matrix: string[][]): TreBlockSchema[] {
  if (!Array.isArray(matrix) || matrix.length < 4) {
    throw new SourceSchemaError(
      'TRE',
      'A estrutura da fonte TRE foi alterada e requer atualização do sistema.',
      ['NOMES', 'BT', 'FOLGAS RESTANTES DE ELEIÇÕES...'],
      []
    );
  }

  const mainHeaderIndices: number[] = [];
  for (let i = 0; i < matrix.length; i++) {
    if (isTreMainHeaderRow(matrix[i] || [])) {
      mainHeaderIndices.push(i);
    }
  }

  if (mainHeaderIndices.length === 0) {
    const sampleHeaders = matrix
      .slice(0, 8)
      .flatMap((r) => r.filter((c) => String(c || '').trim()))
      .slice(0, 15);
    throw new SourceSchemaError(
      'TRE',
      'A estrutura da fonte TRE foi alterada e requer atualização do sistema.',
      ['NOMES', 'BT', 'FOLGAS RESTANTES DE ELEIÇÕES...'],
      sampleHeaders
    );
  }

  const schemas: TreBlockSchema[] = [];
  for (let idx = 0; idx < mainHeaderIndices.length; idx++) {
    const mainIdx = mainHeaderIndices[idx];
    const nextMainIdx =
      idx + 1 < mainHeaderIndices.length
        ? mainHeaderIndices[idx + 1]
        : matrix.length;
    schemas.push(buildTreBlockSchema(matrix, mainIdx, nextMainIdx));
  }

  return schemas;
}

interface RawTreBlock {
  schema: TreBlockSchema;
  rows: Array<{ rowNumber: number; cols: string[] }>;
}

function inferTreBlockElectionYear(
  block: RawTreBlock,
  prevEleicao: number | null
): { eleicao: number; headerDivergent: boolean } {
  const titleMatch = block.schema.eleicaoTitulo.match(/\b(20\d{2})\b/);
  const headerYear = titleMatch ? parseInt(titleMatch[1], 10) : null;
  const saldoEndYear = block.schema.saldoEndYear;

  const workedIndexes = [
    block.schema.reunioesCol,
    block.schema.primeiroTurnoCol,
    block.schema.segundoTurnoCol,
  ].filter((v): v is number => v !== null);

  const yearCounts = new Map<number, number>();
  for (const r of block.rows) {
    for (const colIdx of workedIndexes) {
      for (const y of extractYearsFromTreCell(r.cols[colIdx] || '')) {
        yearCounts.set(y, (yearCounts.get(y) || 0) + 1);
      }
    }
  }

  let dominantDateYear: number | null = null;
  let maxCount = 0;
  for (const [y, count] of yearCounts.entries()) {
    if (count > maxCount) {
      maxCount = count;
      dominantDateYear = y;
    }
  }

  let inferred =
    dominantDateYear ??
    headerYear ??
    saldoEndYear ??
    (prevEleicao ? prevEleicao + 2 : 2024);

  if (dominantDateYear && headerYear && dominantDateYear !== headerYear) {
    inferred = dominantDateYear;
  } else if (
    saldoEndYear &&
    headerYear &&
    saldoEndYear > headerYear &&
    prevEleicao &&
    prevEleicao >= headerYear
  ) {
    inferred = saldoEndYear;
  }

  const headerDivergent = Boolean(headerYear && inferred !== headerYear);
  return { eleicao: inferred, headerDivergent };
}

/**
 * Parser estrutural e semântico do TRE.
 * Recorte: saldoEndYear >= 2022 (resiliente mesmo se o bloco 2016 a 2022 for removido no futuro).
 */
export function parseTreCsv(csvText: string): TreRegistro[] {
  const matrix = parseCsvMatrix(csvText);
  const blockSchemas = validateTreSchema(matrix);

  // Aplica o novo recorte robusto: saldoEndYear >= 2022
  const relevantSchemas = blockSchemas.filter(
    (s) => s.saldoEndYear !== null && s.saldoEndYear >= 2022
  );

  if (relevantSchemas.length === 0) {
    return [];
  }

  const consolidatedRecords: TreRegistro[] = [];
  let prevEleicao: number | null = null;

  for (const schema of relevantSchemas) {
    const blockRows: Array<{ rowNumber: number; cols: string[] }> = [];
    for (let r = schema.dataStartRowIndex; r <= schema.dataEndRowIndex; r++) {
      const cols = matrix[r] || [];
      const nomeCell = cleanDisplayName(cols[schema.nomeCol] || '');
      const btCell = (cols[schema.btCol] || '').trim();

      // Ignora linhas residuais (ex: R48 contendo apenas T="0" com nome e BT vazios)
      if (!nomeCell && !btCell) continue;

      // Só considera linha de dados válida quando houver BT numérico ou nome explicitamente preenchido
      blockRows.push({ rowNumber: r + 1, cols });
    }

    const block: RawTreBlock = { schema, rows: blockRows };
    const { eleicao, headerDivergent } = inferTreBlockElectionYear(
      block,
      prevEleicao
    );
    prevEleicao = eleicao;

    // Agrupa por BT numérico dentro da mesma eleição; registros sem BT numérico nunca são fundidos por nome
    const byKeyInBlock = new Map<
      string,
      Array<{ rowNumber: number; cols: string[] }>
    >();

    for (const item of block.rows) {
      const btRaw = (item.cols[schema.btCol] || '').trim();
      const hasNumericBt = /^\d+$/.test(btRaw);
      const groupKey = hasNumericBt ? `bt:${btRaw}` : `sem-bt:row:${item.rowNumber}`;

      if (!byKeyInBlock.has(groupKey)) {
        byKeyInBlock.set(groupKey, []);
      }
      byKeyInBlock.get(groupKey)!.push(item);
    }

    for (const [groupKey, groupRows] of byKeyInBlock.entries()) {
      const subRegistros: TreSubRegistro[] = [];
      const firstBtRaw = (groupRows[0].cols[schema.btCol] || '').trim();
      const hasNumericBt = /^\d+$/.test(firstBtRaw);

      for (const item of groupRows) {
        const cols = item.cols;
        const nomeOriginal = cleanDisplayName(cols[schema.nomeCol] || '');
        const saldoAnterior = parseOptionalInt(cols[schema.saldoAnteriorCol] || '');
        const reunioes =
          schema.reunioesCol !== null
            ? parseTreWorkedCell(cols[schema.reunioesCol] || '')
            : [];
        const primeiroTurno =
          schema.primeiroTurnoCol !== null
            ? parseTreWorkedCell(cols[schema.primeiroTurnoCol] || '')
            : [];
        const segundoTurno =
          schema.segundoTurnoCol !== null
            ? parseTreWorkedCell(cols[schema.segundoTurnoCol] || '')
            : [];
        const totalFolgas =
          schema.totalFolgasCol !== null
            ? parseOptionalInt(cols[schema.totalFolgasCol] || '')
            : null;

        const folgasGozadas: FolgaTre[] = [];
        for (const fCol of schema.folgasCols) {
          const parsedFolga = parseTreFolgaCell(cols[fCol.col] || '', fCol.ordem);
          if (parsedFolga) {
            folgasGozadas.push(parsedFolga);
          }
        }

        const gozadasContaveis = folgasGozadas.filter(
          (f) => f.tipo !== 'ruido'
        ).length;
        const folgasRestantesDeclaradas = parseOptionalInt(
          cols[schema.restantesCol] || ''
        );
        const saldoFoiCalculado = folgasRestantesDeclaradas === null;
        const folgasRestantesCalculadas =
          folgasRestantesDeclaradas !== null
            ? folgasRestantesDeclaradas
            : Math.max(0, (totalFolgas ?? 0) - gozadasContaveis);

        const rowWarnings: string[] = [];
        if (!hasNumericBt) {
          rowWarnings.push(
            'Registro no TRE sem BT numérico — não vinculável automaticamente.'
          );
        }
        if (headerDivergent) {
          rowWarnings.push('Cabeçalho da planilha divergente do ano inferido.');
        }
        if (saldoFoiCalculado) {
          rowWarnings.push(
            'Folgas restantes em branco na planilha — saldo calculado defensivamente (Total - Gozadas).'
          );
        }
        if (folgasGozadas.some((f) => f.tipo === 'ruido')) {
          rowWarnings.push(
            'Informação da fonte requer conferência em registro de folga.'
          );
        }

        subRegistros.push({
          rowNumber: item.rowNumber,
          nomeOriginal: nomeOriginal || 'Registro sem nome',
          saldoAnterior,
          reunioes,
          primeiroTurno,
          segundoTurno,
          totalFolgas,
          folgasGozadas,
          folgasRestantesDeclaradas,
          folgasRestantesCalculadas,
          saldoFoiCalculado,
          warnings: rowWarnings,
        });
      }

      const first = subRegistros[0];
      const cleanedNames = subRegistros
        .map((s) =>
          s.nomeOriginal.replace(/\s*\(\s*\d+[º°]\s*turno\s*\)\s*/gi, '').trim()
        )
        .filter(Boolean);
      const nomeExibicao =
        cleanedNames.sort((a, b) => b.length - a.length)[0] || first.nomeOriginal;

      const allSaldoAnterior = subRegistros
        .map((s) => s.saldoAnterior)
        .filter((v): v is number => v !== null);
      const saldoAnterior =
        allSaldoAnterior.length > 0
          ? allSaldoAnterior.reduce((acc, v) => acc + v, 0)
          : null;

      const allTotals = subRegistros
        .map((s) => s.totalFolgas)
        .filter((v): v is number => v !== null);
      const totalFolgas =
        allTotals.length > 0 ? allTotals.reduce((acc, v) => acc + v, 0) : null;

      const allDeclared = subRegistros.every(
        (s) => s.folgasRestantesDeclaradas !== null
      );
      const folgasRestantesDeclaradas = allDeclared
        ? subRegistros.reduce(
            (acc, s) => acc + (s.folgasRestantesDeclaradas ?? 0),
            0
          )
        : null;

      const saldoVigenteBloco = subRegistros.reduce(
        (acc, s) => acc + s.folgasRestantesCalculadas,
        0
      );
      const saldoFoiCalculado = subRegistros.some((s) => s.saldoFoiCalculado);

      const reunioes = subRegistros.flatMap((s) => s.reunioes);
      const primeiroTurno = subRegistros.flatMap((s) => s.primeiroTurno);
      const segundoTurno = subRegistros.flatMap((s) => s.segundoTurno);
      const folgasGozadas = subRegistros.flatMap((s) => s.folgasGozadas);
      const uniqueWarnings = Array.from(
        new Set(subRegistros.flatMap((s) => s.warnings))
      );

      consolidatedRecords.push({
        id: `tre-${eleicao}-${groupKey}`,
        bt: hasNumericBt ? firstBtRaw : '',
        semBt: !hasNumericBt,
        nomeOriginal: subRegistros.map((s) => s.nomeOriginal).join(' / '),
        nomeExibicao,
        eleicao,
        eleicaoLabel: `Eleições ${eleicao}`,
        blocoTituloOriginal: schema.eleicaoTitulo,
        saldoCabecalho: schema.saldoCabecalho,
        saldoAnterior,
        reunioes,
        primeiroTurno,
        segundoTurno,
        totalFolgas,
        folgasGozadas,
        folgasRestantesDeclaradas,
        folgasRestantesCalculadas: saldoFoiCalculado ? saldoVigenteBloco : null,
        saldoVigenteBloco,
        saldoFoiCalculado,
        linhasConsolidadas: subRegistros.length,
        subRegistros,
        rawValues: groupRows.flatMap((g) => g.cols),
        warnings: uniqueWarnings,
      });
    }
  }

  return consolidatedRecords;
}

// ============================================================================
// DRH — VALIDAÇÃO DE CONTRATO + PARSER SEMÂNTICO
// ============================================================================

export interface DrhCycleSpec {
  ciclo: string;
  anoInicio: number;
  anoFim: number;
  cycleHeaderCol: number;
  slots: Array<{ slot: number; col: number }>;
  dataLimite?: string;
  dataLimiteDisplay?: string;
}

export interface DrhSchema {
  headerRowIndex: number;
  slotRowIndex: number;
  dataStartRowIndex: number;
  nomeCol: number;
  btCol: number;
  cargoCol: number;
  cycles: DrhCycleSpec[];
}

function extractDrhLimitDate(
  rawHeader: string,
  anoFim: number
): { iso?: string; display?: string } {
  const match = String(rawHeader || '').match(/(\d{2}\/\d{2}\/\d{2,4})/);
  if (match) {
    const parsed = parseFlexibleBRDate(match[1], anoFim);
    if (parsed.isValid && parsed.iso) {
      return { iso: parsed.iso, display: parsed.display };
    }
  }
  return {
    iso: `${anoFim}-04-30`,
    display: `30/04/${anoFim}`,
  };
}

export function validateDrhSchema(matrix: string[][]): DrhSchema {
  if (!Array.isArray(matrix) || matrix.length < 4) {
    throw new SourceSchemaError(
      'DRH',
      'A estrutura da fonte DRH foi alterada e requer atualização do sistema.',
      ['NOMES', 'BT', 'CARGO', 'AAAA/AAAA', '1º..5º'],
      []
    );
  }

  let headerRowIndex = -1;
  let nomeCol = -1;
  let btCol = -1;
  let cargoCol = -1;

  for (let r = 0; r < Math.min(matrix.length, 15); r++) {
    const norms = (matrix[r] || []).map((c) => normalizeSearchText(c || ''));
    const nIdx = norms.findIndex((n) => n === 'nomes' || n === 'nome');
    const bIdx = norms.findIndex((n) => n === 'bt');
    const cIdx = norms.findIndex((n) => n === 'cargo');

    if (nIdx !== -1 && bIdx !== -1 && cIdx !== -1) {
      headerRowIndex = r;
      nomeCol = nIdx;
      btCol = bIdx;
      cargoCol = cIdx;
      break;
    }
  }

  if (headerRowIndex === -1) {
    const found = matrix
      .slice(0, 6)
      .flatMap((r) => r.filter((c) => String(c || '').trim()))
      .slice(0, 15);
    throw new SourceSchemaError(
      'DRH',
      'A estrutura da fonte DRH foi alterada e requer atualização do sistema.',
      ['NOMES', 'BT', 'CARGO', 'AAAA/AAAA'],
      found
    );
  }

  const headerRow = matrix[headerRowIndex] || [];
  const rawCycles: Array<{ ciclo: string; anoInicio: number; anoFim: number; col: number }> = [];

  for (let col = 0; col < headerRow.length; col++) {
    const val = (headerRow[col] || '').trim();
    const match = val.match(/^(\d{4})\s*\/\s*(\d{4})$/);
    if (match) {
      rawCycles.push({
        ciclo: `${match[1]}/${match[2]}`,
        anoInicio: parseInt(match[1], 10),
        anoFim: parseInt(match[2], 10),
        col,
      });
    }
  }

  // Localiza linha de limite (opcional) e linha de slots 1º..5º (obrigatória) abaixo do cabeçalho
  let limitRowIndex = -1;
  let slotRowIndex = -1;
  for (
    let r = headerRowIndex + 1;
    r <= Math.min(matrix.length - 1, headerRowIndex + 4);
    r++
  ) {
    const norms = (matrix[r] || []).map((c) => normalizeSearchText(c || ''));
    if (
      limitRowIndex === -1 &&
      norms.some((n) => n.includes('pode tirar ate') || n.includes('datas'))
    ) {
      limitRowIndex = r;
    }
    const slotCount = norms.filter((n) => /^[1-5][º°o]?$/.test(n)).length;
    if (slotCount >= 5) {
      slotRowIndex = r;
      break;
    }
  }

  const foundHeaders = [
    ...headerRow.filter((c) => String(c || '').trim()),
    ...(slotRowIndex !== -1
      ? (matrix[slotRowIndex] || []).filter((c) => String(c || '').trim())
      : []),
  ];

  if (rawCycles.length === 0 || slotRowIndex === -1) {
    throw new SourceSchemaError(
      'DRH',
      'A estrutura da fonte DRH foi alterada e requer atualização do sistema.',
      ['NOMES', 'BT', 'CARGO', 'AAAA/AAAA', '1º', '2º', '3º', '4º', '5º'],
      foundHeaders
    );
  }

  const slotRow = matrix[slotRowIndex] || [];
  const limitRow = limitRowIndex !== -1 ? matrix[limitRowIndex] || [] : [];

  const cycles: DrhCycleSpec[] = [];
  for (let i = 0; i < rawCycles.length; i++) {
    const cur = rawCycles[i];
    const nextCol =
      i + 1 < rawCycles.length ? rawCycles[i + 1].col : slotRow.length;

    const slots: Array<{ slot: number; col: number }> = [];
    for (let c = cur.col; c < nextCol; c++) {
      const norm = normalizeSearchText(slotRow[c] || '');
      const m = norm.match(/^([1-5])[º°o]?$/);
      if (m) {
        slots.push({ slot: parseInt(m[1], 10), col: c });
      }
    }

    // Garante que todos os 5 slots pertencem semanticamente ao ciclo
    const foundSlotNums = new Set(slots.map((s) => s.slot));
    if (
      slots.length !== 5 ||
      ![1, 2, 3, 4, 5].every((n) => foundSlotNums.has(n))
    ) {
      throw new SourceSchemaError(
        'DRH',
        'A estrutura da fonte DRH foi alterada e requer atualização do sistema.',
        [`Ciclo ${cur.ciclo} com slots 1º, 2º, 3º, 4º, 5º`],
        foundHeaders
      );
    }

    slots.sort((a, b) => a.slot - b.slot);
    const limitInfo = extractDrhLimitDate(limitRow[cur.col] || '', cur.anoFim);

    cycles.push({
      ciclo: cur.ciclo,
      anoInicio: cur.anoInicio,
      anoFim: cur.anoFim,
      cycleHeaderCol: cur.col,
      slots,
      dataLimite: limitInfo.iso,
      dataLimiteDisplay: limitInfo.display,
    });
  }

  return {
    headerRowIndex,
    slotRowIndex,
    dataStartRowIndex: slotRowIndex + 1,
    nomeCol,
    btCol,
    cargoCol,
    cycles,
  };
}

/**
 * Parser semântico do DRH considerando SOMENTE ciclos cujo anoInicio >= 2026.
 */
export function parseDrhCsv(csvText: string): DrhServidor[] {
  const matrix = parseCsvMatrix(csvText);
  const schema = validateDrhSchema(matrix);

  const cycleSpecs = schema.cycles.filter((c) => c.anoInicio >= 2026);
  const servidores: DrhServidor[] = [];
  const crttPending: Array<{
    referencia: string;
    datas: string[];
    rawValues: string[];
  }> = [];

  for (let rowIdx = schema.dataStartRowIndex; rowIdx < matrix.length; rowIdx++) {
    const row = matrix[rowIdx] || [];
    const hasContent = row.some((c) => String(c || '').trim().length > 0);
    if (!hasContent) continue;

    const nomeOriginal = cleanDisplayName(row[schema.nomeCol] || '');
    const btRaw = (row[schema.btCol] || '').trim();
    const cargoOriginal = cleanDisplayName(row[schema.cargoCol] || '');

    if (!nomeOriginal && !btRaw) continue;

    // Detecta linha operacional atípica "folgas CRTT"
    const isCrttRow =
      normalizeSearchText(nomeOriginal).includes('folgas crtt') ||
      (!/^\d+$/.test(btRaw) && normalizeSearchText(cargoOriginal).includes('folga'));

    if (isCrttRow) {
      const obsDates: string[] = [];
      for (const spec of cycleSpecs) {
        for (const sl of spec.slots) {
          const val = (row[sl.col] || '').trim();
          if (val) {
            const parsed = parseFlexibleBRDate(val, spec.anoInicio);
            obsDates.push(parsed.isValid ? parsed.display : val);
          }
        }
      }
      crttPending.push({
        referencia: btRaw || nomeOriginal,
        datas: obsDates,
        rawValues: row.filter((v) => String(v || '').trim().length > 0),
      });
      continue;
    }

    const hasNumericBt = /^\d+$/.test(btRaw);
    const semBt = !hasNumericBt;
    const idInterno = hasNumericBt
      ? btRaw
      : `sem-bt-${normalizeSearchText(nomeOriginal).replace(/[^a-z0-9]+/g, '-')}-${rowIdx}`;

    const serverWarnings: string[] = [];
    if (semBt) {
      serverWarnings.push(
        'Registro sem BT na planilha DRH — conferência necessária.'
      );
    }

    const ciclos: DrhCiclo[] = [];

    for (const spec of cycleSpecs) {
      const registros: DrhRegistro[] = [];
      const datas: DrhRegistro[] = [];
      const bancoHoras: DrhRegistro[] = [];
      const cycleWarnings: string[] = [];

      for (const sl of spec.slots) {
        const raw = (row[sl.col] || '').trim();
        if (!raw) continue;

        if (isBancoHorasToken(raw)) {
          const item: DrhRegistro = {
            slot: sl.slot,
            raw,
            display: raw.toUpperCase(),
            tipo: 'banco_horas',
          };
          registros.push(item);
          bancoHoras.push(item);
          continue;
        }

        const parsed = parseFlexibleBRDate(raw, spec.anoInicio);
        if (parsed.isValid && parsed.iso) {
          const item: DrhRegistro = {
            slot: sl.slot,
            raw,
            display: parsed.display,
            isoDate: parsed.iso,
            tipo: 'data',
          };
          registros.push(item);
          datas.push(item);
        } else {
          const item: DrhRegistro = {
            slot: sl.slot,
            raw,
            display: raw,
            tipo: 'invalido',
          };
          registros.push(item);
          cycleWarnings.push(
            `Lançamento "${raw}" no slot ${sl.slot}º requer conferência.`
          );
        }
      }

      // Verifica datas duplicadas no mesmo ciclo sem eliminar silenciosamente
      const dateCountMap = new Map<string, number>();
      for (const d of datas) {
        const key = d.isoDate || d.display;
        dateCountMap.set(key, (dateCountMap.get(key) || 0) + 1);
      }

      let hasDuplicate = false;
      for (const d of datas) {
        const key = d.isoDate || d.display;
        if ((dateCountMap.get(key) || 0) > 1) {
          d.isDuplicate = true;
          hasDuplicate = true;
        }
      }

      if (hasDuplicate) {
        cycleWarnings.push('Data repetida na fonte — conferir.');
      }

      const bhPlusUtilizadas = bancoHoras.filter((b) =>
        isBancoHorasPlusToken(b.raw)
      ).length;
      const folgasUtilizadas = datas.length + bhPlusUtilizadas;
      const saldoDisponivel = Math.max(0, 5 - folgasUtilizadas);

      ciclos.push({
        ciclo: spec.ciclo,
        anoInicio: spec.anoInicio,
        anoFim: spec.anoFim,
        dataLimite: spec.dataLimite,
        dataLimiteDisplay: spec.dataLimiteDisplay,
        registros,
        datas,
        bancoHoras,
        folgasUtilizadas,
        saldoDisponivel,
        warnings: cycleWarnings,
      });

      serverWarnings.push(...cycleWarnings);
    }

    ciclos.sort((a, b) => b.anoInicio - a.anoInicio);

    servidores.push({
      bt: hasNumericBt ? btRaw : undefined,
      idInterno,
      nomeOriginal,
      nomeExibicao: nomeOriginal,
      cargo: cargoOriginal || 'Não informado',
      semBt,
      ciclos,
      observacoesOperacionais: [],
      warnings: Array.from(new Set(serverWarnings)),
    });
  }

  // Vincula observações operacionais (ex: "folgas CRTT" com BT="JARDEL") ao servidor correspondente quando inequívoco
  for (const obs of crttPending) {
    const refNorm = normalizeSearchText(obs.referencia);
    if (!refNorm) continue;

    const matches = servidores.filter((s) => {
      const firstToken = normalizeSearchText(s.nomeExibicao).split(' ')[0];
      return (
        firstToken === refNorm ||
        normalizeSearchText(s.nomeExibicao).includes(refNorm)
      );
    });

    if (matches.length === 1) {
      const target = matches[0];
      target.observacoesOperacionais.push({
        titulo: 'Folgas CRTT (anotação operacional na planilha DRH)',
        referencia: obs.referencia,
        datas: obs.datas,
        rawValues: obs.rawValues,
      });
      target.warnings = Array.from(
        new Set([
          ...target.warnings,
          `Anotação operacional "folgas CRTT" associada (${obs.datas.join(', ')}).`,
        ])
      );
    }
  }

  return servidores;
}

// ============================================================================
// FÉRIAS — VALIDAÇÃO DE CONTRATO + PARSER SEMÂNTICO
// ============================================================================

export interface FeriasPeriodPairSpec {
  ordem: 1 | 2 | 3;
  inicioCol: number;
  terminoCol: number;
}

export interface FeriasBlockSpec {
  ciclo: string;
  anoInicio: number;
  anoFim: number;
  headerCol: number;
  periodos: FeriasPeriodPairSpec[];
}

export interface FeriasSchema {
  headerRowIndex: number;
  periodRowIndex: number;
  boundRowIndex: number;
  dataStartRowIndex: number;
  nomeCol: number;
  btCol: number;
  dataDireitoCol: number | null;
  equipeCol: number;
  blocks: FeriasBlockSpec[];
}

export function validateFeriasSchema(matrix: string[][]): FeriasSchema {
  if (!Array.isArray(matrix) || matrix.length < 5) {
    throw new SourceSchemaError(
      'Férias',
      'A estrutura da fonte Férias foi alterada e requer atualização do sistema.',
      ['NOMES', 'BT', 'EQUIPE', 'ano trabalhado AAAA - AAAA', 'INICIO / TÉRMINO'],
      []
    );
  }

  let headerRowIndex = -1;
  let nomeCol = -1;
  let btCol = -1;
  let dataDireitoCol: number | null = null;
  let equipeCol = -1;

  for (let r = 0; r < Math.min(matrix.length, 15); r++) {
    const norms = (matrix[r] || []).map((c) => normalizeSearchText(c || ''));
    const nIdx = norms.findIndex((n) => n === 'nomes' || n === 'nome');
    const bIdx = norms.findIndex((n) => n === 'bt');
    const eIdx = norms.findIndex((n) => n === 'equipe' || n === 'cargo');
    const dIdx = norms.findIndex((n) => n.includes('data direito'));

    if (nIdx !== -1 && bIdx !== -1 && eIdx !== -1) {
      headerRowIndex = r;
      nomeCol = nIdx;
      btCol = bIdx;
      equipeCol = eIdx;
      dataDireitoCol = dIdx !== -1 ? dIdx : null;
      break;
    }
  }

  if (headerRowIndex === -1) {
    const found = matrix
      .slice(0, 6)
      .flatMap((r) => r.filter((c) => String(c || '').trim()))
      .slice(0, 15);
    throw new SourceSchemaError(
      'Férias',
      'A estrutura da fonte Férias foi alterada e requer atualização do sistema.',
      ['NOMES', 'BT', 'EQUIPE', 'ano trabalhado AAAA - AAAA'],
      found
    );
  }

  const headerRow = matrix[headerRowIndex] || [];
  const rawBlocks: Array<{
    ciclo: string;
    anoInicio: number;
    anoFim: number;
    col: number;
  }> = [];

  for (let c = 0; c < headerRow.length; c++) {
    const norm = normalizeSearchText(headerRow[c] || '');
    const m = norm.match(/(?:ano\s+trabalhado\s*)?(20\d{2})\s*[-/]\s*(20\d{2})/);
    if (m) {
      const anoInicio = parseInt(m[1], 10);
      const anoFim = parseInt(m[2], 10);
      rawBlocks.push({
        ciclo: `${anoInicio} - ${anoFim}`,
        anoInicio,
        anoFim,
        col: c,
      });
    }
  }

  // Localiza linha de períodos (1º/2ª/3ª PERÍODO) e linha de INICIO / TÉRMINO
  let periodRowIndex = -1;
  let boundRowIndex = -1;

  for (
    let r = headerRowIndex + 1;
    r <= Math.min(matrix.length - 1, headerRowIndex + 4);
    r++
  ) {
    const norms = (matrix[r] || []).map((c) => normalizeSearchText(c || ''));
    if (
      periodRowIndex === -1 &&
      norms.some((n) => /^[123][ºª°o]?\s*periodo$/.test(n))
    ) {
      periodRowIndex = r;
      continue;
    }
    if (
      boundRowIndex === -1 &&
      norms.some((n) => n === 'inicio') &&
      norms.some((n) => n === 'termino')
    ) {
      boundRowIndex = r;
      break;
    }
  }

  const foundHeaders = [
    ...headerRow.filter((c) => String(c || '').trim()),
    ...(periodRowIndex !== -1
      ? (matrix[periodRowIndex] || []).filter((c) => String(c || '').trim())
      : []),
    ...(boundRowIndex !== -1
      ? (matrix[boundRowIndex] || []).filter((c) => String(c || '').trim())
      : []),
  ].slice(0, 24);

  if (
    rawBlocks.length === 0 ||
    periodRowIndex === -1 ||
    boundRowIndex === -1
  ) {
    throw new SourceSchemaError(
      'Férias',
      'A estrutura da fonte Férias foi alterada e requer atualização do sistema.',
      [
        'NOMES',
        'BT',
        'EQUIPE',
        'ano trabalhado AAAA - AAAA',
        '1º/2ª/3ª PERÍODO',
        'INICIO / TÉRMINO',
      ],
      foundHeaders
    );
  }

  const periodRow = matrix[periodRowIndex] || [];
  const boundRow = matrix[boundRowIndex] || [];
  const blocks: FeriasBlockSpec[] = [];

  for (let i = 0; i < rawBlocks.length; i++) {
    const cur = rawBlocks[i];
    const nextBlockCol =
      i + 1 < rawBlocks.length ? rawBlocks[i + 1].col : boundRow.length;

    // Localiza os marcadores de período (1, 2, 3) dentro da janela do bloco
    const periodStarts: Array<{ ordem: 1 | 2 | 3; col: number }> = [];
    for (let c = cur.col; c < nextBlockCol; c++) {
      const pNorm = normalizeSearchText(periodRow[c] || '');
      const pm = pNorm.match(/^([123])[ºª°o]?\s*periodo$/);
      if (pm) {
        periodStarts.push({
          ordem: parseInt(pm[1], 10) as 1 | 2 | 3,
          col: c,
        });
      }
    }

    const periodos: FeriasPeriodPairSpec[] = [];
    for (let pi = 0; pi < periodStarts.length; pi++) {
      const ps = periodStarts[pi];
      const nextPeriodCol =
        pi + 1 < periodStarts.length ? periodStarts[pi + 1].col : nextBlockCol;

      let inicioCol = -1;
      let terminoCol = -1;
      for (let c = ps.col; c < nextPeriodCol; c++) {
        const bNorm = normalizeSearchText(boundRow[c] || '');
        if (bNorm === 'inicio' && inicioCol === -1) inicioCol = c;
        if (bNorm === 'termino' && terminoCol === -1) terminoCol = c;
      }

      if (inicioCol === -1 || terminoCol === -1) {
        throw new SourceSchemaError(
          'Férias',
          'A estrutura da fonte Férias foi alterada e requer atualização do sistema.',
          [`${cur.ciclo} -> ${ps.ordem}º PERÍODO (INICIO, TÉRMINO)`],
          foundHeaders
        );
      }

      periodos.push({
        ordem: ps.ordem,
        inicioCol,
        terminoCol,
      });
    }

    if (periodos.length === 0) {
      throw new SourceSchemaError(
        'Férias',
        'A estrutura da fonte Férias foi alterada e requer atualização do sistema.',
        [`${cur.ciclo} com 1º/2ª/3ª PERÍODO`],
        foundHeaders
      );
    }

    blocks.push({
      ciclo: cur.ciclo,
      anoInicio: cur.anoInicio,
      anoFim: cur.anoFim,
      headerCol: cur.col,
      periodos,
    });
  }

  return {
    headerRowIndex,
    periodRowIndex,
    boundRowIndex,
    dataStartRowIndex: boundRowIndex + 1,
    nomeCol,
    btCol,
    dataDireitoCol,
    equipeCol,
    blocks,
  };
}

/**
 * Parser semântico da nova aba FÉRIAS.
 * Não infere status por cor (indisponível no CSV) e não corrige datas silenciosamente.
 */
export function parseFeriasCsv(csvText: string): FeriasServidor[] {
  const matrix = parseCsvMatrix(csvText);
  const schema = validateFeriasSchema(matrix);

  const servidores: FeriasServidor[] = [];

  for (let rowIdx = schema.dataStartRowIndex; rowIdx < matrix.length; rowIdx++) {
    const row = matrix[rowIdx] || [];
    const hasContent = row.some((c) => String(c || '').trim().length > 0);
    if (!hasContent) continue;

    const nomeOriginal = cleanDisplayName(row[schema.nomeCol] || '');
    const btRaw = (row[schema.btCol] || '').trim();
    const dataDireitoRaw =
      schema.dataDireitoCol !== null
        ? cleanDisplayName(row[schema.dataDireitoCol] || '')
        : '';
    const equipe = cleanDisplayName(row[schema.equipeCol] || '');

    if (!nomeOriginal && !btRaw) continue;

    const hasNumericBt = /^\d+$/.test(btRaw);
    const semBt = !hasNumericBt;
    const idInterno = hasNumericBt
      ? btRaw
      : `sem-bt-${normalizeSearchText(nomeOriginal).replace(/[^a-z0-9]+/g, '-')}-${rowIdx}`;

    const serverWarnings: string[] = [];
    if (semBt) {
      serverWarnings.push(
        'Registro sem BT na planilha Férias — não vinculado automaticamente ao DRH/TRE.'
      );
    }

    const ciclos: FeriasCicloAquisitivo[] = [];

    for (const block of schema.blocks) {
      const periodos: FeriasPeriodo[] = [];
      const cycleWarnings: string[] = [];

      for (const pSpec of block.periodos) {
        const inicioRaw = (row[pSpec.inicioCol] || '').trim();
        const terminoRaw = (row[pSpec.terminoCol] || '').trim();
        if (!inicioRaw && !terminoRaw) continue;

        const pWarnings: string[] = [];
        const pIni = inicioRaw ? parseFlexibleBRDate(inicioRaw) : null;
        const pFim = terminoRaw ? parseFlexibleBRDate(terminoRaw) : null;

        let isValido = false;
        let diasCalculados: number | undefined;

        if (
          pIni &&
          pIni.isValid &&
          pIni.timestamp !== undefined &&
          pFim &&
          pFim.isValid &&
          pFim.timestamp !== undefined
        ) {
          const diffDays =
            Math.round((pFim.timestamp - pIni.timestamp) / 86400000) + 1;

          // Valida ordem cronológica e duração plausível para um período de férias (1 a 45 dias)
          if (diffDays >= 1 && diffDays <= 45) {
            isValido = true;
            diasCalculados = diffDays;
          } else {
            pWarnings.push('Data de férias inconsistente na fonte — conferir.');
          }
        } else {
          pWarnings.push('Data de férias inconsistente na fonte — conferir.');
        }

        if (pWarnings.length > 0) {
          cycleWarnings.push(...pWarnings);
        }

        periodos.push({
          ordem: pSpec.ordem,
          inicioRaw: inicioRaw || undefined,
          terminoRaw: terminoRaw || undefined,
          inicioIso: pIni?.isValid ? pIni.iso : undefined,
          terminoIso: pFim?.isValid ? pFim.iso : undefined,
          diasCalculados,
          isValido,
          warnings: Array.from(new Set(pWarnings)),
        });
      }

      // Carrega os ciclos que possuem dados lançados (evita poluir com ciclos futuros vazios 2027-2030)
      if (periodos.length > 0) {
        const uniqueCycleWarnings = Array.from(new Set(cycleWarnings));
        ciclos.push({
          ciclo: block.ciclo,
          anoInicio: block.anoInicio,
          anoFim: block.anoFim,
          periodos,
          warnings: uniqueCycleWarnings,
        });
        serverWarnings.push(...uniqueCycleWarnings);
      }
    }

    // Ordena do período aquisitivo mais recente para o mais antigo
    ciclos.sort((a, b) => b.anoInicio - a.anoInicio);

    servidores.push({
      bt: hasNumericBt ? btRaw : undefined,
      idInterno,
      semBt,
      nomeOriginal,
      nomeExibicao: nomeOriginal,
      dataDireitoRaw: dataDireitoRaw || undefined,
      equipe: equipe || 'Não informada',
      ciclos,
      warnings: Array.from(new Set(serverWarnings)),
    });
  }

  return servidores;
}

// ============================================================================
// AGREGADOR UNIFICADO (TRE + DRH + FÉRIAS)
// ============================================================================

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildFeriasResumo(ferias: FeriasServidor): FeriasResumo {
  const todayIso = getTodayIsoLocal();
  const allPeriodos = ferias.ciclos.flatMap((c) => c.periodos);
  const hasInconsistency =
    ferias.warnings.length > 0 || allPeriodos.some((p) => !p.isValido);

  const validFuture = allPeriodos
    .filter((p) => p.isValido && p.inicioIso && p.terminoIso && p.terminoIso >= todayIso)
    .sort((a, b) => (a.inicioIso || '').localeCompare(b.inicioIso || ''));

  if (validFuture.length > 0) {
    const next = validFuture[0];
    return {
      label: `Próximo: ${formatIsoToBR(next.inicioIso!)}`,
      hasFuturePeriod: true,
      hasInconsistency,
      nextInicioIso: next.inicioIso,
      nextTerminoIso: next.terminoIso,
    };
  }

  return {
    label: 'Sem período futuro',
    hasFuturePeriod: false,
    hasInconsistency,
  };
}

/**
 * Consolida TRE + DRH + FÉRIAS em um diretório unificado indexado por BT institucional.
 * Registros sem BT numérico nunca são cruzados automaticamente por nome.
 */
export function buildServidoresUnificados(
  treRegistros: TreRegistro[],
  drhServidores: DrhServidor[],
  feriasServidores: FeriasServidor[] = []
): ServidorUnificado[] {
  const map = new Map<string, ServidorUnificado>();

  // 1. Insere servidores do DRH primeiro (referência principal de nome completo e cargo)
  for (const drh of drhServidores) {
    const key = drh.bt ? `bt:${drh.bt}` : `drh:${drh.idInterno}`;
    const cicloAtual = drh.ciclos[0];

    map.set(key, {
      id: key,
      bt: drh.bt,
      semBt: drh.semBt,
      nome: drh.nomeExibicao,
      nomeNormalizado: normalizeSearchText(drh.nomeExibicao),
      cargo: drh.cargo,
      cargoNormalizado: normalizeSearchText(drh.cargo),
      equipeFerias: undefined,
      nomesAlternativos: [drh.nomeOriginal],
      possuiTre: false,
      possuiDrh: true,
      possuiFerias: false,
      saldoTre: undefined,
      saldoTreCalculado: false,
      eleicaoVigenteTre: undefined,
      cicloDrhAtual: cicloAtual,
      saldoDrh: cicloAtual ? cicloAtual.saldoDisponivel : undefined,
      feriasServidor: undefined,
      feriasResumo: undefined,
      treRegistros: [],
      drhCiclos: drh.ciclos,
      observacoesOperacionais: [...drh.observacoesOperacionais],
      inconsistencias: [...drh.warnings],
    });
  }

  // 2. Mescla FÉRIAS exclusivamente por BT numérico (sem BT fica isolado em sua origem)
  for (const ferias of feriasServidores) {
    const key = ferias.bt ? `bt:${ferias.bt}` : `ferias:${ferias.idInterno}`;
    const resumo = buildFeriasResumo(ferias);
    const existing = map.get(key);

    if (existing) {
      existing.possuiFerias = true;
      existing.feriasServidor = ferias;
      existing.feriasResumo = resumo;
      existing.equipeFerias = ferias.equipe;
      existing.nomesAlternativos = Array.from(
        new Set([...existing.nomesAlternativos, ferias.nomeOriginal])
      );

      // Nunca sobrescrever cargoDrh com equipeFerias; apenas sinalizar divergência real
      const extraWarnings = [...ferias.warnings];
      if (
        existing.cargo &&
        ferias.equipe &&
        normalizeRoleSignature(existing.cargo) !==
          normalizeRoleSignature(ferias.equipe)
      ) {
        extraWarnings.push(
          'Informação funcional divergente entre DRH e Férias.'
        );
      }

      existing.inconsistencias = Array.from(
        new Set([...existing.inconsistencias, ...extraWarnings])
      );
    } else {
      map.set(key, {
        id: key,
        bt: ferias.bt,
        semBt: ferias.semBt,
        nome: ferias.nomeExibicao,
        nomeNormalizado: normalizeSearchText(ferias.nomeExibicao),
        cargo: undefined,
        cargoNormalizado: normalizeSearchText(ferias.equipe),
        equipeFerias: ferias.equipe,
        nomesAlternativos: [ferias.nomeOriginal],
        possuiTre: false,
        possuiDrh: false,
        possuiFerias: true,
        saldoTre: undefined,
        saldoTreCalculado: false,
        eleicaoVigenteTre: undefined,
        cicloDrhAtual: undefined,
        saldoDrh: undefined,
        feriasServidor: ferias,
        feriasResumo: resumo,
        treRegistros: [],
        drhCiclos: [],
        observacoesOperacionais: [],
        inconsistencias: [...ferias.warnings],
      });
    }
  }

  // 3. Agrupa e mescla registros do TRE por BT numérico
  const treByKey = new Map<string, TreRegistro[]>();
  for (const reg of treRegistros) {
    const key = reg.bt ? `bt:${reg.bt}` : `tre-only:${reg.id}`;
    if (!treByKey.has(key)) {
      treByKey.set(key, []);
    }
    treByKey.get(key)!.push(reg);
  }

  for (const [key, regs] of treByKey.entries()) {
    const sortedRegs = [...regs].sort((a, b) => b.eleicao - a.eleicao);
    const mostRecentTre = sortedRegs[0];
    const treWarnings = Array.from(new Set(sortedRegs.flatMap((r) => r.warnings)));
    const treAltNames = Array.from(new Set(sortedRegs.map((r) => r.nomeExibicao)));

    const existing = map.get(key);
    if (existing) {
      existing.possuiTre = true;
      existing.treRegistros = sortedRegs;
      existing.saldoTre = mostRecentTre.saldoVigenteBloco;
      existing.saldoTreCalculado = mostRecentTre.saldoFoiCalculado;
      existing.eleicaoVigenteTre = mostRecentTre.eleicao;
      existing.nomesAlternativos = Array.from(
        new Set([...existing.nomesAlternativos, ...treAltNames])
      );
      existing.inconsistencias = Array.from(
        new Set([...existing.inconsistencias, ...treWarnings])
      );
    } else {
      const longestTreName =
        [...treAltNames].sort((a, b) => b.length - a.length)[0] ||
        mostRecentTre.nomeExibicao;

      map.set(key, {
        id: key,
        bt: mostRecentTre.bt || undefined,
        semBt: !mostRecentTre.bt,
        nome: longestTreName,
        nomeNormalizado: normalizeSearchText(longestTreName),
        cargo: undefined,
        cargoNormalizado: undefined,
        equipeFerias: undefined,
        nomesAlternativos: treAltNames,
        possuiTre: true,
        possuiDrh: false,
        possuiFerias: false,
        saldoTre: mostRecentTre.saldoVigenteBloco,
        saldoTreCalculado: mostRecentTre.saldoFoiCalculado,
        eleicaoVigenteTre: mostRecentTre.eleicao,
        cicloDrhAtual: undefined,
        saldoDrh: undefined,
        feriasServidor: undefined,
        feriasResumo: undefined,
        treRegistros: sortedRegs,
        drhCiclos: [],
        observacoesOperacionais: [],
        inconsistencias: treWarnings,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.nome.localeCompare(b.nome, 'pt-BR')
  );
}

// ============================================================================
// CACHE V2 E CARREGAMENTO RESILIENTE (Promise.allSettled)
// ============================================================================

function getCachedDataset(): GestaoPessoasDataset | null {
  const now = Date.now();
  if (memoryCache && now - memoryCache.timestamp < CACHE_TTL_MS) {
    return memoryCache.data;
  }

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      sessionStorage.removeItem(LEGACY_SESSION_CACHE_KEY);
      const raw = sessionStorage.getItem(SESSION_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CacheEnvelope;
        if (parsed && parsed.data && now - parsed.timestamp < CACHE_TTL_MS) {
          memoryCache = parsed;
          return parsed.data;
        }
      }
    }
  } catch {
    // Fallback silencioso se sessionStorage falhar
  }

  return null;
}

function saveDatasetCache(data: GestaoPessoasDataset): void {
  const envelope: CacheEnvelope = {
    timestamp: data.updatedAt,
    data,
  };
  memoryCache = envelope;

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      sessionStorage.removeItem(LEGACY_SESSION_CACHE_KEY);
      sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(envelope));
    }
  } catch {
    // Fallback silencioso caso quota do sessionStorage esteja cheia
  }
}

export function clearGestaoPessoasCache(): void {
  memoryCache = null;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      sessionStorage.removeItem(LEGACY_SESSION_CACHE_KEY);
      sessionStorage.removeItem(SESSION_CACHE_KEY);
    }
  } catch {
    // Ignore
  }
}

function formatTimeHHMM(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

async function fetchCsvWithTimeout(
  url: string,
  timeoutMs = 15000
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ao consultar planilha pública.`);
    }
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

function handleSourceParseError(
  err: unknown,
  sourceLabel: string,
  statusTarget: FonteStatus
): void {
  if (err instanceof SourceSchemaError) {
    console.error(`[Gestão de Pessoas] Erro de contrato na fonte ${err.source}:`, {
      source: err.source,
      expected: err.expected,
      found: err.found,
      message: err.message,
    });
    statusTarget.errorType = 'schema';
    statusTarget.errorMessage = err.message;
  } else {
    console.error(`[Gestão de Pessoas] Erro ao processar ${sourceLabel}:`, err);
    statusTarget.errorType = 'unknown';
    statusTarget.errorMessage = `Não foi possível interpretar os dados de ${sourceLabel}.`;
  }
}

/**
 * Carrega e consolida Folgas TRE, Folgas DRH e Férias (somente leitura).
 * Trata falhas de rede e de contrato de dados de forma independente entre as 3 fontes.
 */
export async function fetchGestaoPessoasData(
  forceRefresh = false
): Promise<GestaoPessoasDataset> {
  if (!forceRefresh) {
    const cached = getCachedDataset();
    if (cached) {
      return cached;
    }
  } else {
    clearGestaoPessoasCache();
  }

  if (inflightPromise && !forceRefresh) {
    return inflightPromise;
  }

  inflightPromise = (async () => {
    const [treResult, drhResult, feriasResult] = await Promise.allSettled([
      fetchCsvWithTimeout(TRE_CSV_URL),
      fetchCsvWithTimeout(DRH_CSV_URL),
      fetchCsvWithTimeout(FERIAS_CSV_URL),
    ]);

    const now = Date.now();
    const loadedTime = formatTimeHHMM(now);

    let treRegistros: TreRegistro[] = [];
    const treStatus: FonteStatus = {
      ok: false,
      loadedAt: loadedTime,
      totalRegistros: 0,
    };

    if (treResult.status === 'fulfilled') {
      try {
        treRegistros = parseTreCsv(treResult.value);
        treStatus.ok = true;
        treStatus.totalRegistros = treRegistros.length;
      } catch (err) {
        handleSourceParseError(err, 'Folgas TRE', treStatus);
      }
    } else {
      treStatus.errorType = 'network';
      treStatus.errorMessage =
        'Os dados de Folgas TRE estão temporariamente indisponíveis.';
    }

    let drhServidores: DrhServidor[] = [];
    const drhStatus: FonteStatus = {
      ok: false,
      loadedAt: loadedTime,
      totalRegistros: 0,
    };

    if (drhResult.status === 'fulfilled') {
      try {
        drhServidores = parseDrhCsv(drhResult.value);
        drhStatus.ok = true;
        drhStatus.totalRegistros = drhServidores.length;
      } catch (err) {
        handleSourceParseError(err, 'Folgas DRH', drhStatus);
      }
    } else {
      drhStatus.errorType = 'network';
      drhStatus.errorMessage =
        'Os dados de Folgas DRH estão temporariamente indisponíveis.';
    }

    let feriasServidores: FeriasServidor[] = [];
    const feriasStatus: FonteStatus = {
      ok: false,
      loadedAt: loadedTime,
      totalRegistros: 0,
    };

    if (feriasResult.status === 'fulfilled') {
      try {
        feriasServidores = parseFeriasCsv(feriasResult.value);

        if (feriasServidores.length === 0) {
          const matrix = parseCsvMatrix(feriasResult.value);
          const schema = validateFeriasSchema(matrix);
          const hasApparentDataRows = matrix
            .slice(schema.dataStartRowIndex)
            .some((row) =>
              row.some((cell) => {
                const trimmed = String(cell || '').trim();
                return trimmed.length > 0 && /[a-z0-9]/i.test(trimmed);
              })
            );

          if (hasApparentDataRows) {
            throw new SourceSchemaError(
              'Férias',
              'A fonte Férias foi carregada, mas nenhum servidor pôde ser interpretado. A estrutura da planilha pode ter sido alterada.',
              ['NOMES', 'BT', 'EQUIPE', 'linhas de servidores abaixo do cabeçalho'],
              matrix
                .slice(schema.dataStartRowIndex, schema.dataStartRowIndex + 3)
                .flatMap((r) => r.filter((c) => String(c || '').trim()))
                .slice(0, 12)
            );
          }
        }

        feriasStatus.ok = true;
        feriasStatus.totalRegistros = feriasServidores.length;
      } catch (err) {
        handleSourceParseError(err, 'Férias', feriasStatus);
      }
    } else {
      feriasStatus.errorType = 'network';
      feriasStatus.errorMessage =
        'Os dados de Férias estão temporariamente indisponíveis.';
    }

    const servidores = buildServidoresUnificados(
      treRegistros,
      drhServidores,
      feriasServidores
    );

    const eleicoesTreDisponiveis = Array.from(
      new Set(treRegistros.map((r) => r.eleicao))
    ).sort((a, b) => b - a);

    const ciclosDrhDisponiveis = Array.from(
      new Set(drhServidores.flatMap((s) => s.ciclos.map((c) => c.ciclo)))
    ).sort((a, b) => {
      const aYear = parseInt(a.split('/')[0] || '0', 10);
      const bYear = parseInt(b.split('/')[0] || '0', 10);
      return bYear - aYear;
    });

    const feriasPeriodosAquisitivosDisponiveis = Array.from(
      new Set(feriasServidores.flatMap((s) => s.ciclos.map((c) => c.ciclo)))
    ).sort((a, b) => {
      const aYear = parseInt(a.split('-')[0]?.trim() || '0', 10);
      const bYear = parseInt(b.split('-')[0]?.trim() || '0', 10);
      return bYear - aYear;
    });

    const dataset: GestaoPessoasDataset = {
      servidores,
      treRegistros,
      drhServidores,
      feriasServidores,
      ciclosDrhDisponiveis,
      eleicoesTreDisponiveis,
      feriasPeriodosAquisitivosDisponiveis,
      treStatus,
      drhStatus,
      feriasStatus,
      updatedAt: now,
    };

    // Só grava em cache quando as três fontes responderam e passaram no contrato
    if (treStatus.ok && drhStatus.ok && feriasStatus.ok) {
      saveDatasetCache(dataset);
    }

    return dataset;
  })();

  try {
    return await inflightPromise;
  } finally {
    inflightPromise = null;
  }
}
