import * as pdfjsLib from 'pdfjs-dist';
import { hasPdfMagicHeader } from '../utils/fileValidation.js';

// Configure PDF.js worker cleanly for Vite browser builds.
// In Node/Vitest environments where window/Worker is absent, skip browser worker URL.
let workerConfigured = false;
export async function ensurePdfWorkerConfigured() {
  if (workerConfigured) return;
  if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
    try {
      const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
      if (workerModule?.default) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
      }
    } catch {
      // Fallback for non-Vite bundlers
    }
  }
  workerConfigured = true;
}

export class PdfReadError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'PdfReadError';
    this.code = code;
  }
}

/**
 * Load a PDF from an ArrayBuffer using PDF.js with clear error messages for
 * invalid, corrupted, or password-protected PDFs.
 */
export async function loadPdfDocument(arrayBuffer, filename = 'document.pdf') {
  await ensurePdfWorkerConfigured();

  const bytes = new Uint8Array(arrayBuffer);
  if (!hasPdfMagicHeader(bytes)) {
    throw new PdfReadError(
      'INVALID_PDF',
      `"${filename}" does not appear to be a valid PDF file (missing %PDF header).`
    );
  }

  try {
    const loadingTask = pdfjsLib.getDocument({
      data: bytes.slice(), // Copy so PDF.js worker transfer does not detach caller's buffer
      verbosity: 0,
      disableFontFace: typeof document === 'undefined',
      useSystemFonts: true,
    });

    const pdfDoc = await loadingTask.promise;
    if (!pdfDoc || pdfDoc.numPages < 1) {
      throw new PdfReadError('EMPTY_PDF', `"${filename}" contains no pages.`);
    }
    return pdfDoc;
  } catch (err) {
    if (err instanceof PdfReadError) throw err;
    const name = err?.name || '';
    const msg = (err?.message || '').toLowerCase();

    if (name === 'PasswordException' || msg.includes('password')) {
      throw new PdfReadError(
        'PASSWORD_PROTECTED',
        `"${filename}" is password-protected. Please unlock or decrypt the PDF before uploading.`
      );
    }

    throw new PdfReadError(
      'CORRUPTED_PDF',
      `"${filename}" could not be parsed (corrupted or unsupported PDF structure).`
    );
  }
}

/**
 * Extract bounding boxes of text items in Display Top-Left PDF points.
 */
function extractTextItems(textContent, viewport) {
  const items = [];
  for (const item of textContent.items || []) {
    if (!item || typeof item.str !== 'string') continue;
    const trimmed = item.str.trim();
    if (!trimmed) continue;

    const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
    const x0 = tx[4];
    const y0 = tx[5];

    const lenX = Math.hypot(tx[0], tx[1]) || 1;
    const bx = tx[0] / lenX;
    const by = tx[1] / lenX;

    const lenY = Math.hypot(tx[2], tx[3]) || 1;
    const ax = tx[2] / lenY;
    const ay = tx[3] / lenY;

    const w = Math.max(1, item.width || lenX * trimmed.length * 0.5);
    const h = Math.max(4, item.height || lenY || 8);

    // Four corners of text run (add tiny descender margin)
    const descender = h * 0.2;
    const p0x = x0 - ax * descender;
    const p0y = y0 - ay * descender;
    const p1x = p0x + bx * w;
    const p1y = p0y + by * w;
    const p2x = x0 + ax * h;
    const p2y = y0 + ay * h;
    const p3x = p2x + bx * w;
    const p3y = p2y + by * w;

    const minX = Math.min(p0x, p1x, p2x, p3x);
    const maxX = Math.max(p0x, p1x, p2x, p3x);
    const minY = Math.min(p0y, p1y, p2y, p3y);
    const maxY = Math.max(p0y, p1y, p2y, p3y);

    items.push({
      str: item.str,
      x: minX,
      y: minY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
      right: maxX,
      bottom: maxY,
    });
  }
  return items;
}

/**
 * Multiply two 2D affine matrices [a, b, c, d, e, f].
 */
