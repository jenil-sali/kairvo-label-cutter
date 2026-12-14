import { MARKETPLACES, MIN_CROP_SIZE_PT } from '../utils/pdfConstants.js';
import { clampCropRect } from './coordinateConverter.js';

const INVOICE_TOP_PATTERNS = [
  /^tax\s*invoice$/i,
  /\btax\s+invoice\b/i,
  /\boriginal\s+for\s+recipient\b/i,
  /\bbill\s+to\s*\/\s*ship\s+to\b/i,
  /\border\s+id\s*:/i,
];

const LABEL_BOTTOM_PATTERNS = [
  /\bnot\s+for\s+resale\b/i,
  /\bprinted\s+at\s+\d{3,4}\s*hrs\b/i,
  /\buse\s+transparent\s+packaging\b/i,
  /\bsku\s+id\b/i,
  /\bproduct\s+details\b/i,
  /\bfmp[cp]\d{6,}/i,
];

const INVOICE_REQUIRED_SIGNALS = [
  /\btax\s+invoice\b/i,
  /\bgstin\b/i,
  /\btotal\b/i,
  /\binvoice\s+no\b/i,
  /\bsold\s+by\b/i,
];

const LABEL_REQUIRED_SIGNALS = [
  /\b(shipping\/customer\s+address|customer\s+address|ship\s+to)\b/i,
  /\b(awb|fmp|tracking|pickup|sku|order\s+no)\b/i,
];


/**
 * Scan pixelScan row densities/transitions for horizontal lines (solid or dashed)
 * within [minY, maxY] PDF points.
 */
function findPixelHorizontalLines(pixelScan, pageWidth, minY, maxY) {
  if (!pixelScan) return [];
  const { scale, widthPx, heightPx, rowCounts, rowTransitions, rowMinX, rowMaxX } = pixelScan;
  const startRow = Math.max(0, Math.floor(minY * scale));
  const endRow = Math.min(heightPx - 1, Math.ceil(maxY * scale));

  const candidates = [];
  for (let r = startRow; r <= endRow; r++) {
    const spanPx = rowMaxX[r] >= rowMinX[r] ? rowMaxX[r] - rowMinX[r] : 0;
    const spanRatio = spanPx / widthPx;
    const densityRatio = rowCounts[r] / Math.max(1, spanPx);
    const transitions = rowTransitions[r];

    // Solid horizontal rule: wide span, high ink density across the span
    const isSolidLine = spanRatio >= 0.45 && densityRatio >= 0.65 && transitions <= 12;
    // Dashed horizontal rule (Flipkart separator): wide span, many regular dark/light transitions
    const isDashedLine = spanRatio >= 0.5 && transitions >= 20 && densityRatio >= 0.15 && densityRatio <= 0.78;

    if (isSolidLine || isDashedLine) {
      candidates.push({
        y: r / scale,
        spanRatio,
        isDashed: isDashedLine,
        score: (isDashedLine ? 35 : 22) + spanRatio * 20,
      });
    }
  }

  // Merge adjacent rows within 3pt
  const merged = [];
  for (const c of candidates) {
    const last = merged[merged.length - 1];
    if (last && Math.abs(c.y - last.y) <= 3) {
      if (c.score > last.score) {
        merged[merged.length - 1] = c;
      }
    } else {
      merged.push(c);
    }
  }
  return merged;
}

/**
 * Locate the horizontal separator between the upper shipping label and lower invoice.
 * Combines text anchors, vector lines, pixel horizontal lines, and whitespace valley analysis.
 */
