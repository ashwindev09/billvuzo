export type SeoPageKey = 'landing' | 'about' | 'contact' | 'privacy' | 'terms' | 'legal' | 'signin' | 'signup';

export interface FaqEntry {
  q: string;
  a: string;
}

export interface ComparisonRow {
  feature: string;
  manual: string;
  paidApps: string;
  billvuz: string;
}

export interface PageSeoMeta {
  title: string;
  description: string;
  path: string;
  robots: string;
}

export const LANDING_FAQS: readonly FaqEntry[] = [
  {
    q: 'Is Billvuz completely free billing software?',
    a: 'Yes. Billvuz is 100% free forever with no monthly subscription, no trial expiry, and no credit card required. You get unlimited products, customers, GST and non-GST invoices, live POS checkout, barcode labels, warehouses, branches, staff payroll, and A4 or 80mm thermal printing free.',
  },
  {
    q: 'Can I use Billvuz for both GST and non-GST billing?',
    a: 'Yes. Toggle GST calculation on or off anytime inside Settings, set your default rate (5%, 12%, 18%, 28%, or 0%), and choose tax-inclusive or tax-exclusive pricing per bill with automatic CGST, SGST, or IGST breakdowns.',
  },
  {
    q: 'Does Billvuz have a special mode for cafes and restaurants?',
    a: 'Yes. Selecting Cafe or Cafe / Restaurant during setup or in Settings switches your workspace and logo to a warm crimson red theme and sets completed POS invoices and previews to 80mm thermal receipts by default, while keeping Standard A4 one click away.',
  },
  {
    q: 'Which invoice and receipt formats are supported?',
    a: 'Billvuz supports crisp Standard A4 invoices with multi-page PDF pagination and compact 80mm thermal receipts, including full Unicode and Malayalam font support for regional retail shops and cafes.',
  },
  {
    q: 'Does my data sync across multiple devices in real time?',
    a: 'Yes. Every invoice, customer, expense, purchase order, and stock adjustment syncs live across signed-in browsers via Cloud Firestore with atomic stock updates and zero manual refresh.',
  },
  {
    q: 'Can I scan barcodes and print shelf labels for free?',
    a: 'Yes. Generate printable barcode sheets inside Inventory, scan products with USB handheld scanners on desktop or your phone camera on mobile, and add matched items straight into your live POS cart.',
  },
  {
    q: 'Can I export my invoices, GST summaries, and reports?',
    a: 'Yes. Export filtered invoices, inventory, customers, suppliers, expenses, and GST tax summaries to formula-safe CSV files free, or connect optional Google Sheets export directly from Reports.',
  },
  {
    q: 'How is Billvuz different from free-trial billing apps?',
    a: 'Many billing tools advertise a free plan but cap invoice counts, lock desktop access, or hide multi-branch and report exports behind paid upgrades. Billvuz includes every live billing, inventory, and reporting module free with no hidden fees.',
  },
] as const;

export const COMPARISON_ROWS: readonly ComparisonRow[] = [
  {
    feature: 'Monthly cost & invoice limit',
    manual: 'Paper books & printing costs',
    paidApps: 'Free trial or capped invoices',
    billvuz: '₹0 forever · Unlimited invoices',
  },
  {
    feature: 'GST & non-GST invoicing',
    manual: 'Manual tax math & errors',
    paidApps: 'Often paywalled per outlet',
    billvuz: 'Included free (5 / 12 / 18 / 28%)',
  },
  {
    feature: 'A4 PDF & 80mm thermal printing',
    manual: 'Not available',
    paidApps: 'Thermal add-on on paid tiers',
    billvuz: 'Both built in free (Malayalam ready)',
  },
  {
    feature: 'Cafe red theme & thermal default',
    manual: 'No workspace customization',
    paidApps: 'Separate paid restaurant plan',
    billvuz: 'Automatic red theme + 80mm default',
  },
  {
    feature: 'Inventory & barcode labels',
    manual: 'Manual stock register checks',
    paidApps: 'Limited SKUs or add-on fee',
    billvuz: 'Unlimited SKUs, EAN-13 & USB scan',
  },
  {
    feature: 'Multi-device cloud sync',
    manual: 'Stuck in one shop counter book',
    paidApps: 'Desktop sync costs extra',
    billvuz: 'Live Cloud Firestore sync included',
  },
  {
    feature: 'CSV & Google Sheets export',
    manual: 'Re-type into spreadsheets',
    paidApps: 'Pro tier required',
    billvuz: 'Free formula-safe CSV & Sheets',
  },
] as const;

