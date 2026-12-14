import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar.jsx';
import Sidebar from './components/Sidebar.jsx';
import Dashboard from './pages/Dashboard.jsx';
import ProcessPdf from './pages/ProcessPdf.jsx';
import History from './pages/History.jsx';
import Settings from './pages/Settings.jsx';
import { usePdfProcessing } from './hooks/usePdfProcessing.js';

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const processing = usePdfProcessing();

  // Clear temporary in-memory files when closing tab
  useEffect(() => {
    const handleUnload = () => {
      processing.clearSession();
    };
    window.addEventListener('beforeunload', handleUnload);
    return () => window.removeEventListener('beforeunload', handleUnload);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goToProcess = () => {
    setActivePage('process');
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Navbar
        mobileMenuOpen={mobileMenuOpen}
        onToggleMobileMenu={() => setMobileMenuOpen((v) => !v)}
      />

      <div className="mx-auto flex w-full max-w-7xl flex-1">
        <Sidebar
          activePage={activePage}
          onNavigate={setActivePage}
          historyCount={processing.sessionHistory.length}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          {activePage === 'dashboard' && (
            <Dashboard
              sessionStats={processing.sessionStats}
              sessionHistory={processing.sessionHistory}
              onStartUpload={goToProcess}
              onDownloadLabels={processing.downloadLabels}
              onDownloadInvoices={processing.downloadInvoices}
            />
          )}

          {activePage === 'process' && (
            <ProcessPdf
              uploadedFiles={processing.uploadedFiles}
              onAddFiles={processing.addFiles}
              onRemoveFile={processing.removeFile}
              onClearFiles={processing.clearFiles}
              selectedMarketplace={processing.selectedMarketplace}
              onSelectMarketplace={processing.setSelectedMarketplace}
              resolvedMarketplace={processing.resolvedMarketplace}
              invoicesPerPage={processing.invoicesPerPage}
              onSelectInvoicesPerPage={processing.setInvoicesPerPage}
              flipkartInvoiceFormat={processing.flipkartInvoiceFormat}
              onSelectFlipkartInvoiceFormat={processing.setFlipkartInvoiceFormat}
              onSwitchFlipkartInvoiceFormat={processing.switchFlipkartInvoiceFormat}
              isSwitchingInvoiceFormat={processing.isSwitchingInvoiceFormat}
              stage={processing.stage}
              setStage={processing.setStage}
              errorMessage={processing.errorMessage}
              marketplaceDetection={processing.marketplaceDetection}
              progress={processing.progress}
              analyzedPages={processing.analyzedPages}
              generatedOutput={processing.generatedOutput}
              allOutputsDownloaded={processing.allOutputsDownloaded}
              fileInputResetKey={processing.fileInputResetKey}
              onStartProcessing={processing.startProcessing}
              onUpdateCrop={processing.updatePageCrop}
              onResetPage={processing.resetPageCrop}
              onApplyToPages={processing.applyCropToAllPages}
              onFinalizeFromReview={processing.finalizeFromReview}
              onResetBatch={processing.resetBatch}
              onDownloadLabels={processing.downloadLabels}
              onDownloadInvoices={processing.downloadInvoices}
              onDownloadBoth={processing.downloadBoth}
              onReturnDashboard={() => setActivePage('dashboard')}
            />
          )}

          {activePage === 'history' && (
            <History
              sessionHistory={processing.sessionHistory}
              onDownloadLabels={processing.downloadLabels}
              onDownloadInvoices={processing.downloadInvoices}
              onClearSession={processing.clearSession}
            />
          )}

          {activePage === 'settings' && (
            <Settings
              settings={processing.settings}
              onUpdateSettings={processing.updateSettings}
              onClearSession={processing.clearSession}
              onSyncDefaults={(patch) => {
                if (patch.defaultMarketplace) {
                  processing.setSelectedMarketplace(patch.defaultMarketplace);
                }
                if (patch.defaultInvoiceLayout) {
                  processing.setInvoicesPerPage(patch.defaultInvoiceLayout);
                }
                if (patch.defaultFlipkartInvoiceFormat) {
                  processing.setFlipkartInvoiceFormat(patch.defaultFlipkartInvoiceFormat);
                }
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
