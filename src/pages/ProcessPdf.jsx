import React, { useState } from 'react';
import { Play, SlidersHorizontal, AlertTriangle, XCircle } from 'lucide-react';
import FileUploader from '../components/FileUploader.jsx';
import MarketplaceSelector from '../components/MarketplaceSelector.jsx';
import FlipkartInvoiceFormatSelector from '../components/FlipkartInvoiceFormatSelector.jsx';
import ProcessingProgress from '../components/ProcessingProgress.jsx';
import CropEditor from '../components/CropEditor.jsx';
import PreviewResults from './PreviewResults.jsx';
import { MARKETPLACES } from '../utils/pdfConstants.js';

export default function ProcessPdf({
  uploadedFiles,
  onAddFiles,
  onRemoveFile,
  onClearFiles,
  selectedMarketplace,
  onSelectMarketplace,
  resolvedMarketplace,
  invoicesPerPage,
  onSelectInvoicesPerPage,
  flipkartInvoiceFormat,
  onSelectFlipkartInvoiceFormat,
  onSwitchFlipkartInvoiceFormat,
  isSwitchingInvoiceFormat,
  stage,
  setStage,
  errorMessage,
  marketplaceDetection,
  progress,
  analyzedPages,
  generatedOutput,
  allOutputsDownloaded,
  fileInputResetKey,
  onStartProcessing,
  onUpdateCrop,
  onResetPage,
  onApplyToPages,
  onFinalizeFromReview,
  onResetBatch,
  onDownloadLabels,
  onDownloadInvoices,
  onDownloadBoth,
  onReturnDashboard,
}) {
  const [inspectBeforeGenerate, setInspectBeforeGenerate] = useState(false);

  const readyFiles = uploadedFiles.filter((f) => f.status === 'ready');
  const isProcessing = stage === 'processing';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Process Shipping PDFs</h1>
        <p className="mt-1 text-sm text-slate-500">
          Upload Flipkart or Meesho PDFs, detect label and invoice boundaries, and export print-ready PDFs.
        </p>
      </div>

      {/* Error banner */}
      {errorMessage && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <p className="font-semibold">Processing Error</p>
            <p className="mt-0.5 text-xs">{errorMessage}</p>
          </div>
        </div>
      )}

      {/* Low-confidence Auto Detect prompt */}
      {stage === 'needs_marketplace' && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="flex-1">
              <h2 className="text-base font-semibold text-amber-950">
                Marketplace Confirmation Required
              </h2>
              <p className="mt-1 text-sm text-amber-900">
                Auto Detect could not confirm the marketplace with high confidence (
                {marketplaceDetection?.reasons?.join('; ') || 'ambiguous layout'}). Please select the correct marketplace below so the right dimensions and cropping rules are used.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onSelectMarketplace(MARKETPLACES.FLIPKART);
                    onStartProcessing({
                      overrideMarketplace: MARKETPLACES.FLIPKART,
                      inspectBeforeGenerate,
                    });
                  }}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Process as Flipkart (3 × 5 in)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelectMarketplace(MARKETPLACES.MEESHO);
                    onStartProcessing({
                      overrideMarketplace: MARKETPLACES.MEESHO,
                      inspectBeforeGenerate,
                    });
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                >
                  Process as Meesho (4 × 4 in)
                </button>
                <button
                  type="button"
                  onClick={() => setStage('idle')}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-amber-900 hover:bg-amber-100"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {stage === 'processing' && <ProcessingProgress progress={progress} />}

      {stage === 'review' && (
        <CropEditor
          pages={analyzedPages}
          resolvedMarketplace={resolvedMarketplace}
          flipkartInvoiceFormat={flipkartInvoiceFormat}
          onSelectFlipkartInvoiceFormat={onSelectFlipkartInvoiceFormat}
          onUpdateCrop={onUpdateCrop}
          onResetPage={onResetPage}
          onApplyToPages={onApplyToPages}
          onGenerate={() => onFinalizeFromReview(invoicesPerPage)}
          onCancel={() => setStage('idle')}
        />
      )}

      {stage === 'results' && (
        <PreviewResults
          output={generatedOutput}
          allOutputsDownloaded={allOutputsDownloaded}
          isSwitchingInvoiceFormat={isSwitchingInvoiceFormat}
          onSwitchFlipkartInvoiceFormat={onSwitchFlipkartInvoiceFormat}
          onDownloadLabels={onDownloadLabels}
          onDownloadInvoices={onDownloadInvoices}
          onDownloadBoth={onDownloadBoth}
          onEditCrops={() => setStage('review')}
          onResetBatch={onResetBatch}
          onReturnDashboard={onReturnDashboard}
        />
      )}

      {(stage === 'idle' || stage === 'error' || stage === 'needs_marketplace') && (
        <>
          <FileUploader
            files={uploadedFiles}
            onAddFiles={onAddFiles}
            onRemoveFile={onRemoveFile}
            onClearFiles={onClearFiles}
            disabled={isProcessing}
            fileInputResetKey={fileInputResetKey}
          />

          <MarketplaceSelector
            selectedMarketplace={selectedMarketplace}
            onSelectMarketplace={onSelectMarketplace}
            invoicesPerPage={invoicesPerPage}
            onSelectInvoicesPerPage={onSelectInvoicesPerPage}
            disabled={isProcessing}
          />

          {selectedMarketplace !== MARKETPLACES.MEESHO && (
            <FlipkartInvoiceFormatSelector
              selectedFormat={flipkartInvoiceFormat}
              onSelectFormat={onSelectFlipkartInvoiceFormat}
              disabled={isProcessing}
              subtitle={
                selectedMarketplace === MARKETPLACES.AUTO
                  ? 'Used when Flipkart PDFs are detected. Meesho PDFs always output A4 invoices (2 per page).'
                  : 'Choose A4 Paper (2 invoices/page) or 4×6 Thermal Printer (1 invoice/page) for Flipkart invoices.'
              }
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={inspectBeforeGenerate}
                onChange={(e) => setInspectBeforeGenerate(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span>Open crop editor to inspect boundaries before generating final PDFs</span>
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={readyFiles.length === 0 || isProcessing}
                onClick={() => onStartProcessing({ inspectBeforeGenerate: true })}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <SlidersHorizontal className="h-4 w-4" />
                Inspect Crops
              </button>

              <button
                type="button"
                disabled={readyFiles.length === 0 || isProcessing}
                onClick={() => onStartProcessing({ inspectBeforeGenerate })}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                Process PDF
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
