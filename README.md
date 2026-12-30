<div align="center">

<img src="docs/images/billvuz-hero.jpg" alt="Billvuz — Free Cloud Billing, POS & GST Invoicing" width="100%" />

# Billvuz

**Free-forever cloud billing, POS, GST invoicing, and inventory management for small businesses, retail shops, wholesalers, pharmacies, and cafes.**

<p>
  <img src="https://img.shields.io/badge/Pricing-Free%20Forever-16A34A?style=for-the-badge" alt="Free Forever" />
  <img src="https://img.shields.io/badge/React-19-2563EB?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Firebase-Firestore%20%26%20Auth-FFCA28?style=for-the-badge&logo=firebase&logoColor=black" alt="Firebase" />
  <img src="https://img.shields.io/badge/Express-4.22-0F172A?style=for-the-badge&logo=express&logoColor=white" alt="Express" />
</p>

<p>
  <a href="#-why-billvuz-is-free-for-everyone">Why It's Free</a> ·
  <a href="#-features">Features</a> ·
  <a href="#-how-it-was-built">How It Was Built</a> ·
  <a href="#-tools--tech-stack">Tech Stack</a> ·
  <a href="#-quick-start">Quick Start</a> ·
  <a href="#-security--github-checklist">Security</a>
</p>

</div>

---

## 💚 Why Billvuz Is Free for Everyone

Many small shops, cafes, freelancers, and growing businesses face expensive monthly billing subscriptions, invoice caps, and locked essential features. **Billvuz** was created to remove those barriers—giving everyone a fast, reliable, cloud-synced billing, POS, and GST invoicing workspace with unlimited products, customers, and invoices **completely free forever**, with no trials, hidden fees, or credit card required.

---

## 🎨 Retail Mode & Cafe Mode

<div align="center">
  <img src="docs/images/billvuz-modes.jpg" alt="Billvuz Retail Mode and Cafe Mode showcase" width="100%" />
</div>

| Mode | Best For | Visual Theme | Default Receipt |
| :--- | :--- | :--- | :--- |
| **Retail Mode** | Shops, wholesalers, pharmacies, agencies | Royal Blue (`#2563EB`) | Standard A4 GST Invoice PDF |
| **Cafe Mode** | Cafes, bakeries, restaurants | Crimson Red (`#DC2626`) | 80mm Thermal Receipt |

Selecting **Cafe** or **Cafe / Restaurant** during setup automatically switches the interface theme and receipt defaults.

---

## ✨ Features

| Category | What's Included |
| :--- | :--- |
| **POS & Billing** | Fast checkout, USB & camera barcode scanning, EAN-13 & QR codes, live stock deduction, inclusive/exclusive GST, discounts |
| **Invoices & Printing** | Standard A4 multi-page PDF and dynamic-height 80mm thermal receipts with **Unicode & Malayalam** font support |
| **Refunds & Cancellations** | Partial & full refunds, invoice cancellations, automatic restocking option, and immutable bill action logs |
| **Business Operations** | Products, categories, customers, suppliers, purchase orders, warehouses, branches, staff, payroll, and expenses |
| **Reports & Exports** | Live Recharts dashboards, GST & cash flow summaries, formula-safe CSV downloads, and Google Sheets OAuth export |
| **Admin Portal** | Overview KPIs (with merchant profit rollups), analytics, user directory, account inspector, support tickets, and audit logs |
| **PWA & SEO Ready** | Installable Progressive Web App, dynamic `/robots.txt`, `/sitemap.xml`, `/llms.txt`, and `/llms-full.txt` routes |
| **Cloud Sync & Offline** | Real-time Cloud Firestore listeners, persistent offline caching, atomic transactions, and email verification |

---

## 🛠 How It Was Built

Billvuz was **planned using ChatGPT**, then **built and verified in Google AI Studio** (using **Helium**, **Hydrogen**, and **Gemini 3.5**) as a full-stack real-time billing & POS web application combining a **React + Tailwind** frontend, an **Express** backend, and **Firebase** for authentication and live cloud storage.

```text
┌───────────────────────────────────────────────────────────────────┐
│                   Browser App (React 19 + Vite)                   │
│   POS · Invoices · Inventory · Reports · Admin Portal · PWA       │
└──────────────┬─────────────────────────────────────┬──────────────┘
               │                                     │
               ▼                                     ▼
┌──────────────────────────────┐     ┌──────────────────────────────┐
│  Firebase Auth & Firestore   │     │   Express Backend (server.ts)│
│  · Tenant-isolated rules     │     │   · Helmet, CORS, rate limit │
│  · Live sync & offline cache │     │   · Google Sheets OAuth 2.0  │
│  · Atomic transactions       │     │   · Dynamic SEO endpoints    │
└──────────────────────────────┘     └──────────────────────────────┘
```

### Short PRD Prompt

