import Papa from 'papaparse';
import type {
  DrhCiclo,
  DrhObservacaoOperacional,
  DrhRegistro,
  DrhServidor,
  EventoTre,
  FolgaTre,
  FonteStatus,
  GestaoPessoasDataset,
  ServidorUnificado,
  TreRegistro,
  TreSubRegistro,
} from '../types/gestaoPessoas';

export const TRE_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSER2PJVMXWdRUWQ47eRR103_DN0u9djDzGXyEKQc5KW4_aHSdnBOBC98kuD5_qzw/pub?gid=59393423&single=true&output=csv';

export const DRH_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSER2PJVMXWdRUWQ47eRR103_DN0u9djDzGXyEKQc5KW4_aHSdnBOBC98kuD5_qzw/pub?gid=276065995&single=true&output=csv';

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutos
const SESSION_CACHE_KEY = 'geapi_gestao_pessoas_dataset_v1';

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
 * Limpa múltiplos espaços internos mantendo a grafia original legível.
 */
export function cleanDisplayName(text: string): string {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseCsvMatrix(csvText: string): string[][] {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const parsed = Papa.parse<string[]>(cleanText, {
    skipEmptyLines: false,
  });
  return Array.isArray(parsed.data) ? parsed.data : [];
}

function isValidCalendarDate(day: number, month: number, year: number): boolean {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(year, month - 1, day);
  return dt.getFullYear() === year && dt.getMonth() + 1 === month && dt.getDate() === day;
}

function formatBRDate(day: number, month: number, year: number): { display: string; iso: string } {
  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  const yyyy = String(year);
  return {
    display: `${dd}/${mm}/${yyyy}`,
    iso: `${yyyy}-${mm}-${dd}`,
  };
}

function parseFlexibleBRDate(
  raw: string,
  fallbackYear?: number
): { display: string; iso?: string; year?: number; isValid: boolean } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { display: '', isValid: false };

  // Trata caso como "24/04//25" mantendo rastreio, mas tentando extrair data
  const normalizedSlash = trimmed.replace(/\/{2,}/g, '/');
  const fullMatch = normalizedSlash.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (fullMatch) {
    const day = parseInt(fullMatch[1], 10);
    const month = parseInt(fullMatch[2], 10);
    const rawYear = fullMatch[3];
    const year = rawYear.length === 2 ? 2000 + parseInt(rawYear, 10) : parseInt(rawYear, 10);
    if (isValidCalendarDate(day, month, year)) {
      const fmt = formatBRDate(day, month, year);
      return { display: fmt.display, iso: fmt.iso, year, isValid: true };
    }
  }

  // Sem ano (ex: "30/04")
  const shortMatch = normalizedSlash.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (shortMatch && fallbackYear) {
    const day = parseInt(shortMatch[1], 10);
    const month = parseInt(shortMatch[2], 10);
    if (isValidCalendarDate(day, month, fallbackYear)) {
      const fmt = formatBRDate(day, month, fallbackYear);
      return { display: fmt.display, iso: fmt.iso, year: fallbackYear, isValid: true };
    }
  }

  return { display: trimmed, isValid: false };
}

function isBancoHorasToken(raw: string): boolean {
  const norm = normalizeSearchText(raw);
  return norm === 'bh' || norm === 'bh+' || norm === 'banco de horas';
}

