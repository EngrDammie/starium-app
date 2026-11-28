// src/pages/SystemConfig/tabs.js
//
// Tab registry for the System Config admin panel. Adding a tab = add one
// entry here + one branch in SystemConfig.jsx + one component file.

export const SYSTEM_TABS = [
  { id: 'machines', label: '🏭 Machines' },
  { id: 'lines', label: '📋 Lines' },
  { id: 'gramspecs', label: '⚖️ Gram Specs' },
  { id: 'roles', label: '🏢 Role Definitions' },
  { id: 'settings', label: '⚙️ Global Settings' },
  { id: 'qc', label: '🔬 QC Settings' },
  { id: 'cartonwaste', label: '📦 Carton Waste' },
  { id: 'laminatewaste', label: '🗑️ Laminate Waste' },
  { id: 'palletransfer', label: '📦 Pallet Transfer' },
  { id: 'leave', label: '📅 Leave Policy' },
  // ERP Phase 1 — Packaging Costs
  { id: 'packagingcosts', label: '💰 Packaging Costs' },
  // ERP Phase 0 — Master Data
  { id: 'itemmaster', label: '🏭 Item Master' },
  { id: 'warehousemaster', label: '🏠 Warehouse Master' },
  { id: 'vendormaster', label: '🚚 Vendor Master' },
  { id: 'approvalchains', label: '🔗 Approval Chains' },
  { id: 'importexport', label: '💾 Import / Export' },
];
