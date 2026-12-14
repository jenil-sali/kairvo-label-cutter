import { PDFDocument } from 'pdf-lib';
import {
  A4_PORTRAIT,
  INVOICE_PRINT_FORMATS,
  MARKETPLACES,
  MARKETPLACE_META,
  THERMAL_4X6_PORTRAIT,
} from '../utils/pdfConstants.js';

const DIMENSION_TOLERANCE_PT = 0.5;

function approxEqual(a, b, tolerance = DIMENSION_TOLERANCE_PT) {
  return Math.abs(a - b) <= tolerance;
}

/**
 * Re-open and validate both generated PDFs before allowing download.
 * - Shipping labels: 3x5 in Portrait (Flipkart) or 4x4 in Square (Meesho).
 * - Invoices:
 *   - Flipkart 4x6 Thermal: 288 x 432 pt Portrait, 1 invoice per page.
 *   - A4 Paper (Flipkart & Meesho): 595.28 x 841.89 pt Portrait, 2 or 3 invoices per page.
 */
export async function validateGeneratedPdf({
  labelPdfBytes,
  invoicePdfBytes,
  expectedCount,
  marketplace,
  invoicesPerPage = 2,
  invoicePrintFormat = INVOICE_PRINT_FORMATS.A4,
}) {
  const errors = [];
  const labelMeta = MARKETPLACE_META[marketplace];
  const isThermalFlipkart =
    marketplace === MARKETPLACES.FLIPKART &&
    invoicePrintFormat === INVOICE_PRINT_FORMATS.THERMAL_4X6;

  if (!labelPdfBytes || labelPdfBytes.byteLength === 0) {
    errors.push('Generated Shipping Labels PDF is empty.');
  }
  if (!invoicePdfBytes || invoicePdfBytes.byteLength === 0) {
    errors.push('Generated Invoices PDF is empty.');
  }
  if (!labelMeta) {
    errors.push(`Unknown marketplace "${marketplace}" during validation.`);
  }

  let labelPageCount = 0;
  let invoicePageCount = 0;
  const expectedInvoicePages = isThermalFlipkart
    ? expectedCount
    : Math.ceil(expectedCount / invoicesPerPage);
  const expectedInvWidth = isThermalFlipkart ? THERMAL_4X6_PORTRAIT.widthPt : A4_PORTRAIT.widthPt;
  const expectedInvHeight = isThermalFlipkart ? THERMAL_4X6_PORTRAIT.heightPt : A4_PORTRAIT.heightPt;

  if (errors.length === 0) {
    try {
      const labelDoc = await PDFDocument.load(labelPdfBytes);
      const labelPages = labelDoc.getPages();
      labelPageCount = labelPages.length;

      if (labelPageCount !== expectedCount) {
        errors.push(
          `Shipping label count mismatch: expected ${expectedCount}, generated ${labelPageCount}.`
        );
      }

      for (let i = 0; i < labelPages.length; i++) {
        const { width, height } = labelPages[i].getSize();
        if (!approxEqual(width, labelMeta.widthPt) || !approxEqual(height, labelMeta.heightPt)) {
          errors.push(
            `Label page ${i + 1} has incorrect dimensions (${width.toFixed(1)}x${height.toFixed(
              1
            )} pt; expected ${labelMeta.widthPt}x${labelMeta.heightPt} pt).`
          );
          break;
        }
      }
    } catch (err) {
      errors.push(`Generated Shipping Labels PDF could not be reopened: ${err.message}`);
    }

    try {
      const invDoc = await PDFDocument.load(invoicePdfBytes);
      const invPages = invDoc.getPages();
      invoicePageCount = invPages.length;

      if (invoicePageCount !== expectedInvoicePages) {
        errors.push(
          isThermalFlipkart
            ? `Thermal invoice page count mismatch: expected ${expectedInvoicePages} pages (1/page), got ${invoicePageCount}.`
            : `Invoice A4 page count mismatch: expected ${expectedInvoicePages} pages for ${expectedCount} invoices (${invoicesPerPage}/page), got ${invoicePageCount}.`
        );
      }

      for (let i = 0; i < invPages.length; i++) {
        const { width, height } = invPages[i].getSize();
        if (
          !approxEqual(width, expectedInvWidth) ||
          !approxEqual(height, expectedInvHeight) ||
          width >= height
        ) {
          errors.push(
            isThermalFlipkart
              ? `Thermal invoice page ${i + 1} is not 4x6 portrait (${width.toFixed(1)}x${height.toFixed(1)} pt; expected 288x432 pt).`
              : `Invoice page ${i + 1} is not A4 portrait (${width.toFixed(1)}x${height.toFixed(1)} pt).`
          );
          break;
        }
      }
    } catch (err) {
      errors.push(`Generated Invoices PDF could not be reopened: ${err.message}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    details: {
      expectedCount,
      labelPageCount,
      invoicePageCount,
      expectedInvoicePages,
      invoicePrintFormat: isThermalFlipkart ? INVOICE_PRINT_FORMATS.THERMAL_4X6 : INVOICE_PRINT_FORMATS.A4,
      labelDimensionsPt: labelMeta ? `${labelMeta.widthPt} × ${labelMeta.heightPt}` : '-',
      invoiceDimensionsPt: `${expectedInvWidth} × ${expectedInvHeight}`,
    },
  };
}
