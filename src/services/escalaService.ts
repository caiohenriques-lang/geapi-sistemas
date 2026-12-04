import Papa from 'papaparse';
import type {
  EscalaCellEntry,
  EscalaDataset,
  EscalaDayColumn,
  EscalaLegendaItem,
  EscalaProducaoMeta,
  EscalaProducaoServidor,
  EscalaServidorRow,
} from '../types/escala';

export const ESCALA_PUBHTML_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSvMfNTEB0iTy2OLcvGk4CXxwzS84_G-PVN2OVk9Nje3pF9fIqlEf97QmXuPWtcpw1pvL3wQ8X3i2tz/pubhtml?gid=1197745201&single=true';

export const ESCALA_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSvMfNTEB0iTy2OLcvGk4CXxwzS84_G-PVN2OVk9Nje3pF9fIqlEf97QmXuPWtcpw1pvL3wQ8X3i2tz/pub?gid=1197745201&single=true&output=csv';

const WEEKDAYS_PT_ABBR = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const WEEKDAYS_PT_FULL = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
];

function normalizeText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function cleanDisplay(value: string): string {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseBrDate(raw: string): {
  dateStr: string;
  shortDate: string;
  isoDate: string;
  dow: number;
} | null {
  const match = cleanDisplay(raw).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(year, month - 1, day);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() + 1 !== month ||
    dt.getDate() !== day
  ) {
    return null;
  }
  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  return {
    dateStr: `${dd}/${mm}/${year}`,
    shortDate: `${dd}/${mm}`,
    isoDate: `${year}-${mm}-${dd}`,
    dow: dt.getDay(),
  };
}

function isShortScheduleCode(value: string): boolean {
  const cleaned = cleanDisplay(value).toUpperCase();
  return /^[A-Z]{2,4}$/.test(cleaned);
}

/**
 * Converte string numérica brasileira (ex: "600", "1.000", "12.000", "0") em number.
 * Retorna null quando a célula estiver vazia, garantindo que vazios nunca virem 0 artificial.
 */
