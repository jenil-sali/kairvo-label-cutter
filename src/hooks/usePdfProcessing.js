import { useState, useCallback, useRef } from 'react';
import {
  DEFAULT_SETTINGS,
  INVOICE_LAYOUT_OPTIONS,
  INVOICE_PRINT_FORMATS,
  MARKETPLACES,
  OUTPUT_FILENAMES,
  SETTINGS_STORAGE_KEY,
  getInvoiceOutputFilename,
} from '../utils/pdfConstants.js';
import { validatePdfFileMeta } from '../utils/fileValidation.js';
import { downloadPdfBytes, revokeAllBlobUrls } from '../utils/downloadUtils.js';
import { loadPdfDocument, analyzePdfPage, renderPdfPagePreview } from '../services/pdfReader.js';
import { detectMarketplace } from '../services/marketplaceDetector.js';
import { detectPageCrops } from '../services/cropDetector.js';
import { clampCropRect } from '../services/coordinateConverter.js';
import { generateShippingLabelsPdf } from '../services/shippingLabelGenerator.js';
import { generateA4InvoicesPdf, generateThermalInvoicesPdf } from '../services/invoicePdfGenerator.js';
import { validateGeneratedPdf } from '../services/pdfValidator.js';

function loadSavedSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      // Enforce portrait invoice orientation per spec
      invoiceOrientation: 'portrait',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function usePdfProcessing() {
  const [settings, setSettingsState] = useState(loadSavedSettings);
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [selectedMarketplace, setSelectedMarketplace] = useState(
    () => loadSavedSettings().defaultMarketplace || MARKETPLACES.AUTO
  );
  const [invoicesPerPage, setInvoicesPerPage] = useState(
    () => loadSavedSettings().defaultInvoiceLayout || INVOICE_LAYOUT_OPTIONS.TWO_PER_PAGE
  );
  const [flipkartInvoiceFormat, setFlipkartInvoiceFormat] = useState(
    () => loadSavedSettings().defaultFlipkartInvoiceFormat || INVOICE_PRINT_FORMATS.A4
  );
  const [isSwitchingInvoiceFormat, setIsSwitchingInvoiceFormat] = useState(false);

  // stage: 'idle' | 'needs_marketplace' | 'processing' | 'review' | 'results' | 'error'
  const [stage, setStage] = useState('idle');
  const [errorMessage, setErrorMessage] = useState(null);
  const [marketplaceDetection, setMarketplaceDetection] = useState(null);
  const [resolvedMarketplace, setResolvedMarketplace] = useState(null);

  const [progress, setProgress] = useState({
    filename: '',
    totalPages: 0,
    currentPage: 0,
    marketplace: '',
    statusText: '',
    percentage: 0,
    labelsDetected: 0,
    invoicesDetected: 0,
  });

  // Analyzed pages across the current batch
  const [analyzedPages, setAnalyzedPages] = useState([]);
  // Generated outputs
  const [generatedOutput, setGeneratedOutput] = useState(null);
  // Tracks which outputs of the active batch have been downloaded by the user
  const [downloadStatus, setDownloadStatus] = useState({
    labelsDownloaded: false,
    invoicesDownloaded: false,
  });
  // Incremented on reset so <input type="file"> clears and accepts the same file again
  const [fileInputResetKey, setFileInputResetKey] = useState(0);
  // Session-only processing history (never persisted to disk/localStorage)
  const [sessionHistory, setSessionHistory] = useState([]);

  const cancelRef = useRef(false);

  const updateSettings = useCallback((patch) => {
    setSettingsState((prev) => {
      const next = { ...prev, ...patch, invoiceOrientation: 'portrait' };
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  /**
   * Add and immediately validate one or more PDF files in memory.
   */
  const addFiles = useCallback(async (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    const results = [];
    for (const file of incoming) {
      const metaCheck = validatePdfFileMeta(file);
      const id = `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      if (!metaCheck.valid) {
        results.push({
          id,
          fileName: file.name,
          size: file.size,
          pageCount: 0,
          bytes: null,
          status: 'error',
          error: metaCheck.error,
          warning: null,
        });
        continue;
      }

      try {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const pdfDoc = await loadPdfDocument(buffer, file.name);
        const pageCount = pdfDoc.numPages;

        // Inspect page 1 for quick marketplace preview hint
        const firstPageAnalysis = await analyzePdfPage(pdfDoc, 1, { includePixelScan: false });
        await pdfDoc.destroy();

        results.push({
          id,
          fileName: file.name,
          size: file.size,
          pageCount,
          bytes,
          firstPageAnalysis,
          status: 'ready',
          error: null,
          warning: metaCheck.warning,
        });
      } catch (err) {
        results.push({
          id,
          fileName: file.name,
          size: file.size,
          pageCount: 0,
          bytes: null,
          status: 'error',
          error: err.message || `Failed to read "${file.name}".`,
          warning: null,
        });
      }
    }

    setUploadedFiles((prev) => [...prev, ...results]);
    setErrorMessage(null);
  }, []);

  const removeFile = useCallback((fileId) => {
    setUploadedFiles((prev) => prev.filter((f) => f.id !== fileId));
  }, []);

  /**
   * Centralized reset: revokes Blob URLs, clears all uploaded files,
   * previews, generated PDF buffers, crop adjustments, progress, counters,
   * and session history without touching already-downloaded files on disk.
   */
  const resetBatch = useCallback(() => {
    cancelRef.current = true;
    revokeAllBlobUrls();
    setUploadedFiles([]);
    setAnalyzedPages([]);
    setGeneratedOutput(null);
    setDownloadStatus({ labelsDownloaded: false, invoicesDownloaded: false });
    setSessionHistory([]);
    setMarketplaceDetection(null);
    setResolvedMarketplace(null);
    setSelectedMarketplace(settings.defaultMarketplace || MARKETPLACES.AUTO);
    setInvoicesPerPage(settings.defaultInvoiceLayout || INVOICE_LAYOUT_OPTIONS.TWO_PER_PAGE);
    setFlipkartInvoiceFormat(settings.defaultFlipkartInvoiceFormat || INVOICE_PRINT_FORMATS.A4);
    setIsSwitchingInvoiceFormat(false);
    setErrorMessage(null);
    setProgress({
      filename: '',
      totalPages: 0,
      currentPage: 0,
      marketplace: '',
      statusText: '',
      percentage: 0,
      labelsDetected: 0,
      invoicesDetected: 0,
    });
    setFileInputResetKey((k) => k + 1);
    setStage('idle');
  }, [
    settings.defaultFlipkartInvoiceFormat,
    settings.defaultInvoiceLayout,
    settings.defaultMarketplace,
  ]);

  const clearFiles = useCallback(() => {
    revokeAllBlobUrls();
    setUploadedFiles([]);
    setMarketplaceDetection(null);
    setResolvedMarketplace(null);
    setErrorMessage(null);
    setAnalyzedPages([]);
    setGeneratedOutput(null);
    setDownloadStatus({ labelsDownloaded: false, invoicesDownloaded: false });
    setFileInputResetKey((k) => k + 1);
    setStage('idle');
  }, []);

  /**
   * Generate invoice PDF bytes and thumbnails from already-cropped in-memory pages
   * without re-uploading or re-running crop detection.
   */
  const generateFormattedInvoices = useCallback(
    async (pagesToBuild, marketplace, requestedFormat, layoutCount, onInvProgress) => {
      const effectiveFormat =
        marketplace === MARKETPLACES.FLIPKART
          ? requestedFormat || INVOICE_PRINT_FORMATS.A4
          : INVOICE_PRINT_FORMATS.A4;
      const invoiceFilename = getInvoiceOutputFilename(marketplace, effectiveFormat);

      const invoiceItems = pagesToBuild.map((p) => ({
        sourceBytes: p.sourceBytes,
        pageIndex: p.pageNumber - 1,
        pageMeta: p.pageMeta,
        invoiceCrop: p.invoiceCrop,
      }));

      const invoicePdfBytes =
        effectiveFormat === INVOICE_PRINT_FORMATS.THERMAL_4X6
          ? await generateThermalInvoicesPdf(invoiceItems, {}, onInvProgress)
          : await generateA4InvoicesPdf(
              invoiceItems,
              {
                invoicesPerPage: layoutCount,
                showCutLine: settings.showInvoiceCutLine,
              },
              onInvProgress
            );

      return { invoicePdfBytes, effectiveFormat, invoiceFilename };
    },
    [settings.showInvoiceCutLine]
  );

  /**
   * Build final Shipping Labels PDF & Invoices PDF from analyzedPages,
   * validate outputs, and record session history.
   */
  const buildAndValidateOutputs = useCallback(
    async (pagesToBuild, marketplace, layoutCount, filesUsed, formatOverride) => {
      const requestedFormat = formatOverride || flipkartInvoiceFormat;
      setStage('processing');
      setDownloadStatus({ labelsDownloaded: false, invoicesDownloaded: false });
      setProgress((prev) => ({
        ...prev,
        marketplace,
        statusText: 'Generating Shipping_Labels.pdf...',
        percentage: 75,
      }));

      await new Promise((r) => setTimeout(r, 0));

      const labelItems = pagesToBuild.map((p) => ({
        sourceBytes: p.sourceBytes,
        pageIndex: p.pageNumber - 1,
        pageMeta: p.pageMeta,
        labelCrop: p.labelCrop,
      }));

      const labelPdfBytes = await generateShippingLabelsPdf(labelItems, marketplace, ({ current, total }) => {
        setProgress((prev) => ({
          ...prev,
          statusText: `Generating Shipping Labels (${current}/${total})...`,
          percentage: 75 + Math.round((current / total) * 10),
        }));
      });

      const targetInvoiceFilename = getInvoiceOutputFilename(
        marketplace,
        marketplace === MARKETPLACES.FLIPKART ? requestedFormat : INVOICE_PRINT_FORMATS.A4
      );

      setProgress((prev) => ({
        ...prev,
        statusText: `Generating ${targetInvoiceFilename}...`,
        percentage: 86,
      }));
      await new Promise((r) => setTimeout(r, 0));

      const { invoicePdfBytes, effectiveFormat, invoiceFilename } =
        await generateFormattedInvoices(
          pagesToBuild,
          marketplace,
          requestedFormat,
          layoutCount,
          ({ current, total }) => {
            setProgress((prev) => ({
              ...prev,
              statusText:
                effectiveFormat === INVOICE_PRINT_FORMATS.THERMAL_4X6
                  ? `Generating 4×6 Thermal Invoices (${current}/${total})...`
                  : `Arranging A4 Invoices (${current}/${total})...`,
              percentage: 86 + Math.round((current / total) * 10),
            }));
          }
        );

      setProgress((prev) => ({
        ...prev,
        statusText: 'Validating generated PDFs...',
        percentage: 97,
      }));

      const validation = await validateGeneratedPdf({
        labelPdfBytes,
        invoicePdfBytes,
        expectedCount: pagesToBuild.length,
        marketplace,
        invoicesPerPage: layoutCount,
        invoicePrintFormat: effectiveFormat,
      });

      if (!validation.valid) {
        const msg = validation.errors.join(' ');
        setErrorMessage(msg);
        setStage('error');
        setSessionHistory((prev) => [
          {
            id: `hist-${Date.now()}`,
            timestamp: new Date().toISOString(),
            fileNames: filesUsed.map((f) => f.fileName),
            fileCount: filesUsed.length,
            marketplace,
            pageCount: pagesToBuild.length,
            labelsCount: 0,
            invoicesCount: 0,
            invoiceA4Pages: 0,
            invoicesPerPage: effectiveFormat === INVOICE_PRINT_FORMATS.THERMAL_4X6 ? 1 : layoutCount,
            invoicePrintFormat: effectiveFormat,
            invoiceFilename,
            status: 'Failed',
            error: msg,
            labelPdfBytes: null,
            invoicePdfBytes: null,
          },
          ...prev,
        ]);
        return;
      }

      // Render preview thumbnails of output PDFs
      const [labelPreviewDoc, invoicePreviewDoc] = await Promise.all([
        loadPdfDocument(labelPdfBytes.slice().buffer, OUTPUT_FILENAMES.SHIPPING_LABELS),
        loadPdfDocument(invoicePdfBytes.slice().buffer, invoiceFilename),
      ]);

      const labelThumbs = [];
      const labelThumbLimit = Math.min(labelPreviewDoc.numPages, 8);
      for (let p = 1; p <= labelThumbLimit; p++) {
        labelThumbs.push({
          pageNumber: p,
          dataUrl: await renderPdfPagePreview(labelPreviewDoc, p, 1.0),
        });
      }

      const invoiceThumbs = [];
      const invThumbLimit = Math.min(invoicePreviewDoc.numPages, 8);
      for (let p = 1; p <= invThumbLimit; p++) {
        invoiceThumbs.push({
          pageNumber: p,
          dataUrl: await renderPdfPagePreview(invoicePreviewDoc, p, 0.85),
        });
      }

      await Promise.all([labelPreviewDoc.destroy(), invoicePreviewDoc.destroy()]);

      const output = {
        marketplace,
        invoicePrintFormat: effectiveFormat,
        invoiceFilename,
        invoicesPerPage: effectiveFormat === INVOICE_PRINT_FORMATS.THERMAL_4X6 ? 1 : layoutCount,
        totalPagesProcessed: pagesToBuild.length,
        labelsCount: validation.details.labelPageCount,
        invoicesCount: pagesToBuild.length,
        invoiceA4Pages: validation.details.invoicePageCount,
        invoicePageCount: validation.details.invoicePageCount,
        labelPdfBytes,
        invoicePdfBytes,
        labelThumbs,
        invoiceThumbs,
        validation,
      };

      setGeneratedOutput(output);
      setStage('results');

      setSessionHistory((prev) => [
        {
          id: `hist-${Date.now()}`,
          timestamp: new Date().toISOString(),
          fileNames: filesUsed.map((f) => f.fileName),
          fileCount: filesUsed.length,
          marketplace,
          pageCount: pagesToBuild.length,
          labelsCount: output.labelsCount,
          invoicesCount: output.invoicesCount,
          invoiceA4Pages: output.invoicePageCount,
          invoicesPerPage: output.invoicesPerPage,
          invoicePrintFormat: effectiveFormat,
          invoiceFilename,
          status: 'Completed',
          error: null,
          labelPdfBytes,
          invoicePdfBytes,
        },
        ...prev,
      ]);
    },
    [flipkartInvoiceFormat, generateFormattedInvoices]
  );

  /**
   * Switch between A4 and 4x6 Thermal for Flipkart without re-uploading or re-running detection,
   * reusing the already-cropped invoice regions stored in analyzedPages.
   */
  const switchFlipkartInvoiceFormat = useCallback(
    async (nextFormat) => {
      setFlipkartInvoiceFormat(nextFormat);
      if (
        stage !== 'results' ||
        resolvedMarketplace !== MARKETPLACES.FLIPKART ||
        !generatedOutput ||
        analyzedPages.length === 0 ||
        generatedOutput.invoicePrintFormat === nextFormat
      ) {
        return;
      }

      setIsSwitchingInvoiceFormat(true);
      setErrorMessage(null);
      try {
        const { invoicePdfBytes, effectiveFormat, invoiceFilename } =
          await generateFormattedInvoices(
            analyzedPages,
            MARKETPLACES.FLIPKART,
            nextFormat,
            invoicesPerPage
          );

        const validation = await validateGeneratedPdf({
          labelPdfBytes: generatedOutput.labelPdfBytes,
          invoicePdfBytes,
          expectedCount: analyzedPages.length,
          marketplace: MARKETPLACES.FLIPKART,
          invoicesPerPage,
          invoicePrintFormat: effectiveFormat,
        });

        if (!validation.valid) {
          setErrorMessage(validation.errors.join(' '));
          return;
        }

        const invoicePreviewDoc = await loadPdfDocument(
          invoicePdfBytes.slice().buffer,
          invoiceFilename
        );
        const invoiceThumbs = [];
        const invThumbLimit = Math.min(invoicePreviewDoc.numPages, 8);
        for (let p = 1; p <= invThumbLimit; p++) {
          invoiceThumbs.push({
            pageNumber: p,
            dataUrl: await renderPdfPagePreview(invoicePreviewDoc, p, 0.85),
          });
        }
        await invoicePreviewDoc.destroy();

        const nextOutput = {
          ...generatedOutput,
          invoicePrintFormat: effectiveFormat,
          invoiceFilename,
          invoicesPerPage: effectiveFormat === INVOICE_PRINT_FORMATS.THERMAL_4X6 ? 1 : invoicesPerPage,
          invoiceA4Pages: validation.details.invoicePageCount,
          invoicePageCount: validation.details.invoicePageCount,
          invoicePdfBytes,
          invoiceThumbs,
          validation,
        };

        setGeneratedOutput(nextOutput);
        setDownloadStatus((prev) => ({ ...prev, invoicesDownloaded: false }));

        // Update latest session history item to match switched format
        setSessionHistory((prev) => {
          if (prev.length === 0) return prev;
          const [latest, ...rest] = prev;
          return [
            {
              ...latest,
              invoiceA4Pages: nextOutput.invoicePageCount,
              invoicesPerPage: nextOutput.invoicesPerPage,
              invoicePrintFormat: effectiveFormat,
              invoiceFilename,
              invoicePdfBytes,
            },
            ...rest,
          ];
        });
      } catch (err) {
        setErrorMessage(err.message || 'Failed to regenerate invoice PDF for selected format.');
      } finally {
        setIsSwitchingInvoiceFormat(false);
      }
    },
    [
      stage,
      resolvedMarketplace,
      generatedOutput,
      analyzedPages,
      invoicesPerPage,
      generateFormattedInvoices,
    ]
  );

  /**
   * Main processing entry point.
   * @param {{ inspectBeforeGenerate?: boolean, overrideMarketplace?: 'flipkart'|'meesho' }} [opts]
   */
  const startProcessing = useCallback(
    async (opts = {}) => {
      const readyFiles = uploadedFiles.filter((f) => f.status === 'ready' && f.bytes);
      if (readyFiles.length === 0) {
        setErrorMessage('Please upload at least one valid PDF file before processing.');
        return;
      }

      cancelRef.current = false;
      setErrorMessage(null);
      setGeneratedOutput(null);

      // Determine marketplace
      let targetMarketplace = opts.overrideMarketplace || selectedMarketplace;
      if (targetMarketplace === MARKETPLACES.AUTO) {
        const sampleAnalyses = readyFiles
          .map((f) => f.firstPageAnalysis)
          .filter(Boolean);
        const detection = detectMarketplace(sampleAnalyses);
        setMarketplaceDetection(detection);

        if (detection.needsManualSelection || detection.marketplace === MARKETPLACES.UNKNOWN) {
          setStage('needs_marketplace');
          return;
        }
        targetMarketplace = detection.marketplace;
      }

      setResolvedMarketplace(targetMarketplace);
      const totalPages = readyFiles.reduce((acc, f) => acc + f.pageCount, 0);

      setStage('processing');
      setProgress({
        filename: readyFiles[0].fileName,
        totalPages,
        currentPage: 0,
        marketplace: targetMarketplace,
        statusText: 'Initializing page analysis...',
        percentage: 0,
        labelsDetected: 0,
        invoicesDetected: 0,
      });

      const collectedPages = [];
      let processedCount = 0;
      let labelsDetectedCount = 0;
      let invoicesDetectedCount = 0;

      try {
        for (const fileItem of readyFiles) {
          const pdfDoc = await loadPdfDocument(fileItem.bytes.slice().buffer, fileItem.fileName);
          for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
            if (cancelRef.current) {
              await pdfDoc.destroy();
              setStage('idle');
              return;
            }

            const analysis = await analyzePdfPage(pdfDoc, pageNum, {
              includePixelScan: true,
              previewScale: 1.5,
            });

            let cropResult;
            if (settings.autoDetectionEnabled) {
              cropResult = detectPageCrops(analysis, targetMarketplace, settings.cropPaddingPt);
            } else {
              // Manual mode: provide clean 45/55 initial boxes flagged for review
              cropResult = {
                pageNumber: pageNum,
                separator: { y: analysis.height * 0.48, confidence: 0.5, method: 'manual-default' },
                labelCrop: clampCropRect(
                  { x: 24, y: 20, width: analysis.width - 48, height: analysis.height * 0.44 },
                  analysis.width,
                  analysis.height
                ),
                invoiceCrop: clampCropRect(
                  {
                    x: 24,
                    y: analysis.height * 0.49,
                    width: analysis.width - 48,
                    height: analysis.height * 0.47,
                  },
                  analysis.width,
                  analysis.height
                ),
                labelConfidence: 0.5,
                invoiceConfidence: 0.5,
                needsReview: true,
                reviewReason: 'Auto-detection is disabled in Settings',
              };
            }

            if (cropResult.labelCrop) labelsDetectedCount++;
            if (cropResult.invoiceCrop) invoicesDetectedCount++;
            processedCount++;

            const pageEntry = {
              id: `${fileItem.id}-p${pageNum}`,
              fileId: fileItem.id,
              fileName: fileItem.fileName,
              sourceBytes: fileItem.bytes,
              pageNumber: pageNum,
              globalIndex: processedCount,
              pageMeta: {
                width: analysis.width,
                height: analysis.height,
                rotation: analysis.rotation,
                mediaBox: analysis.mediaBox,
                convertToPdfPoint: analysis.convertToPdfPoint,
              },
              previewDataUrl: analysis.previewDataUrl,
              separator: cropResult.separator,
              labelCrop: cropResult.labelCrop,
              invoiceCrop: cropResult.invoiceCrop,
              autoLabelCrop: cropResult.labelCrop,
              autoInvoiceCrop: cropResult.invoiceCrop,
              labelConfidence: cropResult.labelConfidence,
              invoiceConfidence: cropResult.invoiceConfidence,
              needsReview: cropResult.needsReview,
              reviewReason: cropResult.reviewReason,
            };

            collectedPages.push(pageEntry);

            setProgress({
              filename: fileItem.fileName,
              totalPages,
              currentPage: processedCount,
              marketplace: targetMarketplace,
              statusText: cropResult.needsReview
                ? `Page ${pageNum}: Flagged for review`
                : `Analyzing page ${processedCount} of ${totalPages}...`,
              percentage: Math.round((processedCount / totalPages) * 72),
              labelsDetected: labelsDetectedCount,
              invoicesDetected: invoicesDetectedCount,
            });

            // Yield to keep UI responsive on multi-page PDFs
            await new Promise((r) => setTimeout(r, 0));
          }
          await pdfDoc.destroy();
        }

        setAnalyzedPages(collectedPages);

        const anyNeedsReview = collectedPages.some((p) => p.needsReview);
        if (anyNeedsReview || opts.inspectBeforeGenerate) {
          setStage('review');
          return;
        }

        await buildAndValidateOutputs(
          collectedPages,
          targetMarketplace,
          invoicesPerPage,
          readyFiles
        );
      } catch (err) {
        setErrorMessage(err.message || 'An error occurred while processing the PDF.');
        setStage('error');
      }
    },
    [
      uploadedFiles,
      selectedMarketplace,
      settings.autoDetectionEnabled,
      settings.cropPaddingPt,
      invoicesPerPage,
      buildAndValidateOutputs,
    ]
  );

  /**
   * Update crop boundaries for a single page in the Crop Editor.
   */
  const updatePageCrop = useCallback((pageId, type, nextRect) => {
    setAnalyzedPages((prev) =>
      prev.map((p) => {
        if (p.id !== pageId) return p;
        const clamped = clampCropRect(nextRect, p.pageMeta.width, p.pageMeta.height);
        return {
          ...p,
          [type === 'label' ? 'labelCrop' : 'invoiceCrop']: clamped,
          needsReview: false,
          reviewReason: null,
        };
      })
    );
  }, []);

  /**
   * Reset a single page back to its original auto-detected crops.
   */
  const resetPageCrop = useCallback((pageId) => {
    setAnalyzedPages((prev) =>
      prev.map((p) => {
        if (p.id !== pageId) return p;
        return {
          ...p,
          labelCrop: p.autoLabelCrop,
          invoiceCrop: p.autoInvoiceCrop,
        };
      })
    );
  }, []);

  /**
   * Apply the current page's crop geometry (or delta) to all pages with matching dimensions.
   */
  const applyCropToAllPages = useCallback((sourcePageId, scope = 'all') => {
    setAnalyzedPages((prev) => {
      const src = prev.find((p) => p.id === sourcePageId);
      if (!src) return prev;

      return prev.map((p) => {
        if (p.id === sourcePageId) return p;
        const sameSize =
          Math.abs(p.pageMeta.width - src.pageMeta.width) < 4 &&
          Math.abs(p.pageMeta.height - src.pageMeta.height) < 4;

        if (scope === 'similar' && !sameSize) return p;

        // Scale proportionally if page sizes differ
        const sx = p.pageMeta.width / src.pageMeta.width;
        const sy = p.pageMeta.height / src.pageMeta.height;

        return {
          ...p,
          labelCrop: clampCropRect(
            {
              x: src.labelCrop.x * sx,
              y: src.labelCrop.y * sy,
              width: src.labelCrop.width * sx,
              height: src.labelCrop.height * sy,
            },
            p.pageMeta.width,
            p.pageMeta.height
          ),
          invoiceCrop: src.invoiceCrop
            ? clampCropRect(
                {
                  x: src.invoiceCrop.x * sx,
                  y: src.invoiceCrop.y * sy,
                  width: src.invoiceCrop.width * sx,
                  height: src.invoiceCrop.height * sy,
                },
                p.pageMeta.width,
                p.pageMeta.height
              )
            : null,
          needsReview: false,
          reviewReason: null,
        };
      });
    });
  }, []);

  /**
   * Regenerate PDFs after manual crop review/adjustments.
   */
  const finalizeFromReview = useCallback(
    async (layoutOverride) => {
      if (analyzedPages.length === 0 || !resolvedMarketplace) return;
      const readyFiles = uploadedFiles.filter((f) => f.status === 'ready');
      const layout = layoutOverride || invoicesPerPage;
      if (layoutOverride) setInvoicesPerPage(layoutOverride);
      await buildAndValidateOutputs(analyzedPages, resolvedMarketplace, layout, readyFiles);
    },
    [analyzedPages, resolvedMarketplace, uploadedFiles, invoicesPerPage, buildAndValidateOutputs]
  );

  const clearSession = resetBatch;

  const downloadLabels = useCallback(
    (bytesOverride) => {
      const bytes = bytesOverride || generatedOutput?.labelPdfBytes;
      if (bytes) {
        downloadPdfBytes(bytes, OUTPUT_FILENAMES.SHIPPING_LABELS);
        if (!bytesOverride || bytesOverride === generatedOutput?.labelPdfBytes) {
          setDownloadStatus((prev) => ({ ...prev, labelsDownloaded: true }));
        }
      }
    },
    [generatedOutput]
  );

  const downloadInvoices = useCallback(
    (bytesOverride, filenameOverride) => {
      const bytes = bytesOverride || generatedOutput?.invoicePdfBytes;
      const filename =
        filenameOverride || generatedOutput?.invoiceFilename || OUTPUT_FILENAMES.INVOICES_A4;
      if (bytes) {
        downloadPdfBytes(bytes, filename);
        if (!bytesOverride || bytesOverride === generatedOutput?.invoicePdfBytes) {
          setDownloadStatus((prev) => ({ ...prev, invoicesDownloaded: true }));
        }
      }
    },
    [generatedOutput]
  );

  const downloadBoth = useCallback(() => {
    if (!generatedOutput || !generatedOutput.invoicePdfBytes) return;
    const invoiceFilename = generatedOutput.invoiceFilename || OUTPUT_FILENAMES.INVOICES_A4;
    downloadPdfBytes(generatedOutput.labelPdfBytes, OUTPUT_FILENAMES.SHIPPING_LABELS);
    setDownloadStatus({ labelsDownloaded: true, invoicesDownloaded: true });
    setTimeout(() => {
      downloadPdfBytes(generatedOutput.invoicePdfBytes, invoiceFilename);
    }, 350);
  }, [generatedOutput]);

  const allOutputsDownloaded = generatedOutput
    ? downloadStatus.labelsDownloaded && downloadStatus.invoicesDownloaded
    : true;

  // Real session statistics computed strictly from actual processing results
  const sessionStats = {
    filesProcessed: sessionHistory
      .filter((h) => h.status === 'Completed')
      .reduce((sum, h) => sum + h.fileCount, 0),
    labelsGenerated: sessionHistory
      .filter((h) => h.status === 'Completed')
      .reduce((sum, h) => sum + h.labelsCount, 0),
    invoicesGenerated: sessionHistory
      .filter((h) => h.status === 'Completed')
      .reduce((sum, h) => sum + h.invoicesCount, 0),
    pagesProcessed: sessionHistory
      .filter((h) => h.status === 'Completed')
      .reduce((sum, h) => sum + h.pageCount, 0),
  };

  return {
    settings,
    updateSettings,
    uploadedFiles,
    addFiles,
    removeFile,
    clearFiles,
    selectedMarketplace,
    setSelectedMarketplace,
    invoicesPerPage,
    setInvoicesPerPage,
    flipkartInvoiceFormat,
    setFlipkartInvoiceFormat,
    switchFlipkartInvoiceFormat,
    isSwitchingInvoiceFormat,
    stage,
    setStage,
    errorMessage,
    marketplaceDetection,
    resolvedMarketplace,
    progress,
    analyzedPages,
    generatedOutput,
    downloadStatus,
    allOutputsDownloaded,
    fileInputResetKey,
    sessionHistory,
    sessionStats,
    startProcessing,
    updatePageCrop,
    resetPageCrop,
    applyCropToAllPages,
    finalizeFromReview,
    resetBatch,
    clearSession,
    downloadLabels,
    downloadInvoices,
    downloadBoth,
  };
}
