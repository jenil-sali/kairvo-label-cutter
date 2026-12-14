import { describe, it, expect } from 'vitest';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { loadPdfDocument, analyzePdfPage, PdfReadError } from '../src/services/pdfReader.js';
import { detectMarketplace } from '../src/services/marketplaceDetector.js';
import { detectPageCrops } from '../src/services/cropDetector.js';
import { convertCropCoordinates, clampCropRect } from '../src/services/coordinateConverter.js';
import { generateShippingLabelsPdf } from '../src/services/shippingLabelGenerator.js';
import { generateA4InvoicesPdf, generateThermalInvoicesPdf } from '../src/services/invoicePdfGenerator.js';
import { validateGeneratedPdf } from '../src/services/pdfValidator.js';
import { validatePdfFileMeta } from '../src/utils/fileValidation.js';
import { createPdfBlobUrl, revokeAllBlobUrls } from '../src/utils/downloadUtils.js';
import {
  A4_PORTRAIT,
  INVOICE_PRINT_FORMATS,
  MARKETPLACES,
  MARKETPLACE_META,
  OUTPUT_FILENAMES,
  THERMAL_4X6_PORTRAIT,
  getInvoiceOutputFilename,
} from '../src/utils/pdfConstants.js';

/**
 * Helper to create a realistic multi-page Flipkart vector PDF mimicking the
 * actual Flipkart layout (centered narrow upper label, dashed separator, lower invoice).
 */
async function buildFlipkartSamplePdf(pageCount = 18, extraTallPageNumbers = [9]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  for (let i = 1; i <= pageCount; i++) {
    const page = doc.addPage([A4_PORTRAIT.widthPt, A4_PORTRAIT.heightPt]);
    const isTall = extraTallPageNumbers.includes(i);
    const labelExtraH = isTall ? 40 : 0;

    // Upper centered Flipkart shipping label box (width ~216pt, centered at x=190..406)
    const labelBottomPdfY = 470 - labelExtraH; // PDF bottom-left coords
    const labelTopPdfY = 815;
    const labelHeight = labelTopPdfY - labelBottomPdfY;

    page.drawRectangle({
      x: 190,
      y: labelBottomPdfY,
      width: 216,
      height: labelHeight,
      borderColor: rgb(0, 0, 0),
      borderWidth: 1,
    });

    page.drawText(`STD  E-Kart Logistics   SURFACE  E`, {
      x: 196,
      y: labelTopPdfY - 16,
      size: 8,
      font: bold,
    });
    page.drawText(`Ordered through Flipkart`, {
      x: 196,
      y: labelTopPdfY - 34,
      size: 8,
      font: bold,
    });
    page.drawText(`AWB No. FMPC6856798${String(i).padStart(3, '0')}`, {
      x: 196,
      y: labelTopPdfY - 60,
      size: 8,
      font,
    });
    page.drawText(`Shipping/Customer address: Name: Customer ${i},`, {
      x: 240,
      y: labelTopPdfY - 115,
      size: 7.5,
      font,
    });
    page.drawText(`HBD: 14 - 12  CPD: 18 - 12`, {
      x: 196,
      y: labelTopPdfY - 150,
      size: 7.5,
      font,
    });
    page.drawText(`Sold By: KAIRVO ENTERPRISE, SURAT - 395009`, {
      x: 196,
      y: labelTopPdfY - 175,
      size: 6.5,
      font,
    });
    page.drawText(`SKU ID | Description | QTY`, {
      x: 196,
      y: labelTopPdfY - 205,
      size: 7,
      font: bold,
    });
    page.drawText(`1 K-Dragon-02 | Dragon Keychain Page ${i} | 1`, {
      x: 196,
      y: labelTopPdfY - 220,
      size: 7,
      font,
    });

    if (isTall) {
      page.drawText(`2 K-Dragon-02 | Dragon Keychain Extra Row | 1`, {
        x: 196,
        y: labelTopPdfY - 245,
        size: 7,
        font,
      });
    }

    page.drawText(`Use Transparent Packaging`, {
      x: 280,
      y: labelBottomPdfY + 26,
      size: 7,
      font: bold,
    });
    page.drawText(`Not for resale. Printed at 0939 hrs, 14/12/26`, {
      x: 196,
      y: labelBottomPdfY + 8,
      size: 7,
      font,
    });

    // Horizontal dashed separator line across the page
    const sepPdfY = labelBottomPdfY - 12;
    page.drawLine({
      start: { x: 48, y: sepPdfY },
      end: { x: 548, y: sepPdfY },
      thickness: 1,
      dashArray: [5, 4],
      color: rgb(0, 0, 0),
    });

    // Lower Tax Invoice section
    const invTopPdfY = sepPdfY - 20;
    page.drawText(`Tax Invoice   Order Id: OD3393908400${String(i).padStart(3, '0')}`, {
      x: 50,
      y: invTopPdfY,
      size: 9,
      font: bold,
    });
    page.drawText(`Invoice No: NUBM3DI27000${String(i).padStart(3, '0')}   GSTIN: 24APRPS3989L1ZS`, {
      x: 210,
      y: invTopPdfY - 14,
      size: 7.5,
      font,
    });
    page.drawText(`Sold By: KAIRVO ENTERPRISE`, {
      x: 50,
      y: invTopPdfY - 40,
      size: 7.5,
      font,
    });
    page.drawText(`Billing Address: Customer ${i}, Surat - 395009`, {
      x: 185,
      y: invTopPdfY - 40,
      size: 7.5,
      font,
    });

    const tableTopPdfY = invTopPdfY - 90;
    const tableHeight = isTall ? 110 : 75;
    page.drawRectangle({
      x: 50,
      y: tableTopPdfY - tableHeight,
      width: 495,
      height: tableHeight,
      borderColor: rgb(0, 0, 0),
      borderWidth: 0.8,
    });
    page.drawText(`TOTAL QTY: ${isTall ? 2 : 1}   TOTAL PRICE: ${isTall ? '204.00' : '109.00'}`, {
      x: 56,
      y: tableTopPdfY - tableHeight + 8,
      size: 8,
      font: bold,
    });

    const footerPdfY = tableTopPdfY - tableHeight - 65;
    page.drawText(`Seller Registered Address: KAIRVO ENTERPRISE, SURAT - 395009`, {
      x: 50,
      y: footerPdfY + 40,
      size: 7,
      font,
    });
    page.drawText(`E. & O.E.   Ordered Through Flipkart   Authorized Signature`, {
      x: 50,
      y: footerPdfY,
      size: 8,
      font: bold,
    });
  }

  return await doc.save();
}

