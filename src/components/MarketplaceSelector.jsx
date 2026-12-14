import React from 'react';
import { Sparkles, Package, AlertTriangle, Check } from 'lucide-react';
import { INVOICE_LAYOUT_OPTIONS, MARKETPLACES } from '../utils/pdfConstants.js';

const MARKETPLACE_OPTIONS = [
  {
    id: MARKETPLACES.AUTO,
    title: 'Auto Detect',
    subtitle: 'Inspect PDF text and layout automatically',
    spec: 'Asks you if confidence is low',
    icon: Sparkles,
  },
  {
    id: MARKETPLACES.FLIPKART,
    title: 'Flipkart',
    subtitle: '3 × 5 inches Portrait',
    spec: '216 × 360 pt shipping label',
    icon: Package,
  },
  {
    id: MARKETPLACES.MEESHO,
    title: 'Meesho',
    subtitle: '4 × 4 inches Square',
    spec: '288 × 288 pt shipping label',
    icon: Package,
  },
];

export default function MarketplaceSelector({
  selectedMarketplace,
  onSelectMarketplace,
  invoicesPerPage,
  onSelectInvoicesPerPage,
  disabled,
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Marketplace selection */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h3 className="text-base font-semibold text-slate-900">Marketplace Format</h3>
        <p className="mt-0.5 text-sm text-slate-500">
          Determines shipping label detection rules and physical print page size.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {MARKETPLACE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = selectedMarketplace === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelectMarketplace(opt.id)}
                className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-colors ${
                  active
                    ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                } disabled:opacity-50`}
              >
                <div className="flex w-full items-center justify-between">
                  <Icon className={`h-4 w-4 ${active ? 'text-slate-900' : 'text-slate-500'}`} />
                  {active && <Check className="h-4 w-4 text-slate-900" />}
                </div>
                <span className="mt-2.5 text-sm font-semibold text-slate-900">{opt.title}</span>
                <span className="mt-0.5 text-xs text-slate-600">{opt.subtitle}</span>
                <span className="mt-1 text-[11px] text-slate-400">{opt.spec}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Invoice A4 layout selection */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h3 className="text-base font-semibold text-slate-900">A4 Invoice Layout</h3>
        <p className="mt-0.5 text-sm text-slate-500">
          Output is always A4 Portrait (210 × 297 mm / 595.28 × 841.89 pt).
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onSelectInvoicesPerPage(INVOICE_LAYOUT_OPTIONS.TWO_PER_PAGE)}
            className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-colors ${
              invoicesPerPage === INVOICE_LAYOUT_OPTIONS.TWO_PER_PAGE
                ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                : 'border-slate-200 bg-white hover:border-slate-300'
            } disabled:opacity-50`}
          >
            <div className="flex w-full items-center justify-between">
              <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">
                Default
              </span>
              {invoicesPerPage === INVOICE_LAYOUT_OPTIONS.TWO_PER_PAGE && (
                <Check className="h-4 w-4 text-slate-900" />
              )}
            </div>
            <span className="mt-2 text-sm font-semibold text-slate-900">2 Invoices per A4 Page</span>
            <span className="mt-0.5 text-xs text-slate-600">
              Upper &amp; lower vertical slots with clear readability
            </span>
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onSelectInvoicesPerPage(INVOICE_LAYOUT_OPTIONS.THREE_PER_PAGE)}
            className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-colors ${
              invoicesPerPage === INVOICE_LAYOUT_OPTIONS.THREE_PER_PAGE
                ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                : 'border-slate-200 bg-white hover:border-slate-300'
            } disabled:opacity-50`}
          >
            <div className="flex w-full items-center justify-between">
              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                Compact
              </span>
              {invoicesPerPage === INVOICE_LAYOUT_OPTIONS.THREE_PER_PAGE && (
                <Check className="h-4 w-4 text-slate-900" />
              )}
            </div>
            <span className="mt-2 text-sm font-semibold text-slate-900">3 Invoices per A4 Page</span>
            <span className="mt-0.5 text-xs text-slate-600">
              3 stacked vertical slots to save paper
            </span>
          </button>
        </div>

        {invoicesPerPage === INVOICE_LAYOUT_OPTIONS.THREE_PER_PAGE && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Compact mode fits 3 invoices per A4 page, so text and QR codes on each invoice will be smaller when printed.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
