import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import autoTable, { type CellDef, type CellHookData } from 'jspdf-autotable';
import type { EscalaDataset, EscalaServidorRow } from '../../types/escala';

export interface ExportEscalaSnapshotOptions {
  element?: HTMLElement | null;
  dataset: EscalaDataset;
}

interface PdfBadgeStyle {
  fillColor: [number, number, number];
  borderColor: [number, number, number];
  textColor: [number, number, number];
  borderWidth?: number;
}

interface DayCellMeta {
  codigo: string;
  atividade: string;
  isToday: boolean;
}

const PT_CONNECTORS = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E']);

function normalizeKey(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function normalizeCargoKey(cargo: string): string {
  return normalizeKey(cargo)
    .replace(/[.,;:/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildFirstNamesMap(servidores: EscalaServidorRow[]): Map<string, string> {
  const result = new Map<string, string>();
  const groups = new Map<
    string,
    Array<{ id: string; rawTokens: string[]; sigTokens: string[] }>
  >();

  for (const srv of servidores) {
    const rawTokens = srv.nome.trim().split(/\s+/).filter(Boolean);
    const firstRaw = rawTokens[0] || srv.nome;
    const firstNorm = normalizeKey(firstRaw);
    const restTokens = rawTokens.slice(1);
    const significant = restTokens.filter(
      (t) => !PT_CONNECTORS.has(normalizeKey(t))
    );
    const sigTokens = significant.length > 0 ? significant : restTokens;

    if (!groups.has(firstNorm)) {
      groups.set(firstNorm, []);
    }
    groups.get(firstNorm)!.push({
      id: srv.id,
      rawTokens,
      sigTokens,
    });
  }

  for (const entries of groups.values()) {
    if (entries.length === 1) {
      const only = entries[0];
      result.set(only.id, only.rawTokens[0] || '');
      continue;
    }

    const candidates = new Map<string, string>();
    const counts = new Map<string, number>();

    for (const entry of entries) {
      const first = entry.rawTokens[0] || '';
      const nextSig = entry.sigTokens[0];
      const label = nextSig ? `${first} ${nextSig.charAt(0)}.` : first;
      const norm = normalizeKey(label);
      candidates.set(entry.id, label);
      counts.set(norm, (counts.get(norm) || 0) + 1);
    }

    for (const entry of entries) {
      const candidate = candidates.get(entry.id)!;
      if ((counts.get(normalizeKey(candidate)) || 0) === 1) {
        result.set(entry.id, candidate);
      } else {
        const first = entry.rawTokens[0] || '';
        const nextSig = entry.sigTokens[0];
        const secondSig = entry.sigTokens[1];
        result.set(
          entry.id,
          secondSig
            ? `${first} ${nextSig?.charAt(0) || ''}. ${secondSig.charAt(0)}.`
            : nextSig
            ? `${first} ${nextSig}`
            : entry.rawTokens.join(' ')
        );
      }
    }
  }

  return result;
}

function formatPtBrNumber(value?: number | null): string {
  if (value === null || value === undefined) return '';
  return value.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
}

function formatPtBrProductionCell(value?: number | null): string {
  if (value === null || value === undefined) return '-';
  return formatPtBrNumber(value);
}

export interface EscalaProducaoTotals {
  koppCev: number;
  spliceDas: number;
  consorcioDas: number;
  consorcioDif: number;
  consorcioDifVideo: number;
  consorcioDcp: number;
  consorcioDtlp: number;
  totalGeral: number;
}

export function computeRowProducaoTotal(
  prod?: EscalaServidorRow['producao'] | null
): number {
  if (!prod) return 0;
  const fields = [
    prod.koppCev,
    prod.spliceDas,
    prod.consorcioDas,
    prod.consorcioDif,
    prod.consorcioDifVideo,
    prod.consorcioDcp,
    prod.consorcioDtlp,
  ];
  let sum = 0;
  for (const val of fields) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      sum += val;
    }
  }
  return sum;
}

export function computeProducaoTotals(
  servidores: EscalaServidorRow[]
): EscalaProducaoTotals {
  const totals: EscalaProducaoTotals = {
    koppCev: 0,
    spliceDas: 0,
    consorcioDas: 0,
    consorcioDif: 0,
    consorcioDifVideo: 0,
    consorcioDcp: 0,
    consorcioDtlp: 0,
    totalGeral: 0,
  };

  for (const srv of servidores) {
    const prod = srv.producao;
    if (!prod) continue;
    if (typeof prod.koppCev === 'number' && Number.isFinite(prod.koppCev)) {
      totals.koppCev += prod.koppCev;
    }
    if (typeof prod.spliceDas === 'number' && Number.isFinite(prod.spliceDas)) {
      totals.spliceDas += prod.spliceDas;
    }
    if (typeof prod.consorcioDas === 'number' && Number.isFinite(prod.consorcioDas)) {
      totals.consorcioDas += prod.consorcioDas;
    }
    if (typeof prod.consorcioDif === 'number' && Number.isFinite(prod.consorcioDif)) {
      totals.consorcioDif += prod.consorcioDif;
    }
    if (
      typeof prod.consorcioDifVideo === 'number' &&
      Number.isFinite(prod.consorcioDifVideo)
    ) {
      totals.consorcioDifVideo += prod.consorcioDifVideo;
    }
    if (typeof prod.consorcioDcp === 'number' && Number.isFinite(prod.consorcioDcp)) {
      totals.consorcioDcp += prod.consorcioDcp;
    }
    if (typeof prod.consorcioDtlp === 'number' && Number.isFinite(prod.consorcioDtlp)) {
      totals.consorcioDtlp += prod.consorcioDtlp;
    }
  }

  totals.totalGeral =
    totals.koppCev +
    totals.spliceDas +
    totals.consorcioDas +
    totals.consorcioDif +
    totals.consorcioDifVideo +
    totals.consorcioDcp +
    totals.consorcioDtlp;

  return totals;
}

function buildPeriodSlug(dataset: EscalaDataset): string {
  return dataset.periodoLabel
    ? dataset.periodoLabel
        .replace(/\//g, '-')
        .replace(/\s+a\s+/gi, '_a_')
        .replace(/\s+/g, '_')
    : 'atual';
}

function getCargoPdfFillColor(cargo: string): [number, number, number] {
  const key = normalizeCargoKey(cargo);
  if (
    key === 'TEC ADM' ||
    key.startsWith('TEC ADM ') ||
    key.startsWith('TECNICO ADM')
  ) {
    return [255, 237, 213]; // orange-100
  }
  if (
    key === 'TEC TT' ||
    key === 'TEC TRANSP' ||
    key.startsWith('TEC TT ') ||
    key.startsWith('TEC TRANSP ') ||
    key.startsWith('TECNICO TRANSP')
  ) {
    return [236, 252, 203]; // lime-100
  }
  if (key === 'GERENTE' || key.startsWith('GERENTE ')) {
    return [209, 250, 229]; // emerald-100
  }
  if (key === 'SUPERVISOR' || key.startsWith('SUPERVISOR ')) {
    return [233, 213, 255]; // purple-200
  }
  if (key === 'FISCAL' || key.startsWith('FISCAL ')) {
    return [254, 243, 199]; // amber-100
  }
  return [241, 245, 249]; // slate-100
}

function getAtividadePdfFillColor(
  atividade: string
): [number, number, number] | null {
  const norm = normalizeKey(atividade);
  if (norm === 'AUDITORIA') {
    return [209, 224, 250]; // equivalente visual a #c9daf8/85
  }
  if (norm === 'TRIAGEM') {
    return [212, 227, 230]; // equivalente visual a #d0e0e3/90
  }
  return null;
}

export function getCodeBadgePdfStyle(codigo: string): PdfBadgeStyle {
  switch (codigo.trim().toUpperCase()) {
    case 'FR':
      return {
        fillColor: [253, 230, 138], // amber-200
        borderColor: [252, 211, 77], // amber-300
        textColor: [69, 26, 3], // amber-950
      };
    case 'PF':
      return {
        fillColor: [255, 237, 213], // orange-100
        borderColor: [253, 186, 116], // orange-300
        textColor: [124, 45, 18], // orange-900
      };
    case 'FE':
      return {
        fillColor: [255, 228, 230], // rose-100
        borderColor: [253, 164, 175], // rose-300
        textColor: [136, 19, 55], // rose-900
      };
    case 'HO':
      return {
        fillColor: [226, 232, 240], // slate-200
        borderColor: [203, 213, 225], // slate-300
        textColor: [30, 41, 59], // slate-800
      };
    case 'PR':
      return {
        fillColor: [209, 250, 229], // emerald-100
        borderColor: [110, 231, 183], // emerald-300
        textColor: [6, 78, 59], // emerald-900
      };
    case 'OP':
      return {
        fillColor: [254, 243, 199], // amber-100
        borderColor: [252, 211, 77], // amber-300
        textColor: [120, 53, 15], // amber-900
      };
    case 'AT':
      return {
        fillColor: [252, 231, 243], // pink-100
        borderColor: [249, 168, 212], // pink-300
        textColor: [131, 24, 67], // pink-900
      };
    case 'DRH':
      return {
        fillColor: [224, 242, 254], // sky-100
        borderColor: [125, 211, 252], // sky-300
        textColor: [12, 74, 110], // sky-900
      };
    case 'TRE':
      return {
        fillColor: [255, 255, 255],
        borderColor: [51, 65, 85], // slate-700
        textColor: [15, 23, 42], // slate-900
        borderWidth: 0.38,
      };
    case 'PL':
      return {
        fillColor: [243, 232, 255], // purple-100
        borderColor: [216, 180, 254], // purple-300
        textColor: [88, 28, 135], // purple-900
      };
    case 'FO':
      return {
        fillColor: [207, 250, 254], // cyan-100
        borderColor: [103, 232, 249], // cyan-300
        textColor: [22, 78, 99], // cyan-900
      };
    case 'FPL':
      return {
        fillColor: [237, 233, 254], // violet-100
        borderColor: [196, 181, 253], // violet-300
        textColor: [76, 29, 149], // violet-900
      };
    default:
      return {
        fillColor: [241, 245, 249],
        borderColor: [203, 213, 225],
        textColor: [30, 41, 59],
      };
  }
}

async function loadImageAsDataUrl(
  src: string
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  try {
    const response = await fetch(src);
    if (!response.ok) return null;
    const blob = await response.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Falha ao ler imagem'));
      reader.readAsDataURL(blob);
    });
    if (!dataUrl) return null;

    const dims = await new Promise<{ width: number; height: number }>((resolve) => {
      const img = new Image();
      img.onload = () =>
        resolve({
          width: img.naturalWidth || 1,
          height: img.naturalHeight || 1,
        });
      img.onerror = () => resolve({ width: 1, height: 1 });
      img.src = dataUrl;
    });

    return { dataUrl, width: dims.width, height: dims.height };
  } catch {
    return null;
  }
}

async function waitForNodeReady(root: HTMLElement): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const imgs = Array.from(root.querySelectorAll('img'));
  await Promise.all(
    imgs.map(async (img) => {
      if (!img.complete) {
        await new Promise<void>((resolve) => {
          img.addEventListener('load', () => resolve(), { once: true });
          img.addEventListener('error', () => resolve(), { once: true });
        });
      }
      if (typeof img.decode === 'function') {
        await img.decode().catch(() => {});
      }
    })
  );

  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  );
}