export const HOW_TO_STEPS = [
  {
    num: '01',
    name: 'Set up your free business workspace',
    text: 'Sign in with Google or email, enter your business name, currency, GST rate, and choose your category (Retail, Wholesale, Pharmacy, Cafe, or Services). Cafe accounts automatically activate the crimson red theme and 80mm thermal receipt default.',
  },
  {
    num: '02',
    name: 'Add products, barcodes, and customers',
    text: 'Enter items, selling prices, stock thresholds, and customer details once. Generate printable barcode labels and let repeat buyers auto-fill during checkout.',
  },
  {
    num: '03',
    name: 'Issue free bills and track live profit',
    text: 'Complete sales in POS, print or download A4 PDFs and 80mm thermal receipts, and monitor 1D/7D/30D/12M sales, expenses, and GST totals in real time.',
  },
] as const;

export const PAGE_SEO_META: Record<SeoPageKey, PageSeoMeta> = {
  landing: {
    title: 'Billvuz – Free Billing Software, POS & GST Invoices',
    description:
      'Free billing software, POS, inventory, and GST invoice generator for shops and cafes. Print A4 or 80mm thermal receipts free with live cloud sync.',
    path: '/',
    robots: 'index, follow, max-image-preview:large, max-snippet:-1',
  },
  about: {
    title: 'About Billvuz – Free Billing Software for Businesses',
    description:
      'Learn how Billvuz delivers free billing software, GST invoicing, POS, and live inventory for retail stores, wholesalers, and cafes with zero fees.',
    path: '/about',
    robots: 'index, follow, max-image-preview:large, max-snippet:-1',
  },
  contact: {
    title: 'Contact Billvuz – Free Billing Software Support',
    description:
      'Contact Billvuz support for help with free billing software, GST setup, thermal receipts, barcode printing, or account inquiries.',
    path: '/contact',
    robots: 'index, follow, max-image-preview:large, max-snippet:-1',
  },
  privacy: {
    title: 'Privacy Policy – Billvuz Free Billing Software',
    description:
      'Read how Billvuz protects your workspace data, invoices, customer records, and Google account permissions in our free billing software.',
    path: '/privacy',
    robots: 'index, follow',
  },
  terms: {
    title: 'Terms of Service – Billvuz Free Billing Software',
    description:
      'Review the terms of service governing your free Billvuz billing software workspace, GST invoicing tools, and account responsibilities.',
    path: '/terms',
    robots: 'index, follow',
  },
  legal: {
    title: 'Legal & Compliance – Billvuz Free Billing Software',
    description:
      'Access legal notices, acceptable use disclosures, and compliance information for Billvuz free billing software and POS services.',
    path: '/legal',
    robots: 'index, follow',
  },
  signin: {
    title: 'Sign In – Billvuz Free Billing Software',
    description:
      'Sign in to your free Billvuz billing software workspace to manage POS checkout, GST invoices, inventory, and live sales reports.',
    path: '/signin',
    robots: 'noindex, follow',
  },
  signup: {
    title: 'Create Free Account – Billvuz Billing Software',
    description:
      'Create a free Billvuz account in under a minute for unlimited GST invoices, POS billing, cafe 80mm thermal receipts, and live stock tracking.',
    path: '/signup',
    robots: 'noindex, follow',
  },
};

