import React, { useState } from 'react';
import { Trash2, AlertTriangle, CheckCircle2, Shield } from 'lucide-react';
import {
  INVOICE_LAYOUT_OPTIONS,
  INVOICE_PRINT_FORMATS,
  MARKETPLACES,
} from '../utils/pdfConstants.js';

export default function Settings({
  settings,
  onUpdateSettings,
  onClearSession,
  onSyncDefaults,
}) {
  const [clearedMsg, setClearedMsg] = useState(false);

  const handleClear = () => {
    onClearSession();
    setClearedMsg(true);
    setTimeout(() => setClearedMsg(false), 3000);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure default marketplace, A4 invoice packing, and detection behavior. Only preferences are stored locally — never customer PDFs.
        </p>
      </div>

      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs">
        {/* Default marketplace */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Default Marketplace</h2>
            <p className="text-xs text-slate-500">
              Choose the initial marketplace option on the Upload screen.
            </p>
          </div>
          <select
            value={settings.defaultMarketplace}
            onChange={(e) => {
              onUpdateSettings({ defaultMarketplace: e.target.value });
              onSyncDefaults?.({ defaultMarketplace: e.target.value });
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          >
            <option value={MARKETPLACES.AUTO}>Auto Detect</option>
            <option value={MARKETPLACES.FLIPKART}>Flipkart (3 × 5 in)</option>
            <option value={MARKETPLACES.MEESHO}>Meesho (4 × 4 in)</option>
          </select>
        </div>

        {/* Default invoice layout */}
        <div className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Default Invoice Layout</h2>
              <p className="text-xs text-slate-500">
                Default is 2 invoices per A4 portrait page (upper and lower halves).
              </p>
            </div>
            <select
              value={settings.defaultInvoiceLayout}
              onChange={(e) => {
                const val = Number(e.target.value);
                onUpdateSettings({ defaultInvoiceLayout: val });
                onSyncDefaults?.({ defaultInvoiceLayout: val });
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              <option value={INVOICE_LAYOUT_OPTIONS.TWO_PER_PAGE}>2 per A4 page (Default)</option>
              <option value={INVOICE_LAYOUT_OPTIONS.THREE_PER_PAGE}>3 per A4 page (Compact)</option>
            </select>
          </div>

          {settings.defaultInvoiceLayout === INVOICE_LAYOUT_OPTIONS.THREE_PER_PAGE && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                With 3 invoices per A4 page, each invoice is scaled smaller. Verify readability on a test print.
              </span>
            </div>
          )}
        </div>

        {/* Default Flipkart invoice printing format */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Default Flipkart Invoice Printing Format</h2>
            <p className="text-xs text-slate-500">
              Choose A4 Paper (default) or 4×6 Thermal Printer for Flipkart tax invoices.
            </p>
          </div>
          <select
            value={settings.defaultFlipkartInvoiceFormat || INVOICE_PRINT_FORMATS.A4}
            onChange={(e) => {
              onUpdateSettings({ defaultFlipkartInvoiceFormat: e.target.value });
              onSyncDefaults?.({ defaultFlipkartInvoiceFormat: e.target.value });
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          >
            <option value={INVOICE_PRINT_FORMATS.A4}>A4 Paper (2 per page)</option>
            <option value={INVOICE_PRINT_FORMATS.THERMAL_4X6}>4×6 Thermal Printer (1 per page)</option>
          </select>
        </div>

        {/* Invoice orientation */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Invoice Orientation</h2>
            <p className="text-xs text-slate-500">
              A4 Portrait (210 × 297 mm / 595.28 × 841.89 pt) is enforced for consistent printing.
            </p>
          </div>
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700">
            Portrait (A4)
          </span>
        </div>

        {/* Crop padding */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Crop Padding (Points)</h2>
            <p className="text-xs text-slate-500">
              Extra margin added around detected boundaries so borders and barcodes are never clipped.
            </p>
          </div>
          <input
            type="number"
            min={0}
            max={24}
            step={1}
            value={settings.cropPaddingPt}
            onChange={(e) =>
              onUpdateSettings({
                cropPaddingPt: Math.max(0, Math.min(24, Number(e.target.value) || 0)),
              })
            }
            className="w-24 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>

        {/* Toggles */}
        <div className="space-y-4 p-6">
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <div>
              <span className="block text-sm font-semibold text-slate-900">
                Auto-Detection Enabled
              </span>
              <span className="text-xs text-slate-500">
                Automatically detect label, invoice, and separator boundaries on each page.
              </span>
            </div>
            <input
              type="checkbox"
              checked={settings.autoDetectionEnabled}
              onChange={(e) => onUpdateSettings({ autoDetectionEnabled: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-slate-900"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4">
            <div>
              <span className="block text-sm font-semibold text-slate-900">
                Preview Before Download
              </span>
              <span className="text-xs text-slate-500">
                Show rendered label and A4 invoice previews before downloading PDFs.
              </span>
            </div>
            <input
              type="checkbox"
              checked={settings.previewBeforeDownload}
              onChange={(e) => onUpdateSettings({ previewBeforeDownload: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-slate-900"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4">
            <div>
              <span className="block text-sm font-semibold text-slate-900">
                Dotted Cut Line Between Invoices
              </span>
              <span className="text-xs text-slate-500">
                Add a subtle dashed cut guide between stacked invoices on A4 pages.
              </span>
            </div>
            <input
              type="checkbox"
              checked={settings.showInvoiceCutLine}
              onChange={(e) => onUpdateSettings({ showInvoiceCutLine: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-slate-900"
            />
          </label>
        </div>

        {/* Privacy & session clear */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-50/70 p-6">
          <div className="flex items-start gap-2.5">
            <Shield className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Clear Current Session</h2>
              <p className="text-xs text-slate-500">
                Purge all uploaded PDFs, crop previews, generated files, and session history from browser memory.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {clearedMsg && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                Session cleared
              </span>
            )}
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-white px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="h-4 w-4" />
              Clear Session Data
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