/**
 * Captura o PNG fiel da superfície desktop em container offscreen de 1540px
 * usando html-to-image (SVG/foreignObject), preservando exatamente a geometria
 * flex/DOM da tela sem hacks manuais de baseline ou padding assimétrico.
 */
export async function captureEscalaPngDataUrl(
  element: HTMLElement
): Promise<string> {
  const logoAsset = await loadImageAsDataUrl('/logo_pbh_bhtrans.png');

  const offscreenHost = document.createElement('div');
  offscreenHost.style.position = 'fixed';
  offscreenHost.style.left = '-10000px';
  offscreenHost.style.top = '0';
  offscreenHost.style.width = '1540px';
  offscreenHost.style.background = '#ffffff';
  offscreenHost.style.pointerEvents = 'none';
  offscreenHost.style.zIndex = '-1';

  const clonedEl = element.cloneNode(true) as HTMLElement;
  clonedEl.style.width = '1540px';
  clonedEl.style.maxWidth = 'none';
  clonedEl.style.margin = '0';
  clonedEl.style.padding = '16px';
  clonedEl.style.backgroundColor = '#ffffff';
  clonedEl.style.boxSizing = 'border-box';

  // Oculta botões interativos de tela
  clonedEl.querySelectorAll('[data-export-hide="true"], .no-print').forEach((node) => {
    if (node instanceof HTMLElement) {
      node.style.display = 'none';
    }
  });

  // Exibe um único timbre institucional no canto superior direito
  clonedEl.querySelectorAll('[data-export-only="true"]').forEach((node) => {
    if (node instanceof HTMLElement) {
      node.style.display = 'flex';
      node.style.alignItems = 'center';
    }
  });

  // Garante superfície desktop mesmo quando exportado a partir de viewport mobile
  clonedEl.querySelectorAll('[data-export-desktop="true"]').forEach((node) => {
    if (node instanceof HTMLElement) {
      node.style.display = 'block';
    }
  });

  clonedEl.querySelectorAll('[data-export-mobile="true"]').forEach((node) => {
    if (node instanceof HTMLElement) {
      node.style.display = 'none';
    }
  });

  clonedEl.querySelectorAll('thead').forEach((node) => {
    if (node instanceof HTMLElement) {
      node.style.position = 'static';
    }
  });

  // Incorpora o logo em data URL para garantir renderização instantânea no SVG foreignObject
  if (logoAsset) {
    clonedEl.querySelectorAll('img').forEach((img) => {
      const src = img.getAttribute('src') || '';
      if (src.includes('logo_pbh_bhtrans.png')) {
        img.setAttribute('src', logoAsset.dataUrl);
      }
    });
  }

  offscreenHost.appendChild(clonedEl);
  document.body.appendChild(offscreenHost);

  try {
    await waitForNodeReady(offscreenHost);
    const width = clonedEl.offsetWidth || 1540;
    const height = clonedEl.scrollHeight || clonedEl.offsetHeight;

    const dataUrl = await toPng(clonedEl, {
      width,
      height,
      pixelRatio: 2,
      backgroundColor: '#ffffff',
      cacheBust: true,
    });

    return dataUrl;
  } finally {
    if (offscreenHost.parentNode) {
      offscreenHost.parentNode.removeChild(offscreenHost);
    }
  }
}

