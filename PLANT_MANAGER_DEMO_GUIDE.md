# Plant Manager Demo — Complete Testing Guide

**Live App:** https://starium-rafa-app.web.app  
**Tests:** 307/307 passing | Build: ✅ | Deployed: ✅

This guide is written in plain words so anyone can follow it, step by step.

---

## 1. Login Credentials (Pre-seeded)

| Role | Email | Password |
|------|-------|----------|
| Procurement Officer | `procurement.officer@starium.com` | `success123` |
| Procurement Head | `proc.head@starium.com` | `success123` |
| Finance Manager | `finance.mgr@starium.com` | `success123` |
| Plant Manager | `plant.mgr@starium.com` | `success123` |
| Warehouse Clerk | `warehouse.clerk@starium.com` | `success123` |
| Warehouse Manager | `warehouse.mgr@starium.com` | `success123` |
| Production Supervisor | `prod.supervisor@starium.com` | `success123` |
| Production Operator | `prod.operator@starium.com` | `success123` |
| Recipe Manager | `recipe.mgr@starium.com` | `success123` |

---

## 2. Demo Flow — End-to-End Procure-to-Produce

### Step 1: Create Purchase Order (Procurement Officer)

1. Login as `procurement.officer@starium.com`
2. Go to: **Procurement → Purchase Orders**
3. Click **➕ New PO**
   - Vendor: **ChemSol Nigeria Ltd**
   - Destination Warehouse: **Raw Material Warehouse (RM-WH)**
   - Add line: **LABSA** — 5,000 kg @ ₦850/kg
   - Bin: **RM-WH-A-03-2-1** (dropdown shows available bins)
   - Expected Delivery: Today
4. Click **💾 Create & Submit**
5. Verify: PO shows **"PENDING APPROVAL (Step 1 of 3)"**
6. Click **📄 PDF** — downloads professional PO document

### Step 2: 3-Step Approval Chain

1. **Login as Procurement Head** → **Procurement → PO Approvals**
   - See PO → Click **✅ Approve** → Status: "Step 2 of 3"
2. **Login as Finance Manager** → **Procurement → PO Approvals**
   - Click **✅ Approve** → Status: "Step 3 of 3"
3. **Login as Plant Manager** → **Procurement → PO Approvals**
   - Click **✅ Approve** → Status: **"APPROVED"**
   - Email notification sent at each step

### Step 3: Goods Receipt (GRN) + Credit Note (Warehouse Clerk)

1. **Login as Warehouse Clerk** → **Procurement → Goods Receipt**
2. See approved PO → Click **📥 Receive**
3. Fill: Received 4,980 kg (20 kg short), Lot: `L-2026-11-12-001`, Bin: `RM-WH-A-03-2-1`, Condition: GOOD
4. Click **📥 Post GRN**
5. **Shortfall detected** → Click **🧾 Create Credit Note**
6. Verify: Credit Note auto-created with PO prices (₦850/kg × 20 kg = ₦17,000)
7. **Login as Finance Manager** → **Procurement → Credit Notes**
   - See CN in **DRAFT** → Click **📤 Send** → **ACCEPTED** → **💰 Apply**
8. **Login as Warehouse Clerk** → **Warehouse → Bin View**
   - Select RM-WH → Bin `RM-WH-A-03-2-1` shows **LABSA, Lot L-2026-11-12-001, 4,980 kg**

### Step 4: Stock Transfer (Production Supervisor → Warehouse Clerk → Warehouse Manager → Production Operator)

1. **Login as Production Supervisor** → **Procurement → Stock Transfers**
   - Create: Move 200 kg LABSA from **RM-WH** → **PF-L9 (Level 9)**
   - From Bin: `RM-WH-A-03-2-1` (shows current stock)
   - To Bin: `PF-L9-BIN-01`
   - Submit for approval (1-step: Warehouse Manager)
