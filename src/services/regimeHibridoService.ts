import Papa from 'papaparse';
import type {
  RegimeHibridoDataset,
  RegimeHibridoDia,
  RegimeHibridoLegendaItem,
  RegimeHibridoRegistro,
  RegimeHibridoServidor,
  RegimeHibridoStatus,
} from '../types/regimeHibrido';

export const REGIME_HIBRIDO_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSgABgqh_ojYbkbVRkA_m3C64-Y1ZrBUPIVG_Vi60nQYYBXatZZ6Evo9scKlfhdpP9I4WYtTw3TP6GI/pub?gid=8385214&single=true&output=csv';

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos
export const SESSION_CACHE_KEY = 'geapi_regime_hibrido_dataset_v1';

export class SourceSchemaError extends Error {
  public readonly source: 'Regime Híbrido';
  public readonly expected: string[];
  public readonly found: string[];

  constructor(message: string, expected: string[], found: string[]) {
    super(message);
    this.name = 'SourceSchemaError';
    this.source = 'Regime Híbrido';
    this.expected = expected;
    this.found = found;
  }
}

interface CacheEnvelope {
  timestamp: number;
  data: RegimeHibridoDataset;
}

let memoryCache: CacheEnvelope | null = null;
let inflightPromise: Promise<RegimeHibridoDataset> | null = null;