/**
 * Gera um canvas a partir do snapshot PNG fiel (usado pela impressão em 1 página).
 */
export async function captureEscalaCanvas(
  element: HTMLElement
): Promise<HTMLCanvasElement> {
  const dataUrl = await captureEscalaPngDataUrl(element);
  const img = new Image();
  img.src = dataUrl;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Falha ao carregar imagem gerada.'));
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(img, 0, 0);
  }
  return canvas;
}

function triggerDownload(url: string, filename: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Exporta o snapshot fiel do módulo como imagem PNG em alta resolução.
 */
export async function exportEscalaImage(
  options: ExportEscalaSnapshotOptions
): Promise<void> {
  const { element, dataset } = options;
  if (!element) {
    throw new Error('Elemento da escala indisponível para exportar imagem.');
  }

  const dataUrl = await captureEscalaPngDataUrl(element);
  const periodSlug = buildPeriodSlug(dataset);
  const filename = `Escala_Atividades_Administrativas_${periodSlug}.png`;

  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    try {
      triggerDownload(objectUrl, filename);
    } finally {
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    }
  } catch {
    triggerDownload(dataUrl, filename);
  }
}

/**
 * Gera e salva o PDF em A4 paisagem (1 única página) via jsPDF + jspdf-autotable,
 * desenhando manualmente badge + gap + atividade centralizados nas colunas dos dias.
 */
