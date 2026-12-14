import { degrees } from 'pdf-lib';
import { MIN_CROP_SIZE_PT } from '../utils/pdfConstants.js';

/**
 * Clamp a display-space crop rectangle (top-left origin, PDF points)
 * within page bounds while maintaining minimum dimensions.
 */
export function clampCropRect(rect, pageWidth, pageHeight, minSize = MIN_CROP_SIZE_PT) {
  const safeW = Math.max(minSize, Math.min(rect.width, pageWidth));
  const safeH = Math.max(minSize, Math.min(rect.height, pageHeight));
  const x = Math.max(0, Math.min(rect.x, pageWidth - safeW));
  const y = Math.max(0, Math.min(rect.y, pageHeight - safeH));

  return {
    x: Number(x.toFixed(2)),
    y: Number(y.toFixed(2)),
    width: Number(safeW.toFixed(2)),
    height: Number(safeH.toFixed(2)),
  };
}

/**
 * Convert a crop rectangle from Display Top-Left PDF points
 * (viewport at scale=1) to raw PDF user-space bounding box { left, bottom, right, top }
 * required by pdf-lib's embedPage(page, boundingBox).
 *
 * Handles page rotation (0, 90, 180, 270) and MediaBox/CropBox offsets.
 */
export function convertCropCoordinates(displayRect, pageMeta) {
  const { width: pageWidth, height: pageHeight, rotation = 0, convertToPdfPoint } = pageMeta;
  const clamped = clampCropRect(displayRect, pageWidth, heightSafe(pageHeight));

  let left, bottom, right, top;

  if (typeof convertToPdfPoint === 'function') {
    const [x1, y1] = convertToPdfPoint(clamped.x, clamped.y);
    const [x2, y2] = convertToPdfPoint(clamped.x + clamped.width, clamped.y + clamped.height);
    left = Math.min(x1, x2);
    right = Math.max(x1, x2);
    bottom = Math.min(y1, y2);
    top = Math.max(y1, y2);
  } else {
    // Fallback deterministic conversion when viewport helper is not provided
    const box = pageMeta.cropBox || pageMeta.mediaBox || [0, 0, pageWidth, pageHeight];
    const [bx0, by0, bx1, by1] = box;
    const normRot = ((rotation % 360) + 360) % 360;

    if (normRot === 0) {
      left = bx0 + clamped.x;
      right = bx0 + clamped.x + clamped.width;
      top = by1 - clamped.y;
      bottom = by1 - (clamped.y + clamped.height);
    } else if (normRot === 90) {
      // Visual top-left maps to raw bottom-left; visual x -> raw +y, visual y -> raw +x
      left = bx0 + clamped.y;
      right = bx0 + clamped.y + clamped.height;
      bottom = by0 + clamped.x;
      top = by0 + clamped.x + clamped.width;
    } else if (normRot === 180) {
      right = bx1 - clamped.x;
      left = bx1 - (clamped.x + clamped.width);
      bottom = by0 + clamped.y;
      top = by0 + clamped.y + clamped.height;
    } else {
      // 270 deg
      right = bx1 - clamped.y;
      left = bx1 - (clamped.y + clamped.height);
      top = by1 - clamped.x;
      bottom = by1 - (clamped.x + clamped.width);
    }
  }

  return {
    left: Number(left.toFixed(2)),
    bottom: Number(bottom.toFixed(2)),
    right: Number(right.toFixed(2)),
    top: Number(top.toFixed(2)),
    displayWidth: clamped.width,
    displayHeight: clamped.height,
    rotation: ((rotation % 360) + 360) % 360,
  };
}

function heightSafe(h) {
  return Number.isFinite(h) && h > 0 ? h : 841.89;
}

/**
 * Compute proportional contain placement inside a target rectangle (PDF bottom-left origin).
 * Preserves aspect ratio strictly — never stretches barcodes, QR codes, or text.
 */
export function fitRectContain(srcWidth, srcHeight, boxX, boxY, boxWidth, boxHeight, padding = 0) {
  const availW = Math.max(1, boxWidth - padding * 2);
  const availH = Math.max(1, boxHeight - padding * 2);

  const scale = Math.min(availW / srcWidth, availH / srcHeight);
  const drawnW = srcWidth * scale;
  const drawnH = srcHeight * scale;

  const x = boxX + (boxWidth - drawnW) / 2;
  const y = boxY + (boxHeight - drawnH) / 2;

  return {
    x: Number(x.toFixed(2)),
    y: Number(y.toFixed(2)),
    width: Number(drawnW.toFixed(2)),
    height: Number(drawnH.toFixed(2)),
    scale,
  };
}

/**
 * Draw an embedded cropped PDF page upright into targetRect (bottom-left PDF coordinates),
 * compensating for any source page /Rotate value.
 */
export function drawEmbeddedCrop(targetPage, embeddedPage, targetRect, sourceRotation = 0) {
  const rot = ((sourceRotation % 360) + 360) % 360;
  const { x, y, width, height } = targetRect;

  if (rot === 0) {
    targetPage.drawPage(embeddedPage, { x, y, width, height });
  } else if (rot === 90) {
    // Source was rotated 90 CW visually; rotate XObject -90 (CW) around (x, y + height)
    targetPage.drawPage(embeddedPage, {
      x,
      y: y + height,
      width: height,
      height: width,
      rotate: degrees(-90),
    });
  } else if (rot === 180) {
    targetPage.drawPage(embeddedPage, {
      x: x + width,
      y: y + height,
      width,
      height,
      rotate: degrees(180),
    });
  } else if (rot === 270) {
    // Source was rotated 270 CW (90 CCW); rotate XObject +90 around (x + width, y)
    targetPage.drawPage(embeddedPage, {
      x: x + width,
      y,
      width: height,
      height: width,
      rotate: degrees(90),
    });
  }
}