> Planned with **ChatGPT** and built with **Google AI Studio** (**Helium**, **Hydrogen**, **Gemini 3.5**), create **Billvuz**, a 100% free-forever billing, POS, GST invoicing, and inventory web app built so small businesses, shops, and cafes can manage sales without monthly subscriptions or invoice limits. Use React 19, TypeScript, Tailwind CSS v4, Vite (PWA), Express, and Firebase (Auth & Firestore). Include a setup wizard, Cafe crimson-red mode (80mm thermal default), barcode scanning, A4 PDF & 80mm thermal receipts (Malayalam supported), refunds/cancellations with restocking, customers, suppliers, purchases, warehouses, branches, staff, payroll, expenses, GST reports with CSV/Google Sheets export, an Admin Portal with profit rollups and audit logs, SEO pages (`robots.txt`, `sitemap.xml`, `llms.txt`), hardened Firestore rules, secure env-only OAuth, and automated tests.

---

## 🧰 Tools & Tech Stack

| Layer | Tools & Libraries |
| :--- | :--- |
| **Planning** | ChatGPT |
| **Build & Models** | Google AI Studio (`Helium`, `Hydrogen`, `Gemini 3.5`) |
| **Frontend** | React 19, TypeScript (`~5.8`), Vite 6, Tailwind CSS v4, `vite-plugin-pwa`, Recharts, D3, Lucide React, Motion, `date-fns`, `react-helmet-async` |
| **POS & PDF** | `@zxing/library`, `react-barcode`, `react-qr-code`, `jspdf`, `html2canvas` (Inter & Noto Sans Malayalam fonts) |
| **Backend** | Node.js (20+), Express 4, `tsx`, `esbuild`, `helmet`, `cors`, `cookie-parser`, `morgan`, `dotenv`, `googleapis` |
| **Database & Auth** | Firebase Authentication (Email/Password & Google Sign-In), Cloud Firestore |
| **Testing & Rules** | TypeScript (`tsc --noEmit`), Node Test Runner (`tsx --test`), ESLint (`@firebase/eslint-plugin-security-rules`) |
| **Version Control** | Git & GitHub, `.env.example`, hardened `.gitignore` |

---

## 🚀 Quick Start

### Prerequisites

- **Node.js** 20+
- A **Firebase** project with Cloud Firestore and Firebase Authentication enabled
- *Optional:* A **Google Cloud OAuth 2.0** web client for live Google Sheets export

### Installation

```bash
# 1. Install dependencies
npm install

# 2. Create local environment file (optional, for Google Sheets export)
cp .env.example .env

# 3. Start development server on http://localhost:3000
npm run dev
```

### Environment Variables

```env
GOOGLE_CLIENT_ID=your-google-oauth-client-id
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
GOOGLE_REDIRECT_URI=https://your-app-domain/api/auth/google/callback
APP_URL=https://your-app-domain
```

> Never commit `.env` files, private keys, or real OAuth secrets to source control.

### Firebase Setup

1. Point `firebase-applet-config.json` to your Firebase project and Firestore database ID.
2. In **Firebase Console → Authentication → Sign-in method**, enable **Email/Password** (and **Google** if desired).
3. Deploy the security rules from `firestore.rules` to your Firestore database.

---

## 📜 Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Express + Vite dev server on `http://localhost:3000` |
| `npm run build` | Build frontend (`dist/`) and bundle backend (`dist/server.cjs`) |
| `npm start` | Run the production server from `dist/server.cjs` |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Run unit, regression, and live server E2E tests (`tests/*.test.ts`) |
| `npm run clean` | Remove build output (`dist/`) |

### Running Tests & Rules Lint

```bash
# Run Firestore security rules linter
npx eslint --no-ignore firestore.rules

# Run full test suite (with dev server running on port 3000)
npm test
```

---

## 🔒 Security & GitHub Checklist

- **Environment-only secrets:** Private credentials (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) are loaded strictly from `process.env`.
- **Hardened API & OAuth:** CSRF state checks (`timingSafeEqual`), same-origin validation, `no-store` caching headers, per-IP rate limiting, strict host/XML escaping, and redacted error logging.
- **Tenant-isolated database:** Firestore rules enforce verified email on writes, workspace ownership, field allowlists, payload bounds, immutable ownership/timestamps, and admin-only routes.
- **Safe exports & rendering:** Formula-safe CSV/Sheets cells and strict URL validation for images, OAuth redirects, and spreadsheet links.
- **Before publishing a fork:**
  1. Restrict your Firebase web browser API key by **HTTP referrer** in Google Cloud Console.
  2. Update the primary admin email in `firestore.rules` and `src/lib/validation.ts` for your own deployment.
  3. Keep `.env*`, service account JSONs, and key files ignored (already covered by `.gitignore`).

---

## 📌 Known Limits

- Live workspace queries cap real-time listeners at **200 documents** per collection.
- Bills support up to **50 line items** per invoice.
- Google Sheets exports are capped at **5,000 rows** per request.
- Document numbers use collision-resistant date + random codes (e.g., `INV-261220-7K4M9Q`) rather than strict sequential counters.

---

<div align="center">

Built to stay **free for everyone** — star ⭐ the repository if **Billvuz** helps your business!

</div>