export function detectSeparatorLine(pageAnalysis, marketplace = MARKETPLACES.AUTO) {
  const { width: pageW, height: pageH, textItems = [], vectors = {}, pixelScan } = pageAnalysis;
  const minBandY = pageH * 0.25;
  const maxBandY = pageH * 0.78;

  // 1. Find highest invoice header text anchor
  let invoiceTopY = null;
  for (const item of textItems) {
    if (item.y < minBandY || item.y > maxBandY) continue;
    if (INVOICE_TOP_PATTERNS.some((re) => re.test(item.str))) {
      if (invoiceTopY === null || item.y < invoiceTopY) {
        invoiceTopY = item.y;
      }
    }
  }

  // Fallback invoice header search: look for "Tax" + "Invoice" nearby or "GSTIN"
  if (invoiceTopY === null) {
    for (const item of textItems) {
      if (item.y < minBandY || item.y > maxBandY) continue;
      if (/\b(invoice\s*no|bill\s*to|gstin)\b/i.test(item.str)) {
        if (invoiceTopY === null || item.y < invoiceTopY) {
          invoiceTopY = item.y - 6;
        }
      }
    }
  }

  // 2. Find lowest shipping-label text anchor above invoiceTopY (or in upper 65%)
  const labelUpperLimit = invoiceTopY !== null ? invoiceTopY - 2 : pageH * 0.68;
  let labelBottomY = null;
  for (const item of textItems) {
    if (item.bottom > labelUpperLimit || item.y < pageH * 0.08) continue;
    if (LABEL_BOTTOM_PATTERNS.some((re) => re.test(item.str))) {
      if (labelBottomY === null || item.bottom > labelBottomY) {
        labelBottomY = item.bottom;
      }
    }
  }
  // If no specific bottom anchor matched, take lowest text above invoiceTopY
  if (labelBottomY === null && invoiceTopY !== null) {
    for (const item of textItems) {
      if (item.bottom <= invoiceTopY - 2 && item.bottom > pageH * 0.2) {
        if (labelBottomY === null || item.bottom > labelBottomY) {
          labelBottomY = item.bottom;
        }
      }
    }
  }

  // 3. Evaluate vector horizontal lines in the separator search window
  const searchMinY = labelBottomY !== null ? labelBottomY - 8 : minBandY;
  const searchMaxY = invoiceTopY !== null ? invoiceTopY + 6 : maxBandY;

  const vectorCandidates = (vectors.horizontalLines || [])
    .filter((l) => l.y >= minBandY && l.y <= maxBandY && l.length >= pageW * 0.42)
    .map((line) => {
      let score = line.length / pageW * 25;
      if (line.isDashed) score += 45;
      if (line.y >= searchMinY && line.y <= searchMaxY) score += 35;
      if (invoiceTopY !== null && line.y <= invoiceTopY + 2 && line.y >= invoiceTopY - 28) {
        score += 20;
      }
      if (labelBottomY !== null && line.y >= labelBottomY - 4) {
        score += 15;
      }
      return { y: line.y, score, method: line.isDashed ? 'vector-dashed' : 'vector-line' };
    });

  // Also check if Meesho has a bottom border on the upper rectangle right above invoiceTopY
  if (marketplace === MARKETPLACES.MEESHO && vectors.rectangles?.length && invoiceTopY !== null) {
    for (const rect of vectors.rectangles) {
      if (
        rect.width >= pageW * 0.65 &&
        rect.bottom >= searchMinY &&
        rect.bottom <= invoiceTopY + 4
      ) {
        vectorCandidates.push({
          y: rect.bottom,
          score: 82,
          method: 'vector-box-border',
        });
      }
    }
  }

  vectorCandidates.sort((a, b) => b.score - a.score);
  if (vectorCandidates.length > 0 && vectorCandidates[0].score >= 55) {
    return {
      y: Number(vectorCandidates[0].y.toFixed(2)),
      confidence: Math.min(0.98, Number((vectorCandidates[0].score / 100).toFixed(2))),
      method: vectorCandidates[0].method,
      invoiceTopY,
      labelBottomY,
    };
  }

  // 4. Pixel-based horizontal line scan in search window
  const pixelLines = findPixelHorizontalLines(pixelScan, pageW, searchMinY, searchMaxY);
  if (pixelLines.length > 0) {
    pixelLines.sort((a, b) => b.score - a.score);
    const best = pixelLines[0];
    return {
      y: Number(best.y.toFixed(2)),
      confidence: best.isDashed ? 0.9 : 0.82,
      method: best.isDashed ? 'pixel-dashed-line' : 'pixel-solid-line',
      invoiceTopY,
      labelBottomY,
    };
  }

  // 5. Text-anchor midpoint fallback (when separator line is missing/invisible)
  if (labelBottomY !== null && invoiceTopY !== null && invoiceTopY > labelBottomY) {
    const midY = (labelBottomY + invoiceTopY) / 2;
    return {
      y: Number(midY.toFixed(2)),
      confidence: 0.78,
      method: 'text-anchor-gap',
      invoiceTopY,
      labelBottomY,
    };
  }

  // 6. Largest vertical whitespace valley in [0.30*H, 0.72*H]
  const occupied = new Uint8Array(Math.ceil(pageH));
  for (const item of textItems) {
    const y0 = Math.max(0, Math.floor(item.y));
    const y1 = Math.min(occupied.length - 1, Math.ceil(item.bottom));
    for (let y = y0; y <= y1; y++) occupied[y] = 1;
  }
  let bestGapStart = -1;
  let bestGapLen = 0;
  let curStart = -1;
  for (let y = Math.floor(pageH * 0.28); y <= Math.ceil(pageH * 0.72); y++) {
    if (!occupied[y]) {
      if (curStart === -1) curStart = y;
    } else if (curStart !== -1) {
      const len = y - curStart;
      if (len > bestGapLen) {
        bestGapLen = len;
        bestGapStart = curStart;
      }
      curStart = -1;
    }
  }

  if (bestGapLen >= 8 && bestGapStart !== -1) {
    return {
      y: Number((bestGapStart + bestGapLen / 2).toFixed(2)),
      confidence: 0.62,
      method: 'whitespace-valley',
      invoiceTopY,
      labelBottomY,
    };
  }

  // Last-resort fallback (low confidence — triggers manual review flag)
  return {
    y: Number((invoiceTopY !== null ? invoiceTopY - 6 : pageH * 0.48).toFixed(2)),
    confidence: 0.35,
    method: 'fallback-estimate',
    invoiceTopY,
    labelBottomY,
  };
}