export async function exportEscalaPdf(
  options: ExportEscalaSnapshotOptions
): Promise<void> {
  const { dataset } = options;
  const logoAsset = await loadImageAsDataUrl('/logo_pbh_bhtrans.png');
  const firstNamesMap = buildFirstNamesMap(dataset.servidores);
  const producaoMeta = dataset.producaoMeta;
  const hasProducao = Boolean(producaoMeta);
  const producaoTotals = hasProducao
    ? computeProducaoTotals(dataset.servidores)
    : null;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const marginX = 6;
  const usableWidth = pageWidth - marginX * 2; // 285mm

  // Cabeçalho institucional superior: título principal centralizado na largura total e único timbre GEAPI / PBH à direita
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text('ESCALA DE ATIVIDADES ADMINISTRATIVAS', pageWidth / 2, 11.4, {
    align: 'center',
    baseline: 'middle',
  });

  // Timbre institucional no canto superior direito
  const rightEdge = pageWidth - marginX;
  let timbreTextRightX = rightEdge;
  if (logoAsset) {
    const logoH = 7.4;
    const logoW = logoH * (logoAsset.width / Math.max(logoAsset.height, 1));
    const logoX = rightEdge - logoW;
    doc.addImage(logoAsset.dataUrl, 'PNG', logoX, 7.3, logoW, logoH, undefined, 'FAST');
    timbreTextRightX = logoX - 2.2;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(15, 23, 42);
  doc.text('GEAPI / PBH', timbreTextRightX, 10.0, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.0);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Gerência de Análise e Processamento de Infrações',
    timbreTextRightX,
    13.3,
    { align: 'right' }
  );

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(marginX, 17.5, rightEdge, 17.5);

  // Construção do cabeçalho da tabela respeitando proporção 75% / 25%
  const dayCount = dataset.days.length;
  const escalaColSpan = 2 + dayCount;

  const headRows: CellDef[][] = [];
  if (hasProducao && producaoMeta) {
    headRows.push([
      {
        content: `PERÍODO: ${dataset.periodoLabel}`,
        colSpan: escalaColSpan,
        styles: {
          halign: 'center',
          valign: 'middle',
          fillColor: [248, 250, 252],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
          fontSize: 7.8,
          cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 2 },
        },
      },
      {
        content: '', // desenhado manualmente no didDrawCell para incluir faixa âmbar de orientação
        colSpan: 8,
        styles: {
          halign: 'center',
          valign: 'middle',
          fillColor: [241, 245, 249],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
          fontSize: 7.5,
          minCellHeight: producaoMeta.orientacao ? 11.2 : 6.5,
          cellPadding: { top: 1.5, right: 1.5, bottom: 1.5, left: 1.5 },
        },
      },
    ]);
  }

  const headerRowDays: CellDef[] = [
    {
      content: 'NOME',
      rowSpan: hasProducao ? 2 : 1,
      styles: {
        halign: 'center',
        valign: 'middle',
        fillColor: [241, 245, 249],
        textColor: [51, 65, 85],
        fontStyle: 'bold',
        fontSize: 6.5,
      },
    },
    {
      content: 'MAT.',
      rowSpan: hasProducao ? 2 : 1,
      styles: {
        halign: 'center',
        valign: 'middle',
        fillColor: [241, 245, 249],
        textColor: [51, 65, 85],
        fontStyle: 'bold',
        fontSize: 6.2,
      },
    },
    ...dataset.days.map((day): CellDef => ({
      content: `${day.weekdayAbbr}\n${day.shortDate}`,
      rowSpan: hasProducao ? 2 : 1,
      styles: {
        halign: 'center',
        valign: 'middle',
        fillColor: day.isToday ? [248, 113, 113] : [248, 250, 252],
        textColor: day.isToday ? [255, 255, 255] : [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 6.8,
        cellPadding: { top: 1.4, right: 1, bottom: 1.4, left: 1 },
      },
    })),
  ];

  if (hasProducao && producaoMeta) {
    headerRowDays.push(
      {
        content: 'KOPP',
        styles: {
          halign: 'center',
          valign: 'middle',
          fillColor: [241, 245, 249],
          textColor: [30, 41, 59],
          fontStyle: 'bold',
          fontSize: 5.6,
          cellPadding: { top: 1.2, right: 0.2, bottom: 1.2, left: 0.2 },
        },
      },
      {
        content: 'SPLICE',
        styles: {
          halign: 'center',
          valign: 'middle',
          fillColor: [241, 245, 249],
          textColor: [30, 41, 59],
          fontStyle: 'bold',
          fontSize: 5.6,
          cellPadding: { top: 1.2, right: 0.2, bottom: 1.2, left: 0.2 },
        },
      },
      {
        content: 'CONSÓRCIO',
        colSpan: 5,
        styles: {
          halign: 'center',
          valign: 'middle',
          fillColor: [241, 245, 249],
          textColor: [30, 41, 59],
          fontStyle: 'bold',
          fontSize: 6.0,
          cellPadding: { top: 1.2, right: 0.2, bottom: 1.2, left: 0.2 },
        },
      },
      {
        content: 'TOTAL',
        rowSpan: 2,
        styles: {
          halign: 'center',
          valign: 'middle',
          fillColor: [241, 245, 249],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
          fontSize: 5.8,
          cellPadding: { top: 1.2, right: 0.2, bottom: 1.2, left: 0.2 },
        },
      }
    );
  }
  headRows.push(headerRowDays);

  if (hasProducao && producaoMeta) {
    headRows.push([
      {
        content: producaoMeta.colunas.koppCev,
        styles: { fontSize: 5.8 },
      },
      {
        content: producaoMeta.colunas.spliceDas,
        styles: { fontSize: 5.8 },
      },
      {
        content: producaoMeta.colunas.consorcioDas,
        styles: { fontSize: 5.8 },
      },
      {
        content: producaoMeta.colunas.consorcioDif,
        styles: { fontSize: 5.8 },
      },
      {
        content: producaoMeta.colunas.consorcioDifVideo,
        styles: { fontSize: 5.0 },
      },
      {
        content: producaoMeta.colunas.consorcioDcp,
        styles: { fontSize: 5.8 },
      },
      {
        content: producaoMeta.colunas.consorcioDtlp,
        styles: { fontSize: 5.8 },
      },
    ].map((cell) => ({
      ...cell,
      styles: {
        ...cell.styles,
        halign: 'center',
        valign: 'middle',
        fillColor: [248, 250, 252],
        textColor: [30, 41, 59],
        fontStyle: 'bold',
        cellPadding: { top: 1.2, right: 0.25, bottom: 1.2, left: 0.25 },
      },
    })));
  }

  // Corpo da tabela: sem "[ CODIGO ]\nATIVIDADE" nas colunas 2..6
  const dayCellMeta: DayCellMeta[][] = [];
  const bodyRows: string[][] = dataset.servidores.map((srv) => {
    const firstName = firstNamesMap.get(srv.id) || srv.nome;
    const rowData: string[] = [firstName, srv.matricula || '—'];
    const rowMeta: DayCellMeta[] = [];

    for (const day of dataset.days) {
      const entry = srv.entriesByIso[day.isoDate];
      rowMeta.push({
        codigo: entry?.codigo || '',
        atividade: entry?.atividade || '',
        isToday: day.isToday,
      });
      // Conteúdo textual deixado vazio; desenhado manualmente em didDrawCell
      rowData.push('');
    }
    dayCellMeta.push(rowMeta);

    if (hasProducao) {
      const prod = srv.producao;
      rowData.push(
        formatPtBrProductionCell(prod?.koppCev),
        formatPtBrProductionCell(prod?.spliceDas),
        formatPtBrProductionCell(prod?.consorcioDas),
        formatPtBrProductionCell(prod?.consorcioDif),
        formatPtBrProductionCell(prod?.consorcioDifVideo),
        formatPtBrProductionCell(prod?.consorcioDcp),
        formatPtBrProductionCell(prod?.consorcioDtlp),
        formatPtBrNumber(computeRowProducaoTotal(prod))
      );
    }

    return rowData;
  });

  // Larguras exatas mantendo ~75% para Escala e ~25% para Produção (8 colunas com TOTAL horizontal)
  const columnStyles: Record<number, { cellWidth: number; halign: 'center' }> =
    hasProducao
      ? {
          0: { cellWidth: 20, halign: 'center' },
          1: { cellWidth: 14.5, halign: 'center' },
          2: { cellWidth: 35.8, halign: 'center' },
          3: { cellWidth: 35.8, halign: 'center' },
          4: { cellWidth: 35.8, halign: 'center' },
          5: { cellWidth: 35.8, halign: 'center' },
          6: { cellWidth: 35.8, halign: 'center' },
          7: { cellWidth: 8.7, halign: 'center' },
          8: { cellWidth: 9.5, halign: 'center' },
          9: { cellWidth: 8.6, halign: 'center' },
          10: { cellWidth: 8.6, halign: 'center' },
          11: { cellWidth: 8.6, halign: 'center' },
          12: { cellWidth: 8.6, halign: 'center' },
          13: { cellWidth: 8.6, halign: 'center' },
          14: { cellWidth: 10.3, halign: 'center' },
        }
      : {
          0: { cellWidth: 42, halign: 'center' },
          1: { cellWidth: 28, halign: 'center' },
          2: { cellWidth: 43, halign: 'center' },
          3: { cellWidth: 43, halign: 'center' },
          4: { cellWidth: 43, halign: 'center' },
          5: { cellWidth: 43, halign: 'center' },
          6: { cellWidth: 43, halign: 'center' },
        };

  const footRows: CellDef[][] =
    hasProducao && producaoTotals
      ? [
          [
            {
              content: 'TOTAL',
              colSpan: escalaColSpan,
              styles: {
                halign: 'right',
                valign: 'middle',
                fillColor: [241, 245, 249],
                textColor: [15, 23, 42],
                fontStyle: 'bold',
                fontSize: 7.4,
                cellPadding: { top: 1.4, right: 3, bottom: 1.4, left: 2 },
              },
            },
            ...[
              producaoTotals.koppCev,
              producaoTotals.spliceDas,
              producaoTotals.consorcioDas,
              producaoTotals.consorcioDif,
              producaoTotals.consorcioDifVideo,
              producaoTotals.consorcioDcp,
              producaoTotals.consorcioDtlp,
            ].map(
              (totalVal): CellDef => ({
                content: formatPtBrNumber(totalVal),
                styles: {
                  halign: 'center',
                  valign: 'middle',
                  fillColor: [241, 245, 249],
                  textColor: [15, 23, 42],
                  fontStyle: 'bold',
                  fontSize: 6.5,
                  cellPadding: { top: 1.4, right: 0.15, bottom: 1.4, left: 0.15 },
                },
              })
            ),
            {
              content: '',
              styles: {
                halign: 'center',
                valign: 'middle',
                fillColor: [241, 245, 249],
                textColor: [15, 23, 42],
                fontStyle: 'bold',
                fontSize: 6.5,
                cellPadding: { top: 1.4, right: 0.15, bottom: 1.4, left: 0.15 },
              },
            },
          ],
        ]
      : [];

  // Altura uniforme por linha calibrada para manter servidores + linha TOTAL em 1 única página A4 paisagem
  const rowCount = Math.max(dataset.servidores.length, 1);
  const targetBodyTotalMm = hasProducao ? 144.5 : 158;
  const rowMinHeight = Math.min(Math.max(targetBodyTotalMm / rowCount, 12.2), 13.8);

  autoTable(doc, {
    startY: 19.6,
    margin: { left: marginX, right: marginX, bottom: 5 },
    tableWidth: usableWidth,
    theme: 'grid',
    head: headRows,
    body: bodyRows,
    foot: footRows.length > 0 ? footRows : undefined,
    showFoot: 'lastPage',
    columnStyles,
    styles: {
      font: 'helvetica',
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      valign: 'middle',
      halign: 'center',
      overflow: 'linebreak',
    },
    didParseCell: (data: CellHookData) => {
      const colIdx = data.column.index;

      if (data.section === 'foot') {
        data.cell.styles.minCellHeight = 7.4;
        return;
      }

      if (data.section === 'body') {
        data.cell.styles.minCellHeight = rowMinHeight;
        const srv = dataset.servidores[data.row.index];
        const isAltRow = data.row.index % 2 === 1;

        if (colIdx === 0 && srv) {
          data.cell.styles.fillColor = getCargoPdfFillColor(srv.cargo);
          data.cell.styles.textColor = [15, 23, 42];
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fontSize = 8.0;
          data.cell.styles.cellPadding = { top: 1, right: 1, bottom: 1, left: 1 };
        } else if (colIdx === 1 && srv) {
          data.cell.styles.fillColor = getCargoPdfFillColor(srv.cargo);
          data.cell.styles.textColor = [15, 23, 42];
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fontSize = 6.4;
          data.cell.styles.cellPadding = { top: 1, right: 0.5, bottom: 1, left: 0.5 };
        } else if (colIdx >= 2 && colIdx < 2 + dayCount) {
          const meta = dayCellMeta[data.row.index]?.[colIdx - 2];
          // Nunca deixa o AutoTable desenhar texto padrão nas colunas dos dias
          data.cell.text = [];
          data.cell.styles.cellPadding = 0;

          const activityFill = meta?.atividade
            ? getAtividadePdfFillColor(meta.atividade)
            : null;
          if (activityFill) {
            data.cell.styles.fillColor = activityFill;
          } else if (meta?.isToday) {
            data.cell.styles.fillColor = [254, 242, 242];
          } else {
            data.cell.styles.fillColor = isAltRow ? [248, 250, 252] : [255, 255, 255];
          }
        } else if (colIdx >= 2 + dayCount && colIdx < 2 + dayCount + 7) {
          // Colunas de Produção: sem negrito, compactas e alinhadas ao centro
          const isDash = data.cell.raw === '-' || data.cell.text[0] === '-';
          data.cell.styles.fillColor = isAltRow ? [248, 250, 252] : [255, 255, 255];
          data.cell.styles.textColor = isDash ? [148, 163, 184] : [15, 23, 42];
          data.cell.styles.fontStyle = 'normal';
          data.cell.styles.fontSize = 6.5;
          data.cell.styles.cellPadding = { top: 1, right: 0.2, bottom: 1, left: 0.2 };
        } else if (colIdx === 2 + dayCount + 7) {
          // Coluna TOTAL horizontal por servidor
          data.cell.styles.fillColor = isAltRow ? [241, 245, 249] : [248, 250, 252];
          data.cell.styles.textColor = [15, 23, 42];
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fontSize = 6.7;
          data.cell.styles.cellPadding = { top: 1, right: 0.2, bottom: 1, left: 0.2 };
        }
      }
    },
    didDrawCell: (data: CellHookData) => {
      const colIdx = data.column.index;

      // Cabeçalho de Produção Semanal com faixa âmbar de orientação
      if (
        data.section === 'head' &&
        hasProducao &&
        producaoMeta &&
        data.row.index === 0 &&
        colIdx === 2 + dayCount
      ) {
        const { x, y, width, height } = data.cell;
        const centerX = x + width / 2;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(15, 23, 42);

        if (producaoMeta.orientacao) {
          doc.text(producaoMeta.titulo, centerX, y + 3.4, {
            align: 'center',
            baseline: 'middle',
          });

          const pillX = x + 2;
          const pillW = width - 4;
          const pillH = Math.max(height - 6.6, 4.2);
          const pillY = y + 5.2;

          doc.setFillColor(252, 211, 77); // amber-300
          doc.setDrawColor(245, 158, 11); // amber-500
          doc.setLineWidth(0.25);
          doc.roundedRect(pillX, pillY, pillW, pillH, 0.8, 0.8, 'FD');

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(5.7);
          doc.setTextColor(2, 6, 23);
          const warnLines = doc.splitTextToSize(
            producaoMeta.orientacao,
            pillW - 2
          ) as string[];
          const lineStep = 2.2;
          const totalTextH = warnLines.length * lineStep;
          const textStartY = pillY + (pillH - totalTextH) / 2 + lineStep / 2;
          warnLines.forEach((line, idx) => {
            doc.text(line, centerX, textStartY + idx * lineStep, {
              align: 'center',
              baseline: 'middle',
            });
          });
        } else {
          doc.text(producaoMeta.titulo, centerX, y + height / 2, {
            align: 'center',
            baseline: 'middle',
          });
        }
      }

      // Linha superior de fechamento na linha TOTAL (border-top-2 discreta)
      if (data.section === 'foot') {
        doc.setDrawColor(148, 163, 184); // slate-400
        doc.setLineWidth(0.45);
        doc.line(
          data.cell.x,
          data.cell.y,
          data.cell.x + data.cell.width,
          data.cell.y
        );
      }

      // Divisória mais visível separando ESCALA SEMANAL (75%) de PRODUÇÃO SEMANAL (25%)
      if (hasProducao && colIdx === 2 + dayCount) {
        doc.setDrawColor(148, 163, 184); // slate-400
        doc.setLineWidth(0.45);
        doc.line(data.cell.x, data.cell.y, data.cell.x, data.cell.y + data.cell.height);
      }

      // Divisória discreta separando a coluna TOTAL horizontal das demais colunas de Produção
      if (
        hasProducao &&
        colIdx === 2 + dayCount + 7 &&
        (data.section !== 'head' || data.row.index >= 1)
      ) {
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.3);
        doc.line(data.cell.x, data.cell.y, data.cell.x, data.cell.y + data.cell.height);
      }

      // Desenho manual geométrico das células dos dias (colunas 2..6): badge + gap + atividade
      if (data.section === 'body' && colIdx >= 2 && colIdx < 2 + dayCount) {
        const meta = dayCellMeta[data.row.index]?.[colIdx - 2];
        const { x, y, width, height } = data.cell;
        const centerX = x + width / 2;

        if (meta?.isToday) {
          doc.setDrawColor(252, 165, 165); // red-300 suave
          doc.setLineWidth(0.35);
          doc.line(x, y, x, y + height);
          doc.line(x + width, y, x + width, y + height);
        }

        const codigo = meta?.codigo || '';
        const atividade = meta?.atividade || '';

        if (!codigo && !atividade) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.2);
          doc.setTextColor(203, 213, 225);
          doc.text('—', centerX, y + height / 2, {
            align: 'center',
            baseline: 'middle',
          });
          return;
        }

        // 1. Medidas do badge
        const badgeHeight = 4.5;
        let badgeWidth = 0;
        if (codigo) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6.6);
          const measured = doc.getTextWidth(codigo) + 3.4;
          badgeWidth = Math.min(Math.max(measured, 7.2), 11.2);
        }

        // 2. Medidas da atividade (preferencialmente até 2 linhas)
        const isHighlightedAct = Boolean(getAtividadePdfFillColor(atividade));
        let actFontSize = 6.9;
        const maxTextWidth = width - 2.4;
        let activityLines: string[] = [];

        if (atividade) {
          doc.setFont('helvetica', isHighlightedAct ? 'bold' : 'normal');
          doc.setFontSize(actFontSize);
          activityLines = doc.splitTextToSize(atividade, maxTextWidth) as string[];
          if (activityLines.length > 2) {
            actFontSize = 6.2;
            doc.setFontSize(actFontSize);
            activityLines = (
              doc.splitTextToSize(atividade, maxTextWidth) as string[]
            ).slice(0, 2);
          }
        }

        // 3. Cálculo do bloco completo [badge + gap + atividade] centralizado verticalmente
        const gap = codigo && activityLines.length > 0 ? 1.0 : 0;
        const singleLineMm = actFontSize * 0.3528;
        const lineStepMm = actFontSize >= 6.8 ? 2.85 : 2.55;
        const activityHeight =
          activityLines.length > 0
            ? singleLineMm + (activityLines.length - 1) * lineStepMm
            : 0;

        const totalHeight =
          (codigo ? badgeHeight : 0) + gap + activityHeight;
        const startY = y + (height - totalHeight) / 2;

        // 4. Desenha badge centralizado horizontal e verticalmente
        if (codigo) {
          const badgeX = x + (width - badgeWidth) / 2;
          const badgeY = startY;
          const style = getCodeBadgePdfStyle(codigo);

          doc.setFillColor(...style.fillColor);
          doc.setDrawColor(...style.borderColor);
          doc.setLineWidth(style.borderWidth ?? 0.22);
          doc.roundedRect(badgeX, badgeY, badgeWidth, badgeHeight, 0.9, 0.9, 'FD');

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6.6);
          doc.setTextColor(...style.textColor);
          doc.text(codigo, centerX, badgeY + badgeHeight / 2 + 0.1, {
            align: 'center',
            baseline: 'middle',
          });
        }

        // 5. Desenha linhas da atividade logo abaixo do badge
        if (activityLines.length > 0) {
          const actStartY = startY + (codigo ? badgeHeight + gap : 0);
          doc.setFont('helvetica', isHighlightedAct ? 'bold' : 'normal');
          doc.setFontSize(actFontSize);
          doc.setTextColor(
            isHighlightedAct ? 15 : 51,
            isHighlightedAct ? 23 : 65,
            isHighlightedAct ? 42 : 85
          );

          activityLines.forEach((line, idx) => {
            const lineCenterY = actStartY + singleLineMm / 2 + idx * lineStepMm;
            doc.text(line, centerX, lineCenterY, {
              align: 'center',
              baseline: 'middle',
            });
          });
        }
      }
    },
  });

  const periodSlug = buildPeriodSlug(dataset);
  const filename = `Escala_Atividades_Administrativas_${periodSlug}.pdf`;
  doc.save(filename);
}
