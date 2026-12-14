import React, { useRef, useState } from 'react';
import { UploadCloud, FileText, Trash2, AlertTriangle, XCircle, CheckCircle2 } from 'lucide-react';
import { formatFileSize } from '../utils/fileValidation.js';

export default function FileUploader({
  files,
  onAddFiles,
  onRemoveFile,
  onClearFiles,
  disabled,
  fileInputResetKey = 0,
}) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled) return;
    if (e.dataTransfer?.files?.length) {
      onAddFiles(e.dataTransfer.files);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleFileChange = (e) => {
    if (e.target.files?.length) {
      onAddFiles(e.target.files);
      e.target.value = '';
    }
  };

  const readyFiles = files.filter((f) => f.status === 'ready');
  const totalPages = readyFiles.reduce((sum, f) => sum + f.pageCount, 0);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Upload Shipping PDFs</h2>
          <p className="text-sm text-slate-500">
            Upload one or more Flipkart or Meesho shipping PDFs. All pages stay in browser memory.
          </p>
        </div>
        {files.length > 0 && (
          <button
            type="button"
            onClick={onClearFiles}
            disabled={disabled}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear List
          </button>
        )}
      </div>

      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
          isDragging
            ? 'border-slate-900 bg-slate-50'
            : 'border-slate-300 bg-slate-50/50 hover:border-slate-400'
        } ${disabled ? 'pointer-events-none opacity-60' : ''}`}
      >
        <div className="rounded-full bg-white p-3 shadow-xs ring-1 ring-slate-200">
          <UploadCloud className="h-6 w-6 text-slate-700" />
        </div>
        <p className="mt-3 text-sm font-medium text-slate-900">
          Drag and drop your shipping PDF files here
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Supports batch PDF uploads (.pdf only) · Processed locally without external APIs
        </p>
        <input
          key={fileInputResetKey}
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={disabled}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          Browse PDF
        </button>
      </div>

      {files.length > 0 && (
        <div className="mt-5 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>
              {files.length} file{files.length === 1 ? '' : 's'} selected ({readyFiles.length} valid)
            </span>
            <span>Total pages: {totalPages}</span>
          </div>

          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {files.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 p-3.5">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-600">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{item.fileName}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span>{formatFileSize(item.size)}</span>
                      {item.status === 'ready' && (
                        <>
                          <span>·</span>
                          <span className="font-medium text-slate-700">
                            {item.pageCount} {item.pageCount === 1 ? 'page' : 'pages'}
                          </span>
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Ready
                          </span>
                        </>
                      )}
                    </div>

                    {item.error && (
                      <div className="mt-2 flex items-start gap-1.5 rounded-md bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{item.error}</span>
                      </div>
                    )}

                    {item.warning && (
                      <div className="mt-2 flex items-start gap-1.5 rounded-md bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{item.warning}</span>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onRemoveFile(item.id)}
                  disabled={disabled}
                  className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                  title="Remove file"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
