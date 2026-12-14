import React from 'react';
import { ShieldCheck, Menu, X } from 'lucide-react';

export default function Navbar({ mobileMenuOpen, onToggleMobileMenu }) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
            aria-label="Toggle navigation"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <div className="flex flex-col">
            <span className="text-lg font-semibold tracking-tight text-slate-900">
              Kairvo Label Cutter
            </span>
            <span className="text-xs font-medium text-slate-500">
              Kairvo Enterprises · Marketplace Shipping Utility
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Browser-Only Processing · Zero Server Upload</span>
          <span className="sm:hidden">Local Only</span>
        </div>
      </div>
    </header>
  );
}
