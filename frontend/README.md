# VoiceFirst Ledger — Frontend

Frontend web application for **VoiceFirst Ledger**, an offline-first digital khata (ledger) built for small shopkeepers and local business owners to record customer credit, payments received, and outstanding balances.

---

## 1. Project Overview

VoiceFirst Ledger provides a browser-based ledger interface designed for day-to-day shopkeeper workflows:

- Recording **Credit** (udhaar) and **Payment Received** entries quickly using either a numeric keypad or a voice-entry interface.
- Tracking per-customer balances (outstanding credit, settled accounts, and advance balances).
- Separating **Today's Summary** from **Overall Business Summary** so daily cash collection and new credit are not confused with all-time totals.
- Persisting customer and transaction records locally in the browser using IndexedDB so previously saved records remain accessible offline.

---

## 2. Frontend Features

- **Dashboard & Financial Summaries** (`src/pages/Dashboard.jsx`)
  - **Today's Summary:** Today's Collection and Today's Credit calculated from local calendar dates.
  - **Overall Business Summary:** Total Outstanding Credit (sum of positive customer balances), Total Payments Received, Total Customers, Total Transactions, and Customer Advances (when any customer has a negative/advance balance).
  - Quick action shortcuts for Speak Transaction and Quick Entry, recent transactions list, and top outstanding customer balances.
- **Transaction Analytics** (`src/components/dashboard/TransactionAnalytics.jsx`)
  - **Payment vs Credit** grouped bar chart with `7 Days`, `30 Days`, and `All Time` filters.
  - **Transaction Distribution** donut chart displaying payment vs credit totals, record counts, and percentages.
  - **Record Synchronization Overview** (`src/components/dashboard/SyncOverview.jsx`) showing counts and proportions for records saved locally, synced, pending sync, and failed.
- **Customer Management** (`src/pages/Customers.jsx`)
  - Searchable customer list by name or phone number with outstanding/advance/settled status.
  - Add Customer modal with validation (required name, optional 10-digit phone validation).
  - Customer detail modal with profile details, balance summary, individual transaction history, and direct Quick Entry pre-selected for that customer.
- **Transaction Management** (`src/pages/Transactions.jsx`)
  - Chronological transaction list grouped by date.
  - Search by customer name or description, plus filters for type (`credit` / `payment`), source (`manual` / `voice`), and sync status (`pending` / `synced`).
  - Transaction detail modal showing amount, type, customer, description, timestamp, source, and sync status.
- **Quick Transaction Entry** (`src/components/transaction/QuickEntry.jsx`)
  - Four-step flow: Choose Type → Enter Amount → Select Customer → Review & Confirm (`TransactionConfirm.jsx`).
  - Large on-screen numeric keypad with decimal and backspace support.
  - Physical keyboard support on the amount step (`0–9`, `.`, `Backspace`, `Delete` to clear, `Enter` to continue, `Escape` to close modal), ignored while typing in text inputs.
  - Duplicate-submission guard during confirmation.
- **Voice Transaction Entry Interface** (`src/components/transaction/VoiceEntry.jsx`)
  - State machine covering `idle`, `requesting` microphone permission, `recording` (with timer and `MediaRecorder`), `processing`, `parsed` (editable extracted fields), `confirm`, `error`, and `unavailable`.
  - Displays a clear unavailable state directing users to Quick Entry when `VITE_API_BASE_URL` is not configured.
- **Settings & Synchronization Controls** (`src/pages/Settings.jsx`)
  - Displays configured API base URL status, backend health check trigger, network status, pending sync count, manual **Sync Now** trigger, and local storage / mock data notices.
- **Offline Access**
  - Online/offline detection (`navigator.onLine` and `online`/`offline` window events) reflected in the Sidebar, TopBar, Dashboard, and Settings.
  - Local persistence of customers, transactions, and pending sync queue items across page refreshes via IndexedDB.

---

## 3. Technology Stack

Confirmed from `frontend/package.json` and source files:

