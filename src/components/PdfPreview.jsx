import React from 'react';

export default function PdfPreview({ thumbs, totalCount, aspectClass = 'aspect-[3/5]', emptyLabel }) {
  if (!thumbs || thumbs.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
        {emptyLabel || 'No preview pages available.'}
      </div>
    );
  }

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {thumbs.map((thumb) => (
          <div
            key={thumb.pageNumber}
            className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
          >
            <div className={`flex items-center justify-center bg-white p-1.5 ${aspectClass}`}>
              <img
                src={thumb.dataUrl}
                alt={`Generated page ${thumb.pageNumber}`}
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div className="border-t border-slate-200 px-2 py-1 text-center text-[11px] font-medium text-slate-600">
              Page {thumb.pageNumber}
            </div>
          </div>
        ))}
      </div>
      {totalCount > thumbs.length && (
        <p className="mt-2.5 text-xs text-slate-500">
          Showing first {thumbs.length} of {totalCount} generated pages. All {totalCount} pages are included in the downloaded PDF.
        </p>
      )}
    </div>
  );
}
