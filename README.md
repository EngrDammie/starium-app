# Starium Rafa Enterprise Resource Planner (ERP)

Welcome to the **Starium Rafa ERP**! An enterprise-grade, offline-capable web application built to monitor, record, and analyze factory metrics in real-time.

Built for Powder Density tracking, Carton/Laminate Waste management, QC Sachet Production Checks, **Procurement (PO/GRN/Credit Notes)**, **Stock Transfers**, **BOM/Recipe Management**, **Production Orders with Variance Analysis**, **Packing Actuals**, **Cost Trend Dashboard**, and **Employee Onboarding & Leave Management** — the platform is a complete factory ERP system encompassing Production, Quality Control, Procurement, Warehouse, and Human Resources.

---

## Table of Contents

1. [About the Project](#about-the-project)
2. [Key Features](#key-features)
3. [Enterprise Security (The Keycard System)](#enterprise-security-the-keycard-system)
4. [Factory Modules](#factory-modules)
5. [Procurement & Production Modules (Phase 1 ERP)](#procurement--production-modules-phase-1-erp)
6. [Firebase Collections](#firebase-collections)
7. [localStorage Keys](#localstorage-keys)
8. [Tech Stack](#tech-stack)
9. [System Architecture](#system-architecture)
10. [Service Layer Reference](#service-layer-reference)
11. [Local Setup & Installation](#local-setup--installation)
12. [Deployment](#deployment-triple-redundant-hosting--email-worker)
13. [Future Roadmap](#future-roadmap)

---

## About the Project

Factory floors often suffer from spotty internet connections. Standard web apps break when the Wi-Fi drops, causing lost data and frustrated workers.

This application solves that problem. It is built as an **Offline-First Application**. QC and Production staff can continuously enter density test results, carton waste data, laminate waste data, QC inspection checks, **purchase orders, goods receipts, stock transfers, production actuals** even if the internet goes completely down. The app queues everything safely in the browser's memory and instantly uploads it to the cloud the millisecond the internet returns.

When users log in, they land on the **Command Center**, providing a high-level overview of active shifts and tests. Factory Managers can watch data stream into their executive dashboards in real-time, view automated charts, receive targeted alert broadcasts, and digitally sign off on shift approvals.

---

## Key Features

- **Factory Command Center**: Centralized dashboard with live metric cards (Live Users, Level 9 Tests, BOT Tests, Empty Silos, Stopped Machines, Carton Waste, Laminate Waste, QC Sachet Checks, **Procurement**, **Production**). Clickable links navigate managers to their respective executive dashboards. Super admins get a clickable Live Users card linking to the Active Users page. Quick Actions section provides role-based shortcuts to all factory modules.
- **Offline-First Engine**: Independent offline queues with auto-sync on reconnect, coordinated through a single module registry (`src/config/offlineModules.js`). Tests are queued locally with perfect timestamp preservation and synced via `writeBatch`.
- **Real-Time Executive Dashboards**: Level 9 and BOT live views with Chart.js line charts showing density trends, shift approval workflows, and machine grid density matching. **Production Variance Dashboard** with ingredient cost bar charts, margin doughnut charts, packing variance bar charts.
- **Targeted Broadcast Alerts**: Admins and system events can blast real-time, color-coded popup messages to specific screens (or all screens) across the factory. Three levels: Info (blue), Warning (orange), Critical (red with shake animation). Auto-dismisses after 15 seconds.
- **Shift History Modal**: Floor workers can review all tests submitted during their active shift with exact timestamps and buggy numbers.
- **Dynamic Admin Panel**: SystemConfig page with 10+ tabs — add/edit/delete machines, define production lines, configure gram specs with pieces/bags/freebies breakdown, manage role definitions, toggle global settings (density rules, shift times, packaging teams), configure QC check intervals and string weight ranges, manage carton waste thresholds, laminate waste settings (sac types, roll weights), pallet transfer defaults (per-gram pallet sizes), **master data management (Items, Warehouses, Bins, Vendors)**, **configurable approval chains**, and import/export/reset configuration.
- **Emoji UX & Branding**: Every page, label, button, and status indicator enhanced with Unicode emojis for instant visual recognition (📧 email, 🔒 password, 📊 reports, 🏭 factory, ⚖️ weigh, ✅ approve). Official RAFa brand logo displayed on login, every page header, sidebar, and footer for a cohesive enterprise look.
- **Automated Reporting**: Printer-friendly (A4 Landscape) reports with Chart.js analytics (line charts, doughnut charts, bar charts), CSV exports per machine, and cross-shift comparison tables with vs-prev diff arrows.
- **Empty Silos System**: Cross-shift live tracking of machines marked as empty with real-time broadcasts to Command Center and data entry pages. Auto-refill detection when density tests are saved triggers the refill modal. **Auto-stop integration**: marking a machine empty automatically creates/gets a "No Powder" issue and reports the machine as stopped via the Stopped Machines system. On refill, the "No Powder" issue is auto-resolved, with a broadcast reminder to start the machine. Dedicated manager report with color-coded machine grid and refill counters (buggy numbers).
- **Stopped Machines System**: Cross-shift tracking of stopped machines with reusable issue definitions (stored in `machine_issues` collection), click-once issue solving, START button (hidden when machine already running), sparkle animation, 4-color machine state grid (normal/stopped/issues-cleared/running/started-with-issues), and dedicated real-time manager report. Supports appending additional issues to already-stopped machines — the UI filters out pre-existing issues and warns when typing a duplicate label.
- **Carton Waste System**: Per-machine carton waste tracking with per-machine round numbering, 3-status machine grid (unchecked/checked/high-waste), smart validation (remaining <= available, wasted <= available, used + wasted <= allocated), running totals (allocated, used, wasted, waste%), and "Save & Next Machine" flow. Full report page with waste% by machine bar chart, waste trend over rounds (top 5) line chart, cross-shift comparison table with vs-prev diff arrows, per-machine breakdown table, round-by-round detail table, and CSV export. High waste alerts broadcast to Command Center and carton waste pages. Offline queue via `starium_carton_offline_queue`.
- **Laminate Waste System**: Per-machine laminate waste tracking using weights (kg) instead of quantities. Staff collect waste in pre-weighed sacs (configurable small 80g / large 160g) and record gross weight each round. Total laminate used auto-computed from machine gram: `rollsPerShift x rollWeight[gram]`. Sac type dropdown, auto-calculated waste collected (gross - sac weight), running waste totals, 3-status machine grid, and full report page. Offline queue via `starium_laminate_offline_queue`.
- **QC Sachet Production Checks**: Per-machine production quality monitoring with 3 action buttons per machine (String Weight Check, Bag Inspection, Carton Inspection). Each check type has a configurable cooldown interval and depends on String Weight Round 1 being completed first. All 3 share the same Batch Number (entered in String Weight Round 1, read-only thereafter). Each check type has independent round numbering, real-time subscriptions, history view, and offline queue. Shift-wide approval flow with dual approvers (QC Supervisor + Line Leader), broadcast on approval, and approval badges. Dedicated report page with Print/CSV export and color-coded string weight display.
- **Pallet Transfer System**: Per-shift tracking of pallet transfers from production floor to warehouse. Records gram/SKU, pallet size (cartons per pallet), pallet count, team. Auto-calculated total cartons with real-time per-gram summary cards. Offline queue via `starium_pallet_transfer_queue`, auto-sync on reconnect. Dedicated report page with 7-day data, filters, and Day vs Night chart. **Pallet Calculator** (`🧮 Calc` floating button): instant loading & waybill quantity breakdown tool. Two modes — `Cartons → Pallets` (compute full pallets + leftover cartons from a total carton count) and `Pallets → Cartons` (reverse). Pulls the per-gram cartons-per-pallet divisor from `config.palletTransfer.palletSizes`, with an editable override. Headline tiles for full pallets, leftover cartons, and total pallet slots, a step-by-step breakdown, a color-graded Truck Fill Efficiency bar, and the live `total ÷ size` equation.
- **Machine Downtime Log**: Query historical downtime events by date and shift. View machine, stopped/started times, duration, and issues for root cause analysis.
- **Employee Onboarding & Leave Management**: Complete digitization of paper Leave Request Form. Employee Roster (HR registers every employee once with SAP number, name, department, shift, contacts, date joined — linked to login or not). My Leave self-service (live balance cards: Entitled, Taken, Carried over, Available; request form with live day count, notice validation, self-overlap block, pending exposure shown). Leave Approvals (sequential three-stage chain: Supervisor → HOD → Head of HR with deputy fallback, self-sign refusal, state tags: Approved/Rejected/Cancelled/Recalled, decided tray sorted newest-first). Leave Report (department/team filters, per-person balances, who's away today, coverage conflict warnings). Printable Form (`/print/leave/{id}`): A4 replica of paper form — frozen arithmetic, three signature blocks with names/dates/notes, recall/cancellation/rejection reasons, resumption confirmation. Leave Types: Annual (balance 21 days), Casual (balance 12 days), Maternity (cap 60 days), Compassionate (cap 5 days), Examination (cap 10 days). Non-balance types show duration cap, not balance arithmetic. Email Notifications: Cloudflare Worker + Gmail SMTP — submitted, stage signed, approved, rejected, lodged, cancelled, recalled. No leave purpose in emails. Deterministic queue deduplication. HR Lodge Leave: "📝 Lodge Leave" button on Employee Roster — HR files on behalf of staff without login, carries "Lodged by HR" badge. Recall from Leave: HR cuts short started leave — consumed days stay counted, remainder returns to balance immediately. Cancellation: Employee cancels own pending; HR cancels pending (no reason) or reverses approved (reason required). All arithmetic frozen at submission — balances derived from history, never counters.

---

## Factory Modules

### 1. Level 9 Silos
- Density range: 0.200 - 0.310, Divisor: 1580
- Requires assigning Buggy Numbers to specific Machines
- Tracks Appearance and Fragrance

### 2. B.O.T. (Base Powder)
- Density range: 0.200 - 0.240, Divisor: 1680
- Tracks Appearance and Flow Property (Free Flowing)

### 3. Carton Waste
- Per-machine allocated/remaining/used/wasted tracking
- Per-machine round numbering, 3-status grid, smart validation
- "Save & Next Machine" flow, report with charts and CSV export

### 4. Laminate Waste
- Per-machine weight-based tracking using sac types (small/large)
- Auto-computed total laminate used from machine gram
- 3-status grid, "Save & Next Machine", report with charts

### 5. QC Sachet Production Checks
- 3 check types: String Weight, Bag Inspection, Carton Inspection
- Per-machine per-check-type round numbering
- Dependency: Bag & Carton locked until String Weight R1 complete
- Shared batch number, configurable cooldowns, offline queues

### 6. Empty Silos
- Mark machines as empty with real-time broadcasts
- Auto-detect refill when density test saved for previously-empty machine
- Cross-shift tracking with buggy number assignment

### 7. Stopped Machines
- Reusable issue definitions stored in `machine_issues`
- Report, solve issues, start machines, append more issues
- 4-color state grid, auto-filled Issue Selector dropdown

### 8. Machine Downtime Log
- Query historical downtime events by date and shift
- View machine, stopped/started times, duration, and issues for root cause analysis

### 9. Pallet Transfer
- Per-shift tracking of pallet transfers from production floor to warehouse
- Records gram/SKU, pallet size (cartons per pallet), pallet count, team
- Auto-calculated total cartons with real-time per-gram summary cards
- Offline queue via `starium_pallet_transfer_queue`, auto-sync on reconnect
- Dedicated report page with 7-day data, filters, and Day vs Night chart
- **Pallet Calculator** (`🧮 Calc` floating button): instant loading & waybill quantity breakdown tool

### 10. Employee Onboarding & Leave Management
- **Employee Roster** (`/employees`): HR master records with SAP number, name, department, shift, contacts, date joined — linked to login or not. Duplicate SAP guard. Inactive/reactivate instead of delete (history preserved).
- **My Leave** (`/my-leave`): Employee self-service — live balance cards (Entitled, Taken, Carried over, Available), request form with live day count, notice validation, self-overlap block, pending exposure shown.
- **Leave Approvals** (`/leave-approvals`): Sequential three-stage chain (Supervisor → HOD → Head of HR) with deputy fallback, self-sign refusal, state tags (Approved/Rejected/Cancelled/Recalled), decided tray sorted newest-first.
- **Leave Report** (`/leave-report`): Department/team filters, per-person balances, who's away today, coverage conflict warnings.
- **Printable Form** (`/print/leave/{id}`): A4 replica of paper form — frozen arithmetic, three signature blocks with names/dates/notes, recall/cancellation/rejection reasons, resumption confirmation.
- **Leave Types**: Annual (balance 21 days), Casual (balance 12 days), Maternity (cap 60 days), Compassionate (cap 5 days), Examination (cap 10 days). Non-balance types show duration cap, not balance arithmetic.
- **Email Notifications**: Cloudflare Worker + Gmail SMTP — submitted, stage signed, approved, rejected, lodged, cancelled, recalled. No leave purpose in emails. Deterministic queue deduplication.
- **HR Lodge Leave**: "📝 Lodge Leave" button on Employee Roster — HR files on behalf of staff without login, carries "Lodged by HR" badge.
- **Recall from Leave**: HR cuts short started leave — consumed days stay counted, remainder returns to balance immediately.
- **Cancellation**: Employee cancels own pending; HR cancels pending (no reason) or reverses approved (reason required).
- **All arithmetic frozen at submission** — balances derived from history, never counters.

---

## Procurement & Production Modules (Phase 1 ERP)

### 11. Master Data (Foundation)
- **Items** (`/system-config → Item Master`): 15+ items across categories RAW_MATERIAL, PACKAGING, CONSUMABLE, OFFICE_SUPPLY, FINISHED_GOOD. Each with code, name, category, unit of measure, standard cost, min/max stock levels, lot tracking flag, expiry tracking.
- **Warehouses** (`/system-config → Warehouse Master`): 5 pre-seeded warehouses (RM-WH Raw Material, PF-L9 Level 9, PF-L8 Level 8, FG-WH Finished Goods, OFF-ST Office Store). User can add more. Each with code, name, type, zones, manager.
- **Bins** (`/system-config → Warehouse Master`): Auto-generated grid per warehouse (Zone A-C, Aisle 01-10, Rack 1-5, Shelf 1-4). Each bin has full address (e.g., `RM-WH-A-03-2-1`), capacity, current item/lot/qty. ~1,500 bins total.
- **Vendors** (`/system-config → Vendor Master`): 3+ vendors with contact person, email, phone, address, payment terms, tax ID.

### 12. Purchase Orders (`/purchase-orders`)
- **Create PO**: Multi-line items, vendor selection, destination warehouse/bin, expected delivery date, notes
- **Configurable Approval Chain**: Default 3-step (Procurement Head → Finance Manager → Plant Manager). Toggle ON/OFF in System Config → Approval Chains. Add/remove/reorder steps per flow type.
- **Approval Queue** (`/po-approvals`): Real-time queue with email notifications at each step
- **PDF Generation**: Professional PO document download
- **Status Tracking**: DRAFT → PENDING (Step 1/2/3) → APPROVED / REJECTED

### 13. Goods Receipt (GRN) (`/goods-receipt`)
- **Receive Against PO**: Select approved PO, enter actual received qty per line
- **Auto Lot Number**: `LOT-YYYYMMDD-####` generated per line (editable)
- **Bin Dropdown**: Shows bins with real stock for the destination warehouse
- **3-Way Match**: Compares PO ordered qty vs GRN received qty vs Invoice qty
- **Shortfall Detection**: If received < ordered, auto-drafts Credit Note with PO prices
- **Stock Ledger**: Immutable record of every GRN movement (movementType: GRN)

### 14. Credit Notes (`/credit-notes`)
- **Auto-Draft from GRN Shortfall**: Pre-filled with item, short qty, PO unit price
- **Lifecycle**: DRAFT → SENT → ACCEPTED → APPLIED
- **Finance Manager Actions**: Accept/Reject on behalf of vendor with audit trail (`acceptedOnBehalfOf`)
- **PDF Generation**: Professional Credit Note document

### 15. Stock Transfers (`/stock-transfers`)
- **Any Warehouse → Any Warehouse**: User picks source and destination from all 5 warehouses
- **Two-Step Confirmation**: Source ISSUES → Destination RECEIVES
- **Lot Selection**: FEFO suggested (oldest expiry first), clerk can override with reason
- **Bin Dropdowns with Real Stock**: From Bin shows available lots; To Bin shows capacity
- **Lazy Bin Subscription**: Per-warehouse, cached stock, no UI freeze
- **Stock Ledger**: TRANSFER_OUT (source) + TRANSFER_IN (destination) — immutable audit trail
- **Configurable Approval**: Default OFF (simple issue+receive is enough control)
- **PDF Generation**: Transfer note with item codes

### 16. Bin View (`/bin-view`)
- **Real-Time Stock Per Bin**: Select warehouse → see all bins with current item, lot, quantity
- **Loading Spinner**: Visual feedback during subscription
- **Empty States**: "No bins found" / "No stock in bins" messages
- **Dual-Direction Query**: Stock = sum of `toBinId` (incoming) and `fromBinId` (outgoing) from stock_ledger

### 17. BOMs / Recipes (`/boms`)
- **Versioned Recipes**: v1, v2, v3... only one ACTIVE at a time
- **Ingredients**: Item, kg per batch, critical flag, notes
- **Yield %**: Auto-calculated output = sum(inputs) × yield%/100
- **Configurable Approval**: Default 2-step (Recipe Manager → Plant Manager)
- **Clone**: Creates DRAFT version for editing
- **Activate**: Only Recipe Manager can activate
- **Live Batch Calculation**: Input/output kg updates live with batch count in Create/Edit modal
- **View Recipe Modal**: Batch summary, ingredients × batches, approval history
- **Item Code Read-Only**: In line items

### 18. Production Orders (`/production-orders`)
- **Create from Active BOM**: Select BOM, enter planned batches → auto-calculates all ingredient quantities
- **Per-Ingredient Bin Selection**: Warehouse-first selection, real stock validation, no default bins
- **Live Batch Calculation**: Input/output kg updates live with batch count
- **View Recipe Modal**: Batch summary, ingredients × batches, approval history
- **Output Lot # Auto-Generation**: `L-RM-YYYYMMDD-XXXX` per ingredient, pre-filled in Create and Actuals modals
- **Packing Plan Sliders**: Percentage sliders with live 100% total bar per SKU (22g, 40g, 45g, 85g, 125g, 170g, 850g)
- **Live Revenue/Profit/Margin**: In Create/Edit modal — per-SKU table with selling prices from config
- **Release → Start → Complete Workflow**: Configurable approval (default OFF)
- **Record Actuals Modal**: Independent ingredient weights + output weight; live yield display
- **Lot Numbers in Actuals**: Auto-generated `L-RM-YYYYMMDD-XXXX` per ingredient, editable
- **Live Yield Banner**: Σ ingredients, output, losses, vs BOM yield, status badges (green/amber/red)

### 19. Packing Actuals (`/packing-actuals`)
- **Select Completed Order**: Auto-calculates planned sachets/cartons per SKU
- **Record Actuals Per Shift/Team/SKU**: One row per SKU with planned/actual sachets & cartons
- **Variance % Auto-Calculates**: Per SKU and total
- **Save Packing Actuals**: Immutable records for variance analysis

### 20. Production Variance (`/production-variance`)
- **Real Order Data**: Filter by date, BOM, status
- **Raw Material Variance**: Per ingredient — planned qty, actual qty, variance kg, variance %, planned cost, actual cost, cost variance, cost variance %, status (OK/WARNING/CRITICAL)
- **Packing Variance**: Per SKU — planned cartons, actual cartons, variance, variance %, cost, revenue, profit, margin
- **Charts**: Ingredient cost bar chart, Margin breakdown doughnut chart, Packing variance bar chart
- **Summary Cards**: Raw material cost, Carton cost, Revenue, Profit, Margin %, Cost per kg output
- **CSV Export**: Full variance data as spreadsheet
- **PDF Export**: Professional variance report document

### 21. Cost Trend Dashboard (`/cost-trend-dashboard`)
- **Time Range Filters**: Last 7 days / 30 days / 90 days / All time
- **View Modes**: By BOM / By Ingredient / By SKU
- **Summary Cards**: Completed orders count, avg cost per kg, avg margin %, total revenue
- **Sortable Tables**: Historical trends with per-period averages
- **By BOM**: Runs, avg cost/kg, avg margin %, avg yield %, total revenue, total profit
- **By Ingredient**: Runs, avg cost/kg, avg planned/actual cost, avg variance %, total qty used
- **By SKU**: Runs, total cartons, avg cost/carton, avg revenue/carton, avg margin %, total revenue, total profit

### 22. Configurable Approval Engine
- **Generic Engine**: Reads `config/settings.approvalChains` — powers PO, GRN, Transfer, BOM, Production Order, Packing Plan
- **Per Flow Type**: 
  - PO: 3-step (Procurement → Finance → Plant Manager)
  - Transfer: 1-step (Warehouse Manager) — default OFF
  - BOM: 2-step (Recipe Manager → Plant Manager)
  - GRN: OFF
  - Production Order: OFF
  - Packing Plan: OFF
- **Fully Configurable**: Toggle ON/OFF, required/optional, add/remove/reorder steps
- **Stored in**: `config/settings.approvalChains` (map, not separate collection)

---

## Firebase Collections

| Collection | Document ID Pattern | Purpose |
|---|---|---|
| `config/settings` | single doc | All app configuration (machines, lines, gramSpecs, qcCheckIntervals, fillHeadWeightRanges, cartonWaste, laminateWaste, roles, **approvalChains**, **master data: items, warehouses, bins, vendors**) |
| `config/auth_settings` | single doc | `{ authEnabled: boolean }` |
| `user_roles` | `{uid}` | User profiles with systemRole, departmentRoles, actionRoles, firstName, lastName |
| `shift_approvals` | `{mode}_{SHIFT}_{DATE}` | Shift boundary docs shared across check types. Modes: `level9`, `bot`, `carton_waste`, `laminate_waste`, `qc_string_weight`, `pallet_transfer`, `empty_silos`, `stock_transfer` |
| `qc_tests` | auto-ID | Powder density test results. Fields: approvalDocId, mode, machineId, density, weight, team, checkedBy, etc. |
| `carton_records` | auto-ID | Carton waste check records. Fields: machineId, shiftApprovalDocId, allocated, remaining, wasted, used, wastePercent, running* |
| `laminate_records` | auto-ID | Laminate waste check records. Fields: machineId, shiftApprovalDocId, sacType, grossWeight, wasteCollected, totalLaminateUsed, runningWasteCollected |
| `presence` | `{uid}` | User online status. Fields: uid, email, status, lastSeen, currentPath |
| `alerts` | auto-ID | Broadcast alerts. Fields: title, message, level, targetPages, localTimestamp |
| `empty_silos` | auto-ID | Empty silo events. Fields: machineId, markedEmptyBy, markedEmptyAt, noLongerEmptyAt, buggyNumber, shiftApprovalDocId |
| `stopped_machines` | auto-ID | Stopped machine records. Fields: machineId, stoppedBy, stoppedAt, startedBy, startedAt, issues[], isActive |
| `machine_issues` | auto-ID | Reusable issue definitions. Fields: label, createdBy |
| `qc_string_weight_checks` | auto-ID | String weight check records. Fields: machineId, approvalDocId, roundNumber, weights[], weightStatuses[], batchNumber, meetsCriteria, allInTarget, outOfRangeCount |
| `qc_bag_inspection_checks` | auto-ID | Bag inspection check records. Fields: machineId, approvalDocId, roundNumber, leakage, dirtPrintQuality, completenessSachets, freebiesPresence, perforation, perfumeOdour, overallResult, batchNumber |
| `qc_carton_inspection_checks` | auto-ID | Carton inspection check records. Fields: machineId, approvalDocId, roundNumber, detergentDust, cartonPrintQuality, sealQuality, cartonDamage, cartonCodeReadability, overallResult, batchNumber |
| `pallet_transfers` | auto-ID | Pallet transfer records. Fields: gram, palletSize, palletCount, totalCartons, team, recordedBy, recordedByUid, shiftApprovalDocId, shift, date, createdAt |
| `employees` | auto-ID | HR master records. Fields: sapNumber, firstName, lastName, fullName, cadreDesignation, department, departmentLabel, shift, phone, email, address, dateJoined, employmentStatus, linkedUserUid, linkedUserEmail, isSampleData |
| `leave_requests` | auto-ID | Leave requests mirroring paper form. Fields: employeeId, employeeName, sapNumber, department, leaveType, purpose, leaveCommences, leaveEnds, resumptionDate, requestedDays, status (pending_* / approved / rejected / cancelled / recalled), workflow (3 stages), lodgedForEmployeeId, lodgedBy, handoverNote, handoverTo, applicantConfirmed, daysConsumed, daysReturned, recallReason, cancelledReason, rejectedReason |
| `leave_notifications` | `{requestId}_{event}` | Email queue. Events: submitted, stage_signed, approved, rejected, lodged, cancelled, recalled. Status: queued / sent / failed. Deterministic ID for deduplication. |
| **`items`** | auto-ID | **Master data: item code, name, category, unit, standard cost, min/max stock, lot tracking, expiry** |
| **`warehouses`** | auto-ID | **Master data: code, name, type, zones, manager** |
| **`bins`** | auto-ID | **Master data: warehouseId, zone, aisle, rack, shelf, fullAddress, capacityKg, currentItemId, currentLotId, currentQty, status** |
| **`vendors`** | auto-ID | **Master data: name, contactPerson, email, phone, address, paymentTerms, taxId, isActive** |
| **`stock_ledger`** | auto-ID | **IMMUTABLE record of every stock movement. Fields: itemId, lotId, fromWarehouseId, toWarehouseId, fromBinId, toBinId, movementType (GRN|TRANSFER_OUT|TRANSFER_IN|ISSUE|CONSUMPTION|PRODUCTION_OUTPUT|CREDIT_NOTE), qty, unitOfMeasure, referenceType, referenceId, performedBy, performedAt, notes** |
| **`purchase_orders`** | auto-ID | **PO with lines, 3-step approvalChain, status, expectedDeliveryDate** |
| **`goods_receipts`** | auto-ID | **GRN linked to PO, lines with receivedQty, lotNumber, binId, condition, creditNoteId link** |
| **`credit_notes`** | auto-ID | **Vendor credit notes: lines with shortQty, unitPrice, reason (SHORT_DELIVERY|DAMAGED|WRONG_ITEM|PRICE_DISPUTE), lifecycle status (DRAFT|SENT|ACCEPTED|REJECTED|APPLIED), acceptedOnBehalfOf** |
| **`stock_transfers`** | auto-ID | **Move between any warehouses: from/to warehouse/bin, lines with lotId, requested/issued/received qty, approvalChain** |
| **`boms`** | auto-ID | **Versioned recipes: ingredients (kg/batch), yield%, batchInputKg, batchOutputKg, approvalChain, status (DRAFT|PENDING|ACTIVE|ARCHIVED)** |
| **`production_orders`** | auto-ID | **Plan vs actual: plannedConsumption, actualConsumption, powder variance, yield%, packingPlan, actualSachets/Cartons, outputLotId, status** |
| **`packing_actuals`** | auto-ID | **Per shift/team/SKU: planned/actual sachets & cartons, variance** |

---

## localStorage Keys

| Key | Module | Purpose |
|---|---|---|
| `starium_offline_queue` | QC Tests | Powder density test offline queue |
| `starium_carton_offline_queue` | Carton Waste | Carton waste check offline queue |
| `starium_laminate_offline_queue` | Laminate Waste | Laminate waste check offline queue |
| `starium_qc_string_weight_queue` | String Weight | String weight check offline queue |
| `starium_bag_inspection_queue` | Bag Inspection | Bag inspection check offline queue |
| `starium_carton_inspection_queue` | Carton Inspection | Carton inspection check offline queue |
| `starium_pallet_transfer_queue` | Pallet Transfer | Pallet transfer offline queue |
| `starium_empty_silo_queue` | Empty Silos | Empty silo offline queue |
| `starium_stopped_machine_queue` | Stopped Machines | Stopped machine offline queue |
| `starium_pallet_team` | Pallet Transfer | Persisted team selection |
| `starium_carton_team` | Carton Waste | Persisted team selection |
| `starium_laminate_team` | Laminate Waste | Persisted team selection |
| `starium_qc_sachet_team` | QC Sachet | Persisted team selection |
| `qcTeam` | Powder Density | Persisted team selection (legacy) |
| `starium_leave_request_queue` | Leave Requests | Leave request offline queue (submissions only — approvals do not queue) |
| **`starium_po_queue`** | **Purchase Orders** | **PO offline queue** |
| **`starium_grn_queue`** | **Goods Receipt** | **GRN offline queue** |
| **`starium_cn_queue`** | **Credit Notes** | **Credit Note offline queue** |
| **`starium_transfer_queue`** | **Stock Transfers** | **Stock Transfer offline queue** |
| **`starium_bom_queue`** | **BOMs** | **BOM offline queue** |
| **`starium_prod_order_queue`** | **Production Orders** | **Production Order offline queue** |
| **`starium_packing_queue`** | **Packing Actuals** | **Packing Actuals offline queue** |

---

## Tech Stack

- **Frontend Framework**: React 19 (via Vite)
- **Styling**: Tailwind CSS v3
- **Routing**: React Router v7 (HashRouter for static hosting)
- **Database & Auth**: Firebase (Firestore V9 Modular SDK)
- **Charts**: Chart.js & React-Chartjs-2
- **3D Rendering**: Three.js (used in management presentations)
- **Build Tool**: Vite / Rolldown
- **Testing**: Vitest + jsdom + Testing Library (`npm run test`) — unit tests for business logic, offline queues, sync registry, and Firestore rules coverage
- **CI/CD**: GitHub Actions (GitHub Pages), Firebase Hosting & Cloudflare Workers Pages — triple-redundant deployment

---

## System Architecture

### Directory Structure

```
src/
├── main.jsx                         # Entry point, provider nesting
├── App.jsx                          # Route definitions (30+ routes)
├── index.css                        # Tailwind directives + base styles
├── config/
│   ├── firebase.js                  # Firebase init (env vars)
│   ├── navigation.js                # MENU_CONFIG sidebar structure + role-based route protection rules
│   └── offlineModules.js            # Offline-module registry: queue key + sync fn + legacy names per module (single source of truth)
├── context/
│   ├── AuthContext.jsx              # Firebase auth, role management, presence heartbeat
│   ├── ConfigContext.jsx            # Live Firestore config subscription, DEFAULT_CONFIG
│   ├── NetworkContext.jsx           # Online/offline detection, registry-driven queue auto-sync (legacy flat API preserved)
│   └── AlertContext.jsx             # Real-time alert subscription, broadcastAlert()
├── components/
│   ├── Layout.jsx                   # Page shell: sidebar, authbar, syncbadge, alertbanner, footer
│   ├── Sidebar.jsx                  # Accordion navigation with role-based visibility
│   ├── ProtectedRoute.jsx           # Route guard: super_admin bypass, role check, redirect
│   ├── AuthBar.jsx                  # Top-right user email + logout button
│   ├── SyncBadge.jsx                # Online/offline indicator with pending queue count
│   ├── AlertBanner.jsx              # Real-time toast notifications with page targeting
│   ├── BroadcastModal.jsx           # Send alert form with level + page target selection
│   ├── Footer.jsx                   # Hover-to-reveal contact info footer
│   ├── MachineGrid.jsx              # Density-matching colored machine grid
│   ├── MachineModal.jsx             # Machine detail modal with carton content
│   ├── QCStringWeightDialog.jsx     # String weight check form dialog
│   ├── QCBagInspectionDialog.jsx    # Bag inspection check form dialog
│   ├── QCCartonInspectionDialog.jsx # Carton inspection check form dialog
│   └── qcSachet/                    # QC Sachet view components: MachineGrid, MachineDetail, ApprovalModal
├── pages/
│   ├── Dashboard.jsx                # Command Center with 9 metric cards + quick actions
│   ├── PowderDensity.jsx            # Data entry: Level 9 & BOT tests with machine grid
│   ├── Level9Exec.jsx               # Level 9 executive dashboard with charts + approval
│   ├── BotExec.jsx                  # BOT executive dashboard with charts + approval
│   ├── Reports.jsx                  # QC Density Report with charts and filters
│   ├── SystemConfig.jsx             # Admin panel shell (state + handlers); tabs live in SystemConfig/
│   ├── SystemConfig/                # Per-tab presentational components + tabs.js registry + factoryDefaults.js
│   ├── UserManagement.jsx           # CRUD for user roles and profiles
│   ├── ActiveUsers.jsx              # Real-time active user table
│   ├── Login.jsx                    # Firebase email/password login + password reset
│   ├── ChangePassword.jsx           # Re-authenticate + change password
│   ├── EmptySilos.jsx               # Mark machines as empty
│   ├── EmptySilosReport.jsx         # Empty silos manager report
│   ├── StopMachine.jsx              # Report, solve, start, append issues
│   ├── StoppedMachinesReport.jsx    # Stopped machines manager report
│   ├── MachineDowntimeLog.jsx       # Machine downtime history by date/shift
│   ├── CartonWaste.jsx              # Carton waste data entry
│   ├── CartonWasteReport.jsx        # Carton waste report with charts
│   ├── LaminateWaste.jsx            # Laminate waste data entry
│   ├── LaminateWasteReport.jsx      # Laminate waste report with charts
│   ├── PalletTransfer.jsx           # Pallet transfer data entry
│   ├── PalletTransferReport.jsx     # Pallet transfer report with charts
│   ├── QCSachetProductionChecks.jsx # QC monitoring shell (3 check types + approval flow); views in components/qcSachet/
│   ├── QCSachetReport.jsx           # QC Sachet printable report with Print/CSV export
│   ├── EmployeeRoster.jsx           # HR employee master records (SAP, name, dept, shift, contacts, dateJoined)
│   ├── MyLeave.jsx                  # Employee self-service: balance, request form, history
│   ├── LeaveApprovals.jsx           # Sequential 3-stage approval queue with state tags & decided tray
│   ├── LeaveReport.jsx              # Department/team filters, per-person balances, away-today, coverage warnings
│   ├── LeavePrint.jsx               # A4 printable form — frozen arithmetic, 3 signatures, reasons
│   ├── PurchaseOrders.jsx           # PO creation, submission, 3-step approval queue, PDF
│   ├── POApprovals.jsx              # Real-time approval queue for PO, GRN, Transfer, BOM
│   ├── GoodsReceipt.jsx             # GRN against PO, bin dropdown, lot auto-gen, credit note trigger
│   ├── CreditNotes.jsx              # Credit note lifecycle (Draft→Sent→Accepted→Applied), PDF
│   ├── StockTransfers.jsx           # Any WH → Any WH, issue + receive, lazy bin subscription
│   ├── BinView.jsx                  # Real-time bin stock with adaptive fetching
│   ├── Boms.jsx                     # Versioned BOMs, ingredients, yield%, approval, clone, activate
│   ├── ProductionOrders.jsx         # Create from BOM, actuals, variance, packing plan, live cost/revenue/margin
│   ├── PackingActuals.jsx           # Packing actuals per shift/team/SKU
│   ├── ProductionVariance.jsx       # Variance analysis with charts, CSV/PDF export
│   ├── CostTrendDashboard.jsx       # Historical cost tracking per BOM/ingredient/SKU
│   └── SystemConfig/                # System Config tabs including ItemMasterTab, WarehouseMasterTab, VendorMasterTab, ApprovalChainsTab, PackagingCostsTab
├── services/
│   ├── queueStore.js                # Central localStorage queue mechanics (read/write/push/clear) with injectable storage for tests
│   ├── reportUtils.js               # Shared report helpers (buildShiftIdentifiers, calculateTrend)
│   ├── formatUtils.js               # Shared formatters (formatCountdown, formatTime, pluralize)
│   ├── qcOperations.js              # QC Tests CRUD, shift approval, offline queue
│   ├── cartonOperations.js          # Carton waste CRUD, validation, offline queue
│   ├── laminateOperations.js        # Laminate waste CRUD, validation, offline queue
│   ├── qcStringWeightOperations.js  # String weight CRUD, offline queue, weight status
│   ├── qcBagInspectionOperations.js # Bag inspection CRUD, offline queue, overall result
│   ├── qcCartonInspectionOperations.js # Carton inspection CRUD, offline queue, overall result
│   ├── emptySiloOperations.js       # Empty silo CRUD, subscriptions, broadcasts
│   ├── stoppedMachineOperations.js  # Stopped machine CRUD, issue management
│   ├── palletTransferOperations.js  # Pallet transfer CRUD, offline queue, sync
│   ├── machineDowntimeOperations.js # Machine downtime query by date/shift
│   ├── presenceOperations.js        # User online/offline status, heartbeat, subscriptions
│   ├── employeeOperations.js        # Employee CRUD, subscriptions, login linking, seed
│   ├── leaveCalculations.js         # Pure engine: balance maths, working days, overlaps, caps, validation
│   ├── leaveOperations.js           # Leave CRUD, decide, cancel, recall, sync queue, status helpers
│   ├── leaveWorkflow.js             # Pure chain: stage index, decision patch, self-sign refusal
│   ├── leaveNotifications.js        # Email queue + Cloudflare Worker trigger (deterministic IDs)
│   ├── userAccessOperations.js      # User-employee linking, access view for leave approver resolution
│   ├── inventoryOperations.js       # Master data CRUD (items, warehouses, bins, vendors), bin grid generator
│   ├── purchaseOrderOperations.js   # PO CRUD, approval engine integration, PDF
│   ├── goodsReceiptOperations.js    # GRN CRUD, 3-way match, credit note auto-draft, stock ledger
│   ├── creditNoteOperations.js      # Credit note lifecycle, PDF, finance actions
│   ├── stockTransferOperations.js   # Transfer CRUD, issue/receive, lot/bin selection, stock ledger
│   ├── approvalEngine.js            # Generic configurable approval engine (17 unit tests)
│   ├── stockLedgerOperations.js     # Immutable stock ledger, real-time bin stock calculation
│   ├── bomOperations.js             # BOM CRUD, versioning, approval, clone, activate
│   ├── productionOperations.js      # Production order CRUD, actuals, variance calc, packing actuals, cost summary
│   └── pdfGenerator.js              # PDF generation with overflow protection (PO, GRN, CN, Transfer, BOM, Variance)
```

### Context Providers (Nesting Order)

1. **HashRouter** - URL routing (hash-based for static hosting)
2. **AuthProvider** - Firebase auth state, role fetching, presence heartbeat
3. **NetworkProvider** - Online/offline detection, registry-driven auto-sync of all module queues (`OFFLINE_MODULES` in `config/offlineModules.js`)
4. **ConfigProvider** - Live config subscription, DEFAULT_CONFIG fallback
5. **AlertProvider** - Real-time alert subscription, broadcastAlert function
6. **App** - Routes (30+ protected + 1 public)

### Shift Boundary Logic

All time-based modules share the same shift detection:
- DAY shift: `dayShiftStart` (default 07:00) to `nightShiftStart` (default 19:00)
- NIGHT shift: `nightShiftStart` (19:00) to next day's `dayShiftStart` (07:00)
- Night shift dates roll back: tests submitted at 2AM belong to the previous day's shift
- Doc ID pattern: `{mode}_{SHIFT}_{YYYY-MM-DD}` stored in `shift_approvals` collection

---

## Service Layer Reference

Each service module follows consistent patterns:

### Offline Queue Pattern
- Online: write to Firestore with `serverTimestamp()`, return `'saved'`
- Offline/write fails: push to localStorage array, return `'queued'` or `'offline-queued'`
- Sync on reconnect: read queue, `writeBatch.set()` with `localCreatedAt` preserved, clear queue

### Subscription Pattern
- `subscribeTo{Resource}(params, callback)` returns `unsubscribe` function
- Callback receives sorted array of records
- Error handler logs error and calls callback with `[]`

### Testing
- `npm run test` (Vitest + jsdom) — unit tests live beside the code in `__tests__/` folders (`src/services/__tests__/`, `src/config/__tests__/`, `src/context/__tests__/`) plus `src/test/` (setup + Firestore rules guard)
- Covered: shift boundaries, carton/laminate validation and summaries, inspection grading, weight bands, doc-ID formats, queue mechanics, the offline-module registry, the NetworkContext legacy API, **approval engine (17 tests)**, **stock ledger math**, **variance calculations**, **BOM versioning**, and a static guard asserting every writable Firestore collection keeps an explicit rules block
- New pure logic (validation, math, doc IDs, grouping) must ship with tests — see `CONTRIBUTING.md`

### Validation Pattern
- `validate{Check}()` returns `{ valid: boolean, message?: string }`
- `save{Check}()` calls validation first, rejects with message if invalid

---

## Local Setup & Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/EngrDammie/starium-app.git
   cd starium-app
   ```

2. **Install Dependencies:**
   ```bash
   npm install
   ```

3. **Set up Environment Variables:**
   Create a `.env` file in the root folder:
   ```env
   VITE_FIREBASE_API_KEY=your_api_key
   VITE_FIREBASE_AUTH_DOMAIN=your_auth_domain
   VITE_FIREBASE_PROJECT_ID=starium-rafa-app
   VITE_FIREBASE_STORAGE_BUCKET=your_storage_bucket
   VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
   VITE_FIREBASE_APP_ID=your_app_id
   ```

4. **Start the Development Server:**
   ```bash
   npm run dev
   ```

5. **Run the Tests:**
   ```bash
   npm run test
   ```

> New here? Read **`CONTRIBUTING.md`** first (day-1 cheat sheet), then **`docs/CODEBASE_REFERENCE.md`** for full depth on every module, collection, and business rule.

---

## Deployment (Triple-Redundant Hosting + Email Worker)

The app is deployed to **three hosting platforms simultaneously** for maximum availability:

1. **Firebase Hosting** — primary deployment (root path)
2. **GitHub Pages** — secondary deployment (subpath base), via GitHub Actions on every push to `main`
3. **Cloudflare Workers Pages** — tertiary deployment, added because some Nigerian network carriers block access to Firebase/GitHub Pages IPs (requiring a VPN to bypass). Cloudflare's edge network uses IP ranges that carriers do not block, keeping the app reachable on ordinary local networks with no workarounds.

**Cloudflare Email Worker** — separate Worker (`starium-leave-mail`) handles all Leave Management email notifications via Gmail SMTP:
- Triggered by app via authenticated POST with user's Firebase ID token
- Verifies token, reads Firestore via caller's token (rules are the gate)
- Resolves recipients from live data (request, roster, role holders)
- Sends plain-text emails (no leave purpose) for: submitted, stage_signed, approved, rejected, lodged, cancelled, recalled
- Deterministic queue deduplication: one email per (request, event) pair

**Firestore Rules**: Must be deployed manually after any rules change:
```bash
firebase deploy --only firestore:rules --project starium-rafa-app
```

If any single platform goes down or becomes unreachable on a given network, the others continue serving the factory.

---

## Future Roadmap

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

**Live URLs:**
- Firebase Hosting: https://starium-rafa-app.web.app
- GitHub Pages: https://engrdammie.github.io/starium-app/
- Cloudflare Worker (email only): https://starium-app.dammieoptimus.workers.dev

**Test Credentials** (7 roles × `success123`):
- Procurement Officer: `procurement.officer@starium.com`
- Procurement Head: `proc.head@starium.com`
- Finance Manager: `finance.mgr@starium.com`
- Plant Manager: `plant.mgr@starium.com`
- Warehouse Clerk: `warehouse.clerk@starium.com`
- Warehouse Manager: `warehouse.mgr@starium.com`
- Production Supervisor: `prod.supervisor@starium.com`
- Production Operator: `prod.operator@starium.com`
- Recipe Manager: `recipe.mgr@starium.com`

**Master Data** (in Firestore, NOT in config/settings):
- 15 items (RAW_MATERIAL, PACKAGING, CONSUMABLE, OFFICE_SUPPLY, FINISHED_GOOD)
- 5 warehouses (RM-WH, PF-L9, PF-L8, FG-WH, OFF-ST)
- ~1,500 bins (auto-generated grid per warehouse)
- 3 vendors

**Git**: All changes committed and pushed to `main`. Cloudflare auto-deploys on push.
**Tests**: 307/307 passing.
**Build**: ✅ Success.
**Timeline**: 13 working weeks across 6.5 calendar months (May–Dec 2026)
- Phase 0 (Core Platform): 9 working weeks — QC, Production, HR, Warehouse, Pallet, Leave — 225 tests
- Phase 1 (ERP Extension): 4 working weeks — Procurement, Warehouse Master, Production, Financial Core foundation — 307 tests
- Original Phase 1 plan: 9 weeks; delivered in 4 (2.25× velocity)

---

*Built with extreme attention to detail for the Starium Rafa Factory. Formerly Starium Rafa Quality Control Tool.*