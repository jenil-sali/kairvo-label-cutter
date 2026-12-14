import { MAX_RECOMMENDED_FILE_SIZE_BYTES } from './pdfConstants.js';

/**
 * Format bytes into human-readable KB / MB string.
 */
export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

/**
 * Synchronous validation of a File object before reading its bytes.
 * Never logs or persists file contents.
 */
export function validatePdfFileMeta(file) {
  if (!file) {
    return { valid: false, error: 'No file provided.', warning: null };
  }

  const name = (file.name || '').toLowerCase();
  const type = (file.type || '').toLowerCase();
  const hasPdfExt = name.endsWith('.pdf');
  const hasPdfMime = type === 'application/pdf' || type === 'application/x-pdf' || type === '';

  if (!hasPdfExt || !hasPdfMime) {
    return {
      valid: false,
      error: `"${file.name}" is not a valid PDF file. Only .pdf files are supported.`,
      warning: null,
    };
  }

  if (file.size === 0) {
    return {
      valid: false,
      error: `"${file.name}" is empty (0 bytes) and cannot be processed.`,
      warning: null,
    };
  }

  let warning = null;
  if (file.size > MAX_RECOMMENDED_FILE_SIZE_BYTES) {
    warning = `"${file.name}" is large (${formatFileSize(file.size)}). Browser processing may take longer.`;
  }

  return { valid: true, error: null, warning };
}

/**
 * Check the first few bytes of an ArrayBuffer/Uint8Array for the %PDF- magic header.
 */
export function hasPdfMagicHeader(bytes) {
  if (!bytes || bytes.byteLength < 5) return false;
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  // Allow leading whitespace/BOM within first 1024 bytes per PDF spec
  const limit = Math.min(view.length - 4, 1024);
  for (let i = 0; i <= limit; i++) {
    if (
      view[i] === 0x25 && // %
      view[i + 1] === 0x50 && // P
      view[i + 2] === 0x44 && // D
      view[i + 3] === 0x46 && // F
      view[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}
