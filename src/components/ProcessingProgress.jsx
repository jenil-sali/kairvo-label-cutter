import React from 'react';
import { Loader2, FileText, Tag, Receipt } from 'lucide-react';
import { MARKETPLACE_META } from '../utils/pdfConstants.js';

export default function ProcessingProgress({ progress }) {
  const mpLabel = MARKETPLACE_META[progress.marketplace]?.label || progress.marketplace || 'Detecting...';

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-slate-900 p-2.5 text-white">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Processing: {mpLabel}
            </h2>
            <p className="text-sm text-slate-500">{progress.statusText || 'Working...'}</p>
          </div>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-800">
          {progress.percentage}%
        </span>
      </div>

      {/* Progress bar */}
      <div className="mt-5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-slate-900 transition-all duration-200"
          style={{ width: `${Math.max(2, Math.min(100, progress.percentage))}%` }}
        />
      </div>

      {/* Live metrics grid */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <FileText className="h-3.5 w-3.5" />
            Source File
          </div>
          <p className="mt-1 truncate text-sm font-semibold text-slate-900" title={progress.filename}>
            {progress.filename || '—'}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="text-xs font-medium text-slate-500">Page Progress</div>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {progress.currentPage} / {progress.totalPages} pages
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Tag className="h-3.5 w-3.5 text-blue-600" />
            Labels Detected
          </div>
          <p className="mt-1 text-sm font-semibold text-slate-900">{progress.labelsDetected}</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Receipt className="h-3.5 w-3.5 text-emerald-600" />
            Invoices Detected
          </div>
          <p className="mt-1 text-sm font-semibold text-slate-900">{progress.invoicesDetected}</p>
        </div>
      </div>
    </div>
  );
}
