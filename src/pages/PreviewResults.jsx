import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Tag,
  Receipt,
  SlidersHorizontal,
  RotateCcw,
  LayoutDashboard,
  AlertTriangle,
} from 'lucide-react';
import DownloadCard from '../components/DownloadCard.jsx';
import FlipkartInvoiceFormatSelector from '../components/FlipkartInvoiceFormatSelector.jsx';
import {
  INVOICE_PRINT_FORMATS,
  MARKETPLACES,
  MARKETPLACE_META,
  OUTPUT_FILENAMES,
} from '../utils/pdfConstants.js';

export default function PreviewResults({
  output,
  allOutputsDownloaded,
  isSwitchingInvoiceFormat,
  onSwitchFlipkartInvoiceFormat,
  onDownloadLabels,
  onDownloadInvoices,
  onDownloadBoth,
  onEditCrops,
  onResetBatch,
  onReturnDashboard,
}) {
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  if (!output) return null;

  const isFlipkart = output.marketplace === MARKETPLACES.FLIPKART;
  const isThermalInvoice =
    isFlipkart && output.invoicePrintFormat === INVOICE_PRINT_FORMATS.THERMAL_4X6;

  const mpMeta = MARKETPLACE_META[output.marketplace];
  const labelDimText = mpMeta
    ? `${mpMeta.widthInches} × ${mpMeta.heightInches} in (${mpMeta.widthPt} × ${mpMeta.heightPt} pt)`
    : 'Custom';

  const invoiceFilename = output.invoiceFilename || OUTPUT_FILENAMES.INVOICES_A4;
  const invoicePageCount = output.invoicePageCount ?? output.invoiceA4Pages;

  const hasLabelFile = output.labelPdfBytes?.byteLength > 0;
  const hasBothFiles = hasLabelFile && output.invoicePdfBytes?.byteLength > 0;

  const handleResetClick = () => {
    if (allOutputsDownloaded) {
      onResetBatch();
    } else {
      setShowResetConfirm(true);
    }
  };

  const confirmReset = () => {
    setShowResetConfirm(false);
    onResetBatch();
  };

  return (
    <div className="space-y-6">
      {/* Success banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
          <div>
            <h2 className="text-base font-semibold text-emerald-950">
              Processing Complete — {mpMeta?.label || output.marketplace}
            </h2>
            <p className="mt-0.5 text-sm text-emerald-800">
              Validated {output.labelsCount} shipping labels and {output.invoicesCount} tax invoices across{' '}
              {output.totalPagesProcessed} source pages ({isThermalInvoice ? '4 × 6 in Thermal' : 'A4 Portrait'}).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onEditCrops}
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100/60"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Adjust Crops
          </button>

          <button
            type="button"
            onClick={onDownloadBoth}
            disabled={!hasBothFiles || isSwitchingInvoiceFormat}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Download Both PDFs
          </button>

          <button
            type="button"
            onClick={handleResetClick}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
          >
            <RotateCcw className="h-4 w-4" />
            Reset / Start New Batch
          </button>
        </div>
      </div>

      {/* Flipkart-only invoice print format switcher (reuses cropped invoices without re-uploading) */}
      {isFlipkart && onSwitchFlipkartInvoiceFormat && (
        <FlipkartInvoiceFormatSelector
          selectedFormat={output.invoicePrintFormat || INVOICE_PRINT_FORMATS.A4}
          onSelectFormat={onSwitchFlipkartInvoiceFormat}
          isSwitching={isSwitchingInvoiceFormat}
          subtitle="Switch between A4 Paper and 4×6 Thermal Printer anytime using the already-cropped invoices."
        />
      )}

      {/* Output cards */}
      <div className="grid gap-6 xl:grid-cols-2">
        <DownloadCard
          title="Shipping Labels"
          filename={OUTPUT_FILENAMES.SHIPPING_LABELS}
          icon={Tag}
          stats={[
            { label: 'Labels Generated', value: output.labelsCount },
            { label: 'Output Size', value: labelDimText },
            { label: 'PDF Pages', value: output.labelsCount },
          ]}
          thumbs={output.labelThumbs}
          totalPages={output.labelsCount}
          aspectClass={output.marketplace === 'meesho' ? 'aspect-square' : 'aspect-[3/5]'}
          onDownload={() => onDownloadLabels()}
          disabled={!hasLabelFile}
        />

        <DownloadCard
          title={isThermalInvoice ? 'Tax Invoices (4×6 Thermal)' : 'Tax Invoices (A4 Portrait)'}
          filename={invoiceFilename}
          icon={Receipt}
          stats={[
            { label: 'Invoices Generated', value: output.invoicesCount },
            {
              label: 'Paper Size',
              value: isThermalInvoice ? '4 × 6 in (288 × 432 pt)' : 'A4 (595.28 × 841.89 pt)',
            },
            {
              label: isThermalInvoice ? 'Thermal Pages' : 'A4 Pages',
              value: `${invoicePageCount} (${output.invoicesPerPage}/page)`,
            },
          ]}
          thumbs={output.invoiceThumbs}
          totalPages={invoicePageCount}
          aspectClass={isThermalInvoice ? 'aspect-[4/6]' : 'aspect-[210/297]'}
          onDownload={() => onDownloadInvoices()}
          disabled={!output.invoicePdfBytes?.byteLength || isSwitchingInvoiceFormat}
        />
      </div>

      {/* Footer actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <button
          type="button"
          onClick={onReturnDashboard}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <LayoutDashboard className="h-4 w-4" />
          Return to Dashboard
        </button>

        <button
          type="button"
          onClick={handleResetClick}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <RotateCcw className="h-4 w-4" />
          Reset / Start New Batch
        </button>
      </div>

      {/* Confirmation dialog when resetting before downloading generated PDFs */}
      {showResetConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-amber-50 p-2 text-amber-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 id="reset-dialog-title" className="text-base font-semibold text-slate-900">
                  Confirm Reset
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  Are you sure you want to reset? All current processing data and generated previews will be cleared.
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmReset}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