function multiplyMatrix(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyPoint(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/**
 * Inspect PDF.js operator list to extract horizontal vector lines and vector rectangles
 * in Display Top-Left PDF points. Helps locate borders & dashed separators precisely.
 */
function extractVectorPrimitives(opList, viewport) {
  const OPS = pdfjsLib.OPS;
  const horizontalLines = [];
  const rectangles = [];

  let ctm = [...viewport.transform];
  const stack = [];
  let dashActive = false;

  const processSubpath = (ops, args, isDashed) => {
    let curX = 0;
    let curY = 0;
    let i = 0;
    let aIdx = 0;

    while (i < ops.length) {
      const subOp = ops[i++];
      if (subOp === OPS.moveTo) {
        curX = args[aIdx++];
        curY = args[aIdx++];
      } else if (subOp === OPS.lineTo) {
        const nx = args[aIdx++];
        const ny = args[aIdx++];
        const [x1, y1] = applyPoint(ctm, curX, curY);
        const [x2, y2] = applyPoint(ctm, nx, ny);
        if (Math.abs(y1 - y2) <= 2.0 && Math.abs(x2 - x1) >= 20) {
          horizontalLines.push({
            x1: Math.min(x1, x2),
            x2: Math.max(x1, x2),
            y: (y1 + y2) / 2,
            length: Math.abs(x2 - x1),
            isDashed,
          });
        }
        curX = nx;
        curY = ny;
      } else if (subOp === OPS.curveTo) {
        aIdx += 4;
        curX = args[aIdx++];
        curY = args[aIdx++];
      } else if (subOp === OPS.curveTo2 || subOp === OPS.curveTo3) {
        aIdx += 2;
        curX = args[aIdx++];
        curY = args[aIdx++];
      } else if (subOp === OPS.rectangle) {
        const rx = args[aIdx++];
        const ry = args[aIdx++];
        const rw = args[aIdx++];
        const rh = args[aIdx++];
        const [px1, py1] = applyPoint(ctm, rx, ry);
        const [px2, py2] = applyPoint(ctm, rx + rw, ry + rh);
        const minX = Math.min(px1, px2);
        const maxX = Math.max(px1, px2);
        const minY = Math.min(py1, py2);
        const maxY = Math.max(py1, py2);
        const width = maxX - minX;
        const height = maxY - minY;

        if (width >= 20 && height <= 3.5) {
          horizontalLines.push({
            x1: minX,
            x2: maxX,
            y: (minY + maxY) / 2,
            length: width,
            isDashed,
          });
        } else if (width >= 25 && height >= 12) {
          rectangles.push({
            x: minX,
            y: minY,
            width,
            height,
            right: maxX,
            bottom: maxY,
          });
        }
      }
    }
  };

  let pendingPathOps = [];
  let pendingPathArgs = [];

  const fnArray = opList.fnArray || [];
  const argsArray = opList.argsArray || [];

  for (let i = 0; i < fnArray.length; i++) {
    const fn = fnArray[i];
    const args = argsArray[i];

    if (fn === OPS.save) {
      stack.push({ ctm: [...ctm], dashActive });
    } else if (fn === OPS.restore) {
      const prev = stack.pop();
      if (prev) {
        ctm = prev.ctm;
        dashActive = prev.dashActive;
      }
    } else if (fn === OPS.transform) {
      ctm = multiplyMatrix(ctm, args);
    } else if (fn === OPS.setDash) {
      const pattern = args?.[0];
      dashActive = Array.isArray(pattern) && pattern.length > 0;
    } else if (fn === OPS.constructPath) {
      // pdfjs v4: args = [opsArray, argsArray, minMax] or single op
      if (Array.isArray(args?.[0])) {
        processSubpath(args[0], args[1] || [], dashActive);
      } else if (typeof args?.[0] === 'number') {
        processSubpath([args[0]], args[1] || [], dashActive);
      }
    } else if (fn === OPS.moveTo) {
      pendingPathOps.push(OPS.moveTo);
      pendingPathArgs.push(args[0], args[1]);
    } else if (fn === OPS.lineTo) {
      pendingPathOps.push(OPS.lineTo);
      pendingPathArgs.push(args[0], args[1]);
    } else if (fn === OPS.rectangle) {
      pendingPathOps.push(OPS.rectangle);
      pendingPathArgs.push(args[0], args[1], args[2], args[3]);
    } else if (
      fn === OPS.stroke ||
      fn === OPS.closeStroke ||
      fn === OPS.fill ||
      fn === OPS.eoFill ||
      fn === OPS.fillStroke ||
      fn === OPS.eoFillStroke ||
      fn === OPS.closeFillStroke ||
      fn === OPS.closeEOFillStroke
    ) {
      if (pendingPathOps.length > 0) {
        processSubpath(pendingPathOps, pendingPathArgs, dashActive);
        pendingPathOps = [];
        pendingPathArgs = [];
      }
    } else if (fn === OPS.endPath) {
      pendingPathOps = [];
      pendingPathArgs = [];
    }
  }

  return { horizontalLines, rectangles };
}

/**
 * Render a PDF page onto an HTMLCanvasElement (browser only) and compute
 * row/column pixel ink projections for visual boundary and dashed-line detection.
 */
export async function renderPageAndScanPixels(page, renderScale = 1.5) {
  if (typeof document === 'undefined') {
    return { dataUrl: null, pixelScan: null };
  }

  const viewport = page.getViewport({ scale: renderScale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { dataUrl: null, pixelScan: null };

  // White background so alpha-transparent regions don't look black
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport }).promise;

  // Analyze pixels at 1.0x or renderScale and map back to PDF display points
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const w = canvas.width;
  const h = canvas.height;
  const rowCounts = new Int32Array(h);
  const rowTransitions = new Int32Array(h);
  const rowMinX = new Int32Array(h).fill(w);
  const rowMaxX = new Int32Array(h).fill(-1);

  for (let y = 0; y < h; y++) {
    let prevDark = false;
    const rowOffset = y * w * 4;
    for (let x = 0; x < w; x++) {
      const idx = rowOffset + x * 4;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const isDark = r < 235 || g < 235 || b < 235;
      if (isDark) {
        rowCounts[y]++;
        if (x < rowMinX[y]) rowMinX[y] = x;
        if (x > rowMaxX[y]) rowMaxX[y] = x;
      }
      if (isDark !== prevDark) {
        rowTransitions[y]++;
        prevDark = isDark;
      }
    }
  }

  const dataUrl = canvas.toDataURL('image/png');
  // Release canvas memory promptly
  canvas.width = 0;
  canvas.height = 0;

  return {
    dataUrl,
    pixelScan: {
      scale: renderScale,
      widthPx: w,
      heightPx: h,
      rowCounts,
      rowTransitions,
      rowMinX,
      rowMaxX,
    },
  };
}

/**
 * Render a specific page to a preview data URL at the requested width/scale.
 */
export async function renderPdfPagePreview(pdfDoc, pageNumber, scale = 1.5) {
  const page = await pdfDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport }).promise;
  const url = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return url;
}