/**
 * Compute pixel ink bounding box within a vertical band [yMin, yMax] and optional horizontal guard.
 */
function getPixelInkBounds(pixelScan, yMin, yMax, xGuardMin = 0, xGuardMax = Infinity) {
  if (!pixelScan) return null;
  const { scale, widthPx, heightPx, rowMinX, rowMaxX, rowCounts } = pixelScan;
  const r0 = Math.max(0, Math.ceil(yMin * scale));
  const r1 = Math.min(heightPx - 1, Math.floor(yMax * scale));
  const gx0 = Math.max(0, Math.floor(xGuardMin * scale));
  const gx1 = Math.min(widthPx - 1, Math.ceil(xGuardMax * scale));

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let r = r0; r <= r1; r++) {
    if (rowCounts[r] < 2) continue;
    const rx0 = rowMinX[r];
    const rx1 = rowMaxX[r];
    if (rx1 < gx0 || rx0 > gx1) continue;

    const clampedX0 = Math.max(rx0, gx0);
    const clampedX1 = Math.min(rx1, gx1);
    if (clampedX1 <= clampedX0) continue;

    if (clampedX0 < minX) minX = clampedX0;
    if (clampedX1 > maxX) maxX = clampedX1;
    if (r < minY) minY = r;
    if (r > maxY) maxY = r;
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;

  return {
    minX: minX / scale,
    minY: minY / scale,
    maxX: maxX / scale,
    maxY: (maxY + 1) / scale,
  };
}

function expandBounds(bounds, x0, y0, x1, y1) {
  return {
    minX: Math.min(bounds.minX, x0),
    minY: Math.min(bounds.minY, y0),
    maxX: Math.max(bounds.maxX, x1),
    maxY: Math.max(bounds.maxY, y1),
  };
}

/**
 * Detect upper shipping label bounding box in Display Top-Left PDF points.
 */
