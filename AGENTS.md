# AGENTS.md

## Architecture

This application (Billvuz) uses:

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Vite, Recharts, Lucide React
- **Backend:** Express (`server.ts`) with Helmet, CORS origin checks, and Google Sheets OAuth/export routes
- **Database & Auth:** Firebase Firestore and Firebase Authentication (configured via `firebase-applet-config.json` and hardened by `firestore.rules`)

## Credentials & Security

- Private server secrets (`GOOGLE_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`) are read strictly from environment variables. Never hardcode or commit `.env` files or secrets.
- Always run `npm run lint`, `npx eslint --no-ignore firestore.rules`, and `npm test` after making changes.
