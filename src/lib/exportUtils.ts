import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { INSTITUCION_NOMBRE, PLATAFORMA_TITULO, PROVINCIA_OFICIAL } from '../data/sanIgnacioCatalog';

export function exportRowsToExcel(
  rows: Record<string, string | number | boolean | null | undefined>[],
  sheetName: string,
  fileName: string
): void {
  const safeSheetName = sheetName.slice(0, 31);
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, safeSheetName);
  const finalName = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;
  XLSX.writeFile(workbook, finalName);
}

export function exportTableToPdf(params: {
  title: string;
  subtitle?: string;
  filterSummary?: string;
  headers: string[];
  body: (string | number)[][];
  fileName: string;
  orientation?: 'portrait' | 'landscape';
}): void {
  const orientation = params.orientation ?? 'landscape';
  const docPdf = new jsPDF({ orientation, unit: 'pt', format: 'a4' });
  const pageWidth = docPdf.internal.pageSize.getWidth();

  // Institutional header band
  docPdf.setFillColor(11, 37, 69);
  docPdf.rect(0, 0, pageWidth, 64, 'F');

  docPdf.setTextColor(255, 255, 255);
  docPdf.setFontSize(13);
  docPdf.setFont('helvetica', 'bold');
  docPdf.text(PLATAFORMA_TITULO, 32, 26);

  docPdf.setFontSize(9.5);
  docPdf.setFont('helvetica', 'normal');
  docPdf.text(`${INSTITUCION_NOMBRE} · Ámbito exclusivo: Provincia de ${PROVINCIA_OFICIAL}`, 32, 44);

  const generatedAt = new Date().toLocaleString('es-PE', {
    dateStyle: 'short',
    timeStyle: 'medium',
  });
  docPdf.setFontSize(8.5);
  docPdf.text(`Generado: ${generatedAt}`, pageWidth - 32, 44, { align: 'right' });

  // Report title
  docPdf.setTextColor(15, 30, 51);
  docPdf.setFontSize(12);
  docPdf.setFont('helvetica', 'bold');
  docPdf.text(params.title, 32, 90);

  let startY = 104;
  if (params.subtitle) {
    docPdf.setFontSize(9);
    docPdf.setFont('helvetica', 'normal');
    docPdf.setTextColor(71, 85, 105);
    docPdf.text(params.subtitle, 32, startY);
    startY += 14;
  }
  if (params.filterSummary) {
    docPdf.setFontSize(8.5);
    docPdf.setTextColor(30, 64, 175);
    docPdf.text(`Filtros aplicados: ${params.filterSummary}`, 32, startY, { maxWidth: pageWidth - 64 });
    startY += 18;
  }

  autoTable(docPdf, {
    head: [params.headers],
    body: params.body,
    startY,
    margin: { left: 32, right: 32, bottom: 40 },
    styles: {
      fontSize: 7.5,
      cellPadding: 4,
      textColor: [15, 30, 51],
      lineColor: [221, 228, 236],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [19, 64, 116],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    didDrawPage: (data) => {
      const pageCount = docPdf.getNumberOfPages();
      docPdf.setFontSize(7.5);
      docPdf.setTextColor(100, 116, 139);
      docPdf.text(
        `${PLATAFORMA_TITULO} · Página ${data.pageNumber} de ${pageCount}`,
        pageWidth / 2,
        docPdf.internal.pageSize.getHeight() - 16,
        { align: 'center' }
      );
    },
  });

  const finalName = params.fileName.endsWith('.pdf') ? params.fileName : `${params.fileName}.pdf`;
  docPdf.save(finalName);
}
