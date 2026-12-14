const activeBlobUrls = new Set();

/**
 * Trigger a browser download for a Uint8Array PDF while tracking active Blob URLs
 * so they can be revoked immediately on download completion or batch reset.
 */
export function downloadPdfBytes(pdfBytes, filename) {
  if (!pdfBytes || pdfBytes.byteLength === 0) {
    throw new Error(`Cannot download "${filename}": generated PDF is empty.`);
  }
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  activeBlobUrls.add(url);

  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    // Allow browser download stream to start before revoking URL
    setTimeout(() => {
      if (activeBlobUrls.has(url)) {
        URL.revokeObjectURL(url);
        activeBlobUrls.delete(url);
      }
    }, 4000);
  }
}

export function createPdfBlobUrl(pdfBytes) {
  if (!pdfBytes || pdfBytes.byteLength === 0) return null;
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  activeBlobUrls.add(url);
  return url;
}

export function revokePdfBlobUrl(url) {
  if (url && typeof url === 'string' && url.startsWith('blob:')) {
    URL.revokeObjectURL(url);
    activeBlobUrls.delete(url);
  }
}

/**
 * Immediately revoke all tracked Blob URLs created during the current session/batch.
 */
export function revokeAllBlobUrls() {
  for (const url of activeBlobUrls) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore already-revoked URLs
    }
  }
  activeBlobUrls.clear();
}