- **React** (`^19.3.1`) & **React DOM** (`^19.3.1`)
- **Vite** (`^8.4.0`) with `@vitejs/plugin-react` (`^6.3.0`)
- **React Router DOM** (`^7.18.7`) for client-side routing
- **Tailwind CSS** (`^4.3.5`) with `@tailwindcss/vite` (`^4.3.5`) and custom CSS variables in `src/index.css`
- **Lucide React** (`^1.83.0`) for icons
- **JavaScript (ES Modules)**
- **React Context API + `useReducer`** (`src/context/AppContext.jsx`) for application state
- **IndexedDB** (native browser API in `src/services/db.js`) for local persistence

---

## 4. Frontend Architecture

- **`src/App.jsx`:** Defines the `AppShell` (desktop sidebar, responsive mobile drawer, sticky `TopBar`, global `Toast`) and client-side routes (`/`, `/customers`, `/transactions`, `/settings`) wrapped in `AppProvider`.
- **`src/context/AppContext.jsx`:** Centralizes `customers`, `transactions`, `customerBalances`, `pendingSyncCount`, `isOnline`, `isSyncing`, `isLoading`, and `toast` state; handles initial IndexedDB seeding/loading, transaction/customer creation and updates, online/offline listeners, and `syncNow()`.
- **`src/pages/`:** Route-level views (`Dashboard.jsx`, `Customers.jsx`, `Transactions.jsx`, `Settings.jsx`).
- **`src/components/`:**
  - `layout/`: `Sidebar.jsx`, `TopBar.jsx`
  - `dashboard/`: `TransactionAnalytics.jsx`, `SyncOverview.jsx`
  - `transaction/`: `QuickEntry.jsx`, `VoiceEntry.jsx`, `TransactionConfirm.jsx`, `TransactionRow.jsx`
  - `ui/`: `index.jsx` (shared primitives such as `Card`, `SummaryCard`, `Badge`, `Avatar`, `EmptyState`, `SearchInput`, buttons, `Spinner`), `Modal.jsx`, `Toast.jsx`
- **`src/services/`:**
  - `apiConfig.js`: Centralized endpoint map built from `VITE_API_BASE_URL`.
  - `api.js`: API integration boundary for transactions, customers, voice transcription/parsing, health checks, and pending sync uploads with IndexedDB fallback.
  - `db.js`: IndexedDB wrapper managing `transactions`, `customers`, and `sync_queue` object stores, plus versioned initial mock-data seeding.
- **`src/utils/helpers.js`:** Currency/date formatting, balance calculations (`computeBalanceSummary`, `computeTodaySummary`, `computeCustomerBalances`), analytics aggregation (`computeAnalyticsByPeriod`), and sync stats (`computeSyncStats`).
- **`src/data/mockData.js`:** Illustrative sample customers (`c1`–`c6`) and sample transactions (`t1`–`t10`) seeded on first run when IndexedDB has not yet been seeded for the current seed version.

---

## 5. Project Folder Structure

```text
frontend/
├── .env.example
├── .gitignore
├── README.md
├── eslint.config.js
├── index.html
├── package-lock.json
├── package.json
├── vite.config.js
├── public/
│   ├── favicon.svg
│   └── icons.svg
└── src/
    ├── App.css
    ├── App.jsx
    ├── index.css
    ├── main.jsx
    ├── assets/
    │   ├── hero.png
    │   ├── react.svg
    │   └── vite.svg
    ├── components/
    │   ├── dashboard/
    │   │   ├── SyncOverview.jsx
    │   │   └── TransactionAnalytics.jsx
    │   ├── layout/
    │   │   ├── Sidebar.jsx
    │   │   └── TopBar.jsx
    │   ├── transaction/
    │   │   ├── QuickEntry.jsx
    │   │   ├── TransactionConfirm.jsx
    │   │   ├── TransactionRow.jsx
    │   │   └── VoiceEntry.jsx
    │   └── ui/
    │       ├── Modal.jsx
    │       ├── Toast.jsx
    │       └── index.jsx
    ├── context/
    │   └── AppContext.jsx
    ├── data/
    │   └── mockData.js
    ├── pages/
    │   ├── Customers.jsx
    │   ├── Dashboard.jsx
    │   ├── Settings.jsx
    │   └── Transactions.jsx
    ├── services/
    │   ├── api.js
    │   ├── apiConfig.js
    │   └── db.js
    └── utils/
        └── helpers.js
```

