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
  <a href="#-quick-start">Quick Start</a>
</p>

</div>

---

## 💚 Why Billvuz Is Free for Everyone

Many small shops, cafes, freelancers, and growing businesses face expensive monthly billing subscriptions, invoice caps, and locked essential features. **Billvuz** was created to remove those barriers—giving everyone a fast, reliable, cloud-synced billing, POS, and GST invoicing workspace with unlimited products, customers, and invoices **completely free forever**, with no trials, hidden fees, or credit card required.

---

## 🖥️ Dashboard Preview

### Retail Mode (Royal Blue)

<div align="center">
  <img src="public/assets/aistudio/image_97eb4f77.png" alt="Billvuz Retail Mode Dashboard Preview" width="100%" />
</div>

### Cafe Mode (Crimson Red)

<div align="center">
  <img src="docs/images/billvuz-cafe-dashboard.jpg" alt="Billvuz Cafe Mode Dashboard Preview" width="100%" />
</div>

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

No installation needed — open the live app directly in your browser:

<p align="center">
  <a href="https://ais-pre-nsiffg5swohmymp4k6rm5h-281798802966.asia-southeast1.run.app">
    <img src="https://img.shields.io/badge/Live%20Demo-Open%20Billvuz-2563EB?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Open Billvuz Live Demo" />
  </a>
</p>

- **Live Demo / Access Link:** [https://ais-pre-nsiffg5swohmymp4k6rm5h-281798802966.asia-southeast1.run.app](https://ais-pre-nsiffg5swohmymp4k6rm5h-281798802966.asia-southeast1.run.app)

---

<div align="center">

Built to stay **free for everyone** — star ⭐ the repository if **Billvuz** helps your business!

</div>
