import { MARKETPLACES } from '../utils/pdfConstants.js';

const FLIPKART_RULES = [
  { pattern: /\bordered\s+through\b[\s\S]{0,30}\bflipkart\b/i, weight: 35, label: 'Ordered through Flipkart' },
  { pattern: /\bflipkart\b/i, weight: 25, label: 'Flipkart keyword' },
  { pattern: /\be-?kart\s+logistics\b/i, weight: 30, label: 'E-Kart Logistics' },
  { pattern: /\bawb\s*no\.?\s*(fmp|sf)/i, weight: 25, label: 'Flipkart AWB format' },
  { pattern: /\bfmp[cp]\d{6,}/i, weight: 20, label: 'FMP tracking ID' },
  { pattern: /\bhbd\s*:\s*\d+/i, weight: 15, label: 'HBD dispatch field' },
  { pattern: /\bcpd\s*:\s*\d+/i, weight: 15, label: 'CPD dispatch field' },
  { pattern: /\buse\s+transparent\s+packaging\b/i, weight: 15, label: 'Use Transparent Packaging' },
  { pattern: /\bnot\s+for\s+resale\b/i, weight: 12, label: 'Not for resale footer' },
  { pattern: /\bseller\s+registered\s+address\b/i, weight: 10, label: 'Seller Registered Address' },
];

const MEESHO_RULES = [
  { pattern: /\bmeesho\b/i, weight: 40, label: 'Meesho keyword' },
  { pattern: /\bif\s+undelivered,\s*return\s+to\s*:/i, weight: 25, label: 'If undelivered, return to' },
  { pattern: /\boriginal\s+for\s+recipient\b/i, weight: 25, label: 'Original For Recipient' },
  { pattern: /\bbill\s+to\s*\/\s*ship\s+to\b/i, weight: 22, label: 'BILL TO / SHIP TO' },
  { pattern: /\bpurchase\s+order\s+no\.?\b/i, weight: 20, label: 'Purchase Order No.' },
  { pattern: /\bdestination\s+code\b/i, weight: 18, label: 'Destination Code' },
  { pattern: /\breturn\s+code\b/i, weight: 18, label: 'Return Code' },
  { pattern: /\btax\s+is\s+not\s+payable\s+on\s+reverse\s+charge\s+basis\b/i, weight: 25, label: 'Meesho reverse-charge footer' },
  { pattern: /\bprepaid\s*:\s*do\s+not\s+collect\s+cash\b/i, weight: 18, label: 'Prepaid cash notice' },
  { pattern: /\b(xpress\s*bees|valmo|shadowfax|delhivery|ecom\s*express)\b/i, weight: 12, label: 'Meesho courier partner' },
  { pattern: /\bother\s+charges\b[\s\S]{0,60}\bigst\b/i, weight: 10, label: 'Other Charges GST row' },
];

/**
 * Identify marketplace (Flipkart vs Meesho) from analyzed PDF pages
 * using text keywords + layout geometry signals.
 * Returns low confidence + needsManualSelection=true when uncertain.
 */
export function detectMarketplace(pageAnalyses) {
  const samplePages = (pageAnalyses || []).slice(0, 5);
  if (samplePages.length === 0) {
    return {
      marketplace: MARKETPLACES.UNKNOWN,
      suggestedMarketplace: null,
      confidence: 0,
      scores: { flipkart: 0, meesho: 0 },
      reasons: ['No pages available to inspect'],
      needsManualSelection: true,
    };
  }

  const combinedText = samplePages.map((p) => p.fullText || '').join('\n');
  let flipkartScore = 0;
  let meeshoScore = 0;
  const flipkartReasons = [];
  const meeshoReasons = [];

  for (const rule of FLIPKART_RULES) {
    if (rule.pattern.test(combinedText)) {
      flipkartScore += rule.weight;
      flipkartReasons.push(rule.label);
    }
  }

  for (const rule of MEESHO_RULES) {
    if (rule.pattern.test(combinedText)) {
      meeshoScore += rule.weight;
      meeshoReasons.push(rule.label);
    }
  }

  // Structural layout hints from page 1 vector rectangles
  const firstPage = samplePages[0];
  if (firstPage?.vectors?.rectangles?.length) {
    const pageW = firstPage.width || 595.28;
    const pageH = firstPage.height || 841.89;
    const upperRects = firstPage.vectors.rectangles.filter(
      (r) => r.y < pageH * 0.55 && r.height > pageH * 0.18
    );

    const hasNarrowCenteredBox = upperRects.some((r) => {
      const center = r.x + r.width / 2;
      return (
        r.width >= pageW * 0.28 &&
        r.width <= pageW * 0.58 &&
        Math.abs(center - pageW / 2) <= pageW * 0.14
      );
    });

    const hasWideUpperBox = upperRects.some((r) => r.width >= pageW * 0.72);

    if (hasNarrowCenteredBox) {
      flipkartScore += 12;
      flipkartReasons.push('Centered portrait shipping label geometry');
    }
    if (hasWideUpperBox) {
      meeshoScore += 12;
      meeshoReasons.push('Full-width upper shipping label geometry');
    }
  }

  const maxScore = Math.max(flipkartScore, meeshoScore);
  const diff = Math.abs(flipkartScore - meeshoScore);
  const totalScore = flipkartScore + meeshoScore;

  if (maxScore < 25 || diff < 15) {
    return {
      marketplace: MARKETPLACES.UNKNOWN,
      suggestedMarketplace:
        flipkartScore > meeshoScore
          ? MARKETPLACES.FLIPKART
          : meeshoScore > flipkartScore
            ? MARKETPLACES.MEESHO
            : null,
      confidence: totalScore > 0 ? Number((diff / (totalScore + 40)).toFixed(2)) : 0,
      scores: { flipkart: flipkartScore, meesho: meeshoScore },
      reasons:
        maxScore < 25
          ? ['Insufficient marketplace text/layout signals detected']
          : ['Conflicting Flipkart and Meesho signals detected'],
      needsManualSelection: true,
    };
  }

  const winner = flipkartScore > meeshoScore ? MARKETPLACES.FLIPKART : MARKETPLACES.MEESHO;
  const confidence = Math.min(0.99, Number((diff / (totalScore + 15) + Math.min(maxScore, 100) / 200).toFixed(2)));
  const needsManualSelection = confidence < 0.55;

  return {
    marketplace: needsManualSelection ? MARKETPLACES.UNKNOWN : winner,
    suggestedMarketplace: winner,
    confidence,
    scores: { flipkart: flipkartScore, meesho: meeshoScore },
    reasons: winner === MARKETPLACES.FLIPKART ? flipkartReasons : meeshoReasons,
    needsManualSelection,
  };
}
