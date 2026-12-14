export const POINTS_PER_INCH = 72;
export const MM_TO_POINTS = POINTS_PER_INCH / 25.4;

export const MARKETPLACES = {
  AUTO: 'auto',
  FLIPKART: 'flipkart',
  MEESHO: 'meesho',
  UNKNOWN: 'unknown',
};

export const MARKETPLACE_META = {
  flipkart: {
    id: 'flipkart',
    label: 'Flipkart',
    widthInches: 3,
    heightInches: 5,
    widthPt: 3 * POINTS_PER_INCH, // 216 pt
    heightPt: 5 * POINTS_PER_INCH, // 360 pt
    orientation: 'Portrait',
    marginPt: 6,
  },
  meesho: {
    id: 'meesho',
    label: 'Meesho',
    widthInches: 4,
    heightInches: 4,
    widthPt: 4 * POINTS_PER_INCH, // 288 pt
    heightPt: 4 * POINTS_PER_INCH, // 288 pt
    orientation: 'Square',
    marginPt: 6,
  },
};

// A4 Portrait: 210mm x 297mm = 595.28 x 841.89 pt
export const A4_PORTRAIT = {
  widthMm: 210,
  heightMm: 297,
  widthPt: 595.28,
  heightPt: 841.89,
  orientation: 'portrait',
};

// 4x6 Inch Thermal Portrait: 288 x 432 pt
export const THERMAL_4X6_PORTRAIT = {
  widthInches: 4,
  heightInches: 6,
  widthPt: 4 * POINTS_PER_INCH, // 288 pt
  heightPt: 6 * POINTS_PER_INCH, // 432 pt
  orientation: 'portrait',
  marginPt: 8,
};

export const INVOICE_PRINT_FORMATS = {
  A4: 'a4',
  THERMAL_4X6: 'thermal_4x6',
};

export const INVOICE_LAYOUT_OPTIONS = {
  TWO_PER_PAGE: 2,
  THREE_PER_PAGE: 3,
};

export const OUTPUT_FILENAMES = {
  SHIPPING_LABELS: 'Shipping_Labels.pdf',
  INVOICES_A4: 'Invoices_A4.pdf',
  FLIPKART_INVOICES_A4: 'Flipkart_Invoices_A4.pdf',
  FLIPKART_INVOICES_THERMAL: 'Flipkart_Invoices_4x6_Thermal.pdf',
};

export function getInvoiceOutputFilename(marketplace, invoicePrintFormat = INVOICE_PRINT_FORMATS.A4) {
  if (marketplace === MARKETPLACES.FLIPKART) {
    return invoicePrintFormat === INVOICE_PRINT_FORMATS.THERMAL_4X6
      ? OUTPUT_FILENAMES.FLIPKART_INVOICES_THERMAL
      : OUTPUT_FILENAMES.FLIPKART_INVOICES_A4;
  }
  return OUTPUT_FILENAMES.INVOICES_A4;
}

export const MAX_RECOMMENDED_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export const DEFAULT_SETTINGS = {
  defaultMarketplace: MARKETPLACES.AUTO,
  defaultInvoiceLayout: INVOICE_LAYOUT_OPTIONS.TWO_PER_PAGE,
  defaultFlipkartInvoiceFormat: INVOICE_PRINT_FORMATS.A4,
  invoiceOrientation: 'portrait',
  cropPaddingPt: 6,
  autoDetectionEnabled: true,
  previewBeforeDownload: true,
  showInvoiceCutLine: true,
};

export const SETTINGS_STORAGE_KEY = 'kairvo_label_cutter_settings_v1';

export const MIN_CROP_SIZE_PT = 24;