export function detectShippingLabelBounds(
  pageAnalysis,
  marketplace,
  separator,
  paddingPt = 6
) {
  const { width: pageW, height: pageH, textItems = [], vectors = {}, pixelScan } = pageAnalysis;
  const upperLimitY = Math.max(MIN_CROP_SIZE_PT, separator.y - 1);

  // Collect text items belonging to the shipping label (above separator)
  const labelTexts = textItems.filter(
    (t) => t.y < upperLimitY - 2 && t.bottom <= separator.y + 4
  );

  let bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const t of labelTexts) {
    bounds = expandBounds(bounds, t.x, t.y, t.right, t.bottom);
  }

  // Include vector rectangles/lines that belong to the label box
  const labelRects = (vectors.rectangles || []).filter(
    (r) =>
      r.y < upperLimitY - 10 &&
      r.bottom <= separator.y + 8 &&
      r.width >= 30 &&
      r.height >= 15 &&
      !(r.width > pageW * 0.97 && r.height > pageH * 0.95)
  );

  // For Flipkart, check if there's a distinct centered shipping label outer box
  if (marketplace === MARKETPLACES.FLIPKART) {
    const centeredBoxes = labelRects.filter((r) => {
      const cx = r.x + r.width / 2;
      return r.width >= pageW * 0.25 && r.width <= pageW * 0.65 && Math.abs(cx - pageW / 2) <= pageW * 0.15;
    });
    if (centeredBoxes.length > 0) {
      for (const r of centeredBoxes) {
        bounds = expandBounds(bounds, r.x, r.y, r.right, r.bottom);
      }
    } else {
      for (const r of labelRects) {
        bounds = expandBounds(bounds, r.x, r.y, r.right, r.bottom);
      }
    }
  } else {
    for (const r of labelRects) {
      bounds = expandBounds(bounds, r.x, r.y, r.right, r.bottom);
    }
  }

  // Also include horizontal lines strictly above separator that fall within horizontal range
  const hMargin = Number.isFinite(bounds.minX) ? 30 : pageW;
  for (const l of vectors.horizontalLines || []) {
    if (l.y < upperLimitY - 2 && l.y >= 4) {
      if (!Number.isFinite(bounds.minX) || (l.x1 >= bounds.minX - hMargin && l.x2 <= bounds.maxX + hMargin)) {
        bounds = expandBounds(bounds, l.x1, l.y, l.x2, l.y + 1);
      }
    }
  }

  // Refine with pixel ink bounds (excluding the full-width separator row itself!)
  const guardPad = marketplace === MARKETPLACES.FLIPKART && Number.isFinite(bounds.minX) ? 28 : pageW;
  const xGuardMin = Number.isFinite(bounds.minX) ? Math.max(0, bounds.minX - guardPad) : 0;
  const xGuardMax = Number.isFinite(bounds.maxX) ? Math.min(pageW, bounds.maxX + guardPad) : pageW;
  const ink = getPixelInkBounds(pixelScan, 2, Math.max(10, separator.y - 3), xGuardMin, xGuardMax);

  if (ink) {
    bounds = expandBounds(bounds, ink.minX, ink.minY, ink.maxX, ink.maxY);
  }

  const hasContent = Number.isFinite(bounds.minX) && bounds.maxX > bounds.minX && bounds.maxY > bounds.minY;
  if (!hasContent) {
    return {
      rect: clampCropRect({ x: 16, y: 16, width: pageW - 32, height: pageH * 0.45 }, pageW, pageH),
      confidence: 0.2,
      needsReview: true,
      reason: 'No shipping label content detected above separator',
    };
  }

  const rawRect = {
    x: bounds.minX - paddingPt,
    y: bounds.minY - paddingPt,
    width: bounds.maxX - bounds.minX + paddingPt * 2,
    height: Math.min(separator.y - 1, bounds.maxY + paddingPt) - Math.max(0, bounds.minY - paddingPt),
  };

  const rect = clampCropRect(rawRect, pageW, pageH);

  // Sanity check against label signals
  const labelTextStr = labelTexts.map((t) => t.str).join(' ');
  const matchedSignals = LABEL_REQUIRED_SIGNALS.filter((re) => re.test(labelTextStr)).length;
  let confidence = separator.confidence;
  if (matchedSignals >= 2) confidence = Math.min(0.99, Math.max(confidence, 0.88));
  else if (matchedSignals === 0 && labelTexts.length > 0) confidence = Math.min(confidence, 0.55);

  const aspect = rect.width / Math.max(1, rect.height);
  const reasonableSize = rect.width >= 80 && rect.height >= 120 && aspect >= 0.3 && aspect <= 2.2;
  if (!reasonableSize) confidence = Math.min(confidence, 0.45);

  return {
    rect,
    confidence: Number(confidence.toFixed(2)),
    needsReview: confidence < 0.6 || !reasonableSize,
    reason: !reasonableSize ? 'Unusual shipping label dimensions' : null,
  };
}

/**
 * Detect lower invoice section bounding box in Display Top-Left PDF points.
 * Preserves Tax Invoice header, QR codes, GSTIN, product rows, totals, and signature/footer.
 */
