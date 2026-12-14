import React from 'react';
import { Download } from 'lucide-react';
import PdfPreview from './PdfPreview.jsx';

export default function DownloadCard({
  title,
  filename,
  icon: Icon,
  stats,
  thumbs,
  totalPages,
  aspectClass,
  onDownload,
  disabled,
}) {
  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          {Icon && (
            <div className="rounded-lg bg-slate-100 p-2.5 text-slate-700">
              <Icon className="h-5 w-5" />
            </div>
          )}
          <div>
            <h3 className="text-base font-semibold text-slate-900">{title}</h3>
            <p className="text-xs font-medium text-slate-500">{filename}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDownload}
          disabled={disabled}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          Download {filename}
        </button>
      </div>

      <dl className="mt-5 grid grid-cols-3 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{s.label}</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">{s.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-5">
        <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Preview Thumbnails
        </p>
        <PdfPreview thumbs={thumbs} totalCount={totalPages} aspectClass={aspectClass} />
      </div>
    </div>
  );
}
