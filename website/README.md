# RetalCare Web

React + Vite website for the existing patient billing API. Arabic and English, responsive layouts, patient records, invoices, reports and browser PDF printing.

## Run

1. Start the backend with `npm run server` from the parent project folder (port 5000).
2. Run `npm install` and `npm run dev` in this `website` folder.
3. Open the local URL printed by Vite.

Vite forwards `/api` to `http://127.0.0.1:5000`. Copy `.env.example` to `.env` and change `API_PROXY_TARGET` if the backend runs elsewhere. For production use `npm run build`, host `dist`, and configure a same-origin `/api` reverse proxy, or set `VITE_API_URL` before building and enable CORS on the backend.

## Migration notes

- The website entry point is `src/web/main.jsx`. Both web and Expo use the invoice helpers and print templates in `../shared`.
- Real records come only from the existing backend. No example patient records or automatic patient-name translation services are used.
- Session tokens are held in sessionStorage. The language preference is in localStorage. Use an existing account or follow the [account setup instructions](../README.md).
- “New copy” saves a separate invoice. Expo edits use PUT to preserve the original invoice ID.
- For PDF export choose **Save as PDF**, A4 and disable browser headers and footers. Each named section has one heading and one table with a service date column. Only column labels repeat across pages. The website uses local Cairo fonts and the original PNG logo and stamp.
- Matching section titles merge after trimming, whitespace normalization and case folding. Services sort oldest first within each section. Legacy records without a valid date print last with a dash.
