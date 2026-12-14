import React from 'react';
import { History as HistoryIcon, Download, Trash2, CheckCircle2, XCircle } from 'lucide-react';
import { MARKETPLACE_META } from '../utils/pdfConstants.js';

export default function History({
  sessionHistory,
  onDownloadLabels,
  onDownloadInvoices,
  onClearSession,
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Processing History
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Session-only log kept in browser memory. Nothing is saved to disk or external servers.
          </p>
        </div>

        {sessionHistory.length > 0 && (
          <button
            type="button"
            onClick={onClearSession}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Session History
          </button>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        {sessionHistory.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="rounded-full bg-slate-100 p-3 text-slate-500">
              <HistoryIcon className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-medium text-slate-900">No session history yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Completed PDF batches will appear here for quick re-download during this session.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-3">Time</th>
                  <th className="px-4 py-3">Files</th>
                  <th className="px-4 py-3">Marketplace</th>
                  <th className="px-4 py-3">Pages</th>
                  <th className="px-4 py-3">Labels</th>
                  <th className="px-4 py-3">Invoices (A4)</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sessionHistory.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-6 py-3.5 text-xs text-slate-500">
                      {new Date(item.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3.5 font-medium text-slate-900" title={item.fileNames.join(', ')}>
                      {item.fileNames.join(', ')}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {MARKETPLACE_META[item.marketplace]?.label || item.marketplace}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{item.pageCount}</td>
                    <td className="px-4 py-3.5 text-slate-700">{item.labelsCount}</td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {item.invoicesCount} (
                      {item.invoicePrintFormat === 'thermal_4x6'
                        ? `${item.invoiceA4Pages} p · 4×6 Thermal`
                        : `${item.invoiceA4Pages} p · ${item.invoicesPerPage}/page`}
                      )
                    </td>
                    <td className="px-4 py-3.5">
                      {item.status === 'Completed' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Completed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
                          <XCircle className="h-3.5 w-3.5" />
                          {item.status}
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      {item.status === 'Completed' ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onDownloadLabels(item.labelPdfBytes)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Download className="h-3 w-3" />
                            Labels
                          </button>
                          {item.invoicePdfBytes && (
                            <button
                              type="button"
                              onClick={() => onDownloadInvoices(item.invoicePdfBytes, item.invoiceFilename)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <Download className="h-3 w-3" />
                              Invoices
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-rose-600">{item.error || 'Failed'}</span>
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
