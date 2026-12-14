import { PDFDocument, rgb } from 'pdf-lib';
import {
  A4_PORTRAIT,
  INVOICE_LAYOUT_OPTIONS,
  THERMAL_4X6_PORTRAIT,
} from '../utils/pdfConstants.js';
import { convertCropCoordinates, drawEmbeddedCrop, fitRectContain } from './coordinateConverter.js';

/**
 * Generate an A4 Portrait Invoices PDF with 2 (default) or 3 (compact) invoices per page.
 * Preserves aspect ratio, never crops invoice content, and places odd final invoices
 * in the upper slot on the last page.
 *
 * @param {Array<{sourceBytes: Uint8Array, pageIndex: number, pageMeta: object, invoiceCrop: object}>} items
 * @param {object} [options]
 * @param {2|3} [options.invoicesPerPage=2]
 * @param {boolean} [options.showCutLine=true]
 * @param {number} [options.outerMarginPt=18]
 * @param {number} [options.slotGapPt=14]
 * @param {(progress: {current: number, total: number}) => void} [onProgress]
 * @returns {Promise<Uint8Array>}
 */
export async function generateA4InvoicesPdf(items, options = {}, onProgress) {
  const {
    invoicesPerPage = INVOICE_LAYOUT_OPTIONS.TWO_PER_PAGE,
    showCutLine = true,
    outerMarginPt = 18,
    slotGapPt = 14,
  } = options;

  if (![2, 3].includes(invoicesPerPage)) {
    throw new Error(`Invalid invoicesPerPage (${invoicesPerPage}). Expected 2 or 3.`);
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('No invoice items provided.');
  }

  const outDoc = await PDFDocument.create();
  outDoc.setTitle('Kairvo Label Cutter - Tax Invoices (A4)');
  outDoc.setProducer('Kairvo Label Cutter');

  const sourceDocCache = new Map();

  const pageW = A4_PORTRAIT.widthPt;
  const pageH = A4_PORTRAIT.heightPt;
  const usableW = pageW - outerMarginPt * 2;
  const usableH = pageH - outerMarginPt * 2 - (invoicesPerPage - 1) * slotGapPt;
  const slotHeight = usableH / invoicesPerPage;

  let currentPage = null;

  for (let i = 0; i < items.length; i++) {
    const slotIndex = i % invoicesPerPage;
    if (slotIndex === 0) {
      currentPage = outDoc.addPage([pageW, pageH]);
    }

    const item = items[i];
    let srcDoc = sourceDocCache.get(item.sourceBytes);
    if (!srcDoc) {
      srcDoc = await PDFDocument.load(item.sourceBytes, { ignoreEncryption: false });
      sourceDocCache.set(item.sourceBytes, srcDoc);
    }

    const srcPage = srcDoc.getPages()[item.pageIndex];
    if (!srcPage) {
      throw new Error(`Source page ${item.pageIndex + 1} not found during invoice generation.`);
    }

    const rawBox = convertCropCoordinates(item.invoiceCrop, item.pageMeta);
    const embeddedPage = await outDoc.embedPage(srcPage, {
      left: rawBox.left,
      bottom: rawBox.bottom,
      right: rawBox.right,
      top: rawBox.top,
    });

    // Slot 0 is always at the top of the A4 portrait page
    const slotBottomY =
      pageH - outerMarginPt - (slotIndex + 1) * slotHeight - slotIndex * slotGapPt;

    const targetRect = fitRectContain(
      rawBox.displayWidth,
      rawBox.displayHeight,
      outerMarginPt,
      slotBottomY,
      usableW,
      slotHeight,
      4
    );

    drawEmbeddedCrop(currentPage, embeddedPage, targetRect, rawBox.rotation);

    // Draw subtle dotted cut line above slots 1..N-1 when another invoice occupies that slot
    if (showCutLine && slotIndex > 0) {
      const cutLineY = slotBottomY + slotHeight + slotGapPt / 2;
      currentPage.drawLine({
        start: { x: outerMarginPt, y: cutLineY },
        end: { x: pageW - outerMarginPt, y: cutLineY },
        thickness: 0.6,
        color: rgb(0.72, 0.75, 0.8),
        dashArray: [4, 4],
      });
    }

    if (typeof onProgress === 'function') {
      onProgress({ current: i + 1, total: items.length });
    }
  }

  return await outDoc.save();
}

/**
 * Generate a 4x6 inch Portrait Thermal Printer PDF (288 x 432 pt) with exactly
 * 1 cropped invoice per page. Scales proportionally with contain behavior,
 * centers on the thermal roll page with sensible margins, and preserves vector clarity.
 *
 * @param {Array<{sourceBytes: Uint8Array, pageIndex: number, pageMeta: object, invoiceCrop: object}>} items
 * @param {object} [options]
 * @param {number} [options.marginPt=8]
 * @param {(progress: {current: number, total: number}) => void} [onProgress]
 * @returns {Promise<Uint8Array>}
 */
export async function generateThermalInvoicesPdf(items, options = {}, onProgress) {
  const { marginPt = THERMAL_4X6_PORTRAIT.marginPt } = options;

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('No invoice items provided.');
  }

  const outDoc = await PDFDocument.create();
  outDoc.setTitle('Kairvo Label Cutter - Flipkart Tax Invoices (4x6 Thermal)');
  outDoc.setProducer('Kairvo Label Cutter');

  const sourceDocCache = new Map();
  const pageW = THERMAL_4X6_PORTRAIT.widthPt; // 288 pt (4 in)
  const pageH = THERMAL_4X6_PORTRAIT.heightPt; // 432 pt (6 in)

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    let srcDoc = sourceDocCache.get(item.sourceBytes);
    if (!srcDoc) {
      srcDoc = await PDFDocument.load(item.sourceBytes, { ignoreEncryption: false });
      sourceDocCache.set(item.sourceBytes, srcDoc);
    }

    const srcPage = srcDoc.getPages()[item.pageIndex];
    if (!srcPage) {
      throw new Error(`Source page ${item.pageIndex + 1} not found during thermal invoice generation.`);
    }

    const rawBox = convertCropCoordinates(item.invoiceCrop, item.pageMeta);
    const embeddedPage = await outDoc.embedPage(srcPage, {
      left: rawBox.left,
      bottom: rawBox.bottom,
      right: rawBox.right,
      top: rawBox.top,
    });

    const outPage = outDoc.addPage([pageW, pageH]);
    const targetRect = fitRectContain(
      rawBox.displayWidth,
      rawBox.displayHeight,
      0,
      0,
      pageW,
      pageH,
      marginPt
    );

    drawEmbeddedCrop(outPage, embeddedPage, targetRect, rawBox.rotation);

    if (typeof onProgress === 'function') {
      onProgress({ current: i + 1, total: items.length });
    }
  }

  return await outDoc.save();
}