2. **Login as Warehouse Manager** → **Stock Transfers** → Click **✅ Approve**
3. **Login as Warehouse Clerk** → Click **📤 Issue** → Stock deducted from RM-WH
4. **Login as Production Operator** → Click **📥 Receive** → Enter received qty → Stock added to PF-L9
5. **Bin View** → Verify: RM-WH bin = 4,780 kg | PF-L9 bin = 200 kg

### Step 5: BOM / Recipe (Recipe Manager)

1. **Login as Recipe Manager** → **Production → BOMs / Recipes**
2. Click **➕ New Recipe** → "Premium Detergent v1"
   - Yield: 86.9%
   - Ingredients: LABSA 120, SLES 80, Soda Ash 300, etc.
3. Click **📤 Submit** → Approval chain: Recipe Manager → Plant Manager
4. **Login as Plant Manager** → **Production → BOM Approvals** → Click **✅ Approve**
5. **Activate** → Shows in "Active BOMs (Ready for Production)"
6. **View Recipe** modal → See batch summary, ingredients × batches, approval history

### Step 6: Production Order + Variance (Production Supervisor)

1. **Production → Production Orders** → Create from "Premium v1", 10 batches
   - Auto-calculates: LABSA 1,200 kg, SLES 800 kg, Powder OUT: 10,000 kg
   - Shows live cost breakdown: Ingredient cost, Carton cost, Expected revenue, Profit, Margin %
   - Adjust **packing plan sliders** per SKU (22g / 40g / 85g / 850g) → live 100% total bar
2. **Release → Start**
3. **Record Actuals**:
   - Enter actual ingredient weights per line (live yield % updates as you type)
   - Enter actual output powder kg
   - **Live Yield banner shows**: yield %, ingredients total, output, losses, vs BOM yield
   - Green banner if yield is on target; red banner if yield is off by more than 5%
4. Click **🏁 Complete Production**
5. **Packing Actuals**:
   - Select completed order → See planned sachets/cartons per SKU
   - Enter actual sachets and cartons per SKU (one row per SKU)
   - Variance % auto-calculates
   - Click **💾 Save Packing Actuals**
6. **Production → Production Variance** → See full variance report:
   - **Order header**: Planned vs Actual powder, Yield %, Output Lot
   - **Raw Material Variance table**: each ingredient — planned qty, actual qty, variance kg, variance %, planned cost, actual cost, cost variance, cost variance %, status (OK/WARNING/CRITICAL)
   - **Packing Variance table**: per SKU — planned cartons, actual cartons, variance, variance %, cost, revenue, profit, margin
   - **Charts**: Ingredient cost bar chart, Packing cartons bar chart, Revenue/Cost/Profit doughnut
   - **Summary cards**: Raw material cost, Carton cost, Revenue, Profit, Margin %, Cost per kg output
   - Click **📊 Export CSV** → downloads variance data as spreadsheet
   - Click **📄 Export PDF** → downloads variance report as PDF document

### Step 7: View Variance from Production Orders List

1. **Login as Production Supervisor** → **Production → Production Orders**
2. See completed orders in table
3. Click **📊 Variance** on any completed order → opens Variance modal
4. See same charts, cost/revenue/margin cards, and tables as the standalone variance page
5. Click **Close** to return to orders list

### Step 8: Cost Trend Dashboard

1. **Login as Production Manager / Finance Manager / QC Manager / Packaging Manager**
2. Go to: **Reports → Cost Trend Dashboard**
3. Select time range: **Last 7 days / Last 30 days / Last 90 days / All time**
4. Choose view mode: **By BOM / By Ingredient / By SKU**
5. See summary cards: completed orders count, avg cost per kg, avg margin %, total revenue
6. See table with historical trends:
   - By BOM: runs, avg cost/kg, avg margin %, avg yield %, total revenue, total profit
   - By Ingredient: runs, avg cost/kg, avg planned cost, avg actual cost, avg variance %, total qty used
   - By SKU: runs, total cartons, avg cost/carton, avg revenue/carton, avg margin %, total revenue, total profit

---

## 3. Key Features to Highlight

