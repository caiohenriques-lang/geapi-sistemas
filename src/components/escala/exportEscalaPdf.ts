import { jsPDF } from 'jspdf';
import autoTable, { type UserOptions } from 'jspdf-autotable';
import type {
  EscalaDataset,
  EscalaProducaoServidor,
  EscalaServidorRow,
} from '../../types/escala';

export interface ExportEscalaPdfOptions {
  dataset: EscalaDataset;
  firstNamesMap: Map<string, string>;
}

function formatPtBrNumber(value?: number | null): string {
  if (value === null || value === undefined) return '';
  return value.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
}

function getActivityColor(atividade: string, codigo: string): [number, number, number] | null {
  const normAtiv = (atividade || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
  const normCod = (codigo || '').trim().toUpperCase();

  if (normAtiv.includes('AUDITORIA')) return [201, 218, 248]; // #c9daf8
  if (normAtiv.includes('TRIAGEM')) return [208, 224, 227]; // #d0e0e3
  if (normCod === 'FR' || normAtiv.includes('FERIADO')) return [254, 240, 138]; // #fef08a
  if (normCod === 'PF' || normAtiv.includes('PONTO FACULTATIVO')) return [255, 237, 213]; // #ffedd5
  if (normCod === 'FE' || normAtiv.includes('FERIAS')) return [255, 228, 230]; // #ffe4e6
  if (normCod === 'HO') return [226, 232, 240]; // #e2e8f0
  if (normCod === 'PR') return [209, 250, 229]; // #d1fae5
  if (normCod === 'OP') return [254, 243, 199]; // #fef3c7
  if (normCod === 'AT') return [252, 231, 243]; // #fce7f3
  if (normCod === 'DRH') return [224, 242, 254]; // #e0f2fe
  if (normCod === 'TRE') return [255, 255, 255]; // #ffffff
  if (normCod === 'PL') return [243, 232, 255]; // #f3e8ff
  if (normCod === 'FO') return [207, 250, 254]; // #cffafe
  if (normCod === 'FPL') return [237, 233, 254]; // #ede9fe

  return null;
}

function getCargoColor(cargo: string): [number, number, number] {
  const c = (cargo || '').toUpperCase();
  if (c.includes('TEC ADM') || c.includes('TECNICO ADM')) return [255, 237, 213];
  if (c.includes('TEC TT') || c.includes('TRANSP')) return [236, 252, 203];
  if (c.includes('GERENTE')) return [209, 250, 229];
  if (c.includes('SUPERVISOR')) return [233, 213, 255];
  if (c.includes('FISCAL')) return [254, 243, 199];
  return [241, 245, 249];
}

function getProductionValues(prod?: EscalaProducaoServidor | null): string[] {
  return [
    formatPtBrNumber(prod?.koppCev),
    formatPtBrNumber(prod?.spliceDas),
    formatPtBrNumber(prod?.consorcioDas),
    formatPtBrNumber(prod?.consorcioDif),
    formatPtBrNumber(prod?.consorcioDifVideo),
    formatPtBrNumber(prod?.consorcioDcp),
    formatPtBrNumber(prod?.consorcioDtlp),
  ];
}

/**
 * Constrói e salva o PDF da Escala de Atividades Administrativas em 1 página A4 landscape
 * diretamente dos dados, sem dependência de Canvas / screenshot do DOM.
 */
export async function exportEscalaPdf(options: ExportEscalaPdfOptions): Promise<void> {
  const { dataset, firstNamesMap } = options;

  let currentStage: 'PDF_INIT' | 'PDF_DATA_BUILD' | 'PDF_TABLE_RENDER' | 'PDF_SAVE' = 'PDF_INIT';

  try {
    currentStage = 'PDF_INIT';
    console.log('[ESCALA PDF][PDF_INIT] Inicializando documento jsPDF A4 landscape...');

    const buildPdfDocument = (scaleMod: number = 1.0): jsPDF => {
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });

      // Cabeçalho institucional do documento
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12.5 * scaleMod);
      doc.setTextColor(15, 23, 42); // slate-900
      doc.text('ESCALA DE ATIVIDADES ADMINISTRATIVAS', 148.5, 8.5, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5 * scaleMod);
      doc.setTextColor(71, 85, 105); // slate-600
      const subTitle = dataset.periodoLabel
        ? `Período: ${dataset.periodoLabel}`
        : 'Escala Oficial de Atividades';
      doc.text(subTitle, 148.5, 13, { align: 'center' });

      // Timbre superior direito
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5 * scaleMod);
      doc.setTextColor(51, 65, 85); // slate-700
      doc.text('GEAPI / PBH', 291, 8.5, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6 * scaleMod);
      doc.setTextColor(100, 116, 139); // slate-500
      doc.text('Gerência de Apoio à Gestão Integrada', 291, 12.5, { align: 'right' });

      currentStage = 'PDF_DATA_BUILD';

      const producaoMeta = dataset.producaoMeta;
      const hasProducao = Boolean(producaoMeta);

      // Definição de larguras exatas:
      // Largura útil total A4 Landscape com margens de 6mm: 297 - 12 = 285 mm.
      // Proporção de 75% Escala (~213.75mm) e 25% Produção (~71.25mm)
      const colWidths = hasProducao
        ? {
            0: { cellWidth: 20 },      // NOME: 20mm (7.0%)
            1: { cellWidth: 12 },      // MAT.: 12mm (4.2%)
            2: { cellWidth: 36.35 },   // SEG: 36.35mm (12.75%)
            3: { cellWidth: 36.35 },   // TER: 36.35mm (12.75%)
            4: { cellWidth: 36.35 },   // QUA: 36.35mm (12.75%)
            5: { cellWidth: 36.35 },   // QUI: 36.35mm (12.75%)
            6: { cellWidth: 36.35 },   // SEX: 36.35mm (12.75%)
            // Subtotal Escala = 213.75 mm (75.0%)
            7: { cellWidth: 10.18 },   // KOPP/CEV: 10.18mm (3.57%)
            8: { cellWidth: 10.18 },   // SPLICE/DAS: 10.18mm (3.57%)
            9: { cellWidth: 10.18 },   // CONSÓRCIO DAS: 10.18mm (3.57%)
            10: { cellWidth: 10.18 },  // CONSÓRCIO DIF: 10.18mm (3.57%)
            11: { cellWidth: 10.18 },  // CONSÓRCIO DIF VÍDEO: 10.18mm (3.57%)
            12: { cellWidth: 10.18 },  // CONSÓRCIO DCP: 10.18mm (3.57%)
            13: { cellWidth: 10.18 },  // CONSÓRCIO DTLP: 10.18mm (3.57%)
            // Subtotal Produção = 71.25 mm (25.0%)
            // Total = 285.0 mm
          }
        : {
            0: { cellWidth: 35 },
            1: { cellWidth: 25 },
            2: { cellWidth: 45 },
            3: { cellWidth: 45 },
            4: { cellWidth: 45 },
            5: { cellWidth: 45 },
            6: { cellWidth: 45 },
          };

      // Montagem do cabeçalho agrupado com orientação amarela de destaque
      const headRows: any[] = [];

      if (hasProducao) {
        headRows.push([
          {
            content: `ESCALA SEMANAL (${dataset.periodoLabel})`,
            colSpan: 7,
            styles: {
              halign: 'center',
              fillColor: [241, 245, 249],
              textColor: [15, 23, 42],
              fontStyle: 'bold',
              fontSize: 9 * scaleMod,
            },
          },
          {
            content: producaoMeta!.titulo,
            colSpan: 7,
            styles: {
              halign: 'center',
              fillColor: [226, 232, 240],
              textColor: [15, 23, 42],
              fontStyle: 'bold',
              fontSize: 8.5 * scaleMod,
            },
          },
        ]);

        headRows.push([
          {
            content: 'NOME',
            rowSpan: 2,
            styles: {
              halign: 'center',
              valign: 'middle',
              fillColor: [241, 245, 249],
              textColor: [51, 65, 85],
              fontStyle: 'bold',
              fontSize: 8 * scaleMod,
            },
          },
          {
            content: 'MAT.',
            rowSpan: 2,
            styles: {
              halign: 'center',
              valign: 'middle',
              fillColor: [241, 245, 249],
              textColor: [51, 65, 85],
              fontStyle: 'bold',
              fontSize: 7.5 * scaleMod,
            },
          },
          ...dataset.days.map((d) => ({
            content: `${d.weekdayAbbr}\n${d.shortDate}`,
            rowSpan: 2,
            styles: {
              halign: 'center',
              valign: 'middle',
              fillColor: d.isToday ? [220, 38, 38] : [248, 250, 252],
              textColor: d.isToday ? [255, 255, 255] : [51, 65, 85],
              fontStyle: 'bold',
              fontSize: 7.5 * scaleMod,
            },
          })),
          {
            content: producaoMeta!.orientacao || 'PRODUÇÃO SEMANAL DE AUDITORIA',
            colSpan: 7,
            styles: {
              halign: 'center',
              valign: 'middle',
              fillColor: [253, 224, 71], // bg-amber-300
              textColor: [2, 6, 23], // text-slate-950
              fontStyle: 'bold',
              fontSize: 7 * scaleMod,
            },
          },
        ]);

        headRows.push([
          {
            content: `KOPP\n${producaoMeta!.colunas.koppCev}`,
            styles: {
              halign: 'center',
              valign: 'middle',
              fillColor: [248, 250, 252],
              textColor: [51, 65, 85],
              fontSize: 7.5 * scaleMod,
              fontStyle: 'bold',
            },
          },
          {
            content: `SPLICE\n${producaoMeta!.colunas.spliceDas}`,
            styles: {
              halign: 'center',
              valign: 'middle',
              fillColor: [248, 250, 252],
              textColor: [51, 65, 85],
              fontSize: 7.5 * scaleMod,
              fontStyle: 'bold',
            },
          },
          {
            content: `CONS.\n${producaoMeta!.colunas.consorcioDas}`,
            styles: {
              halign: 'center',
              valign: 'middle',
              fillColor: [248, 250, 252],
              textColor: [51, 65, 85],
              fontSize: 7.5 * scaleMod,
              fontStyle: 'bold',
            },
          },
          {
            content: `CONS.\n${producaoMeta!.colunas.consorcioDif}`,
            styles: {
              halign: 'center',
              valign: 'middle',
              fillColor: [248, 250, 252],
              textColor: [51, 65, 85],
              fontSize: 7.5 * scaleMod,
              fontStyle: 'bold',
            },
          },
          {
            content: `CONS.\n${producaoMeta!.colunas.consorcioDifVideo}`,
            styles: {
              halign: 'center',
              valign: 'middle',
              fillColor: [248, 250, 252],
              textColor: [51, 65, 85],
              fontSize: 6.8 * scaleMod,
              fontStyle: 'bold',
            },
          },
          {
            content: `CONS.\n${producaoMeta!.colunas.consorcioDcp}`,
            styles: {
              halign: 'center',
              valign: 'middle',
              fillColor: [248, 250, 252],
              textColor: [51, 65, 85],
              fontSize: 7.5 * scaleMod,
              fontStyle: 'bold',
            },
          },
          {
            content: `CONS.\n${producaoMeta!.colunas.consorcioDtlp}`,
            styles: {
              halign: 'center',
              valign: 'middle',
              fillColor: [248, 250, 252],
              textColor: [51, 65, 85],
              fontSize: 7.5 * scaleMod,
              fontStyle: 'bold',
            },
          },
        ]);
      } else {
        headRows.push([
          { content: 'NOME', styles: { halign: 'center' } },
          { content: 'MAT.', styles: { halign: 'center' } },
          ...dataset.days.map((d) => ({
            content: `${d.weekdayAbbr}\n${d.shortDate}`,
            styles: { halign: 'center' },
          })),
        ]);
      }

      // Montagem do corpo da tabela com todos os 11 servidores
      const bodyRows = dataset.servidores.map((srv) => {
        const firstName = firstNamesMap.get(srv.id) || srv.nome;
        const rowData: string[] = [firstName, srv.matricula || '—'];

        for (const day of dataset.days) {
          const entry = srv.entriesByIso[day.isoDate];
          if (entry && (entry.codigo || entry.atividade)) {
            if (entry.codigo && entry.atividade) {
              rowData.push(`[ ${entry.codigo} ]\n${entry.atividade}`);
            } else if (entry.codigo) {
              rowData.push(`[ ${entry.codigo} ]`);
            } else {
              rowData.push(entry.atividade);
            }
          } else {
            rowData.push('—');
          }
        }

        if (hasProducao) {
          const prodVals = getProductionValues(srv.producao);
          rowData.push(...prodVals);
        }

        return rowData;
      });

      currentStage = 'PDF_TABLE_RENDER';

      const options: UserOptions = {
        startY: 16,
        margin: { left: 6, right: 6, top: 6, bottom: 6 },
        theme: 'grid',
        tableWidth: 285,
        pageBreak: 'avoid',
        rowPageBreak: 'avoid',
        head: headRows,
        body: bodyRows,
        columnStyles: colWidths as any,
        styles: {
          font: 'helvetica',
          fontSize: 7 * scaleMod,
          cellPadding: 1.1 * scaleMod,
          halign: 'center',
          valign: 'middle',
          overflow: 'linebreak',
          lineColor: [203, 213, 225],
          lineWidth: 0.15,
        },
        didParseCell: (data) => {
          if (data.section === 'body') {
            const rowIndex = data.row.index;
            const colIndex = data.column.index;
            const srv = dataset.servidores[rowIndex];

            if (colIndex === 0) {
              // Coluna NOME
              data.cell.styles.fontStyle = 'bold';
              data.cell.styles.fillColor = getCargoColor(srv?.cargo || '');
              data.cell.styles.textColor = [15, 23, 42];
            } else if (colIndex === 1) {
              // Coluna MAT.
              data.cell.styles.fontStyle = 'bold';
              data.cell.styles.fillColor = getCargoColor(srv?.cargo || '');
              data.cell.styles.textColor = [15, 23, 42];
            } else if (colIndex >= 2 && colIndex <= 6) {
              // Dias da semana: aumento discreto do texto da atividade e badges
              data.cell.styles.fontSize = 7.8 * scaleMod;
              data.cell.styles.cellPadding = { top: 1.1 * scaleMod, bottom: 1.1 * scaleMod, left: 0.8, right: 0.8 };
              const dayIndex = colIndex - 2;
              const day = dataset.days[dayIndex];
              if (day && srv) {
                const entry = srv.entriesByIso[day.isoDate];
                if (entry) {
                  const color = getActivityColor(entry.atividade, entry.codigo);
                  if (color) {
                    data.cell.styles.fillColor = color;
                    data.cell.styles.textColor = [15, 23, 42];
                    data.cell.styles.fontStyle = 'bold';
                  } else if (day.isToday) {
                    data.cell.styles.fillColor = [254, 242, 242]; // red-50
                  }
                }
              }
            } else if (colIndex >= 7 && colIndex <= 13) {
              // Colunas numéricas da Produção: valores 2px/pt menores, sem negrito
              data.cell.styles.fontStyle = 'normal';
              data.cell.styles.fontSize = 6.8 * scaleMod;
              data.cell.styles.textColor = [15, 23, 42];
            }
          }
        },
      };

      autoTable(doc, options);
      return doc;
    };

    // Gera o PDF e garante que tenha EXATAMENTE 1 página
    let doc = buildPdfDocument(1.0);
    let pageCount = doc.getNumberOfPages();

    if (pageCount > 1) {
      console.warn(`[ESCALA PDF] Documento gerou ${pageCount} páginas no scale 1.0. Redimensionando...`);
      // Tenta scale 0.9
      doc = buildPdfDocument(0.9);
      pageCount = doc.getNumberOfPages();

      if (pageCount > 1) {
        console.warn(`[ESCALA PDF] Documento ainda com ${pageCount} páginas no scale 0.9. Tentando scale 0.8...`);
        doc = buildPdfDocument(0.8);
        pageCount = doc.getNumberOfPages();
      }
    }

    console.log(`[ESCALA PDF] Documento finalizado com ${pageCount} página(s).`);

    currentStage = 'PDF_SAVE';
    const periodSlug = dataset.periodoLabel
      ? dataset.periodoLabel.replace(/\//g, '-').replace(/\s+a\s+/g, '_a_')
      : 'atual';

    const filename = `Escala_Atividades_Administrativas_${periodSlug}.pdf`;
    doc.save(filename);
    console.log(`[ESCALA PDF][PDF_SAVE] Arquivo salvo com sucesso: ${filename}`);
  } catch (err: any) {
    console.error(`[ESCALA PDF][${currentStage}] Falha durante a exportação do PDF:`, {
      stage: currentStage,
      errorName: err?.name,
      errorMessage: err?.message,
      stack: err?.stack,
    });
    throw err;
  }
}