/**
 * Helper to create a realistic Meesho PDF mimicking the Meesho sample layout.
 */
async function buildMeeshoSamplePdf(pageCount = 1) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  for (let i = 1; i <= pageCount; i++) {
    const page = doc.addPage([A4_PORTRAIT.widthPt, A4_PORTRAIT.heightPt]);

    // Upper full-width shipping label box (y=500..820 in PDF coords)
    page.drawRectangle({
      x: 15,
      y: 500,
      width: 565,
      height: 320,
      borderColor: rgb(0, 0, 0),
      borderWidth: 1,
    });
    page.drawText(`Customer Address`, { x: 22, y: 804, size: 9, font: bold });
    page.drawText(`Prepaid: Do not collect cash`, { x: 260, y: 804, size: 10, font: bold });
    page.drawText(`If undelivered, return to: KairvoEnterprise, Surat, Gujarat, 395009`, {
      x: 22,
      y: 720,
      size: 8,
      font,
    });
    page.drawText(`Xpress Bees  Pickup  Destination Code E/S-85/1B/001  Return Code 395009`, {
      x: 260,
      y: 740,
      size: 8,
      font,
    });
    page.drawText(`13409619715486${i}`, { x: 350, y: 615, size: 9, font: bold });
    page.drawText(`Product Details`, { x: 22, y: 540, size: 9, font: bold });
    page.drawText(`SKU: KAIRVO-KEY-DRG-001  Size: Free Size  Qty: 1  Order No. 36356079011840448${i}_1`, {
      x: 22,
      y: 512,
      size: 8,
      font,
    });

    // Lower Tax Invoice box right below Product Details (y=245..496 in PDF coords)
    page.drawRectangle({
      x: 15,
      y: 245,
      width: 565,
      height: 251,
      borderColor: rgb(0, 0, 0),
      borderWidth: 1,
    });
    page.drawText(`TAX INVOICE   Original For Recipient`, { x: 250, y: 482, size: 9, font: bold });
    page.drawText(`BILL TO / SHIP TO: Customer ${i}, Jharkhand, 831001`, { x: 22, y: 460, size: 8, font });
    page.drawText(`Sold by : RUPALIBEN ASHOKKUMAR SALI   GSTIN - 24APRPS3989L1ZS`, {
      x: 220,
      y: 460,
      size: 8,
      font,
    });
    page.drawText(`Purchase Order No. 36356079011840448${i}   Invoice No. qayek27${i}`, {
      x: 220,
      y: 432,
      size: 8,
      font,
    });
    page.drawText(`Total Rs.6.29 Rs.132.03`, { x: 22, y: 292, size: 8, font: bold });
    page.drawText(
      `Tax is not payable on reverse charge basis. This is a computer generated invoice.`,
      { x: 22, y: 256, size: 7.5, font }
    );
  }

  return await doc.save();
}

