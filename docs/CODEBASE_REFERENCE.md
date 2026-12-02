# Starium App - Complete Codebase Reference

## Project Identity

**Name:** Starium Rafa Enterprise Resource Planner (ERP)  
**Purpose:** Enterprise-grade, offline-capable web application for monitoring, recording, and analyzing factory production metrics in real-time. Built for Powder Density tracking and Carton Waste management; structured to scale into a full factory ERP (Production, HR, Quality Control, Procurement, Warehouse, Finance).  
**Repository Base:** `/home/dammieoptimus/Documents/starium-app`

---

## Tech Stack & Tooling

| Layer | Technology | Version |
|---|---|---|
| Framework | React + ReactDOM | 19.2.6 |
| Bundler | Vite | 8.0.12 |
| Router | React Router DOM | 7.15.1 (HashRouter) |
| Styling | Tailwind CSS | 3.4.19 |
| Database/Auth | Firebase (Firestore V9 Modular SDK) | 12.13.0 |
| Charts | Chart.js + react-chartjs-2 | 4.5.1 / 5.3.1 |
| 3D Rendering | Three.js | 0.185.0 |
| Linting | ESLint + react-hooks + react-refresh | 10.x |
| Deploy | Triple-redundant: Firebase Hosting + GitHub Pages (Actions) + Cloudflare Workers Pages | — |

### Key Config Files

- **`vite.config.js`**: `base: '/starium-app/'` — must match GitHub repo name for Pages deploy
- **`tailwind.config.js`**: Custom theme:
  - `primary`: `#00BCD4` / `dark: #0097A7`
  - `dark.bg`: `#121212`, `dark.card`: `#1E1E1E`, `dark.hover`: `#252525`
  - `status.success`: `#00E676`, `status.danger`: `#F44336`, `status.warning`: `#FF9800`
- **`postcss.config.js`**: Standard Tailwind + Autoprefixer
- **`.github/workflows/deploy.yml`**: Triggers on `push` to `main`, injects Firebase secrets from GitHub repo settings, runs `npm run build`, uploads `dist/` to GitHub Pages. Firebase Hosting serves the same `dist/` build at the root path, and Cloudflare Workers Pages mirrors it as a third route — added because some Nigerian carriers block Firebase/GitHub IPs, while Cloudflare's edge stays reachable on ordinary networks without a VPN

### Environment Variables (`.env`)

All prefixed with `VITE_`:
```
VITE_FIREBASE_API_KEY
VITE_FIREBASE_AUTH_DOMAIN
VITE_FIREBASE_PROJECT_ID     → starium-rafa-app
VITE_FIREBASE_STORAGE_BUCKET
VITE_FIREBASE_MESSAGING_SENDER_ID
VITE_FIREBASE_APP_ID
```

### NPM Scripts

```json
"dev": "vite",
"build": "vite build",
"lint": "eslint .",
"preview": "vite preview",
"test": "vitest run"
```

---

## Application Architecture

### Provider Tree (`src/main.jsx`)

Providers are nested in this exact order:
```
HashRouter → AuthProvider → NetworkProvider → ConfigProvider → AlertProvider → App
```
Each provider wraps all children, meaning all components have access to all contexts.

### Routing (`src/App.jsx`)

All routes use `ProtectedRoute` wrapper (except `/login`):

| Route | Component | Access |
|---|---|---|
| `/login` | Login | Public |
| `/change-password` | ChangePassword | Authenticated |
| `/` | Dashboard | All authenticated users |
| `/powder-density` | PowderDensity | QC/Prod staff & managers |
| `/level9-exec` | Level9Exec | QC/Prod managers |
| `/bot-exec` | BotExec | QC/Prod managers |
| `/system-config` | SystemConfig | Super admin only (empty allowedRoles) |
| `/user-management` | UserManagement | Super admin only |
| `/active-users` | ActiveUsers | Super admin only |
| `/empty-silos` | EmptySilos | QC staff, QC managers |
| `/empty-silos-report` | EmptySilosReport | QC managers, Prod managers, Packaging managers |
| `/stop-machine` | StopMachine | QC staff, QC managers |
| `/stopped-machines-report` | StoppedMachinesReport | QC managers, Prod managers, Packaging managers |
| `/reports` → `/qc-density-report` | Reports / QC Density Report | QC/Prod managers, HR managers |
| `/carton-waste` | CartonWaste | Production staff & managers, QC managers |
| `/carton-waste-report` | CartonWasteReport | Production managers, QC managers, Packaging managers |
| `/laminate-waste` | LaminateWaste | Production staff & managers, QC managers |
| `/laminate-waste-report` | LaminateWasteReport | Production managers, QC managers, Packaging managers |
| `/pallet-transfer` | PalletTransfer | Production staff, Packaging staff, Production/Packaging managers |
| `/pallet-transfer-report` | PalletTransferReport | Production managers, Packaging managers, QC managers |
| `/machine-downtime-log` | MachineDowntimeLog | QC managers, Production managers, Packaging managers |
| `/qc-sachet-production-checks` | QCSachetProductionChecks | QC staff & managers, Production staff & managers |
| `/qc-sachet-report` | QCSachetReport | QC managers |
| `/employees` | EmployeeRoster | HR staff, HR manager, Super admin |
| `/my-leave` | MyLeave | All authenticated users (openToAll) |
| `/leave-approvals` | LeaveApprovals | leave_supervisor, leave_hod, leave_hr_head, hr_staff, hr_manager, super_admin |
| `/leave-report` | LeaveReport | HR managers, HR staff, Super admin |
| `/print/leave/:id` | LeavePrint | HR, approvers, employee (own) |
| `/purchase-orders` | PurchaseOrders | procurement_staff, procurement_manager |
| `/po-approvals` | POApprovals | procurement_head, finance_manager, plant_manager |
| `/goods-receipt` | GoodsReceipt | warehouse_clerk, warehouse_manager |
| `/credit-notes` | CreditNotes | finance_manager |
| `/stock-transfers` | StockTransfers | warehouse_clerk, warehouse_manager, production_supervisor |
| `/bin-view` | BinView | warehouse_clerk, warehouse_manager |
| `/boms` | Boms | recipe_manager |
| `/bom-approvals` | BOMApprovals | recipe_manager, plant_manager |
| `/production-orders` | ProductionOrders | production_supervisor, production_operator |
| `/packing-actuals` | PackingActuals | packing_operator, production_supervisor |
| `/production-variance` | ProductionVariance | production_supervisor, plant_manager, qc_manager |
| `/cost-trend-dashboard` | CostTrendDashboard | prod_manager, qc_manager, finance_manager, packaging_manager |

Future routes exist in `MENU_CONFIG` but have no components yet: `/payroll`.

**Note**: The original `/reports` route was renamed to `/qc-density-report` (old path 404s). Report pages were moved from their department categories into a centralized Reports menu category.

**New Procurement/Production Module Routes (Phase 1 ERP)**:
- `/purchase-orders` — PO creation, submission, approval queue, PDF
- `/po-approvals` — Real-time approval queue for PO, GRN, Transfer, BOM
- `/goods-receipt` — GRN against PO, bin dropdown, lot auto-gen, credit note trigger
- `/credit-notes` — Credit note lifecycle (Draft→Sent→Accepted→Applied), PDF
- `/stock-transfers` — Any WH → Any WH, issue + receive, lazy bin subscription
- `/bin-view` — Real-time bin stock with adaptive fetching
- `/boms` — Versioned BOMs, ingredients, yield%, approval, clone, activate
- `/production-orders` — Create from BOM, actuals, variance, packing plan, live cost/revenue/margin
- `/packing-actuals` — Packing actuals per shift/team/SKU
- `/production-variance` — Variance analysis with charts, CSV/PDF export
- `/cost-trend-dashboard` — Historical cost tracking per BOM/ingredient/SKU

---

## Security Model — "Keycard System" (Modular RBAC)

Three independent security layers per user, stored in `user_roles/{uid}` Firestore document:

### 1. `systemRole` — The Master Key

| Value | Effect |
|---|---|
| `super_admin` | Bypasses ALL security checks. Sees every page, every button. |
| `standard` | Must rely on departmentRoles and actionRoles. |

### 2. `departmentRoles` — Page Access

Controls which pages a user can navigate to and which sidebar items appear. Defined dynamically in `config/settings`:

| Role ID | Label | Category |
|---|---|---|
| `qc_staff` | QC Staff | Quality Control |
| `qc_manager` | QC Manager | Quality Control |
| `prod_staff` | Production Staff | Production |
| `prod_manager` | Production Manager | Production |
| `packaging_staff` | Packaging Staff | Packaging |
| `packaging_manager` | Packaging Manager | Packaging |
| `hr_staff` | HR Staff | Human Resources |
| `hr_manager` | HR Manager | Human Resources |
| `procurement_staff` | Procurement Officer | Procurement |
| `procurement_manager` | Procurement Head | Procurement |
| `finance_manager` | Finance Manager | Finance |
| `warehouse_clerk` | Warehouse Clerk | Warehouse |
| `warehouse_manager` | Warehouse Manager | Warehouse |
| `production_supervisor` | Production Supervisor | Production |
| `production_operator` | Production Operator | Production |
| `packing_operator` | Packing Operator | Production |
| `recipe_manager` | Recipe Manager | Production |

### 3. `actionRoles` — Button Powers

Controls which specific approval buttons a user can click on executive dashboards. Defined dynamically in `config/settings`:

| Role ID | Label |
|---|---|
| `buggy_supervisor` | Buggy Supervisor |
| `plc_operator` | PLC Operator |
| `production_manager` | Production Manager |
| `qc_manager` | QC Manager |
| `qc_supervisor` | QC Supervisor |
| `line_leader` | Line Leader |
| `procurement_head` | Procurement Head (PO Approval) |
| `finance_manager` | Finance Manager (PO/CN Approval) |
| `plant_manager` | Plant Manager (PO/BOM Approval) |
| `recipe_manager` | Recipe Manager (BOM Approval) |

### Enforcement Mechanisms

**`ProtectedRoute` (`src/components/ProtectedRoute.jsx`)**:
1. Waits for auth loading to finish
2. Redirects to `/login` if no user
3. If `systemRole === 'super_admin'` → grants access
4. Looks up `allowedRoles` for the current path via `getAllowedRolesForPath()`
5. If `allowedRoles` is empty array → only super_admin allowed, deny + redirect
6. Checks if user has at least one matching `departmentRoles` → deny + redirect if not

**`Sidebar` (`src/components/Sidebar.jsx`)**:
- Pre-filters `MENU_CONFIG` to only show categories/links the user can access
- Uses same `canViewRoute()` logic: super_admin sees everything, standard users need matching departmentRoles

**Hardcoded Owner Fallback** (`AuthContext.jsx:74-79`):
User with email `dammieoptimus@gmail.com` is automatically granted `super_admin` + all department manager roles regardless of database settings.

**Ghost Admin Mode** (`AuthContext.jsx:37-47`):
When `config/auth_settings.authEnabled` is `false`, the app bypasses Firebase login entirely and grants temporary super_admin access with all department and action roles. Used for emergency/kiosk scenarios.

---

## Navigation Configuration (`src/config/navigation.js`)

```javascript
MENU_CONFIG = [
  { title: 'Factory Overview', icon: '🏢', children: [...] },
  { title: 'Quality Control', icon: '🔬', children: [...] },
  { title: 'Procurement', icon: '📋', children: [...] },
  { title: 'Warehouse', icon: '🏪', children: [...] },
  { title: 'Production', icon: '⚙️', children: [...] },
  { title: 'Reports', icon: '📑', children: [...] },
  { title: 'Human Resources', icon: '👥', children: [...] },
  { title: 'Administration', icon: '🛡️', children: [...] },
]
```

Each child route has `{ path, label, icon, allowedRoles }`. The `getAllowedRolesForPath(path)` function iterates all categories to find the matching route and returns its `allowedRoles` array.

**Reports category** centralized all report pages under one heading:
- `/qc-density-report` (📈) — `['qc_manager', 'prod_manager', 'hr_manager']`
- `/carton-waste-report` (📦) — `['prod_manager', 'qc_manager', 'packaging_manager']`
- `/laminate-waste-report` (🗑️) — `['prod_manager', 'qc_manager', 'packaging_manager']`
- `/empty-silos-report` (📋) — `['qc_manager', 'prod_manager', 'packaging_manager']`
- `/stopped-machines-report` (📊) — `['qc_manager', 'prod_manager', 'packaging_manager']`
- `/pallet-transfer-report` (📋) — `['prod_manager', 'packaging_manager', 'qc_manager']`
- `/production-variance` (📊) — `['production_supervisor', 'plant_manager', 'qc_manager']`
- `/cost-trend-dashboard` (📈) — `['prod_manager', 'qc_manager', 'finance_manager', 'packaging_manager']`

**Important**: Admin routes (`/system-config`, `/user-management`, `/active-users`) have `allowedRoles: []` — meaning ONLY super_admin can access them. Standard users are always denied. Other routes use explicit role arrays.

**Route rename note**: `/reports` was renamed to `/qc-density-report` throughout the codebase. All references in `App.jsx`, `navigation.js`, `Dashboard.jsx`, `ActiveUsers.jsx`, and `Reports.jsx` itself have been updated.

---

## Context Providers — Deep Dive

### AuthContext (`src/context/AuthContext.jsx`)

**State exposed**: `currentUser`, `systemRole`, `departmentRoles`, `actionRoles`, `firstName`, `lastName`, `userFullName`, `loading`, `authEnabled`, `logout`

**Initialization flow**:
1. Subscribes to `config/auth_settings` via `onSnapshot`
2. If auth disabled → sets ghost admin state immediately
3. If auth enabled → uses `onAuthStateChanged` to listen for Firebase auth changes
4. On login → fetches `user_roles/{uid}` document, extracts roles, handles backward compatibility (old `role` field maps to `systemRole`/`departmentRoles`)
5. Applies title case to names; falls back to email username if no name set

**Presence Heartbeat** (second `useEffect`):
1. Calls `setOnlineStatus(uid, email, currentHash)` immediately on login
2. Sets `setInterval` every 3 minutes to refresh the heartbeat
3. Listens to `beforeunload` to call `setOfflineStatus(uid)` on tab close
4. Cleanup on logout: clears interval, removes listener, sends offline signal (error silently caught if auth already cleared)

**Logout function** (exposed in context):
1. Calls `setOfflineStatus(uid)` **first** while still authenticated
2. Then calls `signOut(auth)` to clear Firebase auth
3. Prevents "Missing or insufficient permissions" errors that occurred when auth was cleared before the presence write

### ConfigContext (`src/context/ConfigContext.jsx`)

**State exposed**: `config`, `loadingConfig`