export function detectInvoiceBounds(
  pageAnalysis,
  marketplace,
  separator,
  paddingPt = 8
) {
  const { width: pageW, height: pageH, textItems = [], vectors = {}, pixelScan } = pageAnalysis;
  const invStartLimit = Math.max(0, separator.y - 2);

  const invoiceTexts = textItems.filter((t) => t.y >= invStartLimit);
  let bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };

  for (const t of invoiceTexts) {
    bounds = expandBounds(bounds, t.x, t.y, t.right, t.bottom);
  }

  // Vector lines & boxes belonging to the invoice (table borders, signature box, horizontal rules)
  for (const r of vectors.rectangles || []) {
    if (
      r.y >= invStartLimit &&
      r.bottom <= pageH - 2 &&
      !(r.width > pageW * 0.97 && r.height > pageH * 0.95)
    ) {
      bounds = expandBounds(bounds, r.x, r.y, r.right, r.bottom);
    }
  }
  for (const l of vectors.horizontalLines || []) {
    if (l.y >= invStartLimit + 2 && l.y <= pageH - 2) {
      bounds = expandBounds(bounds, l.x1, l.y, l.x2, l.y + 1);
    }
  }

  // Pixel ink bounds below separator (essential for invoice QR code & signature image!)
  const ink = getPixelInkBounds(pixelScan, separator.y + 3, pageH - 2, 0, pageW);
  if (ink) {
    bounds = expandBounds(bounds, ink.minX, ink.minY, ink.maxX, ink.maxY);
  }

  const hasContent = Number.isFinite(bounds.minX) && bounds.maxX > bounds.minX && bounds.maxY > bounds.minY;
  if (!hasContent) {
    return {
      rect: clampCropRect(
        { x: 16, y: separator.y + 4, width: pageW - 32, height: Math.max(80, pageH - separator.y - 20) },
        pageW,
        pageH
      ),
      confidence: 0.2,
      needsReview: true,
      reason: 'No invoice content detected below separator',
    };
  }

  const generousPad = Math.max(8, paddingPt);
  const topY = Math.max(separator.y + 1, bounds.minY - generousPad);
  const bottomY = Math.min(pageH, bounds.maxY + generousPad);

  const rect = clampCropRect(
    {
      x: bounds.minX - generousPad,
      y: topY,
      width: bounds.maxX - bounds.minX + generousPad * 2,
      height: bottomY - topY,
    },
    pageW,
    pageH
  );

  const invTextStr = invoiceTexts.map((t) => t.str).join(' ');
  const matchedSignals = INVOICE_REQUIRED_SIGNALS.filter((re) => re.test(invTextStr)).length;
  let confidence = separator.confidence;
  if (matchedSignals >= 3) confidence = Math.min(0.99, Math.max(confidence, 0.88));
  else if (matchedSignals <= 1 && invoiceTexts.length > 0) confidence = Math.min(confidence, 0.55);

  const reasonableSize = rect.width >= 150 && rect.height >= 100;
  if (!reasonableSize) confidence = Math.min(confidence, 0.45);

  return {
    rect,
    confidence: Number(confidence.toFixed(2)),
    needsReview: confidence < 0.6 || !reasonableSize,
    reason: !reasonableSize ? 'Unusual invoice dimensions' : null,
  };
}

/**
 * Run complete auto-detection for a single analyzed page (both Flipkart and Meesho):
 * splits into upper shipping label and lower tax invoice around the detected separator.
 */
export function detectPageCrops(pageAnalysis, marketplace, paddingPt = 6) {
  const separator = detectSeparatorLine(pageAnalysis, marketplace);
  const labelResult = detectShippingLabelBounds(pageAnalysis, marketplace, separator, paddingPt);
  const invoiceResult = detectInvoiceBounds(pageAnalysis, marketplace, separator, Math.max(8, paddingPt));

  const needsReview = labelResult.needsReview || invoiceResult.needsReview || separator.confidence < 0.55;

  return {
    pageNumber: pageAnalysis.pageNumber,
    separator,
    labelCrop: labelResult.rect,
    invoiceCrop: invoiceResult.rect,
    labelConfidence: labelResult.confidence,
    invoiceConfidence: invoiceResult.confidence,
    needsReview,
    reviewReason:
      labelResult.reason ||
      invoiceResult.reason ||
      (separator.confidence < 0.55 ? 'Low separator detection confidence' : null),
  };
}