---

## 6. Installation and Setup

Run the following commands from PowerShell or Command Prompt on Windows:

```powershell
# 1. Navigate to the frontend directory
cd c:\voicefirst-ledger\frontend

# 2. Install dependencies
npm install

# 3. Start the Vite development server
npm run dev

# 4. Build for production
npm run build
```

Other scripts defined in `package.json`:

- `npm run lint` — Run ESLint across the project.
- `npm run preview` — Preview the built `dist/` output locally.

---

## 7. Environment Configuration

Frontend environment variables are loaded via Vite (`import.meta.env`).

`frontend/.env.example` contains:

```env
VITE_API_BASE_URL=
```

- **`VITE_API_BASE_URL`:** Base URL of the backend API server.
  - When left empty/unset, the frontend runs in local-only IndexedDB mode, disables backend sync actions, and displays an unavailable state in the Voice Entry modal.
  - To connect a local or remote backend, create `frontend/.env.local` and set `VITE_API_BASE_URL` to your backend URL.

---

## 8. Local Data Persistence and Offline Access

`src/services/db.js` opens an IndexedDB database named `voicefirst-ledger` (version `1`) with three object stores:

- `transactions` (keyPath: `id`; indexes: `customerId`, `date`, `synced`)
- `customers` (keyPath: `id`)
- `sync_queue` (keyPath: `id`)

How it behaves:

- On first load, `seedMockDataIfNeeded()` seeds illustrative sample data from `src/data/mockData.js` if the current `vfl_seed_version` marker is not stored in `localStorage`.
- New manual or voice transactions are saved to IndexedDB first with `synced: false` and added to `sync_queue`.
- Transactions are marked `synced: true` and removed from `sync_queue` only when an API call confirms success. Failed sync attempts mark `syncStatus: 'failed'` while keeping the record queued.
- **Verified so far:** Production builds (`npm run build`) and calculation logic checks on `helpers.js` functions have passed. Full interactive browser and live offline-to-online sync testing with a running backend have not yet been verified.

---

## 9. Backend API Integration

All endpoint paths are centralized in `src/services/apiConfig.js` and consumed by `src/services/api.js`:

- `API_ENDPOINTS.health`
- `API_ENDPOINTS.customers` (`list`, `create`, `get`, `update`, `delete`)
- `API_ENDPOINTS.transactions` (`list`, `create`, `get`, `sync`)
- `API_ENDPOINTS.voice` (`transcribe`, `parse`)

**Status:** Complete frontend–backend integration is still pending verification. The backend directory in this repository does not currently contain a running server implementation, so live API calls, speech transcription, transcript parsing, and end-to-end sync confirmation have not been tested against a backend.

---

## 10. Current Development Status

### Implemented and Tested (via build & calculation checks)
- Responsive application shell (`Sidebar`, `TopBar`, mobile drawer, `Modal`, `Toast`)
- Dashboard financial calculations (`computeBalanceSummary`, `computeTodaySummary`, `computeCustomerBalances`, `computeAnalyticsByPeriod`, `computeSyncStats`)
- Production bundling with Vite (`npm run build`)

### Implemented, Awaiting Integration or Interactive Browser Testing
- Interactive browser verification of all UI flows (including Quick Entry keyboard/keypad, Add Customer form, and Dashboard charts)
- Voice recording upload and transcript parsing (`VoiceEntry.jsx` + `api.js`) against a live speech/NLP backend
- Live IndexedDB-to-backend synchronization (`syncPendingTransactions`, auto-sync on `online` event, and `checkBackendHealth`)
- Real customer/transaction CRUD synchronization with the backend

### Planned / Not Yet Implemented
- Full Service Worker / PWA asset caching for offline cold-starts without a dev/web server
- Customer edit and delete UI actions
- List pagination for large transaction datasets
- Automated unit/E2E test suite in `package.json`