export function buildStructuredDataGraph(origin: string, page: SeoPageKey = 'landing') {
  const safeOrigin = origin.replace(/\/+$/, '');
  const meta = PAGE_SEO_META[page] || PAGE_SEO_META.landing;
  const canonicalUrl = `${safeOrigin}${meta.path === '/' ? '/' : meta.path}`;

  const graph: Record<string, unknown>[] = [
    {
      '@type': 'Organization',
      '@id': `${safeOrigin}/#organization`,
      name: 'Billvuz',
      url: `${safeOrigin}/`,
      logo: {
        '@type': 'ImageObject',
        url: `${safeOrigin}/billvuz-icon.png`,
        width: 512,
        height: 512,
      },
      email: 'support@billvuz.app',
      description:
        'Billvuz builds free cloud billing software, point-of-sale (POS), GST invoicing, and inventory management tools for independent shops, cafes, wholesalers, and service businesses.',
    },
    {
      '@type': 'WebSite',
      '@id': `${safeOrigin}/#website`,
      url: `${safeOrigin}/`,
      name: 'Billvuz',
      description: meta.description,
      publisher: { '@id': `${safeOrigin}/#organization` },
      inLanguage: 'en',
    },
    {
      '@type': 'SoftwareApplication',
      '@id': `${safeOrigin}/#software`,
      name: 'Billvuz Free Billing Software',
      url: `${safeOrigin}/`,
      image: `${safeOrigin}/billvuz-poster.png`,
      operatingSystem: 'All (Web, Android, iOS, Windows, macOS)',
      browserRequirements: 'Requires JavaScript. Modern web browser.',
      applicationCategory: 'BusinessApplication',
      applicationSubCategory: 'Free Billing Software, POS & GST Invoicing',
      isAccessibleForFree: true,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'INR',
        description: 'Free forever billing software with unlimited products, customers, and invoices.',
      },
      featureList: [
        'Free unlimited GST and non-GST invoicing',
        'Live point-of-sale (POS) checkout with barcode scanning',
        'Standard A4 multi-page PDF and 80mm thermal receipt printing',
        'Dedicated Cafe category with warm crimson red theme and 80mm thermal default',
        'Malayalam and full Unicode invoice font support',
        'Real-time inventory tracking with EAN-13 printable barcode labels',
        'Multi-warehouse stock, suppliers, purchase orders, and branches',
        'Staff directory, monthly payroll tracking, and expense management',
        '1D, 7D, 30D, and 12M sales trend analytics and cash flow reports',
        'Formula-safe CSV and Google Sheets export',
      ],
      provider: { '@id': `${safeOrigin}/#organization` },
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home',
          item: `${safeOrigin}/`,
        },
        ...(page !== 'landing'
          ? [
              {
                '@type': 'ListItem',
                position: 2,
                name: meta.title.split(' – ')[0],
                item: canonicalUrl,
              },
            ]
          : []),
      ],
    },
  ];

  if (page === 'landing') {
    graph.push({
      '@type': 'HowTo',
      '@id': `${safeOrigin}/#howto`,
      name: 'How to start billing free with Billvuz',
      description: 'Set up your free billing workspace, add inventory, and issue GST or 80mm thermal receipts in three steps.',
      totalTime: 'PT2M',
      estimatedCost: {
        '@type': 'MonetaryAmount',
        currency: 'INR',
        value: '0',
      },
      step: HOW_TO_STEPS.map((s, idx) => ({
        '@type': 'HowToStep',
        position: idx + 1,
        name: s.name,
        text: s.text,
      })),
    });

    graph.push({
      '@type': 'FAQPage',
      '@id': `${safeOrigin}/#faq`,
      mainEntity: LANDING_FAQS.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.a,
        },
      })),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  const selector = `meta[${attr}="${key}"]`;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function syncDocumentSeo(page: SeoPageKey): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const origin = window.location.origin;
  const meta = PAGE_SEO_META[page] || PAGE_SEO_META.landing;
  const canonicalUrl = `${origin}${meta.path === '/' ? '/' : meta.path}`;
  const posterUrl = `${origin}/billvuz-poster.png`;

  document.title = meta.title;
  upsertMeta('name', 'title', meta.title);
  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', meta.robots);

  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:site_name', 'Billvuz');
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:image', posterUrl);

  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:url', canonicalUrl);
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);
  upsertMeta('name', 'twitter:image', posterUrl);

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', canonicalUrl);

  let ldScript = document.head.querySelector<HTMLScriptElement>('script[type="application/ld+json"]');
  if (!ldScript) {
    ldScript = document.createElement('script');
    ldScript.setAttribute('type', 'application/ld+json');
    document.head.appendChild(ldScript);
  }
  ldScript.textContent = JSON.stringify(buildStructuredDataGraph(origin, page));
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeSafeSeoOrigin(origin: string): string {
  const cleaned = String(origin || '').replace(/[\r\n\t\u0000-\u001f\u007f]/g, '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // invalid origin
  }
  return '';
}

export function buildRobotsTxt(origin: string): string {
  const safeOrigin = normalizeSafeSeoOrigin(origin);
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    '',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    '',
    'User-agent: GPTBot',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    'User-agent: ClaudeBot',
    'Allow: /',
    '',
    'User-agent: Google-Extended',
    'Allow: /',
    '',
    ...(safeOrigin ? [`Sitemap: ${safeOrigin}/sitemap.xml`] : []),
    '',
  ].join('\n');
}