function extractYearsFromTreCell(raw: string): number[] {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return [];
  const years: number[] = [];

  // Padrões com barra no final: ex "04/10/26", "05 e 06/10/24", "3,4,5,6,7/10/26", "25, 26, 27, 28/10/26"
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

/**
 * Localiza dinamicamente o marco inicial do TRE:
 * primeiro bloco cujo cabeçalho de saldo anterior ("FOLGAS RESTANTES DE ELEIÇÕES ...") termina em 2022.
 */
function isTreLandmark2022Header(saldoHeader: string): boolean {
  const norm = normalizeSearchText(saldoHeader);
  return /folgas\s+restantes\s+de\s+eleicoes.*\b2022\s*$/.test(norm);
}

interface RawTreBlock {
  headerRowIndex: number;
  saldoCabecalho: string;
  eleicaoTitulo: string;
  rows: Array<{ rowNumber: number; cols: string[] }>;
}

function inferTreBlockElectionYear(
  block: RawTreBlock,
  prevEleicao: number | null
): { eleicao: number; headerDivergent: boolean } {
  const titleMatch = block.eleicaoTitulo.match(/\b(20\d{2})\b/);
  const headerYear = titleMatch ? parseInt(titleMatch[1], 10) : null;

  const saldoMatch = block.saldoCabecalho.match(/\b(20\d{2})\s*$/);
  const saldoEndYear = saldoMatch ? parseInt(saldoMatch[1], 10) : null;

  const yearCounts = new Map<number, number>();
  for (const r of block.rows) {
    const workedCols = [r.cols[3], r.cols[4], r.cols[5]];
    for (const cell of workedCols) {
      for (const y of extractYearsFromTreCell(cell || '')) {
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

  let inferred = dominantDateYear ?? headerYear ?? saldoEndYear ?? (prevEleicao ? prevEleicao + 2 : 2024);

  // Se o cabeçalho de saldo já aponta um ano maior (ex: "2016 a 2026") e o título repete o ano anterior,
  // e há datas confirmando, prevalece o ano inferido pelas datas / saldo.
  if (dominantDateYear && headerYear && dominantDateYear !== headerYear) {
    inferred = dominantDateYear;
  } else if (saldoEndYear && headerYear && saldoEndYear > headerYear && prevEleicao && prevEleicao >= headerYear) {
    inferred = saldoEndYear;
  }

  const headerDivergent = Boolean(headerYear && inferred !== headerYear);
  return { eleicao: inferred, headerDivergent };
}

/**
 * Parser estrutural do TRE respeitando o marco "2016 a 2022" e todos os blocos posteriores.
 */
export function parseTreCsv(csvText: string): TreRegistro[] {
  const matrix = parseCsvMatrix(csvText);
  const rawBlocks: RawTreBlock[] = [];
  let currentBlock: RawTreBlock | null = null;

  for (let i = 0; i < matrix.length; i++) {
    const row = matrix[i];
    const col0 = (row[0] || '').trim();

    if (col0.toUpperCase() === 'NOMES') {
      currentBlock = {
        headerRowIndex: i,
        saldoCabecalho: (row[2] || '').trim(),
        eleicaoTitulo: (row[3] || '').trim(),
        rows: [],
      };
      rawBlocks.push(currentBlock);
      i++; // Pula a linha secundária do cabeçalho (REUNIÕES, 1º TURNO, 2º TURNO, 1ª..12ª, RESTANTES)
      continue;
    }

    if (currentBlock) {
      const col1 = (row[1] || '').trim();
      // Só considera linhas de dados válidas (com NOME ou BT preenchidos)
      if (col0.length > 0 || col1.length > 0) {
        currentBlock.rows.push({
          rowNumber: i + 1,
          cols: row,
        });
      }
    }
  }

  const landmarkIndex = rawBlocks.findIndex((b) => isTreLandmark2022Header(b.saldoCabecalho));
  if (landmarkIndex === -1) {
    return [];
  }

  const relevantBlocks = rawBlocks.slice(landmarkIndex);
  const consolidatedRecords: TreRegistro[] = [];
  let prevEleicao: number | null = null;

  for (const block of relevantBlocks) {
    const { eleicao, headerDivergent } = inferTreBlockElectionYear(block, prevEleicao);
    prevEleicao = eleicao;

    // Agrupa por BT dentro da mesma eleição para consolidar múltiplas linhas (ex: Antônio 1º e 2º turno em 2026)
    const byBtInBlock = new Map<string, Array<{ rowNumber: number; cols: string[] }>>();
    for (const item of block.rows) {
      const bt = (item.cols[1] || '').trim();
      const groupKey = bt ? `bt:${bt}` : `row:${item.rowNumber}`;
      if (!byBtInBlock.has(groupKey)) {
        byBtInBlock.set(groupKey, []);
      }
      byBtInBlock.get(groupKey)!.push(item);
    }

    for (const [groupKey, groupRows] of byBtInBlock.entries()) {
      const subRegistros: TreSubRegistro[] = [];

      for (const item of groupRows) {
        const cols = item.cols;
        const nomeOriginal = cleanDisplayName(cols[0] || '');
        const saldoAnterior = parseOptionalInt(cols[2] || '');
        const reunioes = parseTreWorkedCell(cols[3] || '');
        const primeiroTurno = parseTreWorkedCell(cols[4] || '');
        const segundoTurno = parseTreWorkedCell(cols[5] || '');
        const totalFolgas = parseOptionalInt(cols[6] || '');

        const folgasGozadas: FolgaTre[] = [];
        for (let c = 7; c <= 18; c++) {
          const parsedFolga = parseTreFolgaCell(cols[c] || '', c - 6);
          if (parsedFolga) {
            folgasGozadas.push(parsedFolga);
          }
        }

        const gozadasContaveis = folgasGozadas.filter((f) => f.tipo !== 'ruido').length;
        const folgasRestantesDeclaradas = parseOptionalInt(cols[19] || '');
        const saldoFoiCalculado = folgasRestantesDeclaradas === null;
        const folgasRestantesCalculadas =
          folgasRestantesDeclaradas !== null
            ? folgasRestantesDeclaradas
            : Math.max(0, (totalFolgas ?? 0) - gozadasContaveis);

        const rowWarnings: string[] = [];
        if (headerDivergent) {
          rowWarnings.push('Cabeçalho da planilha divergente do ano inferido.');
        }
        if (saldoFoiCalculado) {
          rowWarnings.push(
            'Folgas restantes em branco na planilha — saldo calculado defensivamente (Total - Gozadas).'
          );
        }
        if (folgasGozadas.some((f) => f.tipo === 'ruido')) {
          rowWarnings.push('Informação da fonte requer conferência em registro de folga.');
        }

        subRegistros.push({
          rowNumber: item.rowNumber,
          nomeOriginal,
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
      const bt = (groupRows[0].cols[1] || '').trim();

      // Escolhe nome de exibição mais limpo (sem marcador "(1º turno)" se houver consolidação)
      const cleanedNames = subRegistros
        .map((s) => s.nomeOriginal.replace(/\s*\(\s*\d+[º°]\s*turno\s*\)\s*/gi, '').trim())
        .filter(Boolean);
      const nomeExibicao =
        cleanedNames.sort((a, b) => b.length - a.length)[0] || first.nomeOriginal;

      const allSaldoAnterior = subRegistros
        .map((s) => s.saldoAnterior)
        .filter((v): v is number => v !== null);
      const saldoAnterior =
        allSaldoAnterior.length > 0 ? allSaldoAnterior.reduce((acc, v) => acc + v, 0) : null;

      const allTotals = subRegistros
        .map((s) => s.totalFolgas)
        .filter((v): v is number => v !== null);
      const totalFolgas =
        allTotals.length > 0 ? allTotals.reduce((acc, v) => acc + v, 0) : null;

      const allDeclared = subRegistros.every((s) => s.folgasRestantesDeclaradas !== null);
      const folgasRestantesDeclaradas = allDeclared
        ? subRegistros.reduce((acc, s) => acc + (s.folgasRestantesDeclaradas ?? 0), 0)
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
        bt,
        nomeOriginal: subRegistros.map((s) => s.nomeOriginal).join(' / '),
        nomeExibicao,
        eleicao,
        eleicaoLabel: `Eleições ${eleicao}`,
        blocoTituloOriginal: block.eleicaoTitulo,
        saldoCabecalho: block.saldoCabecalho,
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

interface DrhCycleColumnSpec {
  ciclo: string;
  anoInicio: number;
  anoFim: number;
  startCol: number;
  dataLimite?: string;
  dataLimiteDisplay?: string;
}

function extractDrhLimitDate(rawHeader: string, anoFim: number): { iso?: string; display?: string } {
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

/**
 * Parser estrutural do DRH considerando SOMENTE ciclos cujo anoInicio >= 2026.
 */
export function parseDrhCsv(csvText: string): DrhServidor[] {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 5) return [];

  const cycleRow = matrix[1] || [];
  const limitRow = matrix[2] || [];

  const cycleSpecs: DrhCycleColumnSpec[] = [];
  for (let col = 3; col < cycleRow.length; col++) {
    const headerVal = (cycleRow[col] || '').trim();
    const match = headerVal.match(/^(\d{4})\s*\/\s*(\d{4})$/);
    if (match) {
      const anoInicio = parseInt(match[1], 10);
      const anoFim = parseInt(match[2], 10);
      if (anoInicio >= 2026) {
        const limitInfo = extractDrhLimitDate(limitRow[col] || '', anoFim);
        cycleSpecs.push({
          ciclo: `${anoInicio}/${anoFim}`,
          anoInicio,
          anoFim,
          startCol: col,
          dataLimite: limitInfo.iso,
          dataLimiteDisplay: limitInfo.display,
        });
      }
    }
  }

  const servidores: DrhServidor[] = [];
  const crttPending: Array<{ referencia: string; datas: string[]; rawValues: string[] }> = [];

  for (let rowIdx = 4; rowIdx < matrix.length; rowIdx++) {
    const row = matrix[rowIdx];
    const hasContent = row.some((c) => String(c || '').trim().length > 0);
    if (!hasContent) continue;

    const nomeOriginal = cleanDisplayName(row[0] || '');
    const btRaw = (row[1] || '').trim();
    const cargoOriginal = cleanDisplayName(row[2] || '');

    // Detecta linha operacional atípica "folgas CRTT" (não é servidor independente)
    const isCrttRow =
      normalizeSearchText(nomeOriginal).includes('folgas crtt') ||
      (!/^\d+$/.test(btRaw) && normalizeSearchText(cargoOriginal).includes('folga'));

    if (isCrttRow) {
      const obsDates: string[] = [];
      for (const spec of cycleSpecs) {
        for (let offset = 0; offset < 5; offset++) {
          const val = (row[spec.startCol + offset] || '').trim();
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
      serverWarnings.push('Registro sem BT na planilha DRH — conferência necessária.');
    }

    const ciclos: DrhCiclo[] = [];

    for (const spec of cycleSpecs) {
      const registros: DrhRegistro[] = [];
      const datas: DrhRegistro[] = [];
      const bancoHoras: DrhRegistro[] = [];
      const cycleWarnings: string[] = [];

      for (let offset = 0; offset < 5; offset++) {
        const raw = (row[spec.startCol + offset] || '').trim();
        if (!raw) continue;

        if (isBancoHorasToken(raw)) {
          const item: DrhRegistro = {
            slot: offset + 1,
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
            slot: offset + 1,
            raw,
            display: parsed.display,
            isoDate: parsed.iso,
            tipo: 'data',
          };
          registros.push(item);
          datas.push(item);
        } else {
          const item: DrhRegistro = {
            slot: offset + 1,
            raw,
            display: raw,
            tipo: 'invalido',
          };
          registros.push(item);
          cycleWarnings.push(`Lançamento "${raw}" no slot ${offset + 1}º requer conferência.`);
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

      const folgasUtilizadas = datas.length;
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

    // Ordena ciclos do mais recente para o mais antigo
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
      return firstToken === refNorm || normalizeSearchText(s.nomeExibicao).includes(refNorm);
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

/**
 * Consolida TRE + DRH em um diretório unificado indexado por BT institucional.
 */
export function buildServidoresUnificados(
  treRegistros: TreRegistro[],
  drhServidores: DrhServidor[]
): ServidorUnificado[] {
  const map = new Map<string, ServidorUnificado>();

  // 1. Insere servidores do DRH primeiro (referência principal de nome completo e cargo)
  for (const drh of drhServidores) {
    const key = drh.bt ? `bt:${drh.bt}` : `id:${drh.idInterno}`;
    const cicloAtual = drh.ciclos[0];

    map.set(key, {
      id: key,
      bt: drh.bt,
      semBt: drh.semBt,
      nome: drh.nomeExibicao,
      nomeNormalizado: normalizeSearchText(drh.nomeExibicao),
      cargo: drh.cargo,
      cargoNormalizado: normalizeSearchText(drh.cargo),
      nomesAlternativos: [drh.nomeOriginal],
      possuiTre: false,
      possuiDrh: true,
      saldoTre: undefined,
      saldoTreCalculado: false,
      eleicaoVigenteTre: undefined,
      cicloDrhAtual: cicloAtual,
      saldoDrh: cicloAtual ? cicloAtual.saldoDisponivel : undefined,
      treRegistros: [],
      drhCiclos: drh.ciclos,
      observacoesOperacionais: [...drh.observacoesOperacionais],
      inconsistencias: [...drh.warnings],
    });
  }

  // 2. Agrupa registros do TRE por BT
  const treByKey = new Map<string, TreRegistro[]>();
  for (const reg of treRegistros) {
    const key = reg.bt ? `bt:${reg.bt}` : `tre-only:${reg.id}`;
    if (!treByKey.has(key)) {
      treByKey.set(key, []);
    }
    treByKey.get(key)!.push(reg);
  }

  // 3. Mescla registros do TRE pelo BT (nunca por nome quando há BT)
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
        [...treAltNames].sort((a, b) => b.length - a.length)[0] || mostRecentTre.nomeExibicao;

      map.set(key, {
        id: key,
        bt: mostRecentTre.bt || undefined,
        semBt: !mostRecentTre.bt,
        nome: longestTreName,
        nomeNormalizado: normalizeSearchText(longestTreName),
        cargo: undefined,
        cargoNormalizado: undefined,
        nomesAlternativos: treAltNames,
        possuiTre: true,
        possuiDrh: false,
        saldoTre: mostRecentTre.saldoVigenteBloco,
        saldoTreCalculado: mostRecentTre.saldoFoiCalculado,
        eleicaoVigenteTre: mostRecentTre.eleicao,
        cicloDrhAtual: undefined,
        saldoDrh: undefined,
        treRegistros: sortedRegs,
        drhCiclos: [],
        observacoesOperacionais: [],
        inconsistencias: treWarnings,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

function getCachedDataset(): GestaoPessoasDataset | null {
  const now = Date.now();
  if (memoryCache && now - memoryCache.timestamp < CACHE_TTL_MS) {
    return memoryCache.data;
  }

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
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

async function fetchCsvWithTimeout(url: string, timeoutMs = 15000): Promise<string> {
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

/**
 * Carrega e consolida os dados de Folgas TRE e Folgas DRH (somente leitura).
 * Trata falhas de forma independente para que uma fonte não derrube a outra.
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
    const [treResult, drhResult] = await Promise.allSettled([
      fetchCsvWithTimeout(TRE_CSV_URL),
      fetchCsvWithTimeout(DRH_CSV_URL),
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
      } catch (err: any) {
        treStatus.errorMessage = err?.message || 'Erro ao interpretar os dados de Folgas TRE.';
      }
    } else {
      treStatus.errorMessage =
        treResult.reason?.message || 'Não foi possível carregar a fonte de Folgas TRE.';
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
      } catch (err: any) {
        drhStatus.errorMessage = err?.message || 'Erro ao interpretar os dados de Folgas DRH.';
      }
    } else {
      drhStatus.errorMessage =
        drhResult.reason?.message || 'Não foi possível carregar a fonte de Folgas DRH.';
    }

    const servidores = buildServidoresUnificados(treRegistros, drhServidores);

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

    const dataset: GestaoPessoasDataset = {
      servidores,
      treRegistros,
      drhServidores,
      ciclosDrhDisponiveis,
      eleicoesTreDisponiveis,
      treStatus,
      drhStatus,
      updatedAt: now,
    };

    // Só grava em cache quando ambas as fontes responderam com sucesso
    if (treStatus.ok && drhStatus.ok) {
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
