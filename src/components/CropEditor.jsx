import React, { useState, useRef, useEffect } from 'react';
import {
  RotateCcw,
  CopyCheck,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import FlipkartInvoiceFormatSelector from './FlipkartInvoiceFormatSelector.jsx';
import { MARKETPLACES, MIN_CROP_SIZE_PT } from '../utils/pdfConstants.js';

const HANDLES = [
  { id: 'nw', cursor: 'nwse-resize', pos: '-top-1.5 -left-1.5' },
  { id: 'n', cursor: 'ns-resize', pos: '-top-1.5 left-1/2 -translate-x-1/2' },
  { id: 'ne', cursor: 'nesw-resize', pos: '-top-1.5 -right-1.5' },
  { id: 'e', cursor: 'ew-resize', pos: 'top-1/2 -right-1.5 -translate-y-1/2' },
  { id: 'se', cursor: 'nwse-resize', pos: '-bottom-1.5 -right-1.5' },
  { id: 's', cursor: 'ns-resize', pos: '-bottom-1.5 left-1/2 -translate-x-1/2' },
  { id: 'sw', cursor: 'nesw-resize', pos: '-bottom-1.5 -left-1.5' },
  { id: 'w', cursor: 'ew-resize', pos: 'top-1/2 -left-1.5 -translate-y-1/2' },
];

export default function CropEditor({
  pages,
  resolvedMarketplace,
  flipkartInvoiceFormat,
  onSelectFlipkartInvoiceFormat,
  onUpdateCrop,
  onResetPage,
  onApplyToPages,
  onGenerate,
  onCancel,
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [activeLayer, setActiveLayer] = useState('label'); // 'label' | 'invoice'
  const [applyFeedback, setApplyFeedback] = useState(null);
  const containerRef = useRef(null);
  const [dragState, setDragState] = useState(null);

  const currentPage = pages[selectedIndex] || pages[0];
  const reviewCount = pages.filter((p) => p.needsReview).length;

  useEffect(() => {
    if (selectedIndex >= pages.length && pages.length > 0) {
      setSelectedIndex(0);
    }
  }, [pages.length, selectedIndex]);

  useEffect(() => {
    if (!dragState || !currentPage) return;

    const handlePointerMove = (e) => {
      const boxEl = containerRef.current;
      if (!boxEl) return;
      const bounds = boxEl.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) return;

      const scaleX = currentPage.pageMeta.width / bounds.width;
      const scaleY = currentPage.pageMeta.height / bounds.height;
      const dxPt = (e.clientX - dragState.startClientX) * scaleX;
      const dyPt = (e.clientY - dragState.startClientY) * scaleY;

      const orig = dragState.origRect;
      const pageW = currentPage.pageMeta.width;
      const pageH = currentPage.pageMeta.height;

      let { x, y, width, height } = orig;

      if (dragState.mode === 'move') {
        x = Math.max(0, Math.min(pageW - width, orig.x + dxPt));
        y = Math.max(0, Math.min(pageH - height, orig.y + dyPt));
      } else {
        const h = dragState.handle;
        let left = orig.x;
        let top = orig.y;
        let right = orig.x + orig.width;
        let bottom = orig.y + orig.height;

        if (h.includes('w')) left = Math.min(right - MIN_CROP_SIZE_PT, Math.max(0, orig.x + dxPt));
        if (h.includes('e')) right = Math.max(left + MIN_CROP_SIZE_PT, Math.min(pageW, orig.x + orig.width + dxPt));
        if (h.includes('n')) top = Math.min(bottom - MIN_CROP_SIZE_PT, Math.max(0, orig.y + dyPt));
        if (h.includes('s')) bottom = Math.max(top + MIN_CROP_SIZE_PT, Math.min(pageH, orig.y + orig.height + dyPt));

        x = left;
        y = top;
        width = right - left;
        height = bottom - top;
      }

      onUpdateCrop(currentPage.id, dragState.layer, { x, y, width, height });
    };

    const handlePointerUp = () => {
      setDragState(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [dragState, currentPage, onUpdateCrop]);

  if (!currentPage) return null;

  const startDrag = (e, layer, mode, handle = null) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveLayer(layer);
    setDragState({
      layer,
      mode,
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origRect: layer === 'label' ? currentPage.labelCrop : currentPage.invoiceCrop,
    });
  };

  const pageW = currentPage.pageMeta.width;
  const pageH = currentPage.pageMeta.height;
  const activeCrop = activeLayer === 'label' ? currentPage.labelCrop : currentPage.invoiceCrop;

  const handleNumericChange = (field, rawVal) => {
    const num = Number(rawVal);
    if (!Number.isFinite(num)) return;
    onUpdateCrop(currentPage.id, activeLayer, {
      ...activeCrop,
      [field]: num,
    });
  };

  const triggerApply = (scope) => {
    onApplyToPages(currentPage.id, scope);
    setApplyFeedback(
      scope === 'similar'
        ? 'Applied current crops to pages with matching dimensions.'
        : 'Applied current crops to all pages in this batch.'
    );
    setTimeout(() => setApplyFeedback(null), 3000);
  };

  const renderOverlay = (layer, rect, labelText, colors) => {
    const isSelected = activeLayer === layer;
    const style = {
      left: `${(rect.x / pageW) * 100}%`,
      top: `${(rect.y / pageH) * 100}%`,
      width: `${(rect.width / pageW) * 100}%`,
      height: `${(rect.height / pageH) * 100}%`,
    };

    return (
      <div
        style={style}
        onPointerDown={(e) => startDrag(e, layer, 'move')}
        className={`absolute select-none border-2 transition-shadow ${colors.border} ${colors.bg} ${
          isSelected ? 'z-20 shadow-md ring-2 ring-white/70' : 'z-10 opacity-85 hover:opacity-100'
        } cursor-move`}
      >
        <span
          className={`absolute -top-6 left-0 rounded px-1.5 py-0.5 text-[11px] font-semibold text-white shadow-xs ${colors.badge}`}
        >
          {labelText}
        </span>

        {isSelected &&
          HANDLES.map((h) => (
            <div
              key={h.id}
              onPointerDown={(e) => startDrag(e, layer, 'resize', h.id)}
              style={{ cursor: h.cursor }}
              className={`absolute h-3 w-3 rounded-xs border border-white shadow-xs ${colors.handle} ${h.pos}`}
            />
          ))}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {reviewCount > 0 ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">
              {reviewCount} {reviewCount === 1 ? 'page requires' : 'pages require'} crop review
            </p>
            <p className="mt-0.5 text-xs text-amber-800">
              Inspect the highlighted boundaries below, drag or resize any box if needed, then click Generate Final PDFs.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <p className="font-semibold">Automatic boundaries detected across all {pages.length} pages</p>
            <p className="mt-0.5 text-xs text-emerald-800">
              You can inspect or fine-tune any page below before generating the final PDFs.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[240px_1fr_300px]">
        {/* Page navigator */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Pages ({pages.length})
            </span>
          </div>
          <div className="max-h-[540px] space-y-1.5 overflow-y-auto pr-1">
            {pages.map((p, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedIndex(idx)}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold">Page {p.globalIndex}</div>
                    <div className={`truncate text-[11px] ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                      {p.fileName} (p.{p.pageNumber})
                    </div>
                  </div>
                  {p.needsReview ? (
                    <AlertTriangle
                      className={`h-4 w-4 shrink-0 ${active ? 'text-amber-300' : 'text-amber-500'}`}
                    />
                  ) : (
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${active ? 'text-emerald-300' : 'text-emerald-600'}`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive preview canvas */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIndex((i) => Math.max(0, i - 1))}
                disabled={selectedIndex === 0}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-sm font-medium text-slate-900">
                Page {selectedIndex + 1} of {pages.length}
              </span>
              <button
                type="button"
                onClick={() => setSelectedIndex((i) => Math.min(pages.length - 1, i + 1))}
                disabled={selectedIndex === pages.length - 1}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setActiveLayer('label')}
                className={`rounded-md px-2.5 py-1 font-medium ${
                  activeLayer === 'label'
                    ? 'bg-blue-600 text-white'
                    : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                }`}
              >
                Shipping Label
              </button>
              <button
                type="button"
                onClick={() => setActiveLayer('invoice')}
                className={`rounded-md px-2.5 py-1 font-medium ${
                  activeLayer === 'invoice'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                Tax Invoice
              </button>
            </div>
          </div>

          <div className="flex justify-center overflow-auto rounded-lg border border-slate-200 bg-slate-100 p-4">
            <div
              ref={containerRef}
              className="relative inline-block max-w-full bg-white shadow-sm"
              style={{
                width: '440px',
                aspectRatio: `${pageW} / ${pageH}`,
              }}
            >
              {currentPage.previewDataUrl ? (
                <img
                  src={currentPage.previewDataUrl}
                  alt={`Page ${currentPage.globalIndex} preview`}
                  className="pointer-events-none block h-full w-full select-none"
                  draggable={false}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                  Preview unavailable
                </div>
              )}

              {renderOverlay('label', currentPage.labelCrop, 'Shipping Label', {
                border: 'border-blue-600',
                bg: 'bg-blue-500/10',
                badge: 'bg-blue-600',
                handle: 'bg-blue-600',
              })}

              {renderOverlay('invoice', currentPage.invoiceCrop, 'Tax Invoice', {
                border: 'border-emerald-600',
                bg: 'bg-emerald-500/10',
                badge: 'bg-emerald-600',
                handle: 'bg-emerald-600',
              })}
            </div>
          </div>
        </div>

        {/* Controls & numeric bounds */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {activeLayer === 'label' ? 'Shipping Label Bounds' : 'Tax Invoice Bounds'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Drag edges on the preview or enter exact PDF points (page: {Math.round(pageW)} × {Math.round(pageH)} pt).
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {[
              { key: 'x', label: 'Left (X pt)' },
              { key: 'y', label: 'Top (Y pt)' },
              { key: 'width', label: 'Width (pt)' },
              { key: 'height', label: 'Height (pt)' },
            ].map((field) => (
              <label key={field.key} className="block">
                <span className="text-xs font-medium text-slate-600">{field.label}</span>
                <input
                  type="number"
                  step="1"
                  value={Math.round(activeCrop[field.key])}
                  onChange={(e) => handleNumericChange(field.key, e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </label>
            ))}
          </div>

          <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>Separator Method:</span>
              <span className="font-medium text-slate-900">{currentPage.separator?.method || 'auto'}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span>Label Confidence:</span>
              <span className="font-medium text-slate-900">
                {Math.round((currentPage.labelConfidence || 0) * 100)}%
              </span>
            </div>
            <div className="mt-1 flex justify-between">
              <span>Invoice Confidence:</span>
              <span className="font-medium text-slate-900">
                {Math.round((currentPage.invoiceConfidence || 0) * 100)}%
              </span>
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => onResetPage(currentPage.id)}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset to Auto Detection
            </button>

            <button
              type="button"
              onClick={() => triggerApply('similar')}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <CopyCheck className="h-3.5 w-3.5" />
              Apply to Similar Pages
            </button>

            <button
              type="button"
              onClick={() => triggerApply('all')}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <CopyCheck className="h-3.5 w-3.5" />
              Apply to All Pages
            </button>

            {applyFeedback && (
              <p className="text-center text-xs font-medium text-emerald-700">{applyFeedback}</p>
            )}
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-3">
            {resolvedMarketplace === MARKETPLACES.FLIPKART && onSelectFlipkartInvoiceFormat && (
              <div className="pb-2">
                <span className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Select Invoice Printing Format
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectFlipkartInvoiceFormat('a4')}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-medium ${
                      flipkartInvoiceFormat === 'a4'
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    A4 Paper
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectFlipkartInvoiceFormat('thermal_4x6')}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-medium ${
                      flipkartInvoiceFormat === 'thermal_4x6'
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    4×6 Thermal
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={onGenerate}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <Sparkles className="h-4 w-4" />
              Generate Final PDFs
            </button>

            <button
              type="button"
              onClick={onCancel}
              className="w-full rounded-lg px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-800"
            >
              Back to Upload
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
