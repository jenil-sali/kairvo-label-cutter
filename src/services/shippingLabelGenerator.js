import { PDFDocument } from 'pdf-lib';
import { MARKETPLACE_META } from '../utils/pdfConstants.js';
import { convertCropCoordinates, drawEmbeddedCrop, fitRectContain } from './coordinateConverter.js';

/**
 * Generate a printer-ready Shipping Labels PDF at exact marketplace physical dimensions.
 * - Flipkart: 3 x 5 inches (216 x 360 pt), Portrait
 * - Meesho: 4 x 4 inches (288 x 288 pt), Square
 *
 * Preserves vector content via pdf-lib embedPage and maintains aspect ratio (contain).
 *
 * @param {Array<{sourceBytes: Uint8Array, pageIndex: number, pageMeta: object, labelCrop: object}>} items
 * @param {'flipkart'|'meesho'} marketplace
 * @param {(progress: {current: number, total: number}) => void} [onProgress]
 * @returns {Promise<Uint8Array>}
 */
export async function generateShippingLabelsPdf(items, marketplace, onProgress) {
  const config = MARKETPLACE_META[marketplace];
  if (!config) {
    throw new Error(`Unsupported marketplace "${marketplace}" for shipping label generation.`);
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('No shipping label items provided.');
  }

  const outDoc = await PDFDocument.create();
  outDoc.setTitle('Kairvo Label Cutter - Shipping Labels');
  outDoc.setProducer('Kairvo Label Cutter');

  // Cache parsed source PDFDocuments by Uint8Array reference to avoid re-parsing per page
  const sourceDocCache = new Map();

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    let srcDoc = sourceDocCache.get(item.sourceBytes);
    if (!srcDoc) {
      srcDoc = await PDFDocument.load(item.sourceBytes, { ignoreEncryption: false });
      sourceDocCache.set(item.sourceBytes, srcDoc);
    }

    const srcPages = srcDoc.getPages();
    const srcPage = srcPages[item.pageIndex];
    if (!srcPage) {
      throw new Error(`Source page ${item.pageIndex + 1} not found during label generation.`);
    }

    const rawBox = convertCropCoordinates(item.labelCrop, item.pageMeta);
    const embeddedPage = await outDoc.embedPage(srcPage, {
      left: rawBox.left,
      bottom: rawBox.bottom,
      right: rawBox.right,
      top: rawBox.top,
    });

    const outPage = outDoc.addPage([config.widthPt, config.heightPt]);
    const targetRect = fitRectContain(
      rawBox.displayWidth,
      rawBox.displayHeight,
      0,
      0,
      config.widthPt,
      config.heightPt,
      config.marginPt
    );

    drawEmbeddedCrop(outPage, embeddedPage, targetRect, rawBox.rotation);

    if (typeof onProgress === 'function') {
      onProgress({ current: i + 1, total: items.length });
    }
  }

  return await outDoc.save();
}