function parsePtBrQuantity(raw?: string): number | null {
  const cleaned = cleanDisplay(raw || '');
  if (!cleaned) return null;
  // Remove separadores de milhar "." e converte vírgula decimal caso exista
  const normalized = cleaned.replace(/\./g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

interface ParsedBlock {
  headerRowIdx: number;
  hasAtividadeHeader: boolean;
  days: EscalaDayColumn[];
  rows: Array<{
    rowIdx: number;
    nome: string;
    matricula: string;
    cargo: string;
    valuesByIso: Record<string, string>;
  }>;
  isCodesBlock: boolean;
  endRow: number;
}

interface ProductionColumnIndices {
  startCol: number;
  koppCev: number;
  spliceDas: number;
  consorcioDas: number;
  consorcioDif: number;
  consorcioDifVideo: number;
  consorcioDcp: number;
  consorcioDtlp: number;
}

function findDayColumnsNearHeader(
  matrix: string[][],
  headerRowIdx: number,
  todayIso: string
): EscalaDayColumn[] {
  const startSearch = Math.max(0, headerRowIdx - 4);
  const endSearch = Math.min(matrix.length - 1, headerRowIdx + 2);

  let bestDates: Array<{
    colIndex: number;
    parsed: NonNullable<ReturnType<typeof parseBrDate>>;
  }> = [];

  for (let r = startSearch; r <= endSearch; r++) {
    const row = matrix[r] || [];
    const found: Array<{
      colIndex: number;
      parsed: NonNullable<ReturnType<typeof parseBrDate>>;
    }> = [];

    for (let c = 0; c < row.length; c++) {
      const parsed = parseBrDate(row[c] || '');
      if (parsed) {
        found.push({ colIndex: c, parsed });
      }
    }

    if (found.length > bestDates.length) {
      bestDates = found;
    }
  }

  if (bestDates.length === 0) return [];

  const weekdayMap = new Map<number, string>();
  for (let r = startSearch; r <= endSearch; r++) {
    const row = matrix[r] || [];
    for (const d of bestDates) {
      const cell = cleanDisplay(row[d.colIndex] || '');
      const norm = normalizeText(cell);
      if (
        norm.includes('segunda') ||
        norm.includes('terca') ||
        norm.includes('quarta') ||
        norm.includes('quinta') ||
        norm.includes('sexta') ||
        norm.includes('sabado') ||
        norm.includes('domingo')
      ) {
        weekdayMap.set(d.colIndex, cell);
      }
    }
  }

  return bestDates.map(({ colIndex, parsed }) => {
    const weekdayFull =
      weekdayMap.get(colIndex) || WEEKDAYS_PT_FULL[parsed.dow] || '';
    const weekdayAbbr = WEEKDAYS_PT_ABBR[parsed.dow] || '';
    return {
      colIndex,
      dateStr: parsed.dateStr,
      shortDate: parsed.shortDate,
      isoDate: parsed.isoDate,
      weekdayFull,
      weekdayAbbr,
      isToday: parsed.isoDate === todayIso,
    };
  });
}

function isHeaderNomeMatriculaRow(row: string[]): {
  nomeCol: number;
  matriculaCol: number;
  cargoCol: number;
  hasAtividadeHeader: boolean;
} | null {
  let nomeCol = -1;
  let matriculaCol = -1;
  let cargoCol = -1;
  let hasAtividadeHeader = false;

  for (let c = 0; c < Math.min(row.length, 14); c++) {
    const norm = normalizeText(row[c] || '');
    if (c < 10) {
      if (norm === 'nome') nomeCol = c;
      else if (norm === 'matricula') matriculaCol = c;
      else if (norm === 'cargo') cargoCol = c;
    }
    if (norm === 'atividade' || norm === 'atividades') {
      hasAtividadeHeader = true;
    }
  }

  if (nomeCol !== -1 && matriculaCol !== -1) {
    return { nomeCol, matriculaCol, cargoCol, hasAtividadeHeader };
  }
  return null;
}

function detectProductionStructure(
  matrix: string[][],
  activitiesHeaderRowIdx: number
): {
  meta: EscalaProducaoMeta;
  cols: ProductionColumnIndices;
} | null {
  const headerRow = matrix[activitiesHeaderRowIdx] || [];
  let koppGroupCol = -1;
  let spliceGroupCol = -1;
  let consorcioGroupCol = -1;

  for (let c = 0; c < headerRow.length; c++) {
    const norm = normalizeText(headerRow[c] || '');
    if (norm === 'kopp') koppGroupCol = c;
    else if (norm === 'splice') spliceGroupCol = c;
    else if (norm.includes('consorcio')) consorcioGroupCol = c;
  }

  if (koppGroupCol === -1 && consorcioGroupCol === -1) {
    return null;
  }

  const startCol = Math.min(
    ...[koppGroupCol, spliceGroupCol, consorcioGroupCol].filter((c) => c >= 0)
  );

  // Linha de subcabeçalhos (CEV | DAS | DAS | DIF | DIF (VÍDEO) | DCP | DTLP) logo abaixo de KOPP/SPLICE/CONSÓRCIO
  const subHeaderRow = matrix[activitiesHeaderRowIdx + 1] || [];

  let koppCev = koppGroupCol;
  let spliceDas = spliceGroupCol;
  let consorcioDas = -1;
  let consorcioDif = -1;
  let consorcioDifVideo = -1;
  let consorcioDcp = -1;
  let consorcioDtlp = -1;

  for (let c = startCol; c < subHeaderRow.length; c++) {
    const norm = normalizeText(subHeaderRow[c] || '');
    if (!norm) continue;
    if (norm === 'cev' && koppCev === -1) {
      koppCev = c;
    } else if (norm === 'cev' && c === koppGroupCol) {
      koppCev = c;
    } else if (norm === 'das') {
      if (spliceGroupCol !== -1 && c === spliceGroupCol) {
        spliceDas = c;
      } else if (consorcioGroupCol !== -1 && c >= consorcioGroupCol) {
        consorcioDas = c;
      } else if (spliceDas === -1) {
        spliceDas = c;
      } else if (consorcioDas === -1) {
        consorcioDas = c;
      }
    } else if (norm.includes('dif') && norm.includes('video')) {
      consorcioDifVideo = c;
    } else if (norm === 'dif') {
      consorcioDif = c;
    } else if (norm === 'dcp') {
      consorcioDcp = c;
    } else if (norm === 'dtlp') {
      consorcioDtlp = c;
    }
  }

  // Fallback relativo ao consorcioGroupCol caso algum rótulo mude minimamente
  if (consorcioGroupCol !== -1) {
    if (consorcioDas === -1) consorcioDas = consorcioGroupCol;
    if (consorcioDif === -1) consorcioDif = consorcioGroupCol + 1;
    if (consorcioDifVideo === -1) consorcioDifVideo = consorcioGroupCol + 2;
    if (consorcioDcp === -1) consorcioDcp = consorcioGroupCol + 3;
    if (consorcioDtlp === -1) consorcioDtlp = consorcioGroupCol + 4;
  }

  // Detecta título e orientação acima da tabela de produção (dinâmico, sem hardcode de texto)
  let titulo = 'PRODUÇÃO SEMANAL DE AUDITORIA';
  let orientacao = '';

  for (let r = 0; r < activitiesHeaderRowIdx; r++) {
    const row = matrix[r] || [];
    for (let c = startCol; c < row.length; c++) {
      const val = cleanDisplay(row[c] || '');
      if (!val) continue;
      const norm = normalizeText(val);
      if (norm.includes('producao semanal')) {
        titulo = val;
      } else if (
        !orientacao &&
        !norm.includes('periodo') &&
        !/^\d{2}\/\d{2}\/\d{4}/.test(val)
      ) {
        orientacao = val;
      }
    }
  }

  const labelAt = (col: number, fallback: string): string =>
    col >= 0 ? cleanDisplay(subHeaderRow[col] || '') || fallback : fallback;

  return {
    meta: {
      titulo,
      orientacao,
      colunas: {
        koppCev: labelAt(koppCev, 'CEV'),
        spliceDas: labelAt(spliceDas, 'DAS'),
        consorcioDas: labelAt(consorcioDas, 'DAS'),
        consorcioDif: labelAt(consorcioDif, 'DIF'),
        consorcioDifVideo: labelAt(consorcioDifVideo, 'DIF (VÍDEO)'),
        consorcioDcp: labelAt(consorcioDcp, 'DCP'),
        consorcioDtlp: labelAt(consorcioDtlp, 'DTLP'),
      },
    },
    cols: {
      startCol,
      koppCev,
      spliceDas,
      consorcioDas,
      consorcioDif,
      consorcioDifVideo,
      consorcioDcp,
      consorcioDtlp,
    },
  };
}

export function parseEscalaCsv(csvText: string): EscalaDataset {
  const cleanCsv = csvText.replace(/^\uFEFF/, '');
  const parsed = Papa.parse<string[]>(cleanCsv, { skipEmptyLines: false });
  const matrix = Array.isArray(parsed.data) ? parsed.data : [];

  if (matrix.length < 5) {
    throw new Error('Planilha de escala retornou vazia ou incompleta.');
  }

  const todayIso = getTodayIsoLocal();

  // Metadados gerais do cabeçalho
  let tituloFonte = 'ESCALA SEMANAL DE ATIVIDADES ADMINISTRATIVAS';
  let periodoLabel = '';

  for (let r = 0; r < Math.min(matrix.length, 6); r++) {
    const row = matrix[r] || [];
    for (let c = 0; c < row.length; c++) {
      const val = cleanDisplay(row[c] || '');
      if (!val) continue;
      if (r === 0 && normalizeText(val).includes('escala')) {
        tituloFonte = val;
      }
      if (/\d{2}\/\d{2}\/\d{4}\s+a\s+\d{2}\/\d{2}\/\d{4}/i.test(val)) {
        periodoLabel = val;
      }
    }
  }

  // Detecta todos os blocos de tabela (NOME + MATRÍCULA)
  const blocks: ParsedBlock[] = [];
  let r = 0;

  while (r < matrix.length) {
    const row = matrix[r] || [];
    const headerCols = isHeaderNomeMatriculaRow(row);
    if (!headerCols) {
      r++;
      continue;
    }

    const days = findDayColumnsNearHeader(matrix, r, todayIso);
    if (days.length === 0) {
      r++;
      continue;
    }

    let dataRowStart = r + 1;
    while (dataRowStart < matrix.length) {
      const candidate = matrix[dataRowStart] || [];
      const nomeVal = cleanDisplay(candidate[headerCols.nomeCol] || '');
      const matVal = cleanDisplay(candidate[headerCols.matriculaCol] || '');
      if (nomeVal || matVal) break;

      const hasAnyContent = candidate.some((cell) => cleanDisplay(cell).length > 0);
      if (!hasAnyContent && dataRowStart - r > 2) break;
      dataRowStart++;
    }

    const rows: ParsedBlock['rows'] = [];
    let shortCodeCells = 0;
    let totalFilledDayCells = 0;
    let cursor = dataRowStart;

    while (cursor < matrix.length) {
      const dataRow = matrix[cursor] || [];
      if (isHeaderNomeMatriculaRow(dataRow)) break;

      const nome = cleanDisplay(dataRow[headerCols.nomeCol] || '');
      const matricula = cleanDisplay(dataRow[headerCols.matriculaCol] || '');
      const cargo =
        headerCols.cargoCol !== -1
          ? cleanDisplay(dataRow[headerCols.cargoCol] || '')
          : '';

      if (!nome && !matricula) {
        break;
      }
      if (normalizeText(nome) === 'nao apagar esta linha') {
        break;
      }

      const valuesByIso: Record<string, string> = {};
      for (const day of days) {
        const val = cleanDisplay(dataRow[day.colIndex] || '');
        if (val) {
          valuesByIso[day.isoDate] = val;
          totalFilledDayCells++;
          if (isShortScheduleCode(val)) {
            shortCodeCells++;
          }
        }
      }

      rows.push({
        rowIdx: cursor,
        nome,
        matricula,
        cargo,
        valuesByIso,
      });

      cursor++;
    }

    const isCodesBlock =
      totalFilledDayCells > 0 && shortCodeCells / totalFilledDayCells >= 0.6;

    if (rows.length > 0) {
      blocks.push({
        headerRowIdx: r,
        hasAtividadeHeader: headerCols.hasAtividadeHeader,
        days,
        rows,
        isCodesBlock,
        endRow: cursor,
      });
    }

    r = Math.max(cursor, r + 1);
  }

  if (blocks.length === 0) {
    throw new Error(
      'Estrutura da planilha de escala não reconhecida (colunas NOME/MATRÍCULA/datas não encontradas).'
    );
  }

  // Extrai legenda oficial
  const lastBlockEnd = Math.max(...blocks.map((b) => b.endRow));
  const legendas: EscalaLegendaItem[] = [];
  const legendasMap: Record<string, string> = {};

  for (let idx = lastBlockEnd; idx < matrix.length; idx++) {
    const row = matrix[idx] || [];
    const col0Norm = normalizeText(row[0] || '');
    if (col0Norm.startsWith('atividades')) break;

    for (let c = 0; c < row.length - 1; c++) {
      const codeCandidate = cleanDisplay(row[c] || '').toUpperCase();
      const descCandidate = cleanDisplay(row[c + 1] || '');
      if (
        isShortScheduleCode(codeCandidate) &&
        descCandidate &&
        !isShortScheduleCode(descCandidate) &&
        normalizeText(descCandidate) !== 'nao apagar esta linha'
      ) {
        if (!legendasMap[codeCandidate]) {
          legendasMap[codeCandidate] = descCandidate;
          legendas.push({
            codigo: codeCandidate,
            descricao: descCandidate,
          });
        }
      }
    }
  }

  // Bloco principal (NOME / MATRÍCULA / CARGO / ATIVIDADE) define o roster autoritativo da equipe administrativa
  const authoritativeBlock =
    blocks.find((b) => b.hasAtividadeHeader) ||
    blocks.find((b) => !b.isCodesBlock) ||
    blocks[0];
  const codesBlock =
    blocks.find((b) => b.isCodesBlock && b !== authoritativeBlock) ||
    (authoritativeBlock.isCodesBlock ? authoritativeBlock : undefined);

  const days =
    authoritativeBlock.days.length > 0
      ? authoritativeBlock.days
      : codesBlock?.days || blocks[0].days;
  if (!periodoLabel && days.length > 0) {
    periodoLabel = `${days[0].dateStr} a ${days[days.length - 1].dateStr}`;
  }

  // Extrai PRODUÇÃO SEMANAL DE AUDITORIA vinculada às linhas/matrículas do bloco principal
  let producaoMeta: EscalaProducaoMeta | null = null;
  const producaoServidores: EscalaProducaoServidor[] = [];
  const producaoPorMatricula: Record<string, EscalaProducaoServidor> = {};
  const producaoPorNome = new Map<string, EscalaProducaoServidor>();

  const prodStructure = detectProductionStructure(
    matrix,
    authoritativeBlock.headerRowIdx
  );

  if (prodStructure) {
    producaoMeta = prodStructure.meta;
    const { cols } = prodStructure;

    for (const rowInfo of authoritativeBlock.rows) {
      const rawRow = matrix[rowInfo.rowIdx] || [];
      const item: EscalaProducaoServidor = {
        matricula: rowInfo.matricula,
        nome: rowInfo.nome,
        koppCev:
          cols.koppCev >= 0 ? parsePtBrQuantity(rawRow[cols.koppCev]) : null,
        spliceDas:
          cols.spliceDas >= 0 ? parsePtBrQuantity(rawRow[cols.spliceDas]) : null,
        consorcioDas:
          cols.consorcioDas >= 0
            ? parsePtBrQuantity(rawRow[cols.consorcioDas])
            : null,
        consorcioDif:
          cols.consorcioDif >= 0
            ? parsePtBrQuantity(rawRow[cols.consorcioDif])
            : null,
        consorcioDifVideo:
          cols.consorcioDifVideo >= 0
            ? parsePtBrQuantity(rawRow[cols.consorcioDifVideo])
            : null,
        consorcioDcp:
          cols.consorcioDcp >= 0
            ? parsePtBrQuantity(rawRow[cols.consorcioDcp])
            : null,
        consorcioDtlp:
          cols.consorcioDtlp >= 0
            ? parsePtBrQuantity(rawRow[cols.consorcioDtlp])
            : null,
      };

      producaoServidores.push(item);
      if (rowInfo.matricula) {
        producaoPorMatricula[normalizeText(rowInfo.matricula)] = item;
      }
      if (rowInfo.nome) {
        producaoPorNome.set(normalizeText(rowInfo.nome), item);
      }
    }
  }

  // Indexa bloco auxiliar de códigos por matrícula (preferencial) e por nome normalizado
  const codesByMat = new Map<string, ParsedBlock['rows'][number]>();
  const codesByNome = new Map<string, ParsedBlock['rows'][number]>();
  if (codesBlock) {
    for (const cRow of codesBlock.rows) {
      if (cRow.matricula) {
        codesByMat.set(normalizeText(cRow.matricula), cRow);
      }
      if (cRow.nome) {
        codesByNome.set(normalizeText(cRow.nome), cRow);
      }
    }
  }

  const servidores: EscalaServidorRow[] = [];
  const seenKeys = new Set<string>();

  for (const authRow of authoritativeBlock.rows) {
    const matKey = normalizeText(authRow.matricula);
    const nomKey = normalizeText(authRow.nome);
    const key = matKey ? `mat:${matKey}` : `nom:${nomKey}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const matchedCodeRow =
      (matKey ? codesByMat.get(matKey) : undefined) ||
      (nomKey ? codesByNome.get(nomKey) : undefined);

    const entriesByIso: Record<string, EscalaCellEntry> = {};
    for (const day of days) {
      const codigo = cleanDisplay(
        matchedCodeRow?.valuesByIso[day.isoDate] ||
          (authoritativeBlock.isCodesBlock
            ? authRow.valuesByIso[day.isoDate]
            : '') ||
          ''
      ).toUpperCase();
      const atividade = cleanDisplay(
        (!authoritativeBlock.isCodesBlock
          ? authRow.valuesByIso[day.isoDate]
          : '') || ''
      );
      entriesByIso[day.isoDate] = {
        isoDate: day.isoDate,
        codigo,
        atividade,
      };
    }

    const producao =
      (matKey ? producaoPorMatricula[matKey] : undefined) ||
      (nomKey ? producaoPorNome.get(nomKey) : undefined) ||
      null;

    servidores.push({
      id: `${key}-${servidores.length}`,
      nome: authRow.nome,
      matricula: authRow.matricula,
      cargo: authRow.cargo,
      entriesByIso,
      producao,
    });
  }

  return {
    tituloFonte,
    periodoLabel,
    days,
    servidores,
    legendas,
    legendasMap,
    producaoMeta,
    producaoServidores,
    producaoPorMatricula,
  };
}

export async function fetchEscalaData(): Promise<EscalaDataset> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(ESCALA_CSV_URL, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ao consultar a escala oficial.`);
    }

    const csvText = await response.text();
    return parseEscalaCsv(csvText);
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Não foi possível carregar a escala oficial.';
    return {
      tituloFonte: 'ESCALA DE ATIVIDADES ADMINISTRATIVAS',
      periodoLabel: '',
      days: [],
      servidores: [],
      legendas: [],
      legendasMap: {},
      producaoMeta: null,
      producaoServidores: [],
      producaoPorMatricula: {},
      errorType: message.includes('Estrutura') ? 'schema' : 'network',
      errorMessage: message,
    };
  } finally {
    clearTimeout(timer);
  }
}
