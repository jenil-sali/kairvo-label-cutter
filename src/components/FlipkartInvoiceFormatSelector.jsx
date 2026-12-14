import React from 'react';
import { Printer, Receipt, Check, Loader2 } from 'lucide-react';
import { INVOICE_PRINT_FORMATS } from '../utils/pdfConstants.js';

const FORMAT_CARDS = [
  {
    id: INVOICE_PRINT_FORMATS.A4,
    title: 'A4 Paper',
    badge: 'Default',
    icon: Receipt,
    bullets: [
      'A4 Portrait',
      '2 invoices per page',
      'Standard printer',
      'Recommended for regular paper printing',
    ],
  },
  {
    id: INVOICE_PRINT_FORMATS.THERMAL_4X6,
    title: '4×6 Thermal Printer',
    badge: 'Thermal',
    icon: Printer,
    bullets: [
      '4 × 6 inches',
      '1 invoice per page',
      'Thermal roll printer',
      'Optimized for thermal printing',
    ],
  },
];

export default function FlipkartInvoiceFormatSelector({
  selectedFormat = INVOICE_PRINT_FORMATS.A4,
  onSelectFormat,
  disabled = false,
  isSwitching = false,
  subtitle = 'Choose how Flipkart tax invoices should be formatted. Shipping labels remain 3 × 5 inches.',
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Select Invoice Printing Format</h3>
          <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
        </div>

        {isSwitching && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Regenerating invoice PDF...
          </span>
        )}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {FORMAT_CARDS.map((card) => {
          const Icon = card.icon;
          const active = selectedFormat === card.id;
          return (
            <button
              key={card.id}
              type="button"
              disabled={disabled || isSwitching}
              onClick={() => onSelectFormat(card.id)}
              aria-pressed={active}
              className={`flex flex-col items-start rounded-xl border p-4 text-left transition-colors ${
                active
                  ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              } disabled:cursor-not-allowed disabled:opacity-60`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Icon className={`h-4 w-4 ${active ? 'text-slate-900' : 'text-slate-500'}`} />
                  <span className="text-sm font-semibold text-slate-900">{card.title}</span>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                      card.id === INVOICE_PRINT_FORMATS.A4
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {card.badge}
                  </span>
                  {active && <Check className="h-4 w-4 text-slate-900" />}
                </div>
              </div>

              <ul className="mt-3 space-y-1 text-xs text-slate-600">
                {card.bullets.map((line) => (
                  <li key={line} className="flex items-center gap-1.5">
                    <span className="h-1 w-1 rounded-full bg-slate-400" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>
    </div>
  );
}