| Feature | Demo Point |
|---------|------------|
| **Configurable Approvals** | Show System Config → Approval Chains (toggle ON/OFF, change steps/roles per flow type) |
| **Live Yield Display** | In Record Actuals modal — yield % updates live as you type ingredient weights |
| **Credit Note Auto-Draft** | GRN shortfall → CN created with PO prices automatically |
| **Bin-Level Tracking** | Bin View shows exact item/lot/qty per shelf, real-time |
| **Any Warehouse → Any Warehouse** | Transfer RM-WH → PF-L9, PF-L8, FG-WH, OFF-ST |
| **PDF Generation** | PO, GRN, Credit Note, Transfer — every document has PDF download |
| **Email Notifications** | Sent at each approval step |
| **CSV / PDF Export** | Production Variance page exports full report |
| **Packing Plan Sliders** | Percentage sliders per SKU with live 100% total bar |
| **Dashboard Widgets** | Cost variance, Yield variance, Margin variance, Alerts cards on Command Center |

---

## 4. Test Data to Pre-Load (Run in Browser Console)

```javascript
// Seed master data (items, warehouses, bins, vendors)
import { seedMasterData } from './src/services/inventoryOperations.js';
await seedMasterData();
// Returns: { items: 15, warehouses: 5, vendors: 3 }
```

---

## 5. Monitoring & Logs

| Component | URL |
|-----------|-----|
| Firebase Console | https://console.firebase.google.com/project/starium-rafa-app |
| Cloudflare Worker | https://dash.cloudflare.com/.../workers/starium-leave-mail |
| Firestore Rules | Console → Firestore → Rules |

---

## 6. Technical Verification

| Check | Status |
|-------|--------|
| Unit Tests | 307/307 passing |
| Build | ✅ Success |
| Firebase Hosting | ✅ Deployed |
| GitHub Pages | ✅ Auto-deploy on push |
| Cloudflare Worker (Email) | ✅ Deployed |
| Firestore Rules | ✅ Deployed |

---

## 7. Walk-Through Script (5 Minutes)

**Opening (30 seconds):**
"Hello. This is Starium Rafa ERP. It replaces Microsoft Dynamics for our detergent factory. Everything you see runs in the browser — no installation needed."

**Part 1 — Buying (2 minutes):**
Login as Procurement Officer. Create a PO for LABSA. Submit it.
Switch to Procurement Head, then Finance Manager, then Plant Manager — each one clicks Approve. Watch the status bar move step by step.
Show the PDF download.

**Part 2 — Receiving (1 minute):**
Login as Warehouse Clerk. Receive 4,980 kg instead of 5,000 kg. The system auto-creates a Credit Note for the 20 kg shortfall. Show the Bin View to see the stock landed in the right bin.

**Part 3 — Making Detergent (2 minutes):**
Login as Recipe Manager. Show the Premium Detergent recipe — 86.9% yield. Approve it as Plant Manager.
Login as Production Supervisor. Create a production order for 10 batches. Watch the system calculate ingredients and cartons automatically.
Record actuals: type in real ingredient weights. Watch the **Live Yield %** update as you type. Enter output powder. See if yield is on target (green) or off (red).
Complete production.

**Part 4 — Packing & Money (1 minute):**
Go to Packing Actuals. Enter real sachet/carton numbers per SKU. Variance % auto-calculates.
Go to Production Variance. See the full report — raw material cost variance, packing variance per SKU, revenue, profit, margin %.
Click Export CSV and Export PDF — downloads ready for the Monday meeting.
Click 📊 Variance from the Production Orders list to see the same report without leaving the list.

**Part 5 — History (30 seconds):**
Go to Reports → Cost Trend Dashboard. Pick Last 30 days. Choose By SKU. See how each SKU performed over time — cartons, revenue, profit, margin.

**Closing:**
"Every step is recorded. Every approval is audited. Every cost is tracked. That's Starium Rafa ERP — built for our detergent factory."

---

**Live App:** https://starium-rafa-app.web.app  
**GitHub Repo:** https://github.com/EngrDammie/starium-app

---

**Ready for Plant Manager demo!** 🚀