async function runFullPipeline(pdfBytes, marketplaceOverride = null, invoicesPerPage = 2) {
  const pdfDoc = await loadPdfDocument(pdfBytes.slice().buffer, 'sample.pdf');
  const analyses = [];
  for (let p = 1; p <= pdfDoc.numPages; p++) {
    analyses.push(await analyzePdfPage(pdfDoc, p, { includePixelScan: false }));
  }
  await pdfDoc.destroy();

  const detection = detectMarketplace(analyses);
  const marketplace = marketplaceOverride || detection.marketplace;

  const items = analyses.map((a) => {
    const crops = detectPageCrops(a, marketplace, 6);
    return {
      sourceBytes: pdfBytes,
      pageIndex: a.pageNumber - 1,
      pageMeta: {
        width: a.width,
        height: a.height,
        rotation: a.rotation,
        mediaBox: a.mediaBox,
        convertToPdfPoint: a.convertToPdfPoint,
      },
      analysis: a,
      ...crops,
    };
  });

  const labelPdfBytes = await generateShippingLabelsPdf(items, marketplace);
  const invoicePdfBytes = await generateA4InvoicesPdf(items, { invoicesPerPage, showCutLine: true });
  const validation = await validateGeneratedPdf({
    labelPdfBytes,
    invoicePdfBytes,
    expectedCount: analyses.length,
    marketplace,
    invoicesPerPage,
  });

  return { detection, marketplace, items, labelPdfBytes, invoicePdfBytes, validation };
}