export function buildSitemapXml(origin: string): string {
  const safeOrigin = normalizeSafeSeoOrigin(origin);
  const lastmod = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${safeOrigin}/`, priority: '1.0', changefreq: 'weekly' },
    { loc: `${safeOrigin}/about`, priority: '0.8', changefreq: 'monthly' },
    { loc: `${safeOrigin}/contact`, priority: '0.7', changefreq: 'monthly' },
    { loc: `${safeOrigin}/privacy`, priority: '0.3', changefreq: 'yearly' },
    { loc: `${safeOrigin}/terms`, priority: '0.3', changefreq: 'yearly' },
    { loc: `${safeOrigin}/legal`, priority: '0.3', changefreq: 'yearly' },
  ];
  const entries = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

export function buildLlmsTxt(origin: string): string {
  const safeOrigin = normalizeSafeSeoOrigin(origin);
  return [
    '# Billvuz',
    '',
    '> Billvuz is free cloud billing software, point-of-sale (POS), GST invoice generator, and inventory management workspace for retail stores, wholesalers, pharmacies, cafes, and service businesses. Forever free with no subscriptions, no invoice caps, and no credit card required.',
    '',
    '## Core Pages',
    `- [Home](${safeOrigin}/): Free billing software overview, interactive Cafe red-theme spotlight, comparison table, and FAQs.`,
    `- [About](${safeOrigin}/about): Mission, architecture highlights, and free-forever commitments.`,
    `- [Contact](${safeOrigin}/contact): Support email (support@billvuz.app) and help hours (9:00 AM - 6:00 PM IST).`,
    `- [Full Specification](${safeOrigin}/llms-full.txt): Complete factual feature list, comparison data, and FAQ answers.`,
    '',
    '## Key Free Capabilities',
    '- Unlimited products, customers, suppliers, and GST or non-GST invoices (₹0 forever).',
    '- Live POS checkout with USB handheld and mobile camera barcode scanning.',
    '- Standard A4 multi-page PDF and 80mm thermal receipts with Malayalam and Unicode font support.',
    '- Dedicated Cafe & Cafe / Restaurant category with automatic warm crimson red theme and 80mm thermal receipt default.',
    '- Real-time Cloud Firestore sync, 1D/7D/30D/12M sales trend analytics, cash flow reports, and CSV/Google Sheets export.',
    '',
  ].join('\n');
}

export function buildLlmsFullTxt(origin: string): string {
  const safeOrigin = normalizeSafeSeoOrigin(origin);
  const faqBlock = LANDING_FAQS.map((f) => `### ${f.q}\n${f.a}`).join('\n\n');
  const compareBlock = COMPARISON_ROWS.map(
    (r) => `| ${r.feature} | ${r.manual} | ${r.paidApps} | ${r.billvuz} |`
  ).join('\n');
  const stepsBlock = HOW_TO_STEPS.map((s) => `${s.num}. **${s.name}**: ${s.text}`).join('\n');

  return [
    '# Billvuz — Free Billing Software (Full Reference)',
    '',
    '> Billvuz is 100% free cloud billing software, POS system, GST invoice generator, and inventory manager built for small businesses, retail shops, wholesalers, pharmacies, cafes, and service providers.',
    '',
    `- Website: ${safeOrigin}/`,
    '- Pricing: ₹0 forever (Free Unlimited, no credit card, no subscriptions, no invoice limits)',
    '- Support: support@billvuz.app (Monday to Saturday, 9:00 AM – 6:00 PM IST)',
    '- Supported Categories: Retail Store, Wholesale & Distribution, Pharmacy & Healthcare, Cafe, Cafe / Restaurant, Services & Agency',
    '- Theme Customization: Cafe and Cafe / Restaurant categories automatically apply a warm crimson red (#DC2626 / #B91C1C) theme, matching crimson logo, and default 80mm thermal receipts.',
    '- Invoice Formats: Standard A4 multi-page PDF and 80mm thermal receipts with Unicode & Malayalam support.',
    '',
    '## Quick Start (3 Steps)',
    stepsBlock,
    '',
    '## Comparison: Manual vs. Paid Billing Apps vs. Billvuz (Free)',
    '| Feature | Manual Books / Spreadsheets | Typical Paid Billing Apps | Billvuz (Free) |',
    '| --- | --- | --- | --- |',
    compareBlock,
    '',
    '## Frequently Asked Questions',
    faqBlock,
    '',
  ].join('\n');
}
