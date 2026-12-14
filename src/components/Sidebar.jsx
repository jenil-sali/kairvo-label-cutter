import React from 'react';
import { LayoutDashboard, Scissors, History, Settings } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'process', label: 'Process PDF', icon: Scissors },
  { id: 'history', label: 'Processing History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ activePage, onNavigate, historyCount = 0, mobileOpen, onCloseMobile }) {
  const navContent = (
    <nav className="flex flex-col gap-1 p-3" aria-label="Main navigation">
      <div className="px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
        Workspace
      </div>
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activePage === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onNavigate(item.id);
              if (onCloseMobile) onCloseMobile();
            }}
            className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
              isActive
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-3">
              <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-500'}`} />
              {item.label}
            </span>
            {item.id === 'history' && historyCount > 0 && (
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                  isActive ? 'bg-slate-700 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {historyCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-16">{navContent}</div>
      </aside>

      {/* Mobile/Tablet drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/30" onClick={onCloseMobile} />
          <aside className="relative z-50 w-64 border-r border-slate-200 bg-white shadow-lg">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