export function normalizeText(text: string): string {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function cleanDisplay(text: string): string {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normaliza rótulos da coluna EQUIPE exclusivamente para agrupamento em filtros,
 * preservando intacto o valor exibido na fonte (ex: "TEC. ADM.", "TEC.ADM.", "TEC.,ADM").
 */
export function getEquipeFilterSignature(equipe: string): {
  key: string;
  label: string;
} {
  const cleaned = cleanDisplay(equipe);
  if (!cleaned) {
    return { key: 'nao-informada', label: 'Não informada' };
  }

  const key = normalizeText(cleaned)
    .replace(/[.,;:/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (key === 'tec adm') {
    return { key: 'tec adm', label: 'TEC. ADM.' };
  }
  if (key === 'tec transp') {
    return { key: 'tec transp', label: 'TEC. TRANSP.' };
  }
  if (key === 'aux serv') {
    return { key: 'aux serv', label: 'AUX. SERV.' };
  }

  return { key, label: cleaned };
}

export function parseCsvMatrix(csvText: string): string[][] {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const parsed = Papa.parse<string[]>(cleanText, {
    skipEmptyLines: false,
  });
  return Array.isArray(parsed.data) ? parsed.data : [];
}

function parseStrictBRDate(raw: string): {
  iso: string;
  display: string;
  mesAnoKey: string;
  diaSemana: number;
} | null {
  const trimmed = String(raw || '').trim();
  const match = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;

  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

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
  const yyyy = String(year);

  return {
    iso: `${yyyy}-${mm}-${dd}`,
    display: `${dd}/${mm}/${yyyy}`,
    mesAnoKey: `${yyyy}-${mm}`,
    diaSemana: dt.getDay(),
  };
}

export interface RegimeHibridoDateCol {
  col: number;
  dataIso: string;
  dataDisplay: string;
  mesAnoKey: string;
  diaSemana: number;
}

export interface RegimeHibridoSchema {
  headerRowIndex: number;
  dateHeaderRowIndex: number;
  dataStartRowIndex: number;
  nomeCol: number;
  btCol: number;
  equipeCol: number;
  dateCols: RegimeHibridoDateCol[];
  legendas: RegimeHibridoLegendaItem[];
}

function parseLegendasFromHeaderArea(
  matrix: string[][],
  headerRowIndex: number
): RegimeHibridoLegendaItem[] {
  const legendas: RegimeHibridoLegendaItem[] = [];
  const seenCodes = new Set<string>();

  for (let r = 0; r < headerRowIndex; r++) {
    const row = matrix[r] || [];
    const joinedNorm = normalizeText(row.join(' '));
    // Ignora linhas de aviso operacional (ex: formatação condicional / comentários)
    if (
      joinedNorm.includes('formatacao condicional') ||
      joinedNorm.includes('nao inserir comentarios') ||
      joinedNorm.includes('favor digitar')
    ) {
      continue;
    }

    for (let c = 0; c < row.length; c++) {
      const token = cleanDisplay(row[c] || '');
      if (!token) continue;
      const tokenNorm = normalizeText(token);
      if (tokenNorm === 'legendas' || tokenNorm === 'legenda') continue;

      // Código curto alfanumérico (ex: PR, HO, FE, AT, DRH, PL, CG, FR, PF, FO, OP, TRE, FPL, CO)
      if (/^[A-Z0-9]{1,6}$/.test(token)) {
        // Procura descrição na célula adjacente (ou até 2 colunas à frente)
        let desc = '';
        for (let offset = 1; offset <= 2 && c + offset < row.length; offset++) {
          const candidate = cleanDisplay(row[c + offset] || '');
          if (candidate) {
            desc = candidate;
            c = c + offset;
            break;
          }
        }
        if (desc && desc.length >= 2) {
          const codeUpper = token.toUpperCase();
          if (!seenCodes.has(codeUpper)) {
            seenCodes.add(codeUpper);
            legendas.push({ codigo: codeUpper, descricao: desc });
          }
        }
      }
    }
  }

  return legendas;
}

export function validateRegimeHibridoSchema(
  matrix: string[][]
): RegimeHibridoSchema {
  if (!Array.isArray(matrix) || matrix.length < 4) {
    throw new SourceSchemaError(
      'A estrutura da planilha de Regime Híbrido foi alterada e requer atualização do sistema.',
      ['NOMES', 'BT', 'EQUIPE', 'Datas DD/MM/YYYY'],
      []
    );
  }

  let headerRowIndex = -1;
  let nomeCol = -1;
  let btCol = -1;
  let equipeCol = -1;

  for (let r = 0; r < Math.min(matrix.length, 20); r++) {
    const norms = (matrix[r] || []).map((c) => normalizeText(c || ''));
    const nIdx = norms.findIndex((n) => n === 'nomes' || n === 'nome');
    const bIdx = norms.findIndex((n) => n === 'bt');
    const eIdx = norms.findIndex((n) => n === 'equipe' || n === 'cargo');

    if (nIdx !== -1 && bIdx !== -1 && eIdx !== -1) {
      headerRowIndex = r;
      nomeCol = nIdx;
      btCol = bIdx;
      equipeCol = eIdx;
      break;
    }
  }

  if (headerRowIndex === -1) {
    const sampleFound = matrix
      .slice(0, 8)
      .flatMap((r) => r.filter((c) => String(c || '').trim()))
      .slice(0, 18);

    throw new SourceSchemaError(
      'A estrutura da planilha de Regime Híbrido foi alterada e requer atualização do sistema.',
      ['NOMES', 'BT', 'EQUIPE'],
      sampleFound
    );
  }

  // Localiza dinamicamente a linha de datas DD/MM/YYYY entre headerRowIndex e headerRowIndex + 6
  let dateHeaderRowIndex = -1;
  let dateCols: RegimeHibridoDateCol[] = [];

  for (
    let r = headerRowIndex;
    r <= Math.min(matrix.length - 1, headerRowIndex + 6);
    r++
  ) {
    const row = matrix[r] || [];
    const foundCols: RegimeHibridoDateCol[] = [];
    for (let c = 0; c < row.length; c++) {
      if (c === nomeCol || c === btCol || c === equipeCol) continue;
      const parsed = parseStrictBRDate(row[c] || '');
      if (parsed) {
        foundCols.push({
          col: c,
          dataIso: parsed.iso,
          dataDisplay: parsed.display,
          mesAnoKey: parsed.mesAnoKey,
          diaSemana: parsed.diaSemana,
        });
      }
    }

    if (foundCols.length >= 7) {
      dateHeaderRowIndex = r;
      dateCols = foundCols;
      break;
    }
  }

  if (dateHeaderRowIndex === -1 || dateCols.length === 0) {
    const foundHeaders = (matrix[headerRowIndex] || [])
      .filter((c) => String(c || '').trim())
      .slice(0, 18);

    throw new SourceSchemaError(
      'A estrutura da planilha de Regime Híbrido foi alterada e requer atualização do sistema.',
      ['NOMES', 'BT', 'EQUIPE', 'Linha de datas DD/MM/YYYY'],
      foundHeaders
    );
  }

  const legendas = parseLegendasFromHeaderArea(matrix, headerRowIndex);

  return {
    headerRowIndex,
    dateHeaderRowIndex,
    dataStartRowIndex: dateHeaderRowIndex + 1,
    nomeCol,
    btCol,
    equipeCol,
    dateCols,
    legendas,
  };
}

export function parseRegimeHibridoCsv(csvText: string): {
  servidores: RegimeHibridoServidor[];
  registros: RegimeHibridoRegistro[];
  diasByIso: Record<string, RegimeHibridoDia>;
  legendas: RegimeHibridoLegendaItem[];
  legendasMap: Record<string, string>;
  mesesDisponiveis: string[];
  mesesComLancamentos: string[];
  equipesDisponiveis: string[];
  codigosPresentes: string[];
} {
  const matrix = parseCsvMatrix(csvText);
  const schema = validateRegimeHibridoSchema(matrix);

  const legendasMap: Record<string, string> = {};
  for (const item of schema.legendas) {
    legendasMap[item.codigo] = item.descricao;
  }

  interface RawServerLine {
    rowNumber: number;
    nomeOriginal: string;
    btRaw: string;
    equipeOriginal: string;
    row: string[];
  }

  const rawServers: RawServerLine[] = [];
  const btCounts = new Map<string, number>();

  for (let r = schema.dataStartRowIndex; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const nomeOriginal = cleanDisplay(row[schema.nomeCol] || '');
    const btRaw = cleanDisplay(row[schema.btCol] || '');
    const equipeOriginal = cleanDisplay(row[schema.equipeCol] || '');

    if (!nomeOriginal && !btRaw) continue;

    if (btRaw) {
      btCounts.set(btRaw, (btCounts.get(btRaw) || 0) + 1);
    }

    rawServers.push({
      rowNumber: r + 1,
      nomeOriginal,
      btRaw,
      equipeOriginal,
      row,
    });
  }

  const servidores: RegimeHibridoServidor[] = [];
  const registros: RegimeHibridoRegistro[] = [];
  const dayBuckets = new Map<string, RegimeHibridoRegistro[]>();
  const equipesMap = new Map<string, string>();
  const codigosSet = new Set<string>();
  const mesesComLancamentosSet = new Set<string>();

  for (const rawSrv of rawServers) {
    const nomeNorm = normalizeText(rawSrv.nomeOriginal);
    const slug = nomeNorm.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const btPart = rawSrv.btRaw || 'sem-bt';
    // ID único por linha + BT + nome normalizado (protegido contra BTs duplicados)
    const idInterno = `r${rawSrv.rowNumber}-${btPart}-${slug}`;
    const btDuplicado = Boolean(
      rawSrv.btRaw && (btCounts.get(rawSrv.btRaw) || 0) > 1
    );

    const equipeInfo = getEquipeFilterSignature(rawSrv.equipeOriginal);
    equipesMap.set(equipeInfo.key, equipeInfo.label);

    const serverWarnings: string[] = [];
    if (btDuplicado) {
      serverWarnings.push('BT duplicado na planilha — conferir.');
    }
    if (!rawSrv.btRaw) {
      serverWarnings.push('Registro sem BT na planilha — conferir.');
    }

    const registrosPorData: Record<string, RegimeHibridoRegistro> = {};

    for (const dCol of schema.dateCols) {
      const cellRaw = cleanDisplay(rawSrv.row[dCol.col] || '');
      if (!cellRaw) continue;

      const codigo = cellRaw.toUpperCase();
      const situacao = legendasMap[codigo];
      const cellWarnings: string[] = [...serverWarnings];

      if (!situacao) {
        cellWarnings.push(
          'Código sem definição na legenda da planilha — conferir.'
        );
      }

      const uniqueWarnings = Array.from(new Set(cellWarnings));

      const reg: RegimeHibridoRegistro = {
        id: `${idInterno}@${dCol.dataIso}`,
        dataIso: dCol.dataIso,
        dataDisplay: dCol.dataDisplay,
        mesAnoKey: dCol.mesAnoKey,
        diaSemana: dCol.diaSemana,
        servidorId: idInterno,
        servidor: rawSrv.nomeOriginal,
        bt: rawSrv.btRaw || undefined,
        btDuplicado,
        equipe: rawSrv.equipeOriginal || 'Não informada',
        equipeNormalizada: equipeInfo.key,
        valorOriginal: codigo,
        situacao,
        warnings: uniqueWarnings,
      };

      registrosPorData[dCol.dataIso] = reg;
      registros.push(reg);
      codigosSet.add(codigo);
      mesesComLancamentosSet.add(dCol.mesAnoKey);

      if (!situacao && !serverWarnings.includes('Código sem definição na legenda da planilha — conferir.')) {
        serverWarnings.push('Código sem definição na legenda da planilha — conferir.');
      }

      if (!dayBuckets.has(dCol.dataIso)) {
        dayBuckets.set(dCol.dataIso, []);
      }
      dayBuckets.get(dCol.dataIso)!.push(reg);
    }

    servidores.push({
      idInterno,
      rowNumber: rawSrv.rowNumber,
      bt: rawSrv.btRaw || undefined,
      btDuplicado,
      nomeOriginal: rawSrv.nomeOriginal,
      nomeExibicao: rawSrv.nomeOriginal,
      nomeNormalizado: nomeNorm,
      equipe: rawSrv.equipeOriginal || 'Não informada',
      equipeFiltro: equipeInfo.label,
      equipeNormalizada: equipeInfo.key,
      registrosPorData,
      warnings: Array.from(new Set(serverWarnings)),
    });
  }

  servidores.sort((a, b) =>
    a.nomeExibicao.localeCompare(b.nomeExibicao, 'pt-BR')
  );

  const diasByIso: Record<string, RegimeHibridoDia> = {};
  const totalServidores = servidores.length;

  for (const dCol of schema.dateCols) {
    const dayRegs = (dayBuckets.get(dCol.dataIso) || []).slice().sort((a, b) =>
      a.servidor.localeCompare(b.servidor, 'pt-BR')
    );

    const contagemPorCodigo: Record<string, number> = {};
    const dayWarnings = new Set<string>();

    for (const reg of dayRegs) {
      contagemPorCodigo[reg.valorOriginal] =
        (contagemPorCodigo[reg.valorOriginal] || 0) + 1;
      for (const w of reg.warnings) {
        dayWarnings.add(w);
      }
    }

    diasByIso[dCol.dataIso] = {
      dataIso: dCol.dataIso,
      dataDisplay: dCol.dataDisplay,
      mesAnoKey: dCol.mesAnoKey,
      diaSemana: dCol.diaSemana,
      registros: dayRegs,
      contagemPorCodigo,
      totalComLancamento: dayRegs.length,
      totalSemLancamento: Math.max(0, totalServidores - dayRegs.length),
      warnings: Array.from(dayWarnings),
    };
  }

  const mesesDisponiveis = Array.from(
    new Set(schema.dateCols.map((d) => d.mesAnoKey))
  ).sort((a, b) => a.localeCompare(b));

  const mesesComLancamentos = Array.from(mesesComLancamentosSet).sort((a, b) =>
    a.localeCompare(b)
  );

  const equipesDisponiveis = Array.from(equipesMap.values()).sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );

  const codigosPresentes = Array.from(codigosSet).sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );

  return {
    servidores,
    registros,
    diasByIso,
    legendas: schema.legendas,
    legendasMap,
    mesesDisponiveis,
    mesesComLancamentos,
    equipesDisponiveis,
    codigosPresentes,
  };
}

// ============================================================================
// CACHE & FETCH SOMENTE LEITURA
// ============================================================================

function getCachedDataset(): RegimeHibridoDataset | null {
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
    // Fallback silencioso
  }

  return null;
}

function saveDatasetCache(data: RegimeHibridoDataset): void {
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
    // Fallback silencioso
  }
}