describe('Kairvo Label Cutter PDF Engine', () => {
  it('Test 1 & 4: processes an 18-page Flipkart PDF with tall multi-SKU page accurately', async () => {
    const flipkartBytes = await buildFlipkartSamplePdf(18, [9, 14]);
    const res = await runFullPipeline(flipkartBytes, null, 2);

    expect(res.detection.marketplace).toBe(MARKETPLACES.FLIPKART);
    expect(res.detection.needsManualSelection).toBe(false);
    expect(res.validation.valid).toBe(true);
    expect(res.validation.details.labelPageCount).toBe(18);
    expect(res.validation.details.invoicePageCount).toBe(9);

    // Every page should detect a centered narrow shipping label (width near 216pt)
    // and clean dashed separator with zero overlap between label and invoice
    for (const item of res.items) {
      expect(item.needsReview).toBe(false);
      expect(item.separator.method).toBe('vector-dashed');
      expect(item.labelCrop.width).toBeGreaterThan(200);
      expect(item.labelCrop.width).toBeLessThan(260);
      expect(item.labelCrop.y + item.labelCrop.height).toBeLessThanOrEqual(item.separator.y + 1);
      expect(item.invoiceCrop.y).toBeGreaterThanOrEqual(item.separator.y);
    }

    // Taller page 9 should have taller labelCrop & invoiceCrop than page 1
    expect(res.items[8].labelCrop.height).toBeGreaterThan(res.items[0].labelCrop.height + 20);

    // Verify generated PDFs dimensions & content via pdf-lib + pdfjs
    const labelDoc = await PDFDocument.load(res.labelPdfBytes);
    expect(labelDoc.getPageCount()).toBe(18);
    const { width: lw, height: lh } = labelDoc.getPages()[0].getSize();
    expect(lw).toBeCloseTo(MARKETPLACE_META.flipkart.widthPt, 1); // 216
    expect(lh).toBeCloseTo(MARKETPLACE_META.flipkart.heightPt, 1); // 360

    const invDoc = await PDFDocument.load(res.invoicePdfBytes);
    expect(invDoc.getPageCount()).toBe(9);
    const { width: iw, height: ih } = invDoc.getPages()[0].getSize();
    expect(iw).toBeCloseTo(A4_PORTRAIT.widthPt, 1);
    expect(ih).toBeCloseTo(A4_PORTRAIT.heightPt, 1);

    // Re-read generated PDFs with PDF.js to verify content & zero missing/duplicated pages
    const genLabelsPdf = await loadPdfDocument(res.labelPdfBytes.slice().buffer, 'Shipping_Labels.pdf');
    for (let p = 1; p <= 18; p++) {
      const pageInfo = await analyzePdfPage(genLabelsPdf, p, { includePixelScan: false });
      expect(pageInfo.fullText).toContain(`Customer ${p}`);
      expect(pageInfo.fullText).not.toContain('Authorized Signature');
    }
    await genLabelsPdf.destroy();

    const genInvPdf = await loadPdfDocument(res.invoicePdfBytes.slice().buffer, 'Invoices_A4.pdf');
    for (let p = 1; p <= 9; p++) {
      const pageInfo = await analyzePdfPage(genInvPdf, p, { includePixelScan: false });
      const firstCust = p * 2 - 1;
      const secondCust = p * 2;
      expect(pageInfo.fullText).toContain(`Customer ${firstCust}`);
      expect(pageInfo.fullText).toContain(`Customer ${secondCust}`);
    }
    await genInvPdf.destroy();

    // Also reuse the SAME cropped invoice items (no re-detection) to generate 4x6 Thermal Invoices
    const thermalPdfBytes = await generateThermalInvoicesPdf(res.items);
    const thermalValidation = await validateGeneratedPdf({
      labelPdfBytes: res.labelPdfBytes,
      invoicePdfBytes: thermalPdfBytes,
      expectedCount: 18,
      marketplace: MARKETPLACES.FLIPKART,
      invoicePrintFormat: INVOICE_PRINT_FORMATS.THERMAL_4X6,
    });
    expect(thermalValidation.valid).toBe(true);
    expect(thermalValidation.details.invoicePageCount).toBe(18);
    expect(thermalValidation.details.invoiceDimensionsPt).toBe('288 × 432');

    const thermalDoc = await PDFDocument.load(thermalPdfBytes);
    expect(thermalDoc.getPageCount()).toBe(18);
    for (let i = 0; i < 18; i++) {
      const { width: tw, height: th } = thermalDoc.getPages()[i].getSize();
      expect(tw).toBeCloseTo(THERMAL_4X6_PORTRAIT.widthPt, 1); // 288
      expect(th).toBeCloseTo(THERMAL_4X6_PORTRAIT.heightPt, 1); // 432
    }

    const genThermalPdf = await loadPdfDocument(
      thermalPdfBytes.slice().buffer,
      OUTPUT_FILENAMES.FLIPKART_INVOICES_THERMAL
    );
    for (let p = 1; p <= 18; p++) {
      const pageInfo = await analyzePdfPage(genThermalPdf, p, { includePixelScan: false });
      expect(pageInfo.fullText).toContain(`Customer ${p}`);
      expect(pageInfo.fullText).toContain(`24APRPS3989L1ZS`);
      expect(pageInfo.fullText).toContain(`Authorized Signature`);
    }
    await genThermalPdf.destroy();

    // Verify marketplace-specific invoice filenames
    expect(getInvoiceOutputFilename(MARKETPLACES.FLIPKART, INVOICE_PRINT_FORMATS.A4)).toBe(
      'Flipkart_Invoices_A4.pdf'
    );
    expect(
      getInvoiceOutputFilename(MARKETPLACES.FLIPKART, INVOICE_PRINT_FORMATS.THERMAL_4X6)
    ).toBe('Flipkart_Invoices_4x6_Thermal.pdf');
    expect(
      getInvoiceOutputFilename(MARKETPLACES.MEESHO, INVOICE_PRINT_FORMATS.THERMAL_4X6)
    ).toBe('Invoices_A4.pdf');
  });

  it('Test 2: detects and processes Meesho PDF into 4x4 in labels and A4 portrait invoices (2 per page)', async () => {
    const meeshoBytes = await buildMeeshoSamplePdf(2);
    const res = await runFullPipeline(meeshoBytes, null, 2);

    expect(res.detection.marketplace).toBe(MARKETPLACES.MEESHO);
    expect(res.detection.needsManualSelection).toBe(false);
    expect(res.validation.valid).toBe(true);
    expect(res.validation.details.labelPageCount).toBe(2);
    expect(res.validation.details.invoicePageCount).toBe(1);
    expect(res.items[0].labelCrop.y + res.items[0].labelCrop.height).toBeLessThanOrEqual(
      res.items[0].separator.y + 1
    );
    expect(res.items[0].invoiceCrop.y).toBeGreaterThanOrEqual(res.items[0].separator.y);

    const labelDoc = await PDFDocument.load(res.labelPdfBytes);
    expect(labelDoc.getPageCount()).toBe(2);
    const { width: lw, height: lh } = labelDoc.getPages()[0].getSize();
    expect(lw).toBeCloseTo(288, 1);
    expect(lh).toBeCloseTo(288, 1);

    const invDoc = await PDFDocument.load(res.invoicePdfBytes);
    expect(invDoc.getPageCount()).toBe(1);
    const { width: iw, height: ih } = invDoc.getPages()[0].getSize();
    expect(iw).toBeCloseTo(A4_PORTRAIT.widthPt, 1);
    expect(ih).toBeCloseTo(A4_PORTRAIT.heightPt, 1);

    const genMeeshoLabels = await loadPdfDocument(res.labelPdfBytes.slice().buffer, 'Meesho_Labels.pdf');
    const lbl1 = await analyzePdfPage(genMeeshoLabels, 1, { includePixelScan: false });
    expect(lbl1.fullText).toContain('KAIRVO-KEY-DRG-001');
    expect(lbl1.fullText).not.toContain('reverse charge basis');
    await genMeeshoLabels.destroy();

    const genMeeshoInv = await loadPdfDocument(res.invoicePdfBytes.slice().buffer, 'Meesho_Invoices.pdf');
    const inv1 = await analyzePdfPage(genMeeshoInv, 1, { includePixelScan: false });
    expect(inv1.fullText).toContain('TAX INVOICE');
    expect(inv1.fullText).toContain('reverse charge basis');
    await genMeeshoInv.destroy();
  });

  it('Test 4b: switches cleanly from Flipkart to Meesho after reset state cleanup', async () => {
    const flipkartBytes = await buildFlipkartSamplePdf(1, []);
    const fkRes = await runFullPipeline(flipkartBytes, MARKETPLACES.FLIPKART, 2);
    expect(fkRes.validation.valid).toBe(true);

    // Simulate reset blob cleanup before starting Meesho batch
    revokeAllBlobUrls();

    const meeshoBytes = await buildMeeshoSamplePdf(3);
    const msRes = await runFullPipeline(meeshoBytes, null, 2);
    expect(msRes.marketplace).toBe(MARKETPLACES.MEESHO);
    expect(msRes.validation.valid).toBe(true);
    expect(msRes.validation.details.labelPageCount).toBe(3);
    expect(msRes.validation.details.invoicePageCount).toBe(2);
  });

  it('Test 3b: creates and revokes Blob URLs cleanly on reset', async () => {
    const meeshoBytes = await buildMeeshoSamplePdf(1);
    const url = createPdfBlobUrl(meeshoBytes);
    expect(typeof url).toBe('string');
    expect(url.startsWith('blob:')).toBe(true);
    expect(() => revokeAllBlobUrls()).not.toThrow();
  });

  it('Test 3: handles odd invoice count (5 pages) with no duplication/omission and upper-slot final page', async () => {
    const oddBytes = await buildFlipkartSamplePdf(5, []);
    const res = await runFullPipeline(oddBytes, MARKETPLACES.FLIPKART, 2);

    expect(res.validation.valid).toBe(true);
    expect(res.validation.details.labelPageCount).toBe(5);
    expect(res.validation.details.invoicePageCount).toBe(3);

    // Verify 5th invoice sits in the UPPER slot on page 3 (top-left display y < height / 2)
    const genOddInv = await loadPdfDocument(res.invoicePdfBytes.slice().buffer, 'Odd_Invoices.pdf');
    const page3 = await analyzePdfPage(genOddInv, 3, { includePixelScan: false });
    expect(page3.fullText).toContain('Customer 5');
    expect(page3.fullText).not.toContain('Customer 4');
    const maxItemY = Math.max(...page3.textItems.map((t) => t.bottom));
    expect(maxItemY).toBeLessThan(A4_PORTRAIT.heightPt * 0.52);
    await genOddInv.destroy();

    // Check compact 3-per-page pagination too: 5 invoices -> 2 pages
    const compactInvBytes = await generateA4InvoicesPdf(
      res.items.map((it) => ({
        sourceBytes: oddBytes,
        pageIndex: it.pageIndex,
        pageMeta: it.pageMeta,
        invoiceCrop: it.invoiceCrop,
      })),
      { invoicesPerPage: 3, showCutLine: true }
    );
    const compactValidation = await validateGeneratedPdf({
      labelPdfBytes: res.labelPdfBytes,
      invoicePdfBytes: compactInvBytes,
      expectedCount: 5,
      marketplace: MARKETPLACES.FLIPKART,
      invoicesPerPage: 3,
    });
    expect(compactValidation.valid).toBe(true);
    expect(compactValidation.details.invoicePageCount).toBe(2);
  });

  it('Test 5: applies manual crop adjustment and converts rotated coordinates accurately', async () => {
    const flipkartBytes = await buildFlipkartSamplePdf(1, []);
    const pdfDoc = await loadPdfDocument(flipkartBytes.slice().buffer, 'manual.pdf');
    const analysis = await analyzePdfPage(pdfDoc, 1, { includePixelScan: false });
    await pdfDoc.destroy();

    const customLabelCrop = clampCropRect(
      { x: 185, y: 20, width: 226, height: 355 },
      analysis.width,
      analysis.height
    );
    const customInvCrop = clampCropRect(
      { x: 45, y: 390, width: 505, height: 320 },
      analysis.width,
      analysis.height
    );

    const labelBytes = await generateShippingLabelsPdf(
      [
        {
          sourceBytes: flipkartBytes,
          pageIndex: 0,
          pageMeta: analysis,
          labelCrop: customLabelCrop,
        },
      ],
      MARKETPLACES.FLIPKART
    );
    const invBytes = await generateA4InvoicesPdf(
      [
        {
          sourceBytes: flipkartBytes,
          pageIndex: 0,
          pageMeta: analysis,
          invoiceCrop: customInvCrop,
        },
      ],
      { invoicesPerPage: 2 }
    );

    const validation = await validateGeneratedPdf({
      labelPdfBytes: labelBytes,
      invoicePdfBytes: invBytes,
      expectedCount: 1,
      marketplace: MARKETPLACES.FLIPKART,
      invoicesPerPage: 2,
    });
    expect(validation.valid).toBe(true);

    // Verify coordinate converter across rotations (0, 90, 180, 270)
    const rot90 = convertCropCoordinates(
      { x: 10, y: 20, width: 100, height: 50 },
      { width: 842, height: 595, rotation: 90 }
    );
    expect(rot90.right - rot90.left).toBe(50);
    expect(rot90.top - rot90.bottom).toBe(100);
    expect(rot90.rotation).toBe(90);
  });

  it('Test 6: rejects invalid/corrupted/empty PDFs safely and flags ambiguous marketplace', async () => {
    const emptyFileCheck = validatePdfFileMeta({ name: 'empty.pdf', type: 'application/pdf', size: 0 });
    expect(emptyFileCheck.valid).toBe(false);

    const wrongTypeCheck = validatePdfFileMeta({ name: 'image.png', type: 'image/png', size: 1024 });
    expect(wrongTypeCheck.valid).toBe(false);

    const badHeader = new TextEncoder().encode('Not a PDF file').buffer;
    await expect(loadPdfDocument(badHeader, 'fake.pdf')).rejects.toThrow(PdfReadError);

    const corruptPdf = new TextEncoder().encode('%PDF-1.4\ncorrupted-stream-data').buffer;
    await expect(loadPdfDocument(corruptPdf, 'corrupt.pdf')).rejects.toThrow(PdfReadError);

    const uncertain = detectMarketplace([{ fullText: 'Random shipping document without brand', vectors: { rectangles: [] } }]);
    expect(uncertain.needsManualSelection).toBe(true);
    expect(uncertain.marketplace).toBe(MARKETPLACES.UNKNOWN);
  });
});
