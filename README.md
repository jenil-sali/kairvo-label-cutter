# Kairvo Label Cutter

**Kairvo Label Cutter** is a client-side web application built for **Kairvo Enterprises** to automate cropping, resizing, and print-ready layout generation for **Flipkart** and **Meesho** shipping PDFs.

All PDF parsing, detection, cropping, preview rendering, and PDF generation runs **100% locally inside the browser** using `pdfjs-dist` and `pdf-lib`. No customer addresses, phone numbers, AWB numbers, or invoices are ever uploaded to an external server or stored permanently.

---

## Features

- **Marketplace Auto-Detection & Manual Fallback**
  - Automatically identifies Flipkart and Meesho layouts using text anchors and structural geometry.
  - Prompts for manual selection if detection confidence is low—never silently processes an uncertain document with the wrong template.
- **Per-Page Automatic Cropping Engine**
  - Processes every page independently to accommodate taller addresses, multiple SKU rows, and varying invoice heights.
  - Combines PDF text coordinates, vector lines/rectangles, and canvas pixel ink analysis to locate:
    - Upper shipping label boundaries (`3 × 5 in` Portrait for Flipkart; `4 × 4 in` Square for Meesho).
    - Horizontal dashed/solid separator lines.
    - Lower tax invoice boundaries (`Invoices_A4.pdf`, 2 invoices per A4 portrait page by default).
- **Interactive Visual Crop Correction**
  - Drag to move or resize shipping label and tax invoice rectangles per page.
  - Fine-tune coordinates in PDF points, reset to auto-detection, or apply adjustments to similar/all pages.
- **Exact Physical Print Output**
  - **Flipkart Shipping Labels (`Shipping_Labels.pdf`)**: `3 × 5 inches` Portrait (`216 × 360 pt`), aspect-ratio preserved (`contain`), centered with clean margins.
  - **Flipkart Tax Invoices**:
    - **A4 Paper (`Flipkart_Invoices_A4.pdf`, Default)**: A4 Portrait (`595.28 × 841.89 pt`), `2` invoices per page (upper & lower slots, optional dotted cut line) or compact `3` per page.
    - **4×6 Thermal Printer (`Flipkart_Invoices_4x6_Thermal.pdf`)**: `4 × 6 inches` Portrait (`288 × 432 pt`), `1` cropped invoice per page, proportionally scaled and centered without distortion; switchable on the results screen without re-uploading or re-running detection.
  - **Meesho Shipping Labels (`Shipping_Labels.pdf`)**: `4 × 4 inches` Square (`288 × 288 pt`), aspect-ratio preserved (`contain`), centered with clean margins.
  - **Meesho Tax Invoices (`Invoices_A4.pdf`)**: A4 Portrait (`210 × 297 mm` / `595.28 × 841.89 pt`), **2 invoices per page by default** (upper & lower slots). Odd final invoices sit in the upper slot on the final page without duplication or omission.
- **Session Reset & Output Validation**
  - Re-opens generated PDFs to verify page counts and exact dimensions before enabling downloads.
  - Includes a **Reset / Start New Batch** button on the results screen (with confirmation if outputs have not been downloaded yet) that revokes Blob URLs and clears uploaded files, previews, and session counters.

---

## Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS v4, Lucide React
- **PDF Inspection & Previews**: `pdfjs-dist` (with Vite Web Worker support)
- **PDF Cropping & Generation**: `pdf-lib`
- **Testing**: Vitest

---

## Project Structure

```text
src/
  components/
    CropEditor.jsx
    DashboardCard.jsx
    DownloadCard.jsx
    FileUploader.jsx
    MarketplaceSelector.jsx
    Navbar.jsx
    PdfPreview.jsx
    ProcessingProgress.jsx
    Sidebar.jsx
  hooks/
    usePdfProcessing.js
  pages/
    Dashboard.jsx
    History.jsx
    ProcessPdf.jsx
    Settings.jsx
    PreviewResults.jsx
  services/
    coordinateConverter.js
    cropDetector.js
    invoicePdfGenerator.js
    marketplaceDetector.js
    pdfReader.js
    pdfValidator.js
    shippingLabelGenerator.js
  utils/
    downloadUtils.js
    fileValidation.js
    pdfConstants.js
  App.jsx
  index.css
  main.jsx
tests/
  pdfPipeline.test.js
```

---

## Installation & Usage

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Run automated PDF pipeline tests
npm test

# Build for production
npm run build

# Preview production build locally
npm run preview
```

### Workflow

1. Open **Process PDF** (or click **Upload Shipping PDF** on the **Dashboard**).
2. Drag and drop one or more Flipkart or Meesho `.pdf` files.
3. Choose **Auto Detect**, **Flipkart**, or **Meesho**, and select **2 per A4 page (Default)** or **3 per A4 page (Compact)**.
4. Click **Process PDF** (or **Inspect Crops** to review boundaries before generating).
5. Preview the generated pages and download `Shipping_Labels.pdf` and `Invoices_A4.pdf`.

---

## Testing & Known Limitations

- **Automated Verification (`npm test`)**: Verified against synthetic multi-page Flipkart (18 pages including multi-SKU taller pages), Meesho (2 pages), odd invoice counts (5 pages -> 3 A4 pages with upper-slot placement), manual crop adjustments, coordinate rotation math, and invalid/corrupted PDF error handling.
- **Visual/Browser Scope**: Vector clipping uses PDF Form XObject `/BBox` boundaries via `pdf-lib` `embedPage`, preserving vector text and barcode crispness without rasterizing pages.
- **Scanned / Raster-Only PDFs**: Scanned image-only PDFs without embedded text will trigger low-confidence marketplace confirmation and rely on pixel-ink boundary detection plus manual crop review.
- **Meesho Variations**: Meesho courier layouts (Xpress Bees, Delhivery, Valmo, Shadowfax) are supported via text anchors and horizontal rule detection; if a new courier template shifts layout significantly, pages are flagged for quick adjustment in the Crop Editor.