**DEFAULT_CONFIG** (used as fallback if Firestore doc doesn't exist yet):
```javascript
{
  level9MinDensity: 0.200, level9MaxDensity: 0.310, level9Divisor: 1580,
  botMinDensity: 0.200, botMaxDensity: 0.240, botDivisor: 1680,
  dayShiftStart: 7, nightShiftStart: 19,
  machineGridColumns: 6,
  packagingTeams: { labels: ['A', 'B', 'C'], defaultTeam: 'A' },
  productionLines: [{id: "1A", ...}, {id: "1B", ...}, ... 6 lines total],
  machines: [30 default machines],
  gramSpecs: { "22": {...}, "45": {...}, "85": {...}, "125": {...}, "850": {...} },
  departmentRoles: [16 predefined roles],
  actionRoles: [10 predefined roles],
  qcCheckIntervals: { stringWeight: 15, bagInspection: 15, cartonInspection: 60 },
  fillHeadWeightRanges: { "22": {...}, "45": {...}, "85": {...}, "125": {...}, "850": {...} },
  cartonWaste: { targetWastePercent: 5, wasteAlertThreshold: 10 },
  laminateWaste: { targetWastePercent: 5, wasteAlertThreshold: 10, rollsPerShift: 3, rollWeights: {...}, sacTypes: [...], defaultSacType: 'small' },
  palletTransfer: { palletSizes: { "22": 100, "45": 80, "85": 60, "125": 40, "850": 12 } },
  approvalChains: {
    purchaseOrder: { enabled: true, required: true, steps: [{step:1,role:"procurement_head",label:"Procurement Head"},{step:2,role:"finance_manager",label:"Finance Manager"},{step:3,role:"plant_manager",label:"Plant Manager"}] },
    goodsReceipt: { enabled: false, required: false, steps: [] },
    stockTransfer: { enabled: false, required: false, steps: [] },
    bom: { enabled: true, required: true, steps: [{step:1,role:"recipe_manager",label:"Recipe Manager"},{step:2,role:"plant_manager",label:"Plant Manager"}] },
    productionOrder: { enabled: false, required: false, steps: [] },
    packingPlan: { enabled: false, required: false, steps: [] }
  },
  items: [],           // master data: items (moved to separate collection but cached here for config export/import)
  warehouses: [],      // master data: warehouses
  bins: [],            // master data: bins
  vendors: [],         // master data: vendors
  packagingCosts: {    // per SKU: cartonCost, piecesPerCarton, sellingPricePerCarton
    "22": { cartonCost: 0, piecesPerCarton: 162, sellingPricePerCarton: 0 },
    "45": { cartonCost: 0, piecesPerCarton: 84, sellingPricePerCarton: 0 },
    "85": { cartonCost: 0, piecesPerCarton: 52, sellingPricePerCarton: 0 },
    "125": { cartonCost: 0, piecesPerCarton: 31, sellingPricePerCarton: 0 },
    "850": { cartonCost: 0, piecesPerCarton: 7, sellingPricePerCarton: 0 },
    "40": { cartonCost: 0, piecesPerCarton: 100, sellingPricePerCarton: 0 },
    "170": { cartonCost: 0, piecesPerCarton: 20, sellingPricePerCarton: 0 }
  }
}
```

**Live listener**: `onSnapshot` on `config/settings`. Merges live data with defaults, preserving arrays (machines, productionLines, gramSpecs, roles). If doc doesn't exist, creates it with defaults + timestamps.

### NetworkContext (`src/context/NetworkContext.jsx`)

> **Refactored (Sept 2026):** queue counting + auto-sync are now driven by the module registry in `src/config/offlineModules.js` (single source of truth). One descriptor per module (queue key + sync fn + legacy names); the provider keeps one `queueCounts`/`syncing` map and derives the legacy flat names (`cartonQueueCount`, `setCartonQueueCount`, `isCartonSyncing`, …) so existing pages work unchanged. After each flush the true remaining queue length is re-read instead of assumed zero. Storage mechanics live in `src/services/queueStore.js` (injectable storage, unit-tested).
>
> **Stability contract (do not break):** legacy setter identities are created once (`useMemo`, no deps) and setting an unchanged value bails out without new state — pages like PalletTransfer list these setters in `useEffect` dependency arrays, and unstable identities + always-new state objects caused a "Maximum update depth exceeded" infinite loop. Regression tests in `src/context/__tests__/NetworkContext.test.jsx` pin this behavior.

**State exposed**: `isOnline`, `queueCounts`, `syncing`, plus the full legacy flat API below (preserved for backwards compatibility — see `src/config/offlineModules.js` for the id → prop-name mapping): `queueCount`, `setQueueCount`, `cartonQueueCount`, `setCartonQueueCount`, `laminateQueueCount`, `setLaminateQueueCount`, `cartonInspectionQueueCount`, `setCartonInspectionQueueCount`, `bagInspectionQueueCount`, `setBagInspectionQueueCount`, `stringWeightQueueCount`, `setStringWeightQueueCount`, `palletQueueCount`, `setPalletQueueCount`, `emptySiloQueueCount`, `setEmptySiloQueueCount`, `stoppedMachineQueueCount`, `setStoppedMachineQueueCount`, `isSyncing`, `setIsSyncing`, `isCartonSyncing`, `setIsCartonSyncing`, `isLaminateSyncing`, `setIsLaminateSyncing`, `isCartonInspectionSyncing`, `setIsCartonInspectionSyncing`, `isBagInspectionSyncing`, `setIsBagInspectionSyncing`, `isStringWeightSyncing`, `setIsStringWeightSyncing`, `isPalletSyncing`, `setIsPalletSyncing`, `isEmptySiloSyncing`, `setIsEmptySiloSyncing`, `isStoppedMachineSyncing`, `setIsStoppedMachineSyncing`

**String Weight Queue**: `starium_qc_string_weight_queue` — synced via `syncStringWeightQueue()` in `qcStringWeightOperations.js` using Firestore `writeBatch`. Queue count is tracked locally in the page (not exposed in NetworkContext yet).

**Firestore IndexedDB Persistence**: `src/config/firebase.js` calls `enableIndexedDbPersistence(db)` to cache Firestore data in the browser's IndexedDB. This keeps `onSnapshot` subscriptions working (returning cached data) even when offline, so the UI renders stale-but-usable data until the connection returns.

**Offline Engine**:
1. Initializes `isOnline` from `navigator.onLine`
2. Listens to `online`/`offline` browser events
3. Reads `localStorage.getItem('starium_offline_queue')`, `localStorage.getItem('starium_carton_offline_queue')`, `localStorage.getItem('starium_laminate_offline_queue')`, `localStorage.getItem('starium_pallet_transfer_queue')`, `localStorage.getItem('starium_empty_silo_queue')`, and `localStorage.getItem('starium_stopped_machine_queue')` to get queue counts
4. When `isOnline` becomes `true` AND respective queue counts > 0 → triggers sync for each queue: `syncLocalQueue()` (qc_tests), `syncCartonOfflineQueue()` (carton_records), `syncLaminateOfflineQueue()` (laminate_records), `syncPalletTransferOfflineQueue()` (pallet_transfers), `syncEmptySiloQueue()` (empty_silos), `syncStoppedMachineQueue()` (stopped_machines)

**QC Sync Logic** (`syncLocalQueue()`):
- Iterates queued items, adds each to `qc_tests` collection
- Converts `localCreatedAt` back to Firestore `Timestamp`
- Adds `syncedAt: serverTimestamp()`, `wasOfflineQueued: true`, `offlineSyncId`
- Removes `localCreatedAt` and `syncId` fields before saving
- On success → removes item from queue; on failure → keeps it for retry
- If all succeed → clears entire queue from localStorage

**Carton Sync Logic** (`syncCartonOfflineQueue()`):
- Reads `starium_carton_offline_queue` from localStorage
- Uses Firestore `writeBatch` for atomic batch writes to `carton_records`
- Each record includes all original fields plus `syncedAt: serverTimestamp()`
- On success → clears carton queue from localStorage; on failure → keeps for retry

**Laminate Sync Logic** (`syncLaminateOfflineQueue()`):
- Same pattern as carton: reads `starium_laminate_offline_queue` from localStorage
- Uses Firestore `writeBatch` for atomic batch writes to `laminate_records`
- Each record includes all original fields plus `syncedAt: serverTimestamp()`
- On success → clears laminate queue from localStorage; on failure → keeps for retry

**Pallet Transfer Sync Logic** (`syncPalletTransferOfflineQueue()`):
- Reads `starium_pallet_transfer_queue` from localStorage
- Uses Firestore `writeBatch` for atomic batch writes to `pallet_transfers`
- Preserves `createdAt` via `localCreatedAt` for offline records
- On success → clears pallet queue; on failure → keeps for retry

### AlertContext (`src/context/AlertContext.jsx`)

**State exposed**: `alerts`, `broadcastAlert`, `setAlerts`

**How it works**:
1. Records `sessionStartTime` on mount
2. Subscribes to `alerts` collection where `localTimestamp >= sessionStartTime` (only new alerts since page load)
3. On `added` change → appends to state, auto-removes after 15 seconds
4. `broadcastAlert(title, message, level, targetPages)` → writes to Firestore `alerts` collection

**Alert levels**: `info` (blue), `warning` (orange), `danger` (red + shake animation)  
**Target pages**: Array of route paths, defaults to `['all']`

---

## Services Layer

### qcOperations (`src/services/qcOperations.js`)

**`getShiftDateInfo(config)`**:
- Returns `{ shift: 'DAY'|'NIGHT', date: 'YYYY-MM-DD' }`
- If hour >= `dayShiftStart` and < `nightShiftStart` → DAY shift, today's date
- If hour >= `nightShiftStart` → NIGHT shift, today's date
- If hour < `dayShiftStart` (early morning) → NIGHT shift, yesterday's date

**`getOrCreateShiftApproval(mode, config, isOnline)`**:
- Doc ID format: `${mode}_${shift}_${date}` (e.g., `level9_DAY_2026-06-09`)
- If offline → returns docId without Firestore call
- If online → checks if doc exists in `shift_approvals`, creates with `status: 'pending'` if not

**`saveQCTest(testData, isOnline, setQueueCount)`**:
- If online → tries `addDoc` to `qc_tests`; on error, falls back to offline queue

### qcStringWeightOperations (`src/services/qcStringWeightOperations.js`)

**`getShiftDateInfo(config)`**: Shared shift/date logic (same pattern as qcOperations).

**`getOrCreateStringWeightShift(config, isOnline)`**: Creates/gets a `shift_approvals` doc with mode `qc_string_weight`. Doc ID: `qc_string_weight_{SHIFT}_{DATE}`.

**`saveStringWeightCheck(data, isOnline)`**: Online/offline-aware save to `qc_string_weight_checks`. Falls back to `starium_qc_string_weight_queue` on failure.

**`subscribeToMachineStringWeights(docId, machineId, callback)`**: Real-time subscription to `qc_string_weight_checks` filtered by approval doc + machine ID, sorted by roundNumber asc.

**`subscribeToAllStringWeights(docId, callback)`**: Real-time subscription for all machines in the current shift (powers grid status).

**`subscribeToShiftApproval(approvalId, callback)`**: Watches `shift_approvals/{approvalId}` for live updates.

**`syncStringWeightQueue()`**: Bulk `writeBatch` sync of `starium_qc_string_weight_queue` on reconnect.

**`getStringWeightStatus(gramSetting, weight, config)`**: Maps weight to 5-level status (tooLow/low/target/high/tooHigh) with color CSS classes, based on `config.fillHeadWeightRanges`.

**`queueOffline(testData, setQueueCount)`**:
- Generates `syncId` = timestamp + random string
- Stores `localCreatedAt` for timestamp preservation
- Pushes to `starium_offline_queue` in localStorage

**`subscribeToShiftTests(mode, config, callback)`**:
- Queries `qc_tests` where `approvalDocId == ${mode}_${shift}_${date}`
- Sorts oldest-to-newest (handles both Firestore timestamps and `localCreatedAt`)
- Returns unsubscribe function

**`subscribeToShiftApproval(approvalId, callback)`**:
- Listens to `shift_approvals/{approvalId}` via `onSnapshot`
- Returns unsubscribe function

**`addApprover(approvalId, approverName, approverRole)`**:
- Updates `shift_approvals` doc with `{[approverRole]: {name, role, timestamp}}`
- Note: `approverRole` key is camelCase (e.g., `buggySupervisor`, `plcOperator`)

### emptySiloOperations (`src/services/emptySiloOperations.js`)

- **`getEmptySilosDocId(config)`**: Returns `empty_silos_{shift}_{date}` as the shift approval document ID for empty silos records.
- **`subscribeToActiveEmptySilos(callback)`**: Cross-shift query: `where('noLongerEmptyAt', '==', null)`. Returns every machine across all shifts/days that is still empty and not yet refilled. Powers the live grid in Dashboard count, EmptySilos page, EmptySilosReport grid, and PowderDensity auto-refill detection.
- **`subscribeToShiftEmptySilos(config, callback)`**: Shift-scoped query: filters by current shift's `shiftApprovalDocId`. Used only for the "Refilled This Shift" counter in EmptySilosReport (and potential historical reporting).
- **`markMachineEmpty(machine, userFullName, config, broadcastAlert)`**: Creates an `empty_silos` document with machine details, marker identity, and timestamp. Fires a `warning`-level broadcast to `/`, `/powder-density`, `/level9-exec`, `/bot-exec`. **Auto-stop integration**: Also calls `autoStopMachineForEmpty()` which gets or creates a "No Powder" issue in `machine_issues`, then calls `reportStoppedMachine()` with that issue — automatically linking the empty silo event to the Stopped Machines system.
- **`markMachineNoLongerEmpty(recordId, buggyNumber, userFullName, config, broadcastAlert, machine)`**: Updates an existing empty_silos record with buggy number and refill timestamp. Fires an `info`-level broadcast. **Auto-resolve integration**: Calls `resolveNoPowderIssueForMachine()` which queries `stopped_machines` for an active record on this machine, finds the unsolved "No Powder" issue, and marks it solved. Broadcast includes a reminder to start the machine.

### stoppedMachineOperations (`src/services/stoppedMachineOperations.js`)

- **`subscribeToMachineIssues(callback)`**: Subscribes to `machine_issues` collection (reusable issue definitions). Returns sorted list of issues.
- **`addMachineIssue(label, addedBy)`**: Creates a new reusable issue definition in `machine_issues` collection.
- **`subscribeToActiveStoppedMachines(callback)`**: Cross-shift query: `where('isActive', '==', true)`. Returns all machines currently in a non-running state (stopped, started-with-issues, issues-cleared).
- **`reportStoppedMachine(machine, issues, userFullName)`**: Creates a `stopped_machines` document with machine details, stopped-by identity, selected issues, and timestamp.
- **`markIssueSolved(machineDocId, issueId, userFullName)`**: Reads the stopped_machines doc, updates the specific issue's `solvedAt`/`solvedBy` in the array, writes back. Uses `new Date()` instead of `serverTimestamp()` to avoid Firestore errors inside array mutations. Returns `'all-solved'` if the last issue was just cleared.
- **`startMachine(machineDocId, userFullName)`**: Sets `startedAt` and `startedBy` on the record. If no unresolved issues remain, sets `isActive: false` (machine returns to normal state and disappears from the stopped list).
- **`appendIssuesToMachine(docId, issues, userFullName)`**: Reads the existing stopped_machines doc, deduplicates by issue ID (skips if already present), appends new issue objects, and resets `startedAt/startedBy` to null (effectively re-stopping the machine so the Start button reappears). Always sets `isActive: true`. This powers the "Report More Issues" flow.

### machineDowntimeOperations (`src/services/machineDowntimeOperations.js`)

- **`queryMachineDowntime(config, targetShift, targetDate)`**: One-time fetch (not subscription) that queries the `stopped_machines` collection for a specific shift and date. Uses `where('shift', '==', targetShift)` and `where('date', '==', targetDate)` to return all stopped machine records for that shift. Powers the MachineDowntimeLog page.
- **`subscribeToMachineDowntimeByDateRange(config, startDate, endDate, callback)`**: Real-time subscription for machine downtime records across a date range. Queries `stopped_machines` where `date >= startDate` and `date <= endDate`, ordered by `date` then `stoppedAt`. Returns live updates with `synced: true`.

### palletTransferOperations (`src/services/palletTransferOperations.js`)

- **`getPalletTransferDocId(config)`**: Returns `pallet_transfer_{shift}_{date}` as the shift-scoped document ID.
- **`getOrCreatePalletTransferShift(config, isOnline)`**: Creates/gets a `shift_approvals` doc with `mode: 'pallet_transfer'`. If offline, returns docId without Firestore call.
- **`savePalletTransfer(record, config, isOnline)`**: Saves a pallet transfer with gram, palletSize, palletCount, totalCartons, team, recordedBy. Online: `addDoc` to `pallet_transfers` with `serverTimestamp()`. On failure/offline: queues to `starium_pallet_transfer_queue` with `_queued: true` and `localCreatedAt`. Returns `{ status: 'saved' }` or `{ status: 'queued' }`.
- **`subscribeToShiftPalletTransfers(config, callback)`**: Real-time subscription to current shift's `pallet_transfers` where `shiftApprovalDocId == pallet_transfer_{shift}_{date}`. Returns sorted records with `synced: true` metadata.
- **`getQueuedPalletTransfers(config)`**: Reads `starium_pallet_transfer_queue` from localStorage, filters to current shift's `shiftApprovalDocId`, returns entries with `synced: false`.
- **`syncPalletTransferOfflineQueue()`**: Reads queue from localStorage, uses `writeBatch` to sync all records to `pallet_transfers` collection. Preserves `createdAt` for queued records. Clears queue on success.
- **`subscribeToPalletTransfersByDateRange(startDate, endDate, callback)`**: Queries `pallet_transfers` for records between `startDate` and `endDate`, ordered by date then createdAt ascending. Used by report page.

### laminateOperations (`src/services/laminateOperations.js`)

**`getLaminateWasteDocId(config)`**:
- Returns `laminate_waste_{SHIFT}_{DATE}` (e.g., `laminate_waste_DAY_2026-06-24`)
- Used as `shiftApprovalDocId` on all laminate records for this shift

**`getOrCreateLaminateWasteShift(config, isOnline)`**:
- Same pattern as carton: creates/gets a `shift_approvals` doc with `mode: 'laminate_waste'`
- If offline → returns docId without Firestore call

**`computeTotalLaminateUsed(machine, config)`**:
- Auto-computes total laminate used for a machine this shift:
  ```
  totalLaminateUsed = config.laminateWaste.rollsPerShift × config.laminateWaste.rollWeights[String(machine.gram)]
  ```
- No manual input needed — displayed as read-only in the modal

**`getSacWeight(sacType, config)`**:
- Looks up the weight of a sac type from `config.laminateWaste.sacTypes`
- Small sac = 0.080 kg (80g), Large sac = 0.160 kg (160g), both configurable

**`getPreviousLaminateCheck(machineId, shiftApprovalDocId)`**:
- Queries `laminate_records` where `machineId == machineId` AND `shiftApprovalDocId == shiftApprovalDocId`
- Orders by `roundNumber` descending, limits to 1
- Returns the latest record (or null) for per-machine round numbering

**`validateLaminateCheck(record, config)`**:
3 validation rules:
1. `sacType not selected` → "Select a sac type."
2. `grossWeight < sacWeight` → "Gross weight cannot be less than sac weight."
3. `totalLaminateUsed <= 0` → "Total laminate used must be greater than 0."

**`saveLaminateCheck(checkData, config, isOnline)`**:
- Computes: `wasteCollected = grossWeight - sacWeight`, `runningWasteCollected = previousRunning + wasteCollected`
- Waste % formula: `wastePercent = runningWasteCollected / totalLaminateUsed × 100`
- If online → `addDoc` to `laminate_records`; on error → queues offline
- If offline → queues to `starium_laminate_offline_queue`
- Returns `{ status: 'saved' }`, `{ status: 'offline-queued' }`, or `{ status: 'error', message }`

**`queueLaminateCheckOffline(record)`**:
- Pushes to `starium_laminate_offline_queue` in localStorage
- Each record includes all fields plus `localCreatedAt: new Date().toISOString()`

**`syncLaminateOfflineQueue()`**:
- Reads `starium_laminate_offline_queue` from localStorage
- Uses Firestore `writeBatch` for atomic batch writes to `laminate_records`
- On success → clears queue; on failure → keeps for retry

**`subscribeToShiftLaminateRecords(config, callback)`**:
- Queries `laminate_records` where `shiftApprovalDocId == laminate_waste_{shift}_{date}`
- Returns live snapshot sorted by `roundNumber` ascending

**`subscribeToMachineLaminateHistory(machineId, shiftApprovalDocId, callback)`**:
- Queries `laminate_records` for a specific machine in a specific shift
- Returns live snapshot sorted by `roundNumber` ascending

**`fetchLaminateRecordsByShift(config, targetShift, targetDate)`**:
- One-time fetch (not subscription) for report page
- Returns all records for the given shift and date

**`getLaminateWasteSummary(config, targetShift, targetDate)`**:
- Groups records by machine, computes per-machine totals:
  - `totalLaminateUsed` = latest record's value (same for all records of a machine)
  - `totalWasteCollected` = sum of all `wasteCollected` across records
  - `wastePercent` = `totalWasteCollected / totalLaminateUsed × 100`
- Returns array of machine summary objects

### cartonOperations (`src/services/cartonOperations.js`)

**`getCartonShiftDateInfo(config)`**:
- Same midnight-boundary-aware shift/date logic as `qcOperations.getShiftDateInfo()`
- Returns `{ shift: 'DAY'|'NIGHT', date: 'YYYY-MM-DD', shiftApprovalDocId: 'carton_waste_DAY_2026-06-18' }`
- Doc ID pattern: `carton_waste_{SHIFT}_{DATE}`

**`subscribeToShiftCartonRecords(config, callback)`**:
- Queries `carton_records` where `shiftApprovalDocId == carton_waste_{shift}_{date}`
- Returns live snapshot sorted by `createdAt` ascending
- Calls callback with mapped records array (converts Timestamps, extracts `roundNumber`)
- Returns unsubscribe function for cleanup

**`saveCartonRecord(recordData, isOnline, setCartonQueueCount, broadcastAlert, config)`**:
- Validates 4 business rules (see Carton Waste Business Rules below)
- If online → tries `addDoc` to `carton_records`; on error → falls back to offline queue
- If offline → queues to `starium_carton_offline_queue` in localStorage
- Calculates wastePercent = `wasted / (used + wasted) × 100` (capped at 100%)
- If wastePercent > `config.cartonWaste.wasteAlertThreshold` (default 10%) → fires `danger`-level broadcast to `['/', '/carton-waste', '/carton-waste-report']`
- Returns `{ success: true, docRef }` or `{ success: true, queued: true }` or `{ success: false, error }`

**`queueCartonOffline(recordData, setCartonQueueCount)`**:
- Generates `syncId` = timestamp + random string
- Stores `localCreatedAt: new Date().toISOString()` for timestamp preservation
- Stores object with: `shiftApprovalDocId`, `machineId`, `machineDisplayNumber`, `team`, `checkedBy`, `allocated`, `remaining`, `used` (computed), `wasted`, `wastePercent`, `shift`, `date`, `roundNumber`, `source`, `localCreatedAt`, `syncId`
- Pushes to `starium_carton_offline_queue` in localStorage
- Updates queue count via `setCartonQueueCount`

**`getPreviousCheckForMachine(config, machineId, callback)`**:
- Queries `carton_records` where `shiftApprovalDocId == carton_waste_{shift}_{date}` AND `machineId == machineId`
- Orders by `createdAt` descending, limits to 1
- Calls callback with the latest record (or null) + its round number

**Validation Rules** (enforced in `saveCartonRecord`):
1. `remaining > (allocated + previousRemaining)` → "Remaining cartons cannot exceed available cartons."
2. `used < 0` → "Used cartons calculated as negative. Check your inputs."
3. `wasted > (allocated + previousRemaining)` → "Wasted cartons cannot exceed available cartons."
4. `(used + wasted) > (allocated + previousRemaining)` → "Used + wasted cannot exceed available cartons."

Where `used = previousRemaining + allocated - remaining` and `maxAvailable = previousRemaining + allocated`.

### presenceOperations (`src/services/presenceOperations.js`)

**`setOnlineStatus(uid, email, path)`**:
- Writes to `presence/{uid}`: `{uid, email, status: 'online', lastSeen: serverTimestamp(), currentPath}`, with merge

**`setOfflineStatus(uid)`**:
- Updates `presence/{uid}`: `{status: 'offline', lastSeen: serverTimestamp()}`, with merge

**`subscribeToActiveUsers(callback)`**:
- Queries `presence` where `status == 'online'`
- Filters: only includes users whose `lastSeen` is within 300,000ms (5 minutes) of now
- Safety net for users who died without sending goodbye signal
- Called by Dashboard (for live count badge) and ActiveUsers page (for full table)

### inventoryOperations (`src/services/inventoryOperations.js`)

**Master Data CRUD**:
- **Items**: `createItem`, `updateItem`, `deleteItem`, `subscribeToItems`, `getItem`
- **Warehouses**: `createWarehouse`, `updateWarehouse`, `deleteWarehouse`, `subscribeToWarehouses`, `getWarehouse`
- **Bins**: `createBin`, `updateBin`, `deleteBin`, `subscribeToBinsByWarehouse`, `getBin`, `generateBinGrid` (auto-generates Zone A-C, Aisle 01-10, Rack 1-5, Shelf 1-4 per warehouse)
- **Vendors**: `createVendor`, `updateVendor`, `deleteVendor`, `subscribeToVendors`, `getVendor`

**Bin Grid Generator**:
- Auto-generates ~300 bins per warehouse (3 zones × 10 aisles × 5 racks × 2 shelves)
- Format: `{warehouseCode}-{Zone}-{Aisle:02d}-{Rack}-{Shelf}` e.g., `RM-WH-A-03-2-1`

**Seed Function**: `seedMasterData()` — creates 15 items, 5 warehouses, ~1,500 bins, 3 vendors

### purchaseOrderOperations (`src/services/purchaseOrderOperations.js`)

**`createPurchaseOrder(poData, user)`**: Creates PO with lines, vendor, destination warehouse/bin, expected delivery date. Status: DRAFT.

**`submitPurchaseOrder(poId, user)`**: Submits PO → triggers approval engine with `approvalChains.purchaseOrder` (default 3-step). Status: PENDING_APPROVAL.

**`approvePurchaseOrder(poId, step, user, decision, note)`**: Processes approval step. If all steps approved → status: APPROVED. If rejected → status: REJECTED.

**`subscribeToPurchaseOrders(callback, filters)`**: Real-time subscription with optional filters (status, vendor, date range).

**`generatePONumber()`**: Returns `PO-YYYY-MM-DD-XXXX` format.

**`generatePOPDF(po)`**: Professional PDF generation with company header, vendor details, line items, totals, approval signatures.

### goodsReceiptOperations (`src/services/goodsReceiptOperations.js`)

**`createGoodsReceipt(grnData, user)`**: Creates GRN linked to PO. Auto-generates lot numbers `LOT-YYYYMMDD-####` per line.

**`postGoodsReceipt(grnId, user)`**: Posts GRN → writes to `stock_ledger` (movementType: GRN), updates bin quantities. Checks 3-way match: PO ordered vs GRN received vs Invoice.

**`autoDraftCreditNote(grnId, user)`**: If any line `receivedQty < orderedQty`, creates Credit Note in DRAFT with shortfall qty × PO unit price.

**`subscribeToGoodsReceipts(callback, filters)`**: Real-time subscription.

**`generateGRNPDF(grn)`**: Professional GRN PDF with lot numbers, bin assignments, condition.

### creditNoteOperations (`src/services/creditNoteOperations.js`)

**`createCreditNote(cnData, user)`**: Creates CN from GRN shortfall or manually. Status: DRAFT.

**`sendCreditNote(cnId, user)`**: Sends to vendor → status: SENT.

**`acceptCreditNote(cnId, user, onBehalfOf)`**: Finance Manager accepts on behalf of vendor → status: ACCEPTED. Records `acceptedOnBehalfOf` for audit trail.

**`applyCreditNote(cnId, user)`**: Applies to payable → status: APPLIED. Adjusts vendor payable.

**`rejectCreditNote(cnId, user, reason)`**: Rejects → status: REJECTED.

**`subscribeToCreditNotes(callback, filters)`**: Real-time subscription.

**`generateCNPDF(cn)`**: Professional Credit Note PDF.

### stockTransferOperations (`src/services/stockTransferOperations.js`)

**`createStockTransfer(transferData, user)`**: Creates transfer between ANY two warehouses. Lines with lot selection (FEFO suggested), from/to bin.

**`issueStockTransfer(transferId, user)`**: Source warehouse issues → writes `stock_ledger` TRANSFER_OUT, decreases fromBin qty.

**`receiveStockTransfer(transferId, user)`**: Destination warehouse receives → writes `stock_ledger` TRANSFER_IN, increases toBin qty.

**`subscribeToStockTransfers(callback, filters)`**: Real-time subscription with lazy bin subscription (per warehouse, cached stock).

**`generateTransferPDF(transfer)`**: Transfer note with item codes.

### approvalEngine (`src/services/approvalEngine.js`)

**Generic Configurable Approval Engine** — 17 unit tests, all passing.

**`getApprovalChain(flowType)`**: Reads `config.settings.approvalChains[flowType]`.

**`startApproval(documentId, flowType, documentData)`**: Initializes approval chain on document.

**`processApproval(documentId, flowType, step, user, decision, note)`**: Processes step decision. Handles sequential chain, rejection, deputy fallback.

**`canUserApprove(user, flowType, currentStep)`**: Checks if user has required actionRole for current step.

**Flow Types** (from `config.settings.approvalChains`):
- `purchaseOrder`: 3-step (Procurement Head → Finance Manager → Plant Manager)
- `goodsReceipt`: OFF (default)
- `stockTransfer`: 1-step (Warehouse Manager) — default OFF
- `bom`: 2-step (Recipe Manager → Plant Manager)
- `productionOrder`: OFF (default)
- `packingPlan`: OFF (default)

**Configurable per flow**: enabled (toggle), required, steps (add/remove/reorder), roles.

### stockLedgerOperations (`src/services/stockLedgerOperations.js`)

**Immutable Stock Ledger** — every stock movement is a permanent record.

**`writeLedgerEntry(entry)`**: Adds entry to `stock_ledger` collection. Movement types: GRN, TRANSFER_OUT, TRANSFER_IN, ISSUE, CONSUMPTION, PRODUCTION_OUTPUT, CREDIT_NOTE, ADJUSTMENT, RETURN.

**`getCurrentStock(itemId, lotId, warehouseId, binId)`**: Calculates current stock = sum of all ledger entries for (item, lot, warehouse, bin). Queries both `toBinId` (incoming) and `fromBinId` (outgoing).

**`subscribeToBinStock(warehouseId, callback)`**: Real-time bin stock for BinView. Lazy per-warehouse subscription with cached stock.

**`getBinContents(binId)`**: Returns current item, lot, qty for a specific bin.

### bomOperations (`src/services/bomOperations.js`)

**`createBOM(bomData, user)`**: Creates BOM v1 with ingredients, yield%. Status: DRAFT.

**`cloneBOM(bomId, user)`**: Creates new version (v2, v3...) as DRAFT. Original stays intact.

**`submitBOM(bomId, user)`**: Submits for approval using `approvalChains.bom` (default 2-step: Recipe Manager → Plant Manager).

**`approveBOM(bomId, step, user, decision, note)`**: Processes BOM approval steps.

**`activateBOM(bomId, user)`**: Sets status: ACTIVE. Only one ACTIVE per BOM at a time. Only Recipe Manager can activate.

**`subscribeToBOMs(callback, filters)`**: Real-time subscription with version history.

**`generateBOMPDF(bom)`**: Professional BOM sheet with all ingredients, kg/batch, yield%.

**`calculateBatchKg(bom, batchCount)`**: Live calculation: input = sum(ingredients × batchCount), output = input × yield%/100.

### productionOperations (`src/services/productionOperations.js`)

**`createProductionOrder(orderData, user)`**: Creates from active BOM. Auto-calculates planned consumption from BOM × batches.

**`releaseProductionOrder(orderId, user)`**: Status: RELEASED.

**`startProductionOrder(orderId, user)`**: Status: IN_PROGRESS. Records actualStartDate.

**`recordActuals(orderId, actualsData, user)`**: Records actual consumption per ingredient (with lot), actual powder output. Calculates variance, yield%. Writes CONSUMPTION to stock_ledger.

**`completeProductionOrder(orderId, user)`**: Status: COMPLETED. Records actualEndDate.

**`calculateProductionVariance(order, packingActuals)`**: Returns complete variance object:
- `rawMaterialVariance`: per ingredient (planned/actual/variance kg, %, cost)
- `packingVariance`: per SKU (planned/actual cartons, variance %, cost, revenue, profit, margin)
- `cost`: total planned/actual, cost per kg
- `revenue`: planned/actual
- `profit`: actual
- `margin`: actual %, planned %
- `powder`: planned/actual kg, variance %, yield %

**`savePackingActuals(data, user)`**: Records actual sachets/cartons per shift/team/SKU.

**`getPackingActuals(orderNumber)`**: Fetches packing actuals for variance calculation.

**`subscribeToProductionOrders(callback, filters)`**: Real-time subscription.

**`generateProductionOrderPDF(order)`**: Production order with BOM details, planned/actual, variance.

**Cost Summary**: Live ingredient + carton cost breakdown with carton counts per SKU, using `config.packagingCosts` (cartonCost, piecesPerCarton, sellingPricePerCarton).

### pdfGenerator (`src/services/pdfGenerator.js`)

**Overflow Protection**: `ensureSpace()` helper prevents content overwriting on multi-page PDFs.

**Functions**:
- `generatePOPDF(po)` — Purchase Order
- `generateGRNPDF(grn)` — Goods Receipt Note
- `generateCNPDF(cn)` — Credit Note
- `generateTransferPDF(transfer)` — Stock Transfer
- `generateBOMPDF(bom)` — BOM/Recipe
- `generateVariancePDF(variance, order)` — Production Variance Report
- `generateProductionOrderPDF(order)` — Production Order

All use jsPDF with auto-page-break, professional headers/footers, company branding.

---

## Pages — Detailed Breakdown

### Login (`src/pages/Login.jsx`)

- Firebase email/password sign-in via `signInWithEmailAndPassword`
- Does NOT navigate after sign-in — relies on `useEffect` watching `currentUser` from AuthContext to redirect to `/`
- Password reset modal using `sendPasswordResetEmail`
- Links to `/change-password`
- RAFa logo displayed above "Starium Rafa" heading
- Emoji-enhanced form labels (📧 Email, 🔒 Password) and buttons (🔑 Sign In, 🔐 Forgot Password)

### ChangePassword (`src/pages/ChangePassword.jsx`)

- Requires re-authentication via `reauthenticateWithCredential` before allowing password change
- Validates: min 6 chars, must match confirmation, must differ from current
- Redirects to `/login` after 2s success

### Dashboard (`src/pages/Dashboard.jsx`) — "Factory Command Center"

- Grid layout: `xl:grid-cols-5` (5 cards per row, extras wrap to next line)
- Displays 9 metric cards:
  1. **Live Users** — count from `subscribeToActiveUsers` (green pulse indicator); super-admins see this as a clickable `<Link to="/active-users">`
  2. **Level 9 Tests** — count from `subscribeToShiftTests('level9')`; clickable `<Link to="/level9-exec">` for QC/Prod managers; renders as plain `<div>` otherwise
  3. **BOT Tests** — count from `subscribeToShiftTests('bot')`; clickable `<Link to="/bot-exec">` for QC/Prod managers; renders as plain `<div>` otherwise
  4. **Empty Silos** — live count from `subscribeToActiveEmptySilos` (cross-shift, red pulse if > 0); clickable `<Link to="/empty-silos-report">` for QC/managers; shows "All Filled" or "⚠️ Needs Attention"
  5. **Stopped Issues** — live count from `subscribeToActiveStoppedMachines` (cross-shift, red pulse if > 0); clickable `<Link to="/stopped-machines-report">` for QC/managers; shows "All Running" or "⚠️ Needs Attention"
  6. **Carton Waste** — live count from `subscribeToShiftCartonRecords()` (current shift only); shows total wasted cartons + waste% (color-coded green/red vs target); clickable `<Link to="/carton-waste-report">` for prod/qc managers; label "This Shift" in cyan
  7. **Laminate Waste** — live data from `subscribeToShiftLaminateRecords()` (current shift only); shows total waste collected (kg) + waste% (color-coded green/red vs target); clickable `<Link to="/laminate-waste-report">` for prod/qc managers; label "This Shift" in cyan
  8. **Pallet Transfer** — live count from `subscribeToShiftPalletTransfers()` (current shift only); shows total cartons transferred; clickable `<Link to="/pallet-transfer-report">` for prod/packaging/qc managers
  9. **QC Sachet Checks** — live counts from `subscribeToAllStringWeights`/`subscribeToAllBagInspections`/`subscribeToAllCartonInspections` showing SW/BI/CI/Total; visible to all users; clickable `<Link to="/qc-sachet-report">` only for `super_admin` and `qc_manager`; renders as plain `<div>` otherwise
- Welcome banner showing user's name, email, systemRole, and department categories
- Quick action links filtered by user roles (includes Carton Waste Tracking + Carton Waste Report for relevant roles)
- Categories dynamically derived from `config.departmentRoles` (not hardcoded)

**Card link updates**:
- Empty Silos card now links to `/empty-silos-report` (report page) instead of `/empty-silos` (data entry)
- Stopped Machines card now links to `/stopped-machines-report` (report page) instead of `/stop-machine` (data entry)
- Carton Waste card links to `/carton-waste-report` for managers

**Quick Actions added**:
- "📦 Carton Waste Tracking" → `/carton-waste` for `prod_staff`, `prod_manager`, `qc_manager`
- "📦 Carton Waste Report" → `/carton-waste-report` for `prod_manager`, `qc_manager`, `packaging_manager`
- "🗑️ Laminate Waste Tracking" → `/laminate-waste` for `prod_staff`, `prod_manager`, `qc_manager`
- "🗑️ Laminate Waste Report" → `/laminate-waste-report` for `prod_manager`, `qc_manager`, `packaging_manager`
- "📦 Pallet Transfer" → `/pallet-transfer` for `prod_staff`, `packaging_staff`, `prod_manager`, `packaging_manager`
- "📋 Pallet Transfer Report" → `/pallet-transfer-report` for `prod_manager`, `packaging_manager`, `qc_manager`
- "🧪 QC Sachet Production Checks" → `/qc-sachet-production-checks` for `qc_staff`, `qc_manager`
- "🧪 QC Sachet Report" → `/qc-sachet-report` for `qc_manager`
- "📋 Purchase Orders" → `/purchase-orders` for `procurement_staff`, `procurement_manager`
- "✅ PO Approvals" → `/po-approvals` for `procurement_head`, `finance_manager`, `plant_manager`
- "📥 Goods Receipt" → `/goods-receipt` for `warehouse_clerk`, `warehouse_manager`
- "🧾 Credit Notes" → `/credit-notes` for `finance_manager`
- "📤 Stock Transfers" → `/stock-transfers` for `warehouse_clerk`, `warehouse_manager`, `production_supervisor`
- "🏪 Bin View" → `/bin-view` for `warehouse_clerk`, `warehouse_manager`
- "📐 BOMs / Recipes" → `/boms` for `recipe_manager`
- "✅ BOM Approvals" → `/bom-approvals` for `recipe_manager`, `plant_manager`
- "🏭 Production Orders" → `/production-orders` for `production_supervisor`, `production_operator`
- "📦 Packing Actuals" → `/packing-actuals` for `packing_operator`, `production_supervisor`
- "📊 Production Variance" → `/production-variance` for `production_supervisor`, `plant_manager`, `qc_manager`
- "📈 Cost Trend Dashboard" → `/cost-trend-dashboard` for `prod_manager`, `qc_manager`, `finance_manager`, `packaging_manager`

### EmptySilos (`src/pages/EmptySilos.jsx`) — Mark Machines Empty

- Guarded: QC staff/managers only (also checks internally)
- Subscribes to `subscribeToActiveEmptySilos()` for cross-shift real-time empty record list
- Renders a machine grid (same layout as Level 9 PowderDensity) colored **green** (filled) / **red** (empty)
- Clicking a machine opens a modal with machine details and a "Mark as Empty" button
- Button uses `window.confirm()` for safety; on confirm, calls `markMachineEmpty()` which creates the Firestore record + fires a warning broadcast
- Once marked, the machine's button shows red and the modal shows "Already Marked Empty" with the marker's name
- Quick action: "Report Empty Silos" link in Dashboard for same roles

### EmptySilosReport (`src/pages/EmptySilosReport.jsx`) — Real-Time Empty Status Report

- Guarded: QC managers, Production managers, Packaging managers
- No date selection — always loads real-time data from current state
- Uses **dual subscription**: `subscribeToActiveEmptySilos()` for the live grid (cross-shift), `subscribeToShiftEmptySilos()` for the "Refilled This Shift" counter (shift-scoped)
- Three summary cards: Empty/Total count (cross-shift), Empty Percentage (color-coded by severity), Refilled count (current shift only)
- Machine grid: **green** = filled (no active empty record), **red** = empty (clickable for details)
- Clicking a red machine opens a modal showing: machine details, who marked it empty, **human-readable empty duration** (e.g. "2h 15m ago"), and buggy number if refilled
- Quick action: "Empty Silos Report" link in Dashboard for same roles

### StopMachine (`src/pages/StopMachine.jsx`) — Report Stopped Machines

- Guarded: QC staff/managers only (also checks internally)
- Subscribes to `subscribeToActiveStoppedMachines()` (cross-shift active records) and `subscribeToMachineIssues()` (reusable issue definitions)
- Machine grid with **4 color-coded states**:

| State | Color | CSS |
|---|---|---|
| Normal (running) | Green | `bg-gradient-to-br from-[#00E676] to-[#00C853]` |
| Stopped w/ issues | Darkest red | `background: #8B0000` |
| Started w/ issues | Cycling dark red ↔ light green | `@keyframes cycleStopped { 0%,100%: #8B0000; 50%: #2E7D32 }` |
| All issues cleared | Light red | `background: #FF6B6B` |

- Clicking a machine opens a modal: shows machine details, existing issues with **click-once solve buttons** (confirms via `window.confirm()`)
- **Start Machine button** only visible when machine has NOT been started yet (`!currentRecord.startedAt`); hidden for already-running machines
- **"Report More Issues"** button always visible when a record exists; opens the report modal
- Reports a new stoppage via a **second modal** with:
  - Multi-select issue chips from `machineIssues`, filtered to exclude issues already attached to this machine (by `unsolvedLabels` set)
  - "Add New Issue" text input → typed issue converted to Title Case, stored as `__new__`-prefixed entry in `selectedIssueIds`, rendered as a removable red chip in the issue list
  - Warning when user types an issue label that's already on the machine ("This issue is already on this machine.")
  - Fallback text "No existing issues. Add one below." when all pre-existing issues are already attached and no custom chips are added yet
- Submitting via "Report & Save": `__new__` issues are persisted to `machine_issues` collection first, then all issues are appended via `appendIssuesToMachine()` (or a new `stopped_machines` doc via `reportStoppedMachine()` for first-time reports)
- Appending issues re-stops the machine (clears `startedAt/startedBy`), making the Start button reappear
- When the last issue is solved → sparkle animation (✨)
- Scrollable modals: both main and report dialogs use `max-h-[85vh] flex flex-col` with `flex-1 overflow-y-auto` body and fixed footers so buttons are always visible
- Quick action: "Report Stopped Machine" link in Dashboard for same roles

### StoppedMachinesReport (`src/pages/StoppedMachinesReport.jsx`) — Real-Time Stopped Status Report

- Guarded: QC managers, Production managers, Packaging managers
- Uses `subscribeToActiveStoppedMachines()` for cross-shift real-time stopped machine data
- Three summary cards: Stopped count (dark red), Started with Issues (warning), Issues Cleared (white)
- Machine grid with same 4-color scheme; clicking a non-normal machine opens a modal with full details: reported by, stopped duration (human-readable), started info, issues list with solved/unsolved status
- Modal uses `max-h-[85vh] flex flex-col` layout with scrollable body and fixed Close button
- Quick action: "Stopped Machines Report" link in Dashboard for same roles

### MachineDowntimeLog (`src/pages/MachineDowntimeLog.jsx`) — Downtime History Lookup

- Guarded: QC managers, Production managers, Packaging managers
- Date picker and shift (DAY/NIGHT) selector; user selects a date + shift, clicks "Search" to query historical stopped machine records
- Uses `queryMachineDowntime(config, targetShift, targetDate)` for one-time fetch
- Results displayed in a table: machine, stopped at, started at, duration (human-readable), issues list, reported by
- No real-time subscription — pure historical query for root cause analysis
- Quick action: "Machine Downtime Log" link in Dashboard for same roles

### CartonWaste (`src/pages/CartonWaste.jsx`) — Carton Waste Data Entry

- Guarded: Production staff & managers, QC managers
- Subscribes to `subscribeToShiftCartonRecords(config, callback)` for live current-shift carton records
- Displays a machine grid with **3 statuses**:

| Status | Meaning | Color |
|---|---|---|
| Unchecked | No records found for this machine this shift | Gray (`bg-gray-700`) |
| Checked | Has ≥1 record, waste% ≤ target | Green (`bg-gradient-to-br from-[#00E676] to-[#00C853]`) |
| High Waste | Has ≥1 record, waste% > target | Red (`bg-gradient-to-br from-[#F44336] to-[#D32F2F]`) |

- Each machine button shows the machine display number and a check count badge (if checked)
- Clicking a machine opens a modal with:
  - **Banner**: "Previous Check (Round N)" in cyan bold (`text-cyan-400 font-bold`) — shows previous record's data if it exists
  - **Heading**: "New Check — Round N" in amber bold (`text-amber-400 font-bold`) — round = previous round + 1
  - **Previous data display**: If a previous check exists, shows allocated, remaining, used, wasted, waste%, checked-by user, and timestamp from the latest record
  - **Form fields**: Allocated (number, default 0), Remaining (number), Wasted (number)
  - Running totals: Used (computed: `previousRemaining + allocated - remaining`), Total Waste %, status badge
  - Team dropdown (persisted to localStorage `starium_carton_team`)
  - **Validation**: 4 rules enforced before save (see cartonOperations validation rules)
- **Buttons**:
  - **Cancel** — closes modal
  - **Save** — validates and saves to carton_records (online or offline queue), stays on current machine
  - **Save & Next Machine** — saves, then advances to the next machine in **numeric order** (by `displayNumber` or `id`). On the last machine, closes the modal (user starts a new cycle). Not round-aware — purely sequential advancement
- **Broadcast**: High waste (> `wasteAlertThreshold` default 10%) fires a `danger`-level alert targeted to `['/', '/carton-waste', '/carton-waste-report']`
- **Offline**: Falls back to `starium_carton_offline_queue` if offline or Firestore write fails
- **Date display**: Shows current date as "Saturday, 18 Jun 2026" (en-GB locale with weekday)

### LaminateWaste (`src/pages/LaminateWaste.jsx`) — Laminate Waste Data Entry

- Guarded: Production staff & managers, QC managers
- Subscribes to `subscribeToShiftLaminateRecords(config, callback)` for live current-shift laminate records
- Displays a machine grid with **3 statuses** (same as Carton Waste): unchecked (gray), checked (green), high-waste (red)
- Each machine button shows: machine number, `Waste: X.XXX kg` (latest waste collected), `Y.YY%` (latest waste %)
- Clicking a machine opens a modal with:
  - **Previous Check banner**: Shows sac type, gross weight, waste collected, running waste, waste % from latest round
  - **Round indicator**: "New Check — Round N" (amber bold)
  - **Form fields**: Sac Type dropdown (Small 80g / Large 160g, pre-filled from previous round), Gross Weight (kg) input
  - **Auto-Calculated display**: Sac weight, waste collected (gross − sac), total laminate used (auto-computed from machine gram), running waste totals, waste % (color-coded green/red)
  - Team dropdown (persisted to localStorage `starium_laminate_team`)
  - Validation: 3 rules enforced before save (see Laminate Waste Business Rules)
- **Buttons**: Cancel, Save & Next Machine (numeric order), Save & Close
- **Broadcast**: High waste (> `wasteAlertThreshold` default 10%) fires a `warning`-level alert targeted to `['/', '/laminate-waste', '/laminate-waste-report']`
- **Offline**: Falls back to `starium_laminate_offline_queue` if offline or Firestore write fails
- **Date display**: Shows current date as "Tuesday, 24 Jun 2026" (en-GB locale)

### PalletTransfer (`src/pages/PalletTransfer.jsx`) — Record Pallet Transfers

- Guarded: Production staff, Packaging staff, Production managers, Packaging managers
- Shift-aware: detects DAY/NIGHT from config shift times
- **Form fields**: Gram/SKU dropdown (from `config.gramSpecs`), Cartons per Pallet (auto-remembered per gram), Pallet Count (stepper buttons −/+, min 1)
- **Auto-calculated**: Total Cartons = pallet size × pallet count (displayed prominently)
- Team dropdown (persisted to localStorage `starium_pallet_team`)
- Recorded By auto-populated from current user
- **Per-gram summary cards**: real-time total pallets and cartons grouped by gram
- **History modal**: floating button (bottom-right) showing total transfers count + pending count badge → opens full table with time, gram, pallet size, pallets, cartons, team, recorder, sync status
- **Pallet Calculator** (floating button bottom-left, `🧮 Calc`): opens `PalletCalculatorModal` — see Components section
- **Offline**: Queues to `starium_pallet_transfer_queue` if offline or Firestore write fails; updates `palletQueueCount` in NetworkContext
- **Date display**: Shows current date with weekday in en-GB locale

### PalletTransferReport (`src/pages/PalletTransferReport.jsx`) — Pallet Transfer Report

- Guarded: Production managers, Packaging managers, QC managers
- 7-day default range with date picker, shift filter (DAY/NIGHT/all), gram filter (all/specific), team filter (all/specific) + Reset button
- **Summary cards**: Total Pallets, Total Cartons, Total Transfers, Unique Grams
- **Chart 1 — Cartons per Gram**: Horizontal bar chart, one bar per gram
- **Chart 2 — Distribution by Gram**: Doughnut chart, share by gram
- **Per-gram summary table**: gram, pallets, cartons
- **Detailed transfer log**: time, shift (DAY☀️/NIGHT🌙 with colored badge), date, gram, pallet size, pallets, cartons, team, recorded by
- **Day vs Night chart**: Grouped bar chart showing DAY vs NIGHT carton totals per date over 7 days

### LaminateWasteReport (`src/pages/LaminateWasteReport.jsx`) — Laminate Waste Report

- Guarded: Production managers, QC managers, Packaging managers
- Filter panel: Date, Shift (DAY/NIGHT), Team (all/specific), Machine (all/specific), Generate button
- **Summary Cards** (4):
  1. **Total Laminate Used** — sum of per-machine totalLaminateUsed (kg)
  2. **Total Waste Collected** — sum of wasteCollected across all records (kg)
  3. **Waste %** — overall waste% = totalWasteCollected / totalLaminateUsed × 100 (color-coded green/amber/red)
  4. **Machines with Data** — count of machines that have records
- **Charts**:
  1. **Waste % by Machine** — Horizontal bar chart with color-coded bars
  2. **Waste Trend Over Rounds (Top 5)** — Line chart for 5 highest-waste machines
  3. **Cross-Shift Comparison** — Bar chart comparing last 14 shifts
- **Tables**:
  1. **Shift Comparison Table** — Recent shifts with laminate used, waste collected, waste %, vs-prev diff arrows
  2. **Per-Machine Breakdown** — Machine, line, checks count, laminate used, waste collected, waste %
  3. **Round-by-Round Details** — Full record table with sac type, sac wt, gross wt, waste, laminate used, waste %, checked-by
- **Actions**: Print (landscape A4, white backgrounds), Export CSV (`laminate_waste_{SHIFT}_{DATE}.csv`)

### CartonWasteReport (`src/pages/CartonWasteReport.jsx`) — Carton Waste Report

- Guarded: Production managers, QC managers, Packaging managers
- Always loads current shift data (no date picker — real-time for "This Shift")
- Subscribes to `subscribeToShiftCartonRecords()` for current-shift data
- **Summary Cards** (4):
  1. **Total Allocated** — sum of allocated across all records (cyan)
  2. **Total Used** — sum of used = previousRemaining + allocated - remaining (green)
  3. **Total Wasted** — sum of wasted across all records (red, with 🔥 emoji if high)
  4. **Waste %** — overall waste% = totalWasted / (totalUsed + totalWasted) × 100 (color-coded: green ≤ target, red > target)
- **Charts**:
  1. **Waste % by Machine** — Horizontal bar chart showing each machine's waste percentage
  2. **Waste Trend Over Rounds (Top 5)** — Line chart showing waste% over rounds for the 5 machines with highest waste. Title clearly labelled "(Top 5)"
  3. **Cross-Shift Comparison** — Bar chart comparing current shift metrics against aggregated data from the last 14 completed shifts. Queries `carton_records` for recent non-current shift documents, groups by shift date, displays used/wasted/allocated per shift
- **Tables**:
  1. **Shift Comparison Table** — Lists recent shifts with allocated, used, wasted, waste%, and a vs-prev diff arrow (↑ red if worse, ↓ green if improved, ➡ gray if same compared to the immediately preceding shift)
  2. **Per-Machine Breakdown** — Groups records by machine, shows total allocated, used, wasted, waste% per machine
  3. **Round-by-Round Detail** — Full record table with machine, round, allocated, remaining, used, wasted, waste%, checked-by, and timestamp
- **Actions**:
  - **Print** — Opens browser print dialog (landscape A4). Print styles apply white backgrounds to all chart canvases, hide UI chrome, show a dedicated print-only title "Carton Waste Report"
  - **Export CSV** — Generates a CSV file with machine, round, allocated, remaining, used, wasted, waste%, checked-by, timestamp columns. Uses UTF-8 BOM for Excel compatibility
- **Print styles**: Each chart is wrapped in a `<div className="print-container">` that forces white backgrounds on canvases, hides non-print elements, and adds the print title

### QCSachetProductionChecks (`src/pages/QCSachetProductionChecks.jsx`) — QC Sachet Production Checks

- Guarded: QC staff, QC managers, Production staff, Production managers
- Presentational pieces live in `src/components/qcSachet/`: `QCSachetMachineGrid` (machine buttons), `QCSachetMachineDetail` (detail card + round history + check buttons + dialogs), `QCSachetApprovalModal` (stats table + dual approvals). Shared formatters (`formatCountdown`, `formatTime`) live in `src/services/formatUtils.js` (unit-tested).
- **Grid view**: Machine grid with 3 statuses — green (latest round all-in-target + meets criteria), red (weights outside target or criteria not met), gray (unchecked). Teams dropdown (persisted to localStorage), shift/date display.
- **Detail view**: Clicking a machine shows the machine detail page with Round History table (round, weights, result, staff, time) and 3 action buttons: String Weight Check, Bag Inspection, Carton Inspection.
- **Cooldown timer**: String Weight Check button has a live countdown (configured via `config.qcCheckIntervals.stringWeight`, default 15 min) — disabled until cooldown expires.
- Per-machine round numbering: `Math.max(...existingRoundNumbers) + 1`.
- Round History table shows all previous rounds with weights, meets-criteria status, checked-by, and timestamp.
- Empty state: "First round of the shift" guidance message shown when no records exist.
- **Dashboard integration**: Command Centre card in Dashboard.jsx shows live SW/BI/CI/Total counts via Firestore subscriptions (`subscribeToAllStringWeights`, `subscribeToAllBagInspections`, `subscribeToAllCartonInspections`). Card visible to all users; click-through to report only for `super_admin`/`qc_manager`.
- **Quick Actions**: Role-based links in Dashboard's Quick Actions bar: "QC Sachet Production Checks" (for `qc_staff`, `qc_manager`) and "QC Sachet Report" (for `qc_manager` only).

### QCSachetReport (`src/pages/QCSachetReport.jsx`) — QC Sachet Printable Report

- Filter panel: Date, Shift, Team, Machine
- 3-section tables: String Weights (color-coded), Bag Inspection, Carton Inspection
- String weight values color-coded by status via `getStringWeightStatus()`:
  - `tooLow` → CSS class `.sw-too-low` (#B71C1C)
  - `low` → `.sw-low` (#E65100)
  - `target` → `.sw-target` (#2E7D32)
  - `high` → `.sw-high` (#E65100)
  - `tooHigh` → `.sw-too-high` (#B71C1C)
- Print CSS includes `!important` rules for above classes to preserve colors in printed output
- Actions: Print (landscape A4), Export CSV

### PowderDensity (`src/pages/PowderDensity.jsx`) — Data Entry Form

- **Mode selector**: Level 9 Silo Densities vs BOT Densities
- **Shift**: auto-detected (disabled field)
- **Team**: A/B/C dropdown (persisted to localStorage)
- **Name**: read-only, auto-filled from `userFullName` in AuthContext

**Level 9 mode fields**:
- Powder weight input → calculates density = weight / `config.level9Divisor` (1580)
- MachineGrid shows which machines match the density
- Buggy Number input
- Silo/Machine Numbers (comma-separated or click grid)
- Appearance (A/U), Fragrance (A/U)
- Remarks textarea

**BOT mode fields**:
- Powder weight input → calculates density = weight / `config.botDivisor` (1680)
- Appearance (A/U), Free Flowing (A/U)
- Remarks textarea

**Auto-remarks generation** (useEffect watching form state):
- Automatically appends: density too low/high warnings, machine override notes, buggy assignments, appearance/fragrance/flow flags
- Preserves any manually typed remarks by filtering out auto-generated lines and re-prepending

**Save flow**:
1. Validates team, weight, calculated density
2. Gets/creates shift approval doc (online or offline-safe)
3. Builds `testData` object with `qcName: userFullName`
4. Calls `saveQCTest()` → online or offline
5. If density is out of range → triggers `broadcastAlert()` with danger level, targeted to relevant pages
6. **Level 9 only**: If selected machines have active empty records, calls `markMachineNoLongerEmpty()` for each, setting buggy number and refill timestamp, firing an info broadcast
7. Shows success/queued message, resets form after 2s

**Shift History Modal** (bottom-right floating button):
- Shows all tests for current shift in a table
- Time, weight, density, status badge, buggy, machines, appearance, fragrance/flow

### Level9Exec (`src/pages/Level9Exec.jsx`) — Executive Dashboard

- Header badges: Mode, Shift, Date, Tests count, QC Staff, Team, Last Test time
- Large current density display with status indicator (normal/low/high)
- **MachineGrid** showing machine status for latest test's density
- **Remarks display** from latest test
- **Shift Approvals** section with 5 approval buttons:
  - Buggy Supervisor, PLC Operator, Production Manager, QC Manager, QC Supervisor
  - Each checks user's `actionRoles` before allowing click
  - Approved buttons show approver name + green styling
- **Density Trend Chart** (Line chart, last 10 tests via Chart.js)
- **Recent Tests Table** (last 10, all columns)
- Approval confirmation modal shows `userFullName` (no manual input)
- On approval success → broadcasts "SHIFT APPROVED!" alert
- Floating "Switch to BOT Mode" button → navigates to `/bot-exec`

### BotExec (`src/pages/BotExec.jsx`) — Executive Dashboard (BOT)

- Nearly identical to Level9Exec but:
  - No MachineGrid (BOT doesn't use machines)
  - 4 approval buttons (no Buggy Supervisor)
  - Table shows Flow instead of Fragrance
  - Floating "Switch to Level 9" button → navigates to `/level9-exec`

### SystemConfig (`src/pages/SystemConfig.jsx`) — Admin Panel shell

Owns ALL state + Firestore handlers. Each tab is a presentational component under `src/pages/SystemConfig/` (`MachinesTab`, `LinesTab`, `GramSpecsTab`, `RolesTab`, `GlobalSettingsTab`, `QCSettingsTab`, `CartonWasteTab`, `LaminateWasteTab`, `PalletTransferTab`, `ImportExportTab`, `ItemMasterTab`, `WarehouseMasterTab`, `VendorMasterTab`, `ApprovalChainsTab`, `PackagingCostsTab`), plus `ConfigModals.jsx` (machine/line/gram modals), `tabs.js` (tab registry), and `factoryDefaults.js` (30-machine default config used by Reset to Defaults). 15 tabs:

**1. Machines Tab**:
- CRUD for machines: ID, Display Number, Name, Line, Gram, Fill Heads (default 2), Min/Max (auto-filled from gram specs)
- Search by name/ID, filter by line
- Stats: total machines, production lines count

**2. Lines Tab**:
- CRUD for production lines: ID, Name, Order (1 = rightmost in grid)
- Shows machine count per line

**3. Gram Specs Tab**:
- CRUD for gram specifications: Gram, Min Density, Max Density, Pieces/Carton, Breakdown
- Min/Max density ranges are auto-filled for machines based on gram setting

**4. Role Definitions Tab** (two-column layout):
- **Department Roles**: Add roles with Category, ID (auto-lowercase+underscore), Label. Groups by category.
- **Action Roles**: Add roles with ID, Label. Simple list.

**5. Global Settings Tab**:
- Level 9: Min/Max density, Divisor
- BOT: Min/Max density, Divisor
- Shift times: Day start, Night start (24h)
- Packaging Teams: Team labels (comma-separated, default "A, B, C"), Default Team (default "A") — consumed by Powder Density, Carton Waste, Laminate Waste, Pallet Transfer, and report pages
- UI: Machine Grid Columns
- Master Auth Toggle: enable/disable Firebase login (Ghost Admin mode)

**6. QC Settings Tab**:
- Check Intervals: String Weight (default 15 min), Bag Inspection (default 15 min), Carton Inspection (default 60 min)
- Fill Head Weight Ranges: per-gram configuration of target/acceptable weights for each fill head position
- Settings stored under `config.qcCheckIntervals` and `config.fillHeadWeightRanges`

**7. Item Master Tab**:
- CRUD for items: Code, Name, Category (RAW_MATERIAL|PACKAGING|CONSUMABLE|OFFICE_SUPPLY|FINISHED_GOOD), Unit of Measure, Standard Cost, Default Warehouse, Min/Max Stock Level, Lot Tracking, Expiry Tracking
- Dynamic categories (Firestore-backed with CRUD UI, auto-seed defaults)
- Search/filter by category

**8. Warehouse Master Tab**:
- CRUD for warehouses: Code, Name, Type (RAW_MATERIAL|PRODUCTION_FLOOR|FINISHED_GOODS|OFFICE_STORE), Zones, Manager
- Bin grid viewer: shows auto-generated bins per warehouse with capacity, current item/lot/qty
- Loading state with spinner, empty state messages

**9. Vendor Master Tab**:
- CRUD for vendors: Name, Contact Person, Email, Phone, Address, Payment Terms, Tax ID, Active status
- Links to PO creation

**10. Approval Chains Tab**:
- Visual editor for `config.settings.approvalChains` map
- Per flow type (PO, GRN, Transfer, BOM, Production Order, Packing Plan): toggle enabled, required, add/remove/reorder steps, assign roles
- Live preview of approval chain

**11. Carton Waste Tab**:
- Waste Thresholds: Target Waste % (default 5%), Waste Alert Threshold (default 10%)
- Team labels and default team managed centrally in Global Settings tab
- Settings stored under `config.settings.cartonWaste`

**12. Laminate Waste Tab**:
- Waste Thresholds: Target Waste % (default 5%), Waste Alert Threshold (default 10%)
- Roll Settings: Rolls per Shift (default 3), Roll Weight per Gram
- Sac Types: Small/Large sac weights in grams
- Settings stored under `config.settings.laminateWaste`

**13. Pallet Transfer Tab**:
- Per-Gram Pallet Sizes: configure default cartons-per-pallet for each gram/SKU
- Settings stored under `config.palletTransfer.palletSizes`

**14. Packaging Costs Tab**:
- Per SKU (22, 40, 45, 85, 125, 170, 850): Carton Cost (₦), Pieces per Carton, Selling Price per Carton (₦)
- Used by Production Order cost summary and Variance calculation for revenue/profit/margin

**15. Import/Export Tab**:
- Export: downloads JSON backup of all config (machines, lines, gramSpecs, roles, settings, qcCheckIntervals, fillHeadWeightRanges, cartonWaste, laminateWaste, palletTransfer, items, warehouses, vendors, approvalChains, packagingCosts)
- Import: uploads JSON, overwrites current config (with confirmation)
- Reset to Defaults: double-confirmation, restores 30-machine factory default config

### ActiveUsers (`src/pages/ActiveUsers.jsx`)

- Guarded: non-super_admin users see a restricted message (dual layer with `ProtectedRoute`)
- Subscribes to `subscribeToActiveUsers()` from `presenceOperations` for real-time online user list
- Resolves display names from `user_roles/{uid}` Firestore documents with in-memory caching (`useRef`) to avoid redundant reads on snapshot updates
- Renders a table with columns: **Name** (title-cased), **Email**, **Current Page** (human-readable label mapped from hash path), **Last Heartbeat** (relative time: "3m ago")
- Page labels mapped via `PAGE_LABELS` constant; includes all known routes including: carton waste pages, laminate waste pages, empty silos, stop machine, reports, procurement, warehouse, production, and an empty string `''` fallback mapping to "Command Centre" for users without a hash fragment in their URL. Unknown paths fall back to a cleaned-up format.
- Super_admin-only: dashboard card links to this page; sidebar entry in Administration menu

### UserManagement (`src/pages/UserManagement.jsx`)

- Guarded: redirects non-super_admin users away
- **Add User form**:
  - First Name, Last Name, Email, Temp Password
  - System Role: standard or super_admin
  - Department Access: checkbox grid grouped by category (hidden for super_admin)
  - Approval Powers: checkbox chips for action roles (hidden for super_admin)
  - Creates Firebase auth user via REST API (`identitytoolkit.googleapis.com/v1/accounts:signUp`)
  - Writes `user_roles/{uid}` document with names, email, roles, timestamps
- **Users table**: Name, Email, System Role badge, Department badges (color-coded), Edit/Delete buttons
- **Edit modal**: Modify names, system role, department roles, action roles
- **Delete modal**: Confirms removal of `user_roles/{uid}` document (does NOT delete Firebase auth user)

### Reports (`src/pages/Reports.jsx`) — Now "QC Density Report"

- **Note**: Route was changed from `/reports` to `/qc-density-report` to disambiguate from Carton Waste Report. The page title displays "📊 QC Density Report" instead of the previous "📊 Reports".
- **Filter panel**: Date picker, Mode (level9/bot), Shift (DAY/NIGHT), Generate button
- **Report display** (white background for print):
  - Title, metadata grid (Mode, Shift, Date, Total Tests, QC Staff, Team)
  - Shift Approvers section
  - **Charts**: Density Trend (Line), High/Low Distribution (Doughnut)
  - **Full data table** with all columns
- **Actions**: Print (opens browser print, landscape A4), Export CSV
- CSV headers differ by mode (Level 9 includes Buggy + Machines; BOT includes Flow Property)
- Print styles: hides UI chrome, white background, border adjustments, color-adjust exact

### EmployeeRoster (`src/pages/EmployeeRoster.jsx`) — HR Employee Master Records

- Guarded: hr_staff, hr_manager, super_admin
- Real-time subscription to `employees` collection via `subscribeToEmployees()`
- Search by name/SAP/department; filter by department and status (active/inactive/all)
- Stats cards: Total, Active, With Login, Departments, Sample data count
- Machine-grid style table: SAP No., Name, Designation, Department, Shift, Status badge, Login status (Linked / Create login / Remove login), Actions (Edit, Deactivate/Reactivate, Delete)
- **Lodge Leave button** on active employees: opens `LeaveRequestForm` with `lodgedFor={employee}` — submits with `lodgedOnBehalf: true`, `lodgedBy: HR email`, carries "Lodged by HR" badge
- Deactivate confirmation warns if employee has pending leave requests (reads `leave_requests` live)
- "Load sample data" button seeds 30 fictional employees across all departments (safe to delete — matched on SAP)
- Add/Edit modal with all fields; Create Login / Remove Login flows via `createLoginForEmployee` / `removeLoginFromEmployee`

### MyLeave (`src/pages/MyLeave.jsx`) — Employee Self-Service Leave Screen

- Guarded: all authenticated users (`openToAll` in navigation.js)
- Live balance cards: Entitled, Already taken, Carried over, Available (green)
- Balance derived from request history via `prepareLeaveRequest()` — same figures as form
- Pending exposure line: days awaiting approval already count against Available
- Request list with coloured state tags (awaiting supervisor/HOD/HR, Approved, Rejected, Cancelled, Recalled, Lodged by HR)
- Each request shows: type, dates, days, resumption, purpose, handover note, handover to, rejection/cancellation/recall reasons
- Cancel button on pending requests (employee's own only)
- "Confirm my return" button appears on/after resumption date for approved leave
- Print button → `/print/leave/{id}`
- Offline: form works offline, queues to `starium_leave_request_queue`

### LeaveApprovals (`src/pages/LeaveApprovals.jsx`) — Sequential Approval Queue

- Guarded: leave_supervisor, leave_hod, leave_hr_head, hr_staff, hr_manager, super_admin
- Three tabs: Waiting for you, Waiting on others, Decided (newest decision first)
- RequestCard shows: employee details, dates, days, snapshot (entitled/taken/outstanding), purpose, handover note, "Lodged by HR" badge, "Left the company" badge, "Spans two leave years" tag
- State tags: APPROVED (green), REJECTED (red), CANCELLED (grey), RECALLED (amber)
- OutcomeBlock shows rejection reason / cancellation note on the card body
- **Waiting for you**: Approve / Reject buttons (Reject requires reason), deputy fallback support
- **Decided tray**: shows all concluded requests with state tags and reasons
- HR Cancel button on approved cards (outside `canAct` block): opens confirm dialog, requires reason, records `cancelledByRole: 'HR'`
- Recall dialog on started approved leave: return date + required reason, computes consumed/returned days
- Stepper visualises 3-stage chain with current stage pulsing
- Away warning: flags if current stage approver is on approved leave (with deputy/Head of HR fallback)
- Print button → `/print/leave/{id}`

### LeaveReport (`src/pages/LeaveReport.jsx`) — Department/Team Leave Balances

- Guarded: hr_manager, hr_staff, super_admin
- Filters: Department, Team, Status (all/active/pending/approved)
- Summary cards: Total Employees, Total Entitled, Total Taken, Total Available
- Table per employee: Name, SAP, Department, Entitled, Taken, Pending, Available, Last Leave, Status
- "Who's away today" section with live subscriptions
- Coverage conflict warnings when threshold exceeded in a department

### LeavePrint (`src/pages/LeavePrint.jsx`) — A4 Printable Leave Form

- Route: `/print/leave/{id}` (not in sidebar, opened from MyLeave/LeaveApprovals)
- Frozen arithmetic from request document (entitledAtRequest, takenBeforeThisRequest, etc.)
- Section 1: Employee details, leave type, dates, days, entitlement arithmetic, non-working days, contacts
- Section 2: Handover note, handover to, applicant signature declaration
- Section 3: Three signature blocks (Stage, Signature, Date, Note) with deputy/acting-as notation
- Rejection/Cancellation/Recall reasons displayed below signatures
- Resumption of duty footer with confirmation status
- Print styles: 10mm margins, 9.5-10pt fonts, fits exactly one A4 page

### PurchaseOrders (`src/pages/PurchaseOrders.jsx`) — PO Creation & Management

- Guarded: procurement_staff, procurement_manager
- **Create PO Modal**: Vendor dropdown, Destination Warehouse/Bin, Expected Delivery, Notes
- **Line Items**: Add/remove lines. Each line: Item dropdown (auto-fills Code, Unit, Price from standardCost; price editable), Ordered Qty, Unit Price (editable), Tax Rate
- **Item Dropdown**: Memoized `ItemDropdownMemo` prevents native select closing on parent re-render (Chrome fix)
- **Live Totals**: Line totals, subtotal, tax, grand total update live
- **Submit**: Changes status to PENDING_APPROVAL, triggers approval engine
- **Approval Queue Link**: Button to `/po-approvals`
- **PDF Generation**: Professional PO with company header, vendor, lines, totals, approval signature blocks
- **List View**: Filter by status, vendor, date. Shows PO number, vendor, status, approval step, total, dates

### POApprovals (`src/pages/POApprovals.jsx`) — Real-Time Approval Queue

- Guarded: procurement_head, finance_manager, plant_manager
- **Unified Queue**: Shows POs, GRNs, Transfers, BOMs pending approval for current user's roles
- **Real-Time**: Live updates via Firestore subscriptions
- **Approval Cards**: Document type, number, requester, current step, total amount, Approve/Reject buttons
- **Step Context**: Shows full approval chain with completed/pending/rejected steps
- **Email Notifications**: Sent at each step via Cloudflare Worker
- **Reject Modal**: Requires reason, broadcasts rejection alert

### GoodsReceipt (`src/pages/GoodsReceipt.jsx`) — GRN Against PO

- Guarded: warehouse_clerk, warehouse_manager
- **PO Selector**: Dropdown of APPROVED POs for this warehouse
- **Line Items**: Pre-filled from PO. Fields: Ordered Qty (read-only), Received Qty (defaults to ordered, editable), Lot Number (auto-generated `LOT-YYYYMMDD-####`, editable), Expiry Date, Bin (dropdown with real stock), Condition (GOOD/DAMAGED), Notes
- **Bin Dropdown**: Lazy warehouse-scoped subscription, shows bins with current stock
- **Lot Auto-Generation**: `LOT-YYYYMMDD-####` per line
- **Post GRN**: Validates, writes to stock_ledger (GRN), updates bin qty
- **3-Way Match**: Compares PO vs GRN vs Invoice (manual invoice entry)
- **Credit Note Trigger**: If received < ordered, shows "Create Credit Note" button
- **PDF Generation**: GRN with lot numbers, bin assignments, conditions

### CreditNotes (`src/pages/CreditNotes.jsx`) — Credit Note Lifecycle

- Guarded: finance_manager
- **List View**: Filter by status (DRAFT/SENT/ACCEPTED/REJECTED/APPLIED), vendor, date
- **Create from GRN**: Button on GRN page auto-drafts with shortfall data
- **Manual Create**: Vendor, PO reference, lines with short qty, unit price (from PO), reason
- **Lifecycle Actions**:
  - DRAFT → SEND (to vendor)
  - SENT → ACCEPT (vendor accepts) / REJECT (vendor rejects)
  - ACCEPTED → APPLY (adjust payable)
  - Finance Manager can ACCEPT/REJECT on behalf of vendor with `acceptedOnBehalfOf` audit trail
- **PDF Generation**: Professional Credit Note document
- **Audit Trail**: Full status history with timestamps, actors, notes

### StockTransfers (`src/pages/StockTransfers.jsx`) — Any WH → Any WH

- Guarded: warehouse_clerk, warehouse_manager, production_supervisor
- **Create Transfer**: From Warehouse dropdown, To Warehouse dropdown (all 5 warehouses)
- **Line Items**: Item dropdown (filtered to items in source warehouse), Lot dropdown (FEFO suggested, shows available qty), Requested Qty, From Bin (shows stock), To Bin (shows capacity)
- **Lazy Bin Subscription**: Per warehouse, cached stock, no UI freeze
- **Item Code**: Shows item code in line items and PDF
- **Two-Step Confirmation**:
  - ISSUE: Source clerk confirms → writes TRANSFER_OUT to stock_ledger, decreases fromBin
  - RECEIVE: Destination operator confirms → writes TRANSFER_IN to stock_ledger, increases toBin
- **Status Tracking**: DRAFT → ISSUED → RECEIVED → COMPLETED
- **Approval**: Uses `approvalChains.stockTransfer` (default OFF)
- **PDF Generation**: Transfer note with item codes, lot numbers, bin addresses
- **List View**: Filter by status, warehouses, date

### BinView (`src/pages/BinView.jsx`) — Real-Time Bin Stock

- Guarded: warehouse_clerk, warehouse_manager
- **Warehouse Selector**: Dropdown of all warehouses
- **Real-Time Subscription**: Lazy per-warehouse, cached stock, adaptive batching for slow networks
- **Network Quality Indicator**: Shows connection quality (fast/slow/offline)
- **Bin Grid**: Shows all bins with current item, lot, quantity
- **Stock Calculation**: Queries both `toBinId` (incoming) and `fromBinId` (outgoing) from stock_ledger
- **Loading Spinner**: Visual feedback during subscription
- **Empty States**: "No bins found" / "No stock in bins" messages
- **Skeleton Loading**: Placeholder cards while data loads

### Boms (`src/pages/Boms.jsx`) — BOM/Recipe Management

- Guarded: recipe_manager
- **Create BOM Modal**: Name, Category, Yield %, Ingredients (item, kg/batch, critical, notes)
- **Live Batch Calculation**: Input/Output kg updates live with batch count slider
- **Item Dropdown**: Auto-fills Code, Unit from item master
- **Item Code Read-Only**: In line items
- **Versioning**: v1, v2, v3... only one ACTIVE at a time
- **Clone**: Creates DRAFT version (Edit button appears)
- **Submit for Approval**: Uses `approvalChains.bom` (default 2-step: Recipe Manager → Plant Manager)
- **Activate**: Only Recipe Manager can activate
- **View Recipe Modal**: Batch summary, ingredients × batches, approval history
- **List View**: Filter by status (DRAFT/PENDING/ACTIVE/ARCHIVED), category
- **PDF Generation**: BOM sheet with all ingredients, kg/batch, yield%

### ProductionOrders (`src/pages/ProductionOrders.jsx`) — Production Order Management

- Guarded: production_supervisor, production_operator
- **Create Modal**: Select Active BOM, Planned Batches → auto-calculates all ingredient quantities
- **Per-Ingredient Bin Selection**: Warehouse-first selection, real stock validation, no default bins
- **Live Batch Calculation**: Input/Output kg updates live with batch count
- **View Recipe Modal**: Batch summary, ingredients × batches, approval history
- **Output Lot # Auto-Generation**: `L-RM-YYYYMMDD-XXXX` per ingredient, pre-filled in Create and Actuals modals
- **Packing Plan Sliders**: Percentage sliders per SKU (22, 40, 45, 85, 125, 170, 850) with live 100% total bar
- **Live Revenue/Profit/Margin**: Per-SKU table with selling prices from `config.packagingCosts`
- **Release → Start → Complete Workflow**: Status transitions with timestamps
- **Record Actuals Modal**: 
  - Independent ingredient weights + output weight
  - Live yield display (Σ ingredients, output, losses, vs BOM yield, status badges)
  - Lot numbers auto-generated `L-RM-YYYYMMDD-XXXX` per ingredient, editable
- **List View**: Filter by status, BOM, date. Shows variance indicators
- **Variance Button**: 📊 Variance on completed orders → opens variance modal
- **PDF Generation**: Production order with BOM details, planned/actual, packing plan

### PackingActuals (`src/pages/PackingActuals.jsx`) — Packing Actuals Recording

- Guarded: packing_operator, production_supervisor
- **Order Selector**: Dropdown of COMPLETED production orders
- **Auto-Calculation**: Planned sachets/cartons per SKU from order's packingPlan + `config.packagingCosts.piecesPerCarton`
- **Entry Grid**: One row per SKU — SKU, Planned Sachets, Actual Sachets, Planned Cartons, Actual Cartons, Variance %
- **Shift/Team**: Dropdowns for shift (DAY/NIGHT) and team (A/B/C)
- **Save**: Records to `packing_actuals` collection
- **List View**: Previous entries per order with edit capability
- **Wider Layout**: `max-w-7xl` for full visibility

### ProductionVariance (`src/pages/ProductionVariance.jsx`) — Variance Analysis

- Guarded: production_supervisor, plant_manager, qc_manager
- **Filters**: Date range, BOM, Status
- **Order Selector**: Pick completed order for detailed variance
- **Header Cards**: Order number, BOM, Planned/Actual Powder, Yield %, Output Lot
- **Raw Material Variance Table**: Per ingredient — Planned/Actual Qty, Variance kg, Variance %, Planned/Actual Cost, Cost Variance, Cost Variance %, Status (OK/WARNING/CRITICAL)
- **Packing Variance Table**: Per SKU — Planned/Actual Cartons, Variance, Variance %, Cost, Revenue, Profit, Margin %
- **Charts** (Chart.js):
  - Ingredient Cost Variance Bar Chart
  - Margin Breakdown Doughnut Chart (Revenue/Cost/Profit)
  - Packing Variance Bar Chart
- **Summary Cards**: Raw Material Cost, Carton Cost, Revenue, Profit, Margin %, Cost/kg Output
- **Export**: 📊 CSV (full variance data), 📄 PDF (professional report)
- **Variance Threshold**: 5% default (configurable in System Config → Approval Chains)

### CostTrendDashboard (`src/pages/CostTrendDashboard.jsx`) — Historical Cost Trends

- Guarded: prod_manager, qc_manager, finance_manager, packaging_manager
- **Time Range**: Last 7 days / 30 days / 90 days / All time
- **View Mode**: By BOM / By Ingredient / By SKU
- **Summary Cards**: Completed Orders, Avg Cost/kg, Avg Margin %, Total Revenue
- **By BOM Table**: Runs, Avg Cost/kg, Avg Margin %, Avg Yield %, Total Revenue, Total Profit
- **By Ingredient Table**: Runs, Avg Cost/kg, Avg Planned/Actual Cost, Avg Variance %, Total Qty Used
- **By SKU Table**: Runs, Total Cartons, Avg Cost/Carton, Avg Revenue/Carton, Avg Margin %, Total Revenue, Total Profit
- **On-the-Fly Variance**: Calculates variance for each completed order using `getPackingActuals` + `calculateProductionVariance`
- **Sortable Columns**: Click headers to sort
- **Wider Layout**: `max-w-7xl`

---

## Components — Deep Dive

### Layout (`src/components/Layout.jsx`)

- Wraps every page (except Login/ChangePassword)
- Hamburger menu button (top-left) → opens Sidebar
- Contains: AuthBar (top-right), SyncBadge (top-left), AlertBanner (top-right below auth bar)
- Page header with RAFa logo + title + subtitle (slide-down animation)
- Footer at bottom with small RAFa logo
- `print:hidden` on all chrome elements

### Sidebar (`src/components/Sidebar.jsx`)

- Full-screen backdrop + sliding left panel (w-80)
- RAFa logo in header alongside "Navigation" title
- Accordion-style categories (default: Quality Control open)
- Each category expands to show child links (uses `max-h-[2000px]` for open state to support long lists)
- Active link highlighted with primary color + glow
- Pinned "Send Broadcast" button at bottom → opens BroadcastModal

### MachineGrid (`src/components/MachineGrid.jsx`)

- Renders production lines as vertical columns (sorted right-to-left by `order` descending)
- Each machine is a button colored by status:
  - **Green** (success gradient): density matches machine's gram spec AND within global level9 range
  - **Gold** (warning gradient): manually selected or overridden
  - **Gray** (dark, low opacity): no match
- Override machines show a ⚠️ badge
- Empty lines are skipped
- Clicking a machine calls `onMachineClick(machine, isMatch, isSelected)`

### MachineModal (`src/components/MachineModal.jsx`)

- Popup showing: Machine ID, Line, Gram Setting, Density Range, Carton Content (with breakdown)
- Checkbox: "Select for powder collection"
- "Override & Select" button (only shown if machine doesn't naturally match and isn't selected)
- Close button

### AuthBar (`src/components/AuthBar.jsx`)

- Fixed top-right: user email + Logout button
- Uses `logout()` from AuthContext (which sets offline status first, then signs out) instead of calling `auth.signOut()` directly
- Hidden on print

### SyncBadge (`src/components/SyncBadge.jsx`)

- Fixed top-left (left of hamburger): Online/Offline/ Syncing indicator
- Shows combined queue count badge (`queueCount + cartonQueueCount + laminateQueueCount`) when any items pending
- Syncing state is true when `isSyncing || isCartonSyncing || isLaminateSyncing`
- Color-coded: green (online), red (offline), orange pulse (syncing)
- Hidden on print

### AlertBanner (`src/components/AlertBanner.jsx`)

- Fixed top-right stack of alert toasts
- Filters alerts by `targetPages` — only shows if includes `'all'` or current `location.pathname`
- Color-coded by level, danger alerts have shake animation
- Dismissible with × button
- Hidden on print

### BroadcastModal (`src/components/BroadcastModal.jsx`)

- Imports `MENU_CONFIG` from `navigation.js` to dynamically build the target screen list — every route in the app is automatically available with its icon and label
- Target screens: "All Screens" chip always shown; when deselected, a scrollable grouped list of all routes appears organized by menu category (Factory Overview, Quality Control, Procurement, Warehouse, Production, Reports, Human Resources, Administration)
- Toggle logic: selecting "All Screens" hides individual chips; deselecting individual pages falls back to `['all']`
- Message textarea
- Alert level dropdown: Info (blue), Warning (orange), Critical (red shaking)
- Sends via `broadcastAlert()` with `targetPages` array
- Adding a new route to `MENU_CONFIG` automatically makes it targetable — no manual BroadcastModal update needed

### PalletCalculatorModal (`src/components/PalletCalculatorModal.jsx`)

- Quick loading / waybill quantity breakdown tool, opened from the `🧮 Calc` floating button on the Pallet Transfer page
- **Two modes** (toggle): `Cartons → Pallets` (default — divide total cartons by pallet size) and `Pallets → Cartons` (reverse — multiply pallets by pallet size)
- **Divisor source**: defaults to `config.palletTransfer.palletSizes[selectedGram]`, with an editable "Cartons per Pallet" override field and a "Use default" revert button. `useCustomDivisor` flag tracks whether the override is active
- **Core math**: `fullPallets = Math.floor(total / divisor)`, `leftoverCartons = total % divisor` (modulo for the partial pallet), `totalPalletSlots = fullPallets + (leftover > 0 ? 1 : 0)`
- **Headline tiles**: Full Pallets (primary), Leftover Cartons (amber when >0, gray when 0), Total Pallet Slots
- **Breakdown card**: total cartons, cartons per pallet, full-pallets equation, partial pallet contents, computed totals
- **Truck Fill Efficiency bar**: `utilization = total / capacity × 100`, color-graded (green ≥95%, amber 70–94%, red <70%) with a hint of how many more cartons complete the partial pallet
- **Equation footer**: renders the exact `total ÷ size` arithmetic in mono font
- **Presets**: quick amount buttons (500 / 1k / 2k / 5k / 10k) + Clear
- **UX**: Esc-to-close, body scroll lock, autoFocus entry field, tabular-nums for all numeric displays
- Memoized `divisor` and `calc` via `useMemo`; null `calc` renders an empty-state hint

### Footer (`src/components/Footer.jsx`)

- Default text: "Starium Rafa ERP" with small RAFa logo
- On hover: "WhatsApp Dammie Optimus Solutions on 07053331253"

---

## Firestore Data Model

### Collections

**`qc_tests`** (Quality Control test records):
```
{
  mode: 'level9' | 'bot',
  approvalDocId: 'level9_DAY_2026-06-09',
  weight: number,
  density: string (3 decimal places),
  shift: 'DAY' | 'NIGHT',
  team: 'A' | 'B' | 'C',
  appearance: 'A' | 'U',
  remarks: string,
  qcName: string (userFullName),
  // Level 9 only:
  buggyNumber: string,
  fragrance: 'A' | 'U',
  machines: number[],
  // BOT only:
  flowProperty: 'A' | 'U' | 'NFF',
  // Always:
  createdAt: Timestamp (or localCreatedAt if offline),
  syncedAt: Timestamp (if synced),
  wasOfflineQueued: boolean,
  offlineSyncId: string
}
```

**`shift_approvals`** (Shift approval tracking — used by QC tests, carton waste, laminate waste, pallet transfer, empty silos, stock transfer, string weight):
```
{
  mode: 'level9' | 'bot' | 'carton_waste' | 'laminate_waste' | 'qc_string_weight' | 'pallet_transfer' | 'empty_silos' | 'stock_transfer',
  shift: 'DAY' | 'NIGHT',
  date: 'YYYY-MM-DD',
  status: 'pending' | 'active',
  createdAt: Timestamp,
  buggySupervisor: { name, role, timestamp },
  plcOperator: { name, role, timestamp },
  productionManager: { name, role, timestamp },
  qcManager: { name, role, timestamp },
  qcSupervisor: { name, role, timestamp }
}
```
Doc ID: `${mode}_${shift}_${date}`

**`config/settings`** (Factory configuration):
```
{
  level9MinDensity, level9MaxDensity, level9Divisor,
  botMinDensity, botMaxDensity, botDivisor,
  dayShiftStart, nightShiftStart,
  machineGridColumns,
  productionLines: [{ id, name, order }],
  machines: [{ id, displayNumber, name, line, gram, fillHeads, min, max }],
  gramSpecs: { "22": { min, max, piecesPerCarton, piecesBreakdown }, ... },
  departmentRoles: [{ id, label, category }],
  actionRoles: [{ id, label }],
  qcCheckIntervals: { stringWeight, bagInspection, cartonInspection },
  fillHeadWeightRanges: { "22": {...}, ... },
  cartonWaste: { targetWastePercent, wasteAlertThreshold },
  laminateWaste: { targetWastePercent, wasteAlertThreshold, rollsPerShift, rollWeights, sacTypes, defaultSacType },
  palletTransfer: { palletSizes: { "22": 100, "45": 80, "85": 60, "125": 40, "850": 12 } },
  approvalChains: { purchaseOrder: {...}, goodsReceipt: {...}, stockTransfer: {...}, bom: {...}, productionOrder: {...}, packingPlan: {...} },
  items: [],           // cached for export/import
  warehouses: [],      // cached for export/import
  bins: [],            // cached for export/import
  vendors: [],         // cached for export/import
  packagingCosts: { "22": { cartonCost, piecesPerCarton, sellingPricePerCarton }, ... },
  createdAt, updatedAt: Timestamp
}
```

**`config/auth_settings`** (Auth toggle):
```
{
  authEnabled: boolean,
  updatedAt: Timestamp
}
```

**`user_roles`** (User profiles, keyed by Firebase Auth UID):
```
{
  firstName: string (lowercase),
  lastName: string (lowercase),
  email: string,
  systemRole: 'standard' | 'super_admin',
  departmentRoles: string[],
  actionRoles: string[],
  createdAt, updatedAt, createdBy, updatedBy: Timestamp/string
}
```

**`presence`** (Online status, keyed by UID):
```
{
  uid: string,
  email: string,
  status: 'online' | 'offline',
  lastSeen: Timestamp,
  currentPath: string (hash route)
}
```

**`machine_issues`** (Reusable issue definitions):
```
{
  label: string,          // e.g. "Motor failure", "Bearing worn"
  createdBy: string,      // userFullName who added it
  createdAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

**`stopped_machines`** (Stopped machine records):
```
{
  machineId: number,
  machineDisplayNumber: string,
  machineName: string,
  line: string,
  gram: number,
  stoppedBy: string,
  stoppedAt: Timestamp,
  startedAt: Timestamp | null,     // reset to null when issues are appended
  startedBy: string | null,        // reset to null when issues are appended
  issues: [
    {
      id: string,           // references machine_issues doc ID (unique per issue)
      label: string,        // denormalized for display
      solvedAt: Timestamp | null,
      solvedBy: string | null
    }
  ],
  isActive: boolean,        // false when started with no issues (fully resolved); true otherwise
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

**`pallet_transfers`** (Pallet transfer records):
```
{
  gram: string,                // e.g. "250"
  palletSize: number,          // cartons per pallet
  palletCount: number,         // number of pallets
  totalCartons: number,        // auto-calculated: palletSize × palletCount
  team: string,                // e.g. "A"
  recordedBy: string,          // userFullName
  recordedByUid: string,       // Firebase UID
  shiftApprovalDocId: string,  // "pallet_transfer_DAY_2026-06-11"
  shift: 'DAY' | 'NIGHT',
  date: 'YYYY-MM-DD',
  createdAt: Timestamp,
  syncedAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

**`empty_silos`** (Empty silo/machine records):
```
{
  shiftApprovalDocId: 'empty_silos_DAY_2026-06-11',
  machineId: number,
  machineDisplayNumber: string,      // "M1"
  machineName: string,
  line: string,                      // "1A"
  gram: number,
  markedEmptyBy: string,             // userFullName
  markedEmptyAt: Timestamp,
  shift: 'DAY' | 'NIGHT',
  date: 'YYYY-MM-DD',
  buggyNumber: string | null,        // filled when refilled
  noLongerEmptyAt: Timestamp | null,
  noLongerEmptyBy: string | null,
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

**`carton_records`** (Carton waste check records):
```
{
  shiftApprovalDocId: 'carton_waste_DAY_2026-06-18',
  machineId: number,
  machineDisplayNumber: string,         // e.g. "M1"
  team: 'A' | 'B' | 'C',
  checkedBy: string,                    // userFullName
  allocated: number,                    // cartons allocated this check
  remaining: number,                    // cartons remaining after production
  used: number,                         // computed: previousRemaining + allocated - remaining
  wasted: number,                       // cartons wasted
  wastePercent: number,                 // wasted / (used + wasted) * 100, capped at 100
  shift: 'DAY' | 'NIGHT',
  date: 'YYYY-MM-DD',
  roundNumber: number,                  // per-machine: previous round + 1
  source: 'manual' | 'offline-sync',
  createdAt: Timestamp (or localCreatedAt if offline),
  syncedAt: Timestamp (if synced),
  wasOfflineQueued: boolean,
  offlineSyncId: string
}
```
Doc ID: auto-generated via `addDoc`

**`laminate_records`** (Laminate waste check records):
```
{
  shiftApprovalDocId: 'laminate_waste_DAY_2026-06-24',
  machineId: number,
  machineDisplayNumber: string,
  machineName: string,
  line: string,
  gram: number,
  shift: 'DAY' | 'NIGHT',
  date: 'YYYY-MM-DD',
  team: 'A' | 'B' | 'C',
  roundNumber: number,                  // per-machine: previous round + 1
  sacType: 'small' | 'large',           // which sac was used
  sacWeight: number,                    // weight of empty sac in kg (e.g. 0.080)
  grossWeight: number,                  // weight of sac + collected waste in kg
  wasteCollected: number,               // computed: grossWeight - sacWeight (kg)
  totalLaminateUsed: number,            // auto-computed per machine: rollsPerShift × rollWeight[gram]
  runningWasteCollected: number,        // cumulative: prevRunning + wasteCollected (kg)
  wastePercent: number,                 // runningWasteCollected / totalLaminateUsed × 100
  previousRecordId: string | null,      // link to previous round for this machine
  checkedBy: string,                    // userFullName
  checkedAt: Timestamp,
  remarks: string,
  createdAt: Timestamp (or localCreatedAt if offline),
  updatedAt: Timestamp,
  syncedAt: Timestamp (if synced),
  wasOfflineQueued: boolean,
  offlineSyncId: string
}
```
Doc ID: auto-generated via `addDoc`

**`qc_string_weight_checks`** (String weight check records):
```
{
  approvalDocId: 'qc_string_weight_DAY_2026-06-28',
  machineId: number,
  machineDisplayNumber: string,
  line: string,
  gram: number,
  fillHeads: number,
  roundNumber: number,                    // per-machine: previous round + 1
  shift: 'DAY' | 'NIGHT',
  date: 'YYYY-MM-DD',
  team: 'A' | 'B' | 'C',
  checkedBy: string,                      // userFullName
  weights: number[],                      // one weight per fill head
  weightStatuses: string[],              // 'tooLow' | 'low' | 'target' | 'high' | 'tooHigh'
  allInTarget: boolean,                   // true if all weights in target range
  outOfRangeCount: number,               // count of weights outside target
  meetsCriteria: 'Y' | 'N',              // operator's judgement
  remarks: string,
  batchNumber: string,                    // per-machine batch number
  createdAt: Timestamp (or localCreatedAt if offline),
  syncedAt: Timestamp (if synced)
}
```
Doc ID: auto-generated via `addDoc`

**`qc_bag_inspection_checks`** (Bag inspection check records):
```
{
  approvalDocId: 'qc_bag_inspection_DAY_2026-06-28',
  machineId: number,
  machineDisplayNumber: string,
  line: string,
  gram: number,
  roundNumber: number,
  shift: 'DAY' | 'NIGHT',
  date: 'YYYY-MM-DD',
  team: 'A' | 'B' | 'C',
  checkedBy: string,
  leakage: 'A' | 'M' | 'U',
  dirtPrintQuality: 'A' | 'M' | 'U',
  completenessSachets: 'A' | 'M' | 'U',
  freebiesPresence: 'A' | 'M' | 'U',
  perforation: 'A' | 'M' | 'U',
  perfumeOdour: 'A' | 'M' | 'U',
  overallResult: 'Pass' | 'Conditional' | 'Fail',
  batchNumber: string,
  createdAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

**`qc_carton_inspection_checks`** (Carton inspection check records):
```
{
  approvalDocId: 'qc_carton_inspection_DAY_2026-06-28',
  machineId: number,
  machineDisplayNumber: string,
  line: string,
  gram: number,
  roundNumber: number,
  shift: 'DAY' | 'NIGHT',
  date: 'YYYY-MM-DD',
  team: 'A' | 'B' | 'C',
  checkedBy: string,
  detergentDust: 'A' | 'U',
  cartonPrintQuality: 'A' | 'U',
  sealQuality: 'A' | 'U',
  cartonDamage: 'A' | 'U',
  cartonCodeReadability: 'A' | 'U',
  overallResult: 'Pass' | 'Fail',
  batchNumber: string,
  createdAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

**`alerts`** (Broadcast messages):
```
{
  title: string,
  message: string,
  level: 'info' | 'warning' | 'danger',
  targetPages: string[] (route paths, 'all' for global),
  localTimestamp: string (ISO),
  createdAt: Timestamp
}
```

**`employees`** (HR master records, keyed by auto-ID):
```
{
  sapNumber: string,
  firstName: string,
  lastName: string,
  fullName: string (computed),
  cadreDesignation: string,
  department: string,
  departmentLabel: string,
  shift: 'DAY' | 'NIGHT',
  phone: string,
  email: string,
  address: string,
  dateJoined: 'YYYY-MM-DD',
  employmentStatus: 'active' | 'inactive' | 'suspended',
  linkedUserUid: string | null,      // Firebase Auth UID if linked
  linkedUserEmail: string | null,    // email at time of linking
  isSampleData: boolean,
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

**`leave_requests`** (Leave requests mirroring paper form):
```
{
  employeeId: string,
  employeeName: string,
  sapNumber: string,
  department: string,
  departmentLabel: string,
  cadreDesignation: string,
  shift: 'DAY' | 'NIGHT',
  leaveType: 'annual' | 'maternity' | 'casual' | 'compassionate' | 'examination',
  leaveTypeLabel: string,
  purpose: string,
  leaveYear: number,
  leaveCommences: Timestamp | string,
  leaveEnds: Timestamp | string,
  resumptionDate: Timestamp | string,
  excludedNonWorkingDays: [{ date: string, label: string }],
  contactAddress: string,
  contactPhone: string,
  contactEmail: string,
  handoverNote: string,
  handoverTo: string,
  applicantConfirmed: boolean,
  applicantConfirmedName: string,
  status: 'pending_supervisor' | 'pending_hod' | 'pending_hr' | 'approved' | 'rejected' | 'cancelled' | 'recalled',
  workflow: {
    supervisor: { status: 'pending'|'approved'|'rejected', byName, byUid, byRole, actedAt, note, actedAsDeputyFor },
    hod: { ... },
    hr: { ... }
  },
  lodgedForEmployeeId: string | null,
  lodgedBy: string | null,
  rejectedReason: string | null,
  rejectedBy: string | null,
  rejectedAt: Timestamp | null,
  cancelledAt: Timestamp | null,
  cancelledBy: string | null,
  cancelledReason: string | null,
  cancelledByRole: string | null,
  daysConsumed: number | null,
  daysReturned: number | null,
  effectiveEnd: Timestamp | null,
  returnedOn: Timestamp | null,
  recalledAt: Timestamp | null,
  recalledBy: string | null,
  recallReason: string | null,
  requireResumptionConfirmation: boolean,
  resumedOn: Timestamp | null,
  resumptionNote: string | null,
  closedAt: Timestamp | null,
  requestedAt: Timestamp,
  requestedBy: string,
  createdAt: Timestamp,
  updatedAt: Timestamp,
  entitledAtRequest: number,
  carryOverAtRequest: number,
  takenBeforeThisRequest: number,
  pendingAtRequest: number,
  requestedDays: number,
  outstandingAfter: number,
  spansLeaveYear: boolean
}
```
Doc ID: auto-generated via `addDoc`

**`leave_notifications`** (Email queue — deterministic ID per event):
```
{
  requestId: string,
  event: 'submitted' | 'stage_signed' | 'approved' | 'rejected' | 'lodged' | 'cancelled' | 'recalled',
  status: 'queued' | 'sent' | 'failed',
  stageId: string | null,
  createdAt: Timestamp,
  updatedAt: Timestamp,
  recipients: string[],
  error: string | null,
  skipped: boolean | null
}
```
Doc ID: `${requestId}_${event}` (deterministic for idempotent dedupe)

**`items`** (Master data — items):
```
{
  code: string,           // e.g. "LABSA"
  name: string,           // e.g. "Linear Alkylbenzene Sulfonic Acid"
  category: 'RAW_MATERIAL' | 'PACKAGING' | 'CONSUMABLE' | 'OFFICE_SUPPLY' | 'FINISHED_GOOD',
  unitOfMeasure: string,  // e.g. "kg"
  standardCost: number,   // ₦ per unit
  defaultWarehouse: string, // warehouse code
  minStockLevel: number,
  maxStockLevel: number,
  isTrackedByLot: boolean,
  expiryTracking: boolean,
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

**`warehouses`** (Master data — warehouses):
```
{
  code: string,           // e.g. "RM-WH"
  name: string,           // e.g. "Raw Material Warehouse"
  type: 'RAW_MATERIAL' | 'PRODUCTION_FLOOR' | 'FINISHED_GOODS' | 'OFFICE_STORE',
  zones: string[],        // e.g. ["A", "B", "C"]
  isActive: boolean,
  managerId: string,      // email of warehouse manager
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

**`bins`** (Master data — bins):
```
{
  warehouseId: string,    // e.g. "RM-WH"
  zone: string,           // "A", "B", "C"
  aisle: string,          // "01"–"10"
  rack: string,           // "1"–"5"
  shelf: string,          // "1"–"4"
  fullAddress: string,    // e.g. "RM-WH-A-03-2-1"
  capacityKg: number,     // e.g. 5000
  currentItemId: string | null,
  currentLotId: string | null,
  currentQty: number,
  status: 'AVAILABLE' | 'RESERVED' | 'FULL',
  updatedAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

**`vendors`** (Master data — vendors):
```
{
  name: string,
  contactPerson: string,
  email: string,
  phone: string,
  address: string,
  paymentTerms: string,   // e.g. "Net 30"
  taxId: string,
  isActive: boolean,
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

**`stock_ledger`** (IMMUTABLE record of every stock movement):
```
{
  itemId: string,
  lotId: string,
  fromWarehouseId: string | null,
  toWarehouseId: string | null,
  fromBinId: string | null,
  toBinId: string | null,
  movementType: 'GRN' | 'TRANSFER_OUT' | 'TRANSFER_IN' | 'ISSUE' | 'RETURN' | 'ADJUSTMENT' | 'CONSUMPTION' | 'PRODUCTION_OUTPUT' | 'CREDIT_NOTE',
  qty: number,
  unitOfMeasure: string,
  referenceType: 'PO' | 'GRN' | 'TRANSFER' | 'PRODUCTION_ORDER' | 'CREDIT_NOTE' | 'ADJUSTMENT',
  referenceId: string,
  performedBy: string,
  performedAt: Timestamp,
  notes: string,
  createdAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

**`purchase_orders`** (Purchase Orders):
```
{
  poNumber: string,       // "PO-2026-11-10-0042"
  vendorId: string,
  vendorName: string,
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED',
  lines: [{
    lineNumber: number,
    itemId: string,
    itemName: string,
    itemCode: string,
    orderedQty: number,
    unitOfMeasure: string,
    unitPrice: number,
    currency: 'NGN',
    taxRate: number,
    destinationWarehouseId: string,
    destinationBinId: string,
    receivedQty: number,
    status: 'PENDING' | 'PARTIAL' | 'COMPLETE' | 'SHORT'
  }],
  approvalChain: [{
    step: number,
    role: string,
    label: string,
    status: 'PENDING' | 'APPROVED' | 'REJECTED',
    approvedBy: string,
    approvedAt: Timestamp,
    note: string
  }],
  currentApprovalStep: number,
  requestedBy: string,
  requestedAt: Timestamp,
  approvedAt: Timestamp | null,
  expectedDeliveryDate: string,
  notes: string,
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

**`goods_receipts`** (GRNs):
```
{
  grnNumber: string,      // "GRN-2026-11-10-0042"
  poId: string,
  poNumber: string,
  vendorId: string,
  vendorName: string,
  warehouseId: string,
  receivedBy: string,
  receivedAt: Timestamp,
  lines: [{
    lineNumber: number,
    poLineNumber: number,
    itemId: string,
    itemName: string,
    orderedQty: number,
    receivedQty: number,
    unitOfMeasure: string,
    lotNumber: string,
    expiryDate: string,
    binId: string,
    condition: 'GOOD' | 'DAMAGED',
    notes: string
  }],
  status: 'DRAFT' | 'POSTED',
  postedAt: Timestamp,
  postedBy: string,
  invoiceNumber: string,
  invoiceStatus: 'PENDING' | 'MATCHED' | 'MISMATCH',
  creditNoteId: string | null,
  createdAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

**`credit_notes`** (Vendor Credit Notes):
```
{
  cnNumber: string,       // "CN-2026-11-10-0012"
  grnId: string,
  grnNumber: string,
  poId: string,
  poNumber: string,
  vendorId: string,
  vendorName: string,
  status: 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED' | 'APPLIED',
  lines: [{
    lineNumber: number,
    itemId: string,
    itemName: string,
    shortQty: number,
    unitOfMeasure: string,
    unitPrice: number,
    currency: 'NGN',
    taxRate: number,
    lineTotal: number,
    taxTotal: number,
    total: number,
    reason: 'SHORT_DELIVERY' | 'DAMAGED' | 'WRONG_ITEM' | 'PRICE_DISPUTE'
  }],
  subTotal: number,
  taxTotal: number,
  grandTotal: number,
  createdBy: string,
  createdAt: Timestamp,
  sentAt: Timestamp | null,
  sentBy: string | null,
  acceptedAt: Timestamp | null,
  acceptedBy: string | null,
  acceptedOnBehalfOf: boolean,
  appliedAt: Timestamp | null,
  notes: string
}
```
Doc ID: auto-generated via `addDoc`

**`stock_transfers`** (Stock Transfers):
```
{
  transferNumber: string, // "ST-2026-11-10-0015"
  fromWarehouseId: string,
  fromWarehouseName: string,
  toWarehouseId: string,
  toWarehouseName: string,
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'ISSUED' | 'RECEIVED' | 'COMPLETED',
  requestedBy: string,
  requestedAt: Timestamp,
  issuedBy: string | null,
  issuedAt: Timestamp | null,
  receivedBy: string | null,
  receivedAt: Timestamp | null,
  approvalChain: [],
  lines: [{
    lineNumber: number,
    itemId: string,
    itemName: string,
    lotId: string,
    requestedQty: number,
    issuedQty: number,
    receivedQty: number,
    unitOfMeasure: string,
    fromBinId: string,
    toBinId: string,
    notes: string
  }],
  notes: string,
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

**`boms`** (Bill of Materials / Recipes):
```
{
  bomId: string,          // "premium_v1"
  name: string,           // "Premium Detergent"
  version: number,
  status: 'DRAFT' | 'PENDING' | 'ACTIVE' | 'ARCHIVED',
  category: 'DETERGENT_POWDER',
  yieldPercent: number,   // 86.9
  batchInputKg: number,   // 1151
  batchOutputKg: number,  // 1000
  ingredients: [{
    lineNumber: number,
    itemId: string,
    itemName: string,
    itemCode: string,
    kgPerBatch: number,
    unitOfMeasure: string,
    isCritical: boolean,
    notes: string
  }],
  approvalChain: [{
    step: number,
    role: string,
    label: string,
    status: 'PENDING' | 'APPROVED' | 'REJECTED',
    approvedBy: string,
    approvedAt: Timestamp,
    note: string
  }],
  createdBy: string,
  createdAt: Timestamp,
  updatedAt: Timestamp,
  approvedAt: Timestamp | null
}
```
Doc ID: auto-generated via `addDoc`

**`production_orders`** (Production Orders):
```
{
  orderNumber: string,    // "PO-2026-11-10-003"
  bomId: string,
  bomName: string,
  bomVersion: number,
  status: 'DRAFT' | 'RELEASED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED',
  plannedBatches: number,
  plannedStartDate: string,
  plannedEndDate: string,
  actualStartDate: Timestamp | null,
  actualEndDate: Timestamp | null,
  plannedConsumption: [{ itemId, itemName, plannedQty, unitOfMeasure }],
  actualConsumption: [{ itemId, itemName, actualQty, unitOfMeasure, lotId, variance, variancePercent }],
  plannedPowderKg: number,
  actualPowderKg: number,
  powderVariance: number,
  powderVariancePercent: number,
  actualYieldPercent: number,
  inputLots: [{ itemId, lotId, qtyUsed }],
  outputLotId: string,
  packingPlan: { "22": 25, "40": 0, "45": 0, "85": 40, "125": 0, "170": 0, "850": 35 },
  plannedSachets: { "22": 113636363, "85": 47058823, "850": 4117647 },
  plannedCartons: { "22": 701459, "85": 904977, "850": 588235 },
  actualSachets: { "22": 112000000, "85": 46500000, "850": 4000000 },
  actualCartons: { "22": 691358, "85": 894230, "850": 571428 },
  producedBy: string,
  recordedBy: string,
  recordedAt: Timestamp,
  notes: string,
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

**`packing_actuals`** (Packing Actuals):
```
{
  productionOrderId: string,
  shift: 'DAY' | 'NIGHT',
  team: 'A' | 'B' | 'C',
  date: 'YYYY-MM-DD',
  sku: string,
  plannedSachets: number,
  actualSachets: number,
  plannedCartons: number,
  actualCartons: number,
  varianceSachets: number,
  variancePercent: number,
  recordedBy: string,
  recordedAt: Timestamp
}
```
Doc ID: auto-generated via `addDoc`

---

## Business Rules & Math

### Density Calculation
- **Level 9**: `density = weight / 1580` (configurable via `level9Divisor`)
- **BOT**: `density = weight / 1680` (configurable via `botDivisor`)

### Machine Matching (Level 9 only)
A machine matches if:
1. `density >= machine_min` AND `density <= machine_max` (from gramSpecs or machine-level override)
2. `density >= config.level9MinDensity` AND `density <= config.level9MaxDensity`

### Gram Specs
Each gram setting has its own density range and pieces-per-carton count:

| Gram | Min | Max | Pieces/Carton | Breakdown |
|---|---|---|---|---|
| 22 | 0.200 | 0.310 | 162 | — |
| 40 | 0.200 | 0.310 | 100 | — |
| 45 | 0.210 | 0.310 | 84 | — |
| 85 | 0.240 | 0.300 | 52 | — |
| 125 | 0.200 | 0.270 | 31 | — |
| 170 | 0.200 | 0.270 | 20 | — |
| 850 | 0.200 | 0.270 | 7 | — |

### Shift Boundaries
- **Day shift**: 07:00 → 18:59 (configurable `dayShiftStart`)
- **Night shift**: 19:00 → 06:59 (configurable `nightShiftStart`)
- Tests at 02:00 AM belong to the previous calendar day's NIGHT shift

### Carton Waste Math
**Waste percentage formula**:
```
wastePercent = wasted / (used + wasted) × 100
```
Capped at 100% (if `used + wasted` is 0, waste percent is 0).

**Used cartons formula**:
```
used = previousRemaining + allocated - remaining
maxAvailable = previousRemaining + allocated
```

**Validation rules** (all checked before save):
1. `remaining > maxAvailable` → "Remaining cartons cannot exceed available cartons."
2. `used < 0` → "Used cartons calculated as negative. Check your inputs."
3. `wasted > maxAvailable` → "Wasted cartons cannot exceed available cartons."
4. `used + wasted > maxAvailable` → "Used + wasted cannot exceed available cartons."

**Per-machine round numbering**: Round = number of existing records for that machine this shift + 1

### Laminate Waste Math
**Waste percentage formula**:
```
wastePercent = runningWasteCollected / totalLaminateUsed × 100
```
Where:
- `wasteCollected = grossWeight - sacWeight` (per round)
- `runningWasteCollected = previousRunning + wasteCollected` (cumulative)
- `totalLaminateUsed = rollsPerShift × rollWeight[gram]` (auto-computed, constant per machine per shift)

**Roll weights by gram setting** (all configurable):
| Gram | Roll Weight (kg) | 3-Roll Total (kg) |
|---|---|---|
| 22 | 51.32 | 153.96 |
| 45 | 54.40 | 163.20 |
| 85 | 51.60 | 154.80 |
| 125 | 53.70 | 161.10 |
| 850 | 49.90 | 149.70 |

**Sac types** (all configurable):
| ID | Label | Weight (kg) | Weight (g) |
|---|---|---|---|
| `small` | Small Sac | 0.080 | 80g |
| `large` | Large Sac | 0.160 | 160g |

### QC Sachet Production Checks — String Weight Math
**Weight validation levels** (configured via `fillHeadWeightRanges` per gram):
```
tooLow  → weight <= tooLow.max
low     → weight <= low.max
target  → weight <= target.max  (ideal range)
high    → weight <= high.max
tooHigh → weight >= tooHigh.min
```

**Machine grid status** (3 states):
- **Green** (`checked`): Latest round has `allInTarget === true` AND `meetsCriteria === 'Y'`
- **Red** (`high-waste`): Latest round has any weight outside target OR `meetsCriteria === 'N'`
- **Gray** (`unchecked`): No records yet this shift for this machine

**Per-machine round numbering**: `roundNumber = Math.max(...existingRoundNumbers) + 1`

**Per-machine batch number**: Set in Round 1 (editable input), read-only in subsequent rounds. Independent per machine.

**Check cooldown**: String Weight Check button disabled for `config.qcCheckIntervals.stringWeight` minutes (default 15) after the latest round.

### Production Variance Math
**Raw Material Variance** (per ingredient):
- `variance = actualQty - plannedQty`
- `variancePercent = (variance / plannedQty) × 100`
- `costVariance = actualCost - plannedCost`
- `costVariancePercent = (costVariance / plannedCost) × 100`
- Status: OK (<2%), WARNING (2-5%), CRITICAL (>5%)

**Packing Variance** (per SKU):
- `variance = actualCartons - plannedCartons`
- `variancePercent = (variance / plannedCartons) × 100`
- `revenue = actualCartons × sellingPricePerCarton` (from config.packagingCosts)
- `cost = actualCartons × cartonCost` (from config.packagingCosts)
- `profit = revenue - cost`
- `marginPercent = (profit / revenue) × 100`

**Cost Summary** (Production Order modal):
- `ingredientCost = Σ (plannedQty × standardCost)` from BOM × batches
- `cartonCost = Σ (plannedCartons × cartonCost)` from config.packagingCosts
- `totalProductionCost = ingredientCost + cartonCost`
- `totalRevenue = Σ (plannedCartons × sellingPricePerCarton)`
- `totalProfit = totalRevenue - totalProductionCost`
- `marginPercent = (totalProfit / totalRevenue) × 100`

### Default Factory Layout (30 machines across 6 lines)
Lines are ordered 1A, 1B, 2A, 2B, 3A, 3B (displayed right-to-left):
- **1A**: M1(125g), M2(85g), M3(85g), M4(85g), M5(85g)
- **1B**: M6(125g), M7(85g), M8(850g), M9(85g), M10(22g)
- **2A**: M11-M15 (all 85g)
- **2B**: M16(850g), M17-M20 (all 85g)
- **3A**: M21(850g), M22-M25 (all 45g)
- **3B**: M26(850g), M27-M30 (all 45g)

---

## Key Patterns & Conventions

### Code Style
- No comments unless critical (codebase has some explanatory comments)
- Inline styles for animations via `<style>` tags in components
- Tailwind utility classes exclusively (no CSS modules)
- Dark theme throughout (dark-bg, dark-card, dark-hover)
- Animations: `fadeIn`, `slideDown`, `slideInRight`, `shake`, `pulse`, `alertBlink`

### Offline-First Pattern
All data writes go through service functions which:
1. Check `isOnline` from NetworkContext
2. If online → direct Firestore write; on failure → queue
3. If offline → queue to localStorage
4. NetworkContext auto-flushes queue on reconnect (registry-driven — see `src/config/offlineModules.js`; storage mechanics in `src/services/queueStore.js`)

### Shared pure helpers (unit-tested — see `src/services/__tests__/`)
- `src/services/queueStore.js` — `readQueue`/`writeQueue`/`pushToQueue`/`clearQueue`/`getQueueLength`/`removeFromQueue` + `createMemoryStorage()`.
- `src/services/reportUtils.js` — `buildShiftIdentifiers()` + `calculateTrend()` (deduplicated from Carton/Laminate reports; imported by both pages).
- `src/services/formatUtils.js` — `formatCountdown()` + `formatTime()` + `pluralize()` (dashboard unit labels: carton/buggy/test/check/user/kg/pallet).
- `summarizeCartonRecords()` (`cartonOperations.js`) and `summarizeLaminateRecords()` (`laminateOperations.js`) — pure grouping used by `getCartonWasteSummary()` / `getLaminateWasteSummary()`.

### Tests
`npm run test` (vitest + jsdom). Covers: shift-boundary logic, carton/laminate validation + summaries, inspection grading, string-weight bands, doc-ID formats, queueStore, offlineModules registry, NetworkContext legacy API, report/format utils, **approval engine (17 tests)**, **stock ledger math**, **variance calculations**, **BOM versioning**, and a static `firestore.rules` coverage guard (`src/test/firestoreRules.test.js`) that fails if any writable collection loses its explicit rules block.

### Onboarding Docs
- `CONTRIBUTING.md` (repo root) — day-1 cheat sheet: local setup, file map, the rabbit holes (empty-silo auto-stop coupling, approval flows, sync coordinator, runtime role config), the add-a-module checklist, test/lint expectations. Start here, then use this reference for depth.

### Real-Time Subscriptions
All data fetching uses `onSnapshot` for live updates. Components return unsubscribe functions in cleanup.

### Name Security
User names are stored lowercase in Firestore, converted to Title Case on read. `userFullName` is auto-populated from AuthContext — never manually entered on forms.

### Backward Compatibility
- Old `role` field in user_roles maps to new `systemRole`/`departmentRoles`
- Old `approvalRoles` field maps to new `actionRoles`
- `localCreatedAt` fallback when `createdAt` is missing (offline tests)

### Scrollable Modal Pattern
Both StopMachine and StoppedMachinesReport modals use `max-h-[85vh] flex flex-col` with `p-8 pb-0` header, `flex-1 overflow-y-auto custom-scrollbar` body, and `px-8 pb-8 pt-4` footer. This keeps buttons always visible regardless of content length.

### Print Support
- Reports page switches to white background for print
- `@media print` rules: landscape, margins, color-adjust exact
- All chrome elements (sidebar, auth bar, badges, alerts, footer) hidden with `print:hidden`

### Duplicate Prevention (Stopped Machines)
- `availableIssues` filters `machineIssues` to exclude issues whose labels match any unsolved issue already on the current machine
- `appendIssuesToMachine` deduplicates by issue ID before writing to Firestore
- +Add button disabled when typed text matches an existing unresolved issue label
- Composite React keys (`${issue.id}-${idx}`) used in issue list maps to handle data-level duplicates gracefully

### Safe Logout Flow
The `logout()` function in AuthContext calls `setOfflineStatus(uid)` **before** `signOut(auth)`, ensuring the presence heartbeat gets its goodbye signal while the auth token is still valid. The cleanup effect's `setOfflineStatus` call is wrapped with `.catch(() => {})` since by that point the token may already be cleared.

---

## Known Gaps & Future Work

- ✅ **Procurement**: Purchase Orders, 3-step configurable approval, PDF
- ✅ **Goods Receipt**: GRN against PO, bin dropdown, lot auto-generation, 3-way match
- ✅ **Credit Notes**: Auto-draft on shortfall, lifecycle (Draft→Sent→Accepted→Applied), PDF
- ✅ **Stock Transfers**: Any WH → Any WH, issue + receive, lazy bin subscription
- ✅ **Bin View**: Real-time stock per bin with adaptive fetching
- ✅ **BOMs/Recipes**: Versioned, ingredients, yield%, approval, clone, activate, live batch calc
- ✅ **Production Orders**: Create from BOM, per-ingredient bin selection, actuals, live yield, packing plan sliders
- ✅ **Packing Actuals**: Per shift/team/SKU, variance auto-calc
- ✅ **Production Variance**: Raw material + packing variance, charts, CSV/PDF export
- ✅ **Cost Trend Dashboard**: Time filters, BOM/Ingredient/SKU views, sortable tables
- ✅ **Configurable Approval Engine**: Generic, per flow type, toggleable
- ✅ **Master Data**: Items, Warehouses, Bins, Vendors with CRUD + auto bin grid
- ✅ **Packaging Costs + Selling Prices**: Per SKU carton cost, pieces per carton, selling price per carton
- ✅ **Live Revenue/Profit/Margin**: In Production Order create modal
- ✅ **Dashboard Widgets**: 4 variance cards (Cost, Yield, Margin, Alerts) for production managers
- [ ] **Financial Accounting**: General Ledger, Chart of Accounts, AP/AR
- [ ] **Full Cost Accounting**: Standard/Actual costing, WIP valuation, period close
- [ ] **Sales Orders & Invoicing**: Customer orders, delivery, invoicing, receipts
- [ ] **Audit Trail**: Background logging system to record who modified settings, deleted users, or overrode machines
- [ ] **Mobile Layout Enhancements**: Further optimization for smaller mobile devices
- [ ] **Payroll Module**: Employee payslip generation, statutory deductions, bank file export

---

## Quick Reference: File Locations

| Need | File |
|---|---|
| Add a new page | `src/pages/`, then add route in `src/App.jsx`, add to `MENU_CONFIG` in `src/config/navigation.js`; also add to `PAGE_LABELS` in `src/pages/ActiveUsers.jsx` if it should show a friendly name in the Active Users table |
| Change permissions | `src/config/navigation.js` (allowedRoles), `src/context/AuthContext.jsx` (role logic) |
| Add a new config field | `src/context/ConfigContext.jsx` (DEFAULT_CONFIG), `src/pages/SystemConfig.jsx` (UI) |
| Change density math | `src/context/ConfigContext.jsx` (divisors), `src/pages/PowderDensity.jsx` (calculation) |
| Modify offline behavior | `src/context/NetworkContext.jsx`, `src/services/qcOperations.js`, `src/services/cartonOperations.js` |
| Add a new alert type | `src/context/AlertContext.jsx`, `src/components/AlertBanner.jsx` |
| Change machine grid layout | `src/components/MachineGrid.jsx`, config `machineGridColumns` |
| Add a new approval role | `src/pages/SystemConfig.jsx` (roles tab), update approvalButtons in Level9Exec/BotExec |
| Change Firebase config | `src/config/firebase.js`, `.env` |
| Deploy settings | `.github/workflows/deploy.yml`, `vite.config.js` (base path) |
| Carton waste logic | `src/services/cartonOperations.js` |
| Carton waste data entry | `src/pages/CartonWaste.jsx` |
| Carton waste report | `src/pages/CartonWasteReport.jsx` |
| Carton waste config | `src/context/ConfigContext.jsx` (`cartonWaste` object), `src/pages/SystemConfig.jsx` (Carton Waste tab) |
| Laminate waste logic | `src/services/laminateOperations.js` |
| Laminate waste data entry | `src/pages/LaminateWaste.jsx` |
| Laminate waste report | `src/pages/LaminateWasteReport.jsx` |
| Laminate waste config | `src/context/ConfigContext.jsx` (`laminateWaste` object), `src/pages/SystemConfig.jsx` (Laminate Waste tab) |
| Pallet transfer logic | `src/services/palletTransferOperations.js` |
| Pallet transfer data entry | `src/pages/PalletTransfer.jsx` |
| Pallet transfer report | `src/pages/PalletTransferReport.jsx` |
| Pallet transfer config | `src/context/ConfigContext.jsx` (`palletTransfer` object), `src/pages/SystemConfig.jsx` (Packaging & Transfers tab) |
| Pallet calculator modal | `src/components/PalletCalculatorModal.jsx` |
| QC Sachet Production Checks data entry | `src/pages/QCSachetProductionChecks.jsx` |
| QC Sachet report | `src/pages/QCSachetReport.jsx` |
| Purchase Orders | `src/pages/PurchaseOrders.jsx`, `src/services/purchaseOrderOperations.js` |
| PO Approvals | `src/pages/POApprovals.jsx` |
| Goods Receipt | `src/pages/GoodsReceipt.jsx`, `src/services/goodsReceiptOperations.js` |
| Credit Notes | `src/pages/CreditNotes.jsx`, `src/services/creditNoteOperations.js` |
| Stock Transfers | `src/pages/StockTransfers.jsx`, `src/services/stockTransferOperations.js` |
| Bin View | `src/pages/BinView.jsx`, `src/services/stockLedgerOperations.js` |
| BOMs | `src/pages/Boms.jsx`, `src/services/bomOperations.js` |
| Production Orders | `src/pages/ProductionOrders.jsx`, `src/services/productionOperations.js` |
| Packing Actuals | `src/pages/PackingActuals.jsx` |
| Production Variance | `src/pages/ProductionVariance.jsx` |
| Cost Trend Dashboard | `src/pages/CostTrendDashboard.jsx` |
| Approval Engine | `src/services/approvalEngine.js` |
| Stock Ledger | `src/services/stockLedgerOperations.js` |
| Master Data (Items/Warehouses/Bins/Vendors) | `src/services/inventoryOperations.js`, `src/pages/SystemConfig/ItemMasterTab.jsx`, `WarehouseMasterTab.jsx`, `VendorMasterTab.jsx` |
| Packaging Costs | `src/pages/SystemConfig/PackagingCostsTab.jsx` |
| PDF Generation | `src/services/pdfGenerator.js` |
| Network Quality / Adaptive Fetching | `src/context/NetworkQualityContext.jsx`, `src/hooks/useAdaptiveFetch.js` |
| Firestore Rules | `firestore.rules` (deployed via `firebase deploy --only firestore:rules --project starium-rafa-app`) |

---

*Last updated: December 2026 — reflects complete Phase 1 ERP implementation (307 tests passing, deployed to all 3 platforms)*