/**
 * Analyze a single PDF page: geometry, text items, vector lines/rects, and optional pixel scan.
 */
export async function analyzePdfPage(pdfDoc, pageNumber, options = {}) {
  const { includePixelScan = true, previewScale = 1.5 } = options;
  const page = await pdfDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const rotation = page.rotate || 0;

  const [textContent, opList] = await Promise.all([
    page.getTextContent(),
    page.getOperatorList().catch(() => ({ fnArray: [], argsArray: [] })),
  ]);

  const textItems = extractTextItems(textContent, viewport);
  const fullText = textItems.map((t) => t.str).join(' ');
  const vectors = extractVectorPrimitives(opList, viewport);

  let previewDataUrl = null;
  let pixelScan = null;
  if (includePixelScan && typeof document !== 'undefined') {
    const rendered = await renderPageAndScanPixels(page, previewScale);
    previewDataUrl = rendered.dataUrl;
    pixelScan = rendered.pixelScan;
  }

  return {
    pageNumber,
    width: viewport.width,
    height: viewport.height,
    rotation,
    mediaBox: page.view,
    convertToPdfPoint: (x, y) => viewport.convertToPdfPoint(x, y),
    textItems,
    fullText,
    vectors,
    previewDataUrl,
    pixelScan,
  };
}