export function clearRegimeHibridoCache(): void {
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
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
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

export async function fetchRegimeHibridoData(
  forceRefresh = false
): Promise<RegimeHibridoDataset> {
  if (!forceRefresh) {
    const cached = getCachedDataset();
    if (cached) {
      return cached;
    }
  } else {
    clearRegimeHibridoCache();
  }

  if (inflightPromise && !forceRefresh) {
    return inflightPromise;
  }

  inflightPromise = (async () => {
    const now = Date.now();
    const loadedAt = formatTimeHHMM(now);

    const status: RegimeHibridoStatus = {
      ok: false,
      loadedAt,
      totalServidores: 0,
      totalRegistros: 0,
    };

    try {
      const csvText = await fetchCsvWithTimeout(REGIME_HIBRIDO_CSV_URL);

      try {
        const parsed = parseRegimeHibridoCsv(csvText);
        status.ok = true;
        status.totalServidores = parsed.servidores.length;
        status.totalRegistros = parsed.registros.length;

        const dataset: RegimeHibridoDataset = {
          ...parsed,
          status,
          updatedAt: now,
        };

        saveDatasetCache(dataset);
        return dataset;
      } catch (parseErr) {
        if (parseErr instanceof SourceSchemaError) {
          console.error('[Regime Híbrido] Erro de contrato estrutural:', {
            source: parseErr.source,
            expected: parseErr.expected,
            found: parseErr.found,
            message: parseErr.message,
          });
          status.errorType = 'schema';
          status.errorMessage = parseErr.message;
        } else {
          console.error('[Regime Híbrido] Erro ao interpretar CSV:', parseErr);
          status.errorType = 'unknown';
          status.errorMessage =
            'Não foi possível interpretar os dados da planilha de Regime Híbrido.';
        }
      }
    } catch (netErr) {
      console.error('[Regime Híbrido] Falha de rede ao consultar planilha:', netErr);
      status.errorType = 'network';
      status.errorMessage =
        'Os dados de Regime Híbrido estão temporariamente indisponíveis.';
    }

    return {
      servidores: [],
      registros: [],
      diasByIso: {},
      legendas: [],
      legendasMap: {},
      mesesDisponiveis: [],
      mesesComLancamentos: [],
      equipesDisponiveis: [],
      codigosPresentes: [],
      status,
      updatedAt: now,
    };
  })();

  try {
    return await inflightPromise;
  } finally {
    inflightPromise = null;
  }
}
