import React from 'react';
import {
  FileStack,
  Tag,
  Receipt,
  Files,
  Upload,
  Download,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import DashboardCard from '../components/DashboardCard.jsx';
import { MARKETPLACE_META } from '../utils/pdfConstants.js';

export default function Dashboard({
  sessionStats,
  sessionHistory,
  onStartUpload,
  onDownloadLabels,
  onDownloadInvoices,
}) {
  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">
            Session overview for Kairvo Enterprises shipping label and tax invoice processing.
          </p>
        </div>

        <button
          type="button"
          onClick={onStartUpload}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-slate-800"
        >
          <Upload className="h-4 w-4" />
          Upload Shipping PDF
        </button>
      </div>

      {/* Summary metrics (strictly from real session results) */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardCard
          title="PDF Files Processed"
          value={sessionStats.filesProcessed}
          subtitle="Current browser session"
          icon={FileStack}
          tone="slate"
        />
        <DashboardCard
          title="Shipping Labels Generated"
          value={sessionStats.labelsGenerated}
          subtitle="Ready for thermal printing"
          icon={Tag}
          tone="blue"
        />
        <DashboardCard
          title="Invoices Generated"
          value={sessionStats.invoicesGenerated}
          subtitle="Arranged on A4 portrait"
          icon={Receipt}
          tone="emerald"
        />
        <DashboardCard
          title="Total Pages Processed"
          value={sessionStats.pagesProcessed}
          subtitle="Zero data sent off-device"
          icon={Files}
          tone="amber"
        />
      </div>

      {/* Recent Processing Activity */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Processing Activity</h2>
            <p className="text-xs text-slate-500">
              Stored in browser memory for this session only. Refreshing or closing clears all customer PDFs.
            </p>
          </div>
        </div>

        {sessionHistory.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="rounded-full bg-slate-100 p-3 text-slate-500">
              <FileStack className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-medium text-slate-900">No PDFs processed yet in this session</p>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              Upload a Flipkart or Meesho shipping PDF to automatically separate shipping labels and A4 tax invoices.
            </p>
            <button
              type="button"
              onClick={onStartUpload}
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              <Upload className="h-4 w-4" />
              Upload Shipping PDF
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-3">Source Filename</th>
                  <th className="px-4 py-3">Marketplace</th>
                  <th className="px-4 py-3">Pages</th>
                  <th className="px-4 py-3">Labels</th>
                  <th className="px-4 py-3">Invoices</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Downloads</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sessionHistory.slice(0, 10).map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="max-w-xs truncate px-6 py-3.5 font-medium text-slate-900" title={row.fileNames.join(', ')}>
                      {row.fileNames.length === 1
                        ? row.fileNames[0]
                        : `${row.fileNames[0]} (+${row.fileNames.length - 1} more)`}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {MARKETPLACE_META[row.marketplace]?.label || row.marketplace}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{row.pageCount}</td>
                    <td className="px-4 py-3.5 text-slate-700">{row.labelsCount}</td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {row.invoicesCount} (
                      {row.invoicePrintFormat === 'thermal_4x6'
                        ? `${row.invoiceA4Pages} Thermal`
                        : `${row.invoiceA4Pages} A4`}
                      )
                    </td>
                    <td className="px-4 py-3.5">
                      {row.status === 'Completed' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Completed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
                          <XCircle className="h-3.5 w-3.5" />
                          {row.status}
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      {row.status === 'Completed' ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onDownloadLabels(row.labelPdfBytes)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Download className="h-3 w-3" />
                            Labels
                          </button>
                          {row.invoicePdfBytes && (
                            <button
                              type="button"
                              onClick={() => onDownloadInvoices(row.invoicePdfBytes, row.invoiceFilename)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <Download className="h-3 w-3" />
                              Invoices
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
