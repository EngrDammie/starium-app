// src/pages/ProductionOrders.jsx
//
// Production Orders — plan batches from BOMs, track actuals vs calculated variance.

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import {
  createProductionOrder, submitProductionOrder, processProductionOrderApproval,
  startProductionOrder, completeProductionOrder,
  subscribeToProductionOrders,
  calculateProductionVariance, getPackingActuals
} from '../services/productionOperations';
import { subscribeToBoms, getActiveBoms } from '../services/bomOperations';
import { subscribeToWarehouses, subscribeToBins, getStockForBin, subscribeToItems } from '../services/inventoryOperations';
import Layout from '../components/Layout';

const SKU_IDS = ['22', '40', '45', '85', '125', '170', '850'];

const generateLotNumber = (prefix = 'L-FG') => {
  const today = new Date();
  const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
  const random = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${dateStr}-${random}`;
};

export default function ProductionOrders() {
  const { currentUser } = useAuth();
  const { config } = useConfig();
  const [orders, setOrders] = useState([]);
  const [activeBoms, setActiveBoms] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    bomId: '', sourceWarehouseId: '', destinationWarehouseId: '',
    plannedBatches: 1, plannedStartDate: '', plannedEndDate: '',
    notes: '', outputLotId: '', packingPlan: { '22': 15, '40': 20, '45': 25, '85': 10, '125': 15, '170': 10, '850': 5 },
    binAssignments: {}, destinationBinId: ''
  });
  const [toast, setToast] = useState({ show: false, message: '', isError: false });
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [actualsOpen, setActualsOpen] = useState(false);
  const [actualsForm, setActualsForm] = useState({ actualConsumption: [], actualPowderKg: 0, outputLotId: '' });
  const [viewOpen, setViewOpen] = useState(false);
  const [viewingBom, setViewingBom] = useState(null);
  const [varianceOpen, setVarianceOpen] = useState(false);
  const [varianceOrder, setVarianceOrder] = useState(null);
  const [varianceData, setVarianceData] = useState(null);

  // Items for standardCost lookup
  const [items, setItems] = useState([]);

  // Bin selection state — source warehouse bins (for ingredients) and destination warehouse bins (for output)
  const [sourceBins, setSourceBins] = useState([]);
  const [destinationBins, setDestinationBins] = useState([]);
  const [binStock, setBinStock] = useState({}); // binId -> stock array from ledger
  const binUnsubscribeRef = useRef(null);

  // Ensure packing plan sums to 100%
  const normalizePackingPlan = useCallback((plan) => {
    const total = Object.values(plan).reduce((sum, v) => sum + Number(v || 0), 0);
    if (total === 0) return plan;
    const normalized = {};
    Object.entries(plan).forEach(([k, v]) => {
      normalized[k] = Math.round((Number(v || 0) / total) * 10000) / 100;
    });
    const keys = Object.keys(normalized);
    const currentTotal = keys.reduce((sum, k) => sum + normalized[k], 0);
    if (currentTotal !== 100 && keys.length > 0) {
      const maxKey = keys.reduce((a, b) => normalized[a] > normalized[b] ? a : b);
      normalized[maxKey] = Math.round((normalized[maxKey] + (100 - currentTotal)) * 100) / 100;
    }
    return normalized;
  }, []);

  // Find selected BOM for live calculations
  const selectedBom = activeBoms.find(b => b.id === form.bomId);

  // Live batch calculations
  const batchInputKg = selectedBom ? selectedBom.batchInputKg * form.plannedBatches : 0;
  const batchOutputKg = selectedBom ? selectedBom.batchOutputKg * form.plannedBatches : 0;
  const totalInputKg = selectedBom ? selectedBom.ingredients.reduce((sum, ing) => sum + Number(ing.kgPerBatch || 0), 0) * form.plannedBatches : 0;
  const totalOutputKg = totalInputKg * (selectedBom?.yieldPercent || 100) / 100;

  // Build item map for standardCost lookup
  const itemMap = useMemo(() => new Map(items.map(i => [i.id, i])), [items]);

  // Cost calculations with carton counts
  const packagingCosts = config?.packagingCosts || {};

  const ingredientCost = useMemo(() => {
    if (!selectedBom) return 0;
    return selectedBom.ingredients.reduce((sum, ing) => {
      const stdCost = ing.standardCost || itemMap.get(ing.itemId)?.standardCost || 0;
      return sum + Number(ing.kgPerBatch || 0) * Number(stdCost || 0);
    }, 0) * form.plannedBatches;
  }, [selectedBom, form.plannedBatches, itemMap]);

  // Carton calculations per SKU (with revenue, profit, margin)
  const cartonCalcs = useMemo(() => {
    if (!selectedBom || totalOutputKg === 0) return {};
    const calcs = {};
    let totalCartons = 0;
    let totalSachets = 0;
    let totalCost = 0;
    let totalRevenue = 0;
    let totalProfit = 0;
    for (const gram of SKU_IDS) {
      const planPct = form.packingPlan[gram] || 0;
      if (planPct === 0) {
        calcs[gram] = { sachets: 0, cartons: 0, cost: 0, revenue: 0, profit: 0, marginPercent: 0 };
        continue;
      }
      const pkg = packagingCosts[gram];
      if (!pkg || !pkg.cartonCost || !pkg.piecesPerCarton) {
        calcs[gram] = { sachets: 0, cartons: 0, cost: 0, revenue: 0, profit: 0, marginPercent: 0 };
        continue;
      }
      const sachets = (totalOutputKg * 1000 / gram) * (planPct / 100);
      const cartons = sachets / pkg.piecesPerCarton;
      const cost = cartons * pkg.cartonCost;
      const sellingPrice = pkg.sellingPricePerCarton || 0;
      const revenue = cartons * sellingPrice;
      const profit = revenue - cost;
      const marginPercent = revenue > 0 ? (profit / revenue * 100) : 0;
      calcs[gram] = { 
        sachets: Math.round(sachets), 
        cartons: Math.round(cartons * 100) / 100, 
        cost, 
        revenue,
        profit,
        marginPercent
      };
      totalCartons += cartons;
      totalSachets += sachets;
      totalCost += cost;
      totalRevenue += revenue;
      totalProfit += profit;
    }
    const totalMarginPercent = totalRevenue > 0 ? (totalProfit / totalRevenue * 100) : 0;
    return { details: calcs, totalCartons: Math.round(totalCartons * 100) / 100, totalSachets: Math.round(totalSachets), totalCost, totalRevenue, totalProfit, totalMarginPercent };
  }, [selectedBom, totalOutputKg, form.packingPlan, packagingCosts]);

  const cartonCost = cartonCalcs.details
    ? Object.values(cartonCalcs.details).reduce((sum, c) => sum + c.cost, 0)
    : 0;

  const totalProductionCost = ingredientCost + cartonCost;
  const costPerKgOutput = totalOutputKg > 0 ? totalProductionCost / totalOutputKg : 0;

  const userActionRoles = config?.actionRoles?.map(r => r.id) || [];
  const userDeptRoles = config?.departmentRoles?.map(r => r.id) || [];

  useEffect(() => {
    const u1 = subscribeToProductionOrders((o) => { setOrders(o); setLoading(false); });
    const u2 = getActiveBoms().then(setActiveBoms);
    return () => { u1(); };
  }, []);

  // Subscribe to items for standardCost lookup
  useEffect(() => {
    subscribeToItems((i) => setItems(i));
  }, []);

  // Subscribe to all warehouses so user can pick one
  useEffect(() => {
    subscribeToWarehouses((ws) => setWarehouses(ws));
  }, []);

  // Subscribe to bins for selected source warehouse
  useEffect(() => {
    if (binUnsubscribeRef.current) {
      binUnsubscribeRef.current();
      binUnsubscribeRef.current = null;
    }
    setSourceBins([]);
    setBinStock({});

    if (!form.sourceWarehouseId) return;

    binUnsubscribeRef.current = subscribeToBins((allBins) => {
      const wsBins = allBins.filter(b => b.warehouseId === form.sourceWarehouseId && b.status === 'AVAILABLE');
      setSourceBins(wsBins);

      // Fetch stock for source bins
      const stockMap = {};
      let fetched = 0;
      if (wsBins.length === 0) { setBinStock({}); return; }
      wsBins.forEach(bin => {
        getStockForBin(bin.id).then(stock => {
          stockMap[bin.id] = stock;
          fetched++;
          if (fetched === wsBins.length) setBinStock(stockMap);
        });
      });
    });

    return () => { if (binUnsubscribeRef.current) binUnsubscribeRef.current(); };
  }, [form.sourceWarehouseId]);

  // Subscribe to bins for selected destination warehouse
  useEffect(() => {
    setDestinationBins([]);
    if (!form.destinationWarehouseId) return;
    subscribeToBins((allBins) => {
      const wsBins = allBins.filter(b => b.warehouseId === form.destinationWarehouseId && b.status === 'AVAILABLE');
      setDestinationBins(wsBins);
    });
  }, [form.destinationWarehouseId]);

  // Initialize binAssignments when BOM changes
  useEffect(() => {
    if (!selectedBom) return;
    const assignments = {};
    selectedBom.ingredients.forEach(ing => {
      assignments[ing.itemId] = { fromBinId: '', toBinId: '' };
    });
    setForm(prev => ({ ...prev, binAssignments: assignments }));
  }, [selectedBom]);

  // Load variance data when modal opens
  useEffect(() => {
    if (!varianceOpen || !varianceOrder) return;
    const loadVariance = async () => {
      const packingActuals = await getPackingActuals(varianceOrder.orderNumber);
      const variance = await calculateProductionVariance(varianceOrder, packingActuals);
      setVarianceData(variance);
    };
    loadVariance();
  }, [varianceOpen, varianceOrder]);

  const userCanCreate = userDeptRoles.includes('production_supervisor');
  const userCanApprove = userActionRoles.includes('production_supervisor') || userActionRoles.includes('plant_manager');
  const userCanStart = userDeptRoles.includes('production_supervisor');
  const userCanRecord = userDeptRoles.includes('production_supervisor') || userDeptRoles.includes('production_operator');

  const showToast = (msg, isError) => {
    setToast({ show: true, message: msg, isError });
    setTimeout(() => setToast({ show: false, message: '', isError: false }), 3000);
  };

  const handleOpenCreate = () => {
    setForm({ bomId: '', sourceWarehouseId: '', destinationWarehouseId: '',
      plannedBatches: 1, plannedStartDate: '', plannedEndDate: '', notes: '',
      outputLotId: generateLotNumber(), packingPlan: { '22': 15, '40': 20, '45': 25, '85': 10, '125': 15, '170': 10, '850': 5 },
      binAssignments: {}, destinationBinId: '' });
    setCreateOpen(true);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.bomId || !form.plannedBatches || !form.sourceWarehouseId) return showToast('BOM, source warehouse, and batches required', true);
    try {
      const finalForm = {
        ...form,
        outputLotId: form.outputLotId.trim() || generateLotNumber(),
        packingPlan: normalizePackingPlan(form.packingPlan),
        packagingCostsSnapshot: config?.packagingCosts || {}
      };
      const orderNumber = await createProductionOrder(finalForm, currentUser?.email, currentUser?.email);
      showToast(`Production order ${orderNumber} created!`, false);
      setCreateOpen(false);
    } catch (err) {
      showToast('Error: ' + err.message, true);
    }
  };

  const handleSubmit = async (orderNumber) => {
    try {
      await submitProductionOrder(orderNumber);
      showToast('Order submitted for approval!', false);
    } catch (err) {
      showToast('Error: ' + err.message, true);
    }
  };

  const handleStart = async (orderNumber) => {
    try {
      await startProductionOrder(orderNumber, currentUser?.email, currentUser?.email);
      showToast('Production started!', false);
    } catch (err) {
      showToast('Error: ' + err.message, true);
    }
  };

  const handleOpenActuals = (order) => {
    // Auto-generate lot numbers for raw materials: L-RM-YYYYMMDD-XXXX
    const today = new Date();
    const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
    const actualConsumption = order.plannedConsumption.map((p, i) => ({
      itemId: p.itemId,
      itemName: p.itemName,
      plannedQty: p.plannedQty,
      actualQty: p.plannedQty,
      unitOfMeasure: p.unitOfMeasure,
      lotId: `L-RM-${dateStr}-${String(i + 1).padStart(4, '0')}` // pre-filled, editable
    }));
    setActualsForm({ actualConsumption, actualPowderKg: order.plannedPowderKg, outputLotId: generateLotNumber() });
    setSelectedOrder(order);
    setActualsOpen(true);
  };

  const handleComplete = async (e) => {
    e.preventDefault();
    if (!selectedOrder) return;
    try {
      const finalActuals = {
        ...actualsForm,
        outputLotId: actualsForm.outputLotId.trim() || generateLotNumber()
      };
      await completeProductionOrder(selectedOrder.orderNumber, currentUser?.email, currentUser?.email, finalActuals);
      showToast('Production completed!', false);
      setActualsOpen(false);
      setSelectedOrder(null);
    } catch (err) {
      showToast('Error: ' + err.message, true);
    }
  };

  const handleCancel = async (orderNumber) => {
    if (!window.confirm('Cancel this order?')) return;
    try {
      showToast('Not implemented yet', true);
    } catch (err) {
      showToast('Error: ' + err.message, true);
    }
  };

  const statusLabel = (s) => {
    const labels = { DRAFT: 'Draft', PLANNED: 'Planned', PENDING_APPROVAL: 'Pending Approval', APPROVED: 'Approved', RELEASED: 'Released', IN_PROGRESS: 'In Progress', COMPLETED: 'Completed', CANCELLED: 'Cancelled' };
    return labels[s] || s;
  };

  const statusColor = (s) => {
    if (s === 'COMPLETED') return 'bg-status-success/20 text-status-success';
    if (s === 'IN_PROGRESS') return 'bg-status-warning/20 text-status-warning';
    if (s === 'APPROVED' || s === 'RELEASED') return 'bg-primary/20 text-primary';
    if (s === 'PENDING_APPROVAL') return 'bg-status-warning/20 text-status-warning';
    if (s === 'CANCELLED') return 'bg-status-danger/20 text-status-danger';
    return 'bg-[#333] text-gray-400';
  };

  // Live yield calculation for Record Actuals modal
  const calculateLiveYield = (order, actuals, activeBoms) => {
    if (!order || !actuals) return null;
    const sumActualIngredients = actuals.actualConsumption?.reduce((s, c) => s + Number(c.actualQty || 0), 0) || 0;
    const actualOutput = Number(actuals.actualPowderKg || 0);
    const yieldPct = sumActualIngredients > 0 ? (actualOutput / sumActualIngredients * 100) : 0;
    const losses = sumActualIngredients - actualOutput;
    // Use BOM's yieldPercent from activeBoms (more reliable than order's planned values)
    const bom = activeBoms?.find(b => b.id === order.bomId && b.version === order.bomVersion);
    const referenceYield = bom?.yieldPercent
      ? bom.yieldPercent
      : (order.plannedPowderKg && order.plannedConsumption?.length)
        ? (order.plannedPowderKg / order.plannedConsumption.reduce((s, c) => s + c.plannedQty, 0) * 100)
        : 0;
    const yieldDiff = referenceYield > 0 ? yieldPct - referenceYield : 0;
    const yieldStatus = referenceYield > 0
      ? (Math.abs(yieldDiff) <= 2 ? 'success' : Math.abs(yieldDiff) <= 5 ? 'warning' : 'danger')
      : 'neutral';
    return {
      sumActualIngredients,
      actualOutput,
      yieldPct,
      losses,
      referenceYield,
      yieldDiff,
      yieldStatus
    };
  };

  // Live yield data for Record Actuals modal (computed once per render)
  const yieldData = calculateLiveYield(selectedOrder, actualsForm, activeBoms);
  const statusColors = {
    success: 'bg-status-success/20 text-status-success border-status-success/30',
    warning: 'bg-status-warning/20 text-status-warning border-status-warning/30',
    danger: 'bg-status-danger/20 text-status-danger border-status-danger/30',
    neutral: 'bg-[#333] text-gray-400 border-[#444]'
  };

  const pendingApprovals = orders.filter(o => {
    if (!o.approvalState || !o.approvalState.approvalEnabled) return false;
    if (o.approvalState.status !== 'PENDING_APPROVAL') return false;
    const step = o.approvalState.steps?.find(s => s.status === 'PENDING');
    return step ? userActionRoles.includes(step.role) : false;
  });

  const formatQty = (val) => Number(val).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const formatCurrency = (val) => Number(val).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  return (
    <Layout title="🏭 Production Orders" subtitle="Plan and track production runs">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold text-primary">Production Orders</h2>
        {userCanCreate && (
          <button onClick={handleOpenCreate} className="bg-primary text-black px-4 py-2 rounded-lg font-bold hover:bg-primary-dark">➕ New Order</button>
        )}
      </div>

      {toast.show && (
        <div className={`mb-4 p-3 rounded-lg text-sm font-bold ${toast.isError ? 'bg-status-danger/20 text-status-danger' : 'bg-status-success/20 text-status-success'}`}>
          {toast.message}
        </div>
      )}

      {/* Pending Approvals */}
      {pendingApprovals.length > 0 && (
        <div className="mb-6 p-4 bg-status-warning/10 border border-status-warning/30 rounded-xl">
          <h4 className="text-sm font-bold text-status-warning mb-2">⏳ Pending Your Approval</h4>
          <div className="space-y-2">
            {pendingApprovals.map((o) => {
              const step = o.approvalState.steps?.find(s => s.status === 'PENDING');
              return (
                <div key={o.orderNumber} className="flex justify-between items-center bg-[#121212] p-3 rounded border border-[#333]">
                  <div>
                    <div className="text-sm text-white">{o.orderNumber}</div>
                    <div className="text-xs text-gray-400">{o.bomName} v{o.bomVersion}</div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => processProductionOrderApproval(o.orderNumber, 'APPROVE', step?.role, step?.label, currentUser?.email)} className="bg-status-success/20 text-status-success px-3 py-1 rounded text-xs hover:bg-status-success hover:text-white">✅ Approve</button>
                    <button onClick={() => { const r = window.prompt('Rejection reason:'); if (r) processProductionOrderApproval(o.orderNumber, 'REJECT', step?.role, step?.label, currentUser?.email); }} className="bg-status-danger/20 text-status-danger px-3 py-1 rounded text-xs hover:bg-status-danger hover:text-white">❌ Reject</button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b-2 border-primary text-primary text-xs uppercase tracking-wider">
              <th className="p-3">🏭 Order Number</th>
              <th className="p-3">📖 BOM</th>
              <th className="p-3">📊 Status</th>
              <th className="p-3">🔢 Batches</th>
              <th className="p-3">📦 Powder (kg)</th>
              <th className="p-3">⚡ Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#333]">
            {loading ? (
              <tr><td colSpan="6" className="p-6 text-center text-gray-400">Loading...</td></tr>
            ) : orders.length === 0 ? (
              <tr><td colSpan="6" className="p-6 text-center text-gray-400">No production orders.</td></tr>
            ) : (
              orders.map((o) => (
                <tr key={o.orderNumber} className="hover:bg-white/5">
                  <td className="p-3 text-status-warning font-bold mono">{o.orderNumber}</td>
                  <td className="p-3 text-white">{o.bomName} v{o.bomVersion}</td>
                  <td className="p-3"><span className={`px-2 py-0.5 rounded text-xs ${statusColor(o.status)}`}>{statusLabel(o.status)}</span></td>
                  <td className="p-3 text-white">{o.plannedBatches}</td>
                  <td className="p-3 text-white">{formatQty(o.plannedPowderKg)}</td>
                  <td className="p-3 flex gap-2">
                    {o.status === 'DRAFT' && userCanCreate && (
                      <button onClick={() => handleSubmit(o.orderNumber)} className="bg-status-success/20 text-status-success px-3 py-1 rounded text-xs hover:bg-status-success hover:text-white">📤 Submit</button>
                    )}
                    {o.status === 'PENDING_APPROVAL' && userCanApprove && (
                      <span className="text-xs text-status-warning">Awaiting approval...</span>
                    )}
                    {(o.status === 'APPROVED' || o.status === 'RELEASED') && userCanStart && (
                      <button onClick={() => handleStart(o.orderNumber)} className="bg-primary text-black px-3 py-1 rounded text-xs hover:bg-primary-dark">▶️ Start</button>
                    )}
                    {o.status === 'IN_PROGRESS' && userCanRecord && (
                      <button onClick={() => handleOpenActuals(o)} className="bg-status-success/20 text-status-success px-3 py-1 rounded text-xs hover:bg-status-success hover:text-white">📝 Actuals</button>
                    )}
                    {o.status === 'IN_PROGRESS' && userCanRecord && (
                      <button onClick={() => handleComplete(o.orderNumber)} className="bg-primary/20 text-primary px-3 py-1 rounded text-xs hover:bg-primary hover:text-white">🏁 Complete</button>
                    )}
                    {(o.status === 'DRAFT' || o.status === 'PLANNED') && userCanCreate && (
                      <button onClick={() => handleCancel(o.orderNumber)} className="bg-status-danger/20 text-status-danger px-3 py-1 rounded text-xs hover:bg-status-danger hover:text-white">🗑️ Cancel</button>
                    )}
                    {o.status === 'COMPLETED' && (
                      <button onClick={() => { setVarianceOrder(o); setVarianceOpen(true); }} className="bg-primary/20 text-primary px-3 py-1 rounded text-xs hover:bg-primary hover:text-white">📊 Variance</button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create Order Modal */}
      {createOpen && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 animate-[fadeIn_0.2s_ease]" onClick={() => setCreateOpen(false)}>
          <div className="bg-[#1a1a1a] border border-[#444] rounded-xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold">New Production Order</h3>
              <div className="flex items-center gap-2">
                {selectedBom && (
                  <button type="button" onClick={() => { setViewingBom(selectedBom); setViewOpen(true); }} className="bg-blue-500/20 text-blue-400 px-3 py-1 rounded text-xs hover:bg-blue-500/30 hover:text-white">👁️ View Recipe</button>
                )}
                <button type="button" onClick={() => setCreateOpen(false)} className="text-gray-400 hover:text-white text-xl leading-none">&times;</button>
              </div>
            </div>
            <form onSubmit={handleCreate}>
              <div className="mb-4">
                <label className="block text-xs text-gray-400 mb-1">BOM (Active only)</label>
                <select value={form.bomId} onChange={e => setForm({ ...form, bomId: e.target.value })} className="w-full p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary" required>
                  <option value="">Select BOM</option>
                  {activeBoms.map(b => <option key={b.id} value={b.id}>{b.name} v{b.version} — {b.batchOutputKg} kg/batch</option>)}
                </select>
              </div>

              {/* Live Batch Calculation + Cost Summary */}
              {selectedBom && (
                <div className="bg-[#0a0a0a] border border-primary/30 rounded-lg p-4 mb-4">
                  <h5 className="text-xs font-bold text-gray-400 uppercase mb-3 flex items-center gap-2 flex-wrap">📊 Expected Production (per batch × {form.plannedBatches})</h5>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-3">
                    <div className="bg-[#121212] p-4 rounded border border-[#333]">
                      <div className="text-xs text-gray-400 mb-1">Total Input (kg)</div>
                      <div className="text-2xl font-bold text-status-warning font-mono break-all">{formatQty(totalInputKg)}</div>
                      <div className="text-xs text-gray-500 mt-1">{selectedBom.ingredients.length} ingredients × {form.plannedBatches} batch(es)</div>
                    </div>
                    <div className="bg-[#121212] p-4 rounded border border-[#333]">
                      <div className="text-xs text-gray-400 mb-1">Expected Output (kg) @ {selectedBom.yieldPercent}%</div>
                      <div className="text-2xl font-bold text-status-success font-mono break-all">{formatQty(totalOutputKg)}</div>
                      <div className="text-xs text-gray-500 mt-1">Input × Yield% = {formatQty(totalInputKg)} × {selectedBom.yieldPercent}%</div>
                    </div>
                    <div className="bg-[#121212] p-4 rounded border border-primary/50">
                      <div className="text-xs text-gray-400 mb-1">Total Cost (₦)</div>
                      <div className="text-xl font-bold text-primary font-mono break-all">{formatCurrency(totalProductionCost)}</div>
                      <div className="text-xs text-gray-500 mt-1">Cost/kg Output: {formatCurrency(costPerKgOutput)}</div>
                    </div>
                  </div>

                  {/* Cost Breakdown + Revenue/Profit/Margin */}
                  <div className="bg-[#121212] p-3 rounded border border-[#333] mb-3">
                    <div className="text-xs font-bold text-gray-400 uppercase mb-2 flex items-center justify-between flex-wrap gap-2">
                      <span className="whitespace-nowrap">💰 Cost Breakdown</span>
                      {cartonCalcs.totalCartons > 0 && (
                        <span className="text-status-success font-mono text-sm whitespace-nowrap">📦 Total Cartons: {formatQty(cartonCalcs.totalCartons)}</span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm mb-3">
                      <div className="bg-[#0a0a0a] p-3 rounded border border-[#333]">
                        <div className="text-xs text-gray-400 mb-1">Ingredient Cost</div>
                        <div className="text-base font-bold text-white font-mono break-all">{formatCurrency(ingredientCost)}</div>
                      </div>
                      <div className="bg-[#0a0a0a] p-3 rounded border border-[#333]">
                        <div className="text-xs text-gray-400 mb-1">Carton Cost</div>
                        <div className="text-base font-bold text-white font-mono break-all">{formatCurrency(cartonCost)}</div>
                      </div>
                      <div className="bg-[#0a0a0a] p-3 rounded border border-primary/50">
                        <div className="text-xs text-gray-400 mb-1"><strong>TOTAL COST</strong></div>
                        <div className="text-base font-bold text-primary font-mono break-all">{formatCurrency(totalProductionCost)}</div>
                      </div>
                      <div className="bg-[#0a0a0a] p-3 rounded border border-[#333]">
                        <div className="text-xs text-gray-400 mb-1">Cost/kg Output</div>
                        <div className="text-base font-bold text-white font-mono">{formatCurrency(costPerKgOutput)}</div>
                      </div>
                      <div className="bg-[#0a0a0a] p-3 rounded border border-warning/50">
                        <div className="text-xs text-gray-400 mb-1">Expected Revenue</div>
                        <div className="text-base font-bold text-warning font-mono break-all">{formatCurrency(cartonCalcs.totalRevenue || 0)}</div>
                      </div>
                      <div className="bg-[#0a0a0a] p-3 rounded border border-status-success/50">
                        <div className="text-xs text-gray-400 mb-1">Expected Profit</div>
                        <div className="text-base font-bold text-status-success font-mono break-all">{formatCurrency(cartonCalcs.totalProfit || 0)}</div>
                      </div>
                      <div className="bg-[#0a0a0a] p-3 rounded border border-status-success/50">
                        <div className="text-xs text-gray-400 mb-1">Expected Margin</div>
                        <div className="text-base font-bold text-status-success font-mono break-all">{Number(cartonCalcs.totalMarginPercent || 0).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%</div>
                      </div>
                    </div>

                    {/* Carton Counts per SKU */}
                    {cartonCalcs.totalCartons > 0 && (
                      <div className="border-t border-[#333] pt-3">
                        <div className="text-xs font-bold text-gray-400 uppercase mb-2">📦 Cartons per SKU</div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-sm border-collapse">
                            <thead>
                              <tr className="border-b border-[#333] text-gray-400">
                                <th className="p-2 whitespace-nowrap">SKU</th>
                                <th className="p-2 text-right whitespace-nowrap">Sachets</th>
                                <th className="p-2 text-right whitespace-nowrap">Cartons</th>
                                <th className="p-2 text-right whitespace-nowrap">Cost (₦)</th>
                                <th className="p-2 text-right whitespace-nowrap">Revenue (₦)</th>
                                <th className="p-2 text-right whitespace-nowrap">Profit (₦)</th>
                                <th className="p-2 text-right whitespace-nowrap">Margin %</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#333]">
                              {SKU_IDS.map(gram => {
                                const c = cartonCalcs.details?.[gram];
                                if (!c || c.cartons === 0) return null;
                                return (
                                  <tr key={gram} className="hover:bg-white/5">
                                    <td className="p-2 text-white font-bold whitespace-nowrap">{gram}g</td>
                                    <td className="p-2 text-right text-gray-300 font-mono whitespace-nowrap">{formatQty(c.sachets)}</td>
                                    <td className="p-2 text-right text-status-success font-bold font-mono whitespace-nowrap">{formatQty(c.cartons)}</td>
                                    <td className="p-2 text-right text-primary font-mono whitespace-nowrap">{formatCurrency(c.cost)}</td>
                                    <td className="p-2 text-right text-warning font-mono whitespace-nowrap">{formatCurrency(c.revenue || 0)}</td>
                                    <td className="p-2 text-right text-status-success font-bold font-mono whitespace-nowrap">{formatCurrency(c.profit || 0)}</td>
                                    <td className="p-2 text-right text-status-success font-bold font-mono whitespace-nowrap">{(c.marginPercent || 0).toFixed(1)}%</td>
                                  </tr>
                                );
                              })}
                              <tr className="bg-[#0a0a0a] font-bold">
                                <td className="p-2 text-white whitespace-nowrap">TOTAL</td>
                                <td className="p-2 text-right text-gray-300 font-mono whitespace-nowrap">{formatQty(cartonCalcs.totalSachets)}</td>
                                <td className="p-2 text-right text-status-success font-mono whitespace-nowrap">{formatQty(cartonCalcs.totalCartons)}</td>
                                <td className="p-2 text-right text-primary font-mono whitespace-nowrap">{formatCurrency(cartonCost)}</td>
                                <td className="p-2 text-right text-warning font-mono whitespace-nowrap">{formatCurrency(cartonCalcs.totalRevenue || 0)}</td>
                                <td className="p-2 text-right text-status-success font-bold font-mono whitespace-nowrap">{formatCurrency(cartonCalcs.totalProfit || 0)}</td>
                                <td className="p-2 text-right text-status-success font-bold font-mono whitespace-nowrap">{(cartonCalcs.totalMarginPercent || 0).toFixed(1)}%</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Batch Details */}
                  <div className="bg-[#121212] p-3 rounded border border-[#333]">
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div><span className="text-gray-400">Per-batch Input:</span> <span className="text-white font-mono">{formatQty(selectedBom.batchInputKg)} kg</span></div>
                      <div><span className="text-gray-400">Per-batch Output:</span> <span className="text-white font-mono">{formatQty(selectedBom.batchOutputKg)} kg</span></div>
                      <div><span className="text-gray-400">Batches:</span> <span className="text-white font-mono">{form.plannedBatches}</span></div>
                      <div><span className="text-gray-400">Yield:</span> <span className="text-white font-mono">{selectedBom.yieldPercent}%</span></div>
                    </div>
                    <div className="mt-2 text-xs text-gray-500">Total Output = Total Input × Yield% = {formatQty(totalInputKg)} × {selectedBom.yieldPercent}% = {formatQty(totalOutputKg)} kg</div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Planned Batches</label>
                  <input type="number" min="1" value={form.plannedBatches} onChange={e => setForm({ ...form, plannedBatches: Number(e.target.value) || 1 })} className="w-full p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary" required />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Planned Start Date</label>
                  <input type="date" value={form.plannedStartDate} onChange={e => setForm({ ...form, plannedStartDate: e.target.value })} className="w-full p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Planned End Date</label>
                  <input type="date" value={form.plannedEndDate} onChange={e => setForm({ ...form, plannedEndDate: e.target.value })} className="w-full p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary" />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Output Lot #</label>
                  <input type="text" value={form.outputLotId} onChange={e => setForm({ ...form, outputLotId: e.target.value })} className="w-full p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary" />
                  <p className="text-xs text-gray-500 mt-1">Auto-generated (format: L-FG-YYYYMMDD-XXXXX) — editable</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Source Warehouse (ingredients)</label>
                  <select value={form.sourceWarehouseId} onChange={e => setForm({ ...form, sourceWarehouseId: e.target.value })} className="w-full p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary">
                    <option value="">Select warehouse</option>
                    {warehouses.map(w => <option key={w.id} value={w.id}>{w.name} ({w.code})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Destination Warehouse (output)</label>
                  <select value={form.destinationWarehouseId} onChange={e => setForm({ ...form, destinationWarehouseId: e.target.value })} className="w-full p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary">
                    <option value="">Select warehouse</option>
                    {warehouses.map(w => <option key={w.id} value={w.id}>{w.name} ({w.code})</option>)}
                  </select>
                </div>
              </div>

              {/* Source bins for ingredients */}
              {form.sourceWarehouseId && sourceBins.length > 0 && (
                <div className="mb-4">
                  <h5 className="text-xs font-bold text-gray-400 uppercase mb-3">📥 Select Source Bin per Ingredient</h5>
                  <div className="space-y-2 overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#333] text-primary text-xs uppercase tracking-wider">
                          <th className="p-2">🧪 Ingredient</th>
                          <th className="p-2">📦 Planned (kg)</th>
                          <th className="p-2">📥 From Bin</th>
                          <th className="p-2">📊 Stock in Bin</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedBom.ingredients.map((ing, i) => {
                          const assignment = form.binAssignments[ing.itemId] || { fromBinId: '', toBinId: '' };
                          const bin = sourceBins.find(b => b.id === assignment.fromBinId);
                          const stock = binStock[assignment.fromBinId] || [];
                          const itemStock = stock.find(s => s.itemId === ing.itemId);
                          const availableQty = itemStock ? itemStock.qty : 0;
                          const neededQty = ing.kgPerBatch * form.plannedBatches;
                          const hasEnough = availableQty >= neededQty;
                          return (
                            <tr key={i} className="hover:bg-white/5">
                              <td className="p-2 text-white">{ing.itemName} ({ing.itemCode})</td>
                              <td className="p-2 text-gray-400">{formatQty(neededQty)}</td>
                              <td className="p-2">
                                <select
                                  value={assignment.fromBinId}
                                  onChange={e => {
                                    const newAssignments = { ...form.binAssignments };
                                    newAssignments[ing.itemId] = { ...newAssignments[ing.itemId], fromBinId: e.target.value };
                                    setForm({ ...form, binAssignments: newAssignments });
                                  }}
                                  className="w-full p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary text-xs"
                                >
                                  <option value="">Select bin</option>
                                  {sourceBins.map(b => (
                                    <option key={b.id} value={b.id}>{b.fullAddress || b.code}</option>
                                  ))}
                                </select>
                              </td>
                              <td className="p-2">
                                {assignment.fromBinId ? (
                                  <span className={`text-xs font-mono ${hasEnough ? 'text-status-success' : 'text-status-danger'}`}>
                                    {formatQty(availableQty)} {ing.unitOfMeasure} {hasEnough ? '✓' : '✗ insufficient'}
                                  </span>
                                ) : (
                                  <span className="text-xs text-gray-500">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {selectedBom.ingredients.some(ing => {
                      const assignment = form.binAssignments[ing.itemId] || { fromBinId: '', toBinId: '' };
                      const stock = binStock[assignment.fromBinId] || [];
                      const itemStock = stock.find(s => s.itemId === ing.itemId);
                      const availableQty = itemStock ? itemStock.qty : 0;
                      const neededQty = ing.kgPerBatch * form.plannedBatches;
                      return availableQty < neededQty;
                    }) && (
                      <div className="mt-2 text-xs text-status-danger bg-status-danger/10 p-2 rounded border border-status-danger/30">
                        ⚠️ Some ingredients have insufficient stock in selected bins. Please select bins with enough stock before starting.
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="mb-4">
                <label className="block text-xs text-gray-400 mb-1">Destination Bin (finished powder)</label>
                <select value={form.destinationBinId} onChange={e => setForm({ ...form, destinationBinId: e.target.value })} className="w-full p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary">
                  <option value="">Select bin</option>
                  {destinationBins.map(b => (
                    <option key={b.id} value={b.id}>{b.fullAddress || b.code}</option>
                  ))}
                </select>
                {form.destinationWarehouseId && destinationBins.length === 0 && (
                  <p className="text-xs text-gray-500 mt-1">No available bins in this warehouse.</p>
                )}
              </div>

              <div className="mb-4">
                <label className="block text-xs text-gray-400 mb-1">Notes</label>
                <textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} rows={2} className="w-full p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary" />
              </div>
              <div className="mb-4">
                <label className="block text-xs text-gray-400 mb-1">Packing Plan (% per sachet size — total = 100%)</label>
                <div className="space-y-2">
                  {SKU_IDS.map((gram) => (
                    <div key={gram} className="flex items-center gap-3">
                      <span className="text-gray-400 w-16 text-xs">{gram}g</span>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={form.packingPlan[gram] || 0}
                        onChange={e => {
                          const val = Number(e.target.value);
                          const updated = { ...form.packingPlan, [gram]: val };
                          setForm({ ...form, packingPlan: normalizePackingPlan(updated) });
                        }}
                        className="flex-1 h-2 bg-[#121212] appearance-none cursor-pointer accent-primary"
                      />
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        value={form.packingPlan[gram] || 0}
                        onChange={e => {
                          const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                          const updated = { ...form.packingPlan, [gram]: val };
                          setForm({ ...form, packingPlan: normalizePackingPlan(updated) });
                        }}
                        className="w-16 p-1 bg-[#121212] border border-[#444] rounded text-white text-xs outline-none focus:border-primary text-center"
                      />
                      <span className="text-xs text-gray-400 w-4">%</span>
                    </div>
                  ))}
                  <div className="flex items-center gap-3 text-xs text-gray-400">
                    <span className="w-16">Total</span>
                    <div className="flex-1 h-2 bg-[#333] rounded-full overflow-hidden">
                      <div className="h-full bg-primary rounded-full transition-all duration-100" style={{ width: `${Object.values(form.packingPlan).reduce((a, b) => a + Number(b || 0), 0)}%` }}></div>
                    </div>
                    <span className="font-bold text-white w-10" style={{ color: Object.values(form.packingPlan).reduce((a, b) => a + Number(b || 0), 0) === 100 ? '#4ade80' : '#f87171' }}>
                      {Object.values(form.packingPlan).reduce((a, b) => a + Number(b || 0), 0).toFixed(1)}%
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 bg-[#333] text-white rounded hover:bg-[#555]">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-primary text-black rounded font-bold hover:bg-primary-dark">💾 Create Order</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Actuals Modal */}
      {actualsOpen && selectedOrder && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 animate-[fadeIn_0.2s_ease]" onClick={() => { setActualsOpen(false); setSelectedOrder(null); }}>
          <div className="bg-[#1a1a1a] border border-[#444] rounded-xl p-6 w-full max-w-3xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold mb-4">Record Actuals: {selectedOrder.orderNumber}</h3>
            <form onSubmit={handleComplete}>
              <div className="mb-4">
                <label className="block text-xs text-gray-400 mb-1">Output Lot #</label>
                <input type="text" value={actualsForm.outputLotId} onChange={e => setActualsForm({ ...actualsForm, outputLotId: e.target.value })} className="w-full p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary" />
                <p className="text-xs text-gray-500 mt-1">Auto-generated (format: L-FG-YYYYMMDD-XXXXX) — editable</p>
              </div>
              <div className="mb-4">
                <label className="block text-xs text-gray-400 mb-1">Actual Output (kg)</label>
                <input type="number" step="0.01" min="0" value={actualsForm.actualPowderKg} onChange={e => setActualsForm({ ...actualsForm, actualPowderKg: Number(e.target.value) || 0 })} className="w-full p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary" required />
              </div>

              {/* Live Yield Display */}
              {yieldData && (
                <div key="live-yield" className={`mb-4 p-3 rounded-lg border ${statusColors[yieldData.yieldStatus]}`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-gray-400 uppercase">📊 Live Yield</span>
                    <span className={`text-lg font-bold font-mono ${yieldData.yieldStatus === 'success' ? 'text-status-success' : yieldData.yieldStatus === 'warning' ? 'text-status-warning' : yieldData.yieldStatus === 'danger' ? 'text-status-danger' : 'text-white'}`}>
                      {yieldData.yieldPct.toFixed(2)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-3 text-xs">
                    <div className="bg-[#0a0a0a] p-2 rounded border border-[#333]">
                      <div className="text-gray-400">Σ Ingredients (kg)</div>
                      <div className="text-white font-bold font-mono">{yieldData.sumActualIngredients.toFixed(2)}</div>
                    </div>
                    <div className="bg-[#0a0a0a] p-2 rounded border border-[#333]">
                      <div className="text-gray-400">Output (kg)</div>
                      <div className="text-white font-bold font-mono">{yieldData.actualOutput.toFixed(2)}</div>
                    </div>
                    <div className="bg-[#0a0a0a] p-2 rounded border border-[#333]">
                      <div className="text-gray-400">Losses (kg)</div>
                      <div className="text-status-warning font-bold font-mono">{yieldData.losses.toFixed(2)}</div>
                    </div>
                    <div className="bg-[#0a0a0a] p-2 rounded border border-[#333]">
                      <div className="text-gray-400">vs BOM Yield</div>
                      <div className={`font-bold font-mono ${yieldData.yieldStatus === 'success' ? 'text-status-success' : yieldData.yieldStatus === 'warning' ? 'text-status-warning' : yieldData.yieldStatus === 'danger' ? 'text-status-danger' : 'text-white'}`}>
                        {yieldData.referenceYield > 0 ? (yieldData.yieldDiff > 0 ? '+' : '') + yieldData.yieldDiff.toFixed(2) + '%' : '—'}
                      </div>
                    </div>
                  </div>
                  {yieldData.referenceYield > 0 && Math.abs(yieldData.yieldDiff) > 5 && (
                    <div className="mt-2 text-xs text-status-danger bg-status-danger/10 p-2 rounded border border-status-danger/30">
                      ⚠️ Yield deviation &gt; 5% from BOM ({yieldData.referenceYield.toFixed(2)}%). Verify weights.
                    </div>
                  )}
                  {yieldData.referenceYield > 0 && Math.abs(yieldData.yieldDiff) <= 2 && (
                    <div className="mt-2 text-xs text-status-success bg-status-success/10 p-2 rounded border border-status-success/30">
                      ✅ Yield on target (BOM: {yieldData.referenceYield.toFixed(2)}%).
                    </div>
                  )}
                </div>
              )}

              <div className="mb-4">
                <h5 className="text-xs font-bold text-gray-400 uppercase mb-2">Actual Consumption</h5>
                <div className="space-y-2 overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#333] text-primary text-xs uppercase tracking-wider">
                        <th className="p-2">🧪 Ingredient</th>
                        <th className="p-2">📦 Planned (kg)</th>
                        <th className="p-2">📝 Actual (kg)</th>
                        <th className="p-2">🔢 Lot #</th>
                      </tr>
                    </thead>
                    <tbody>
                      {actualsForm.actualConsumption.map((c, i) => (
                        <tr key={i} className="hover:bg-white/5">
                          <td className="p-2 text-white">{c.itemName}</td>
                          <td className="p-2 text-gray-400">{c.plannedQty}</td>
                          <td className="p-2">
                            <input type="number" step="0.01" min="0" value={c.actualQty} onChange={e => { const nc = [...actualsForm.actualConsumption]; nc[i] = { ...nc[i], actualQty: Number(e.target.value) || 0 }; setActualsForm({ ...actualsForm, actualConsumption: nc }); }} className="w-full p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary" />
                          </td>
                          <td className="p-2">
                            <input type="text" value={c.lotId} onChange={e => { const nc = [...actualsForm.actualConsumption]; nc[i] = { ...nc[i], lotId: e.target.value }; setActualsForm({ ...actualsForm, actualConsumption: nc }); }} className="w-full p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary" placeholder="Required" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => { setActualsOpen(false); setSelectedOrder(null); }} className="px-4 py-2 bg-[#333] text-white rounded hover:bg-[#555]">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-primary text-black rounded font-bold hover:bg-primary-dark">🏁 Complete Production</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Recipe Modal */}
      {viewOpen && viewingBom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm animate-[fadeIn_0.2s_ease]" onClick={() => { setViewOpen(false); setViewingBom(null); }}>
          <div className="bg-[#1a1a1a] border border-[#444] rounded-xl p-6 w-full max-w-3xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6 border-b border-[#333] pb-4">
              <div>
                <h3 className="text-xl font-bold text-white">{viewingBom.name}</h3>
                <div className="flex items-center gap-4 text-sm text-gray-400 mt-1">
                  <span>Version: <span className="text-white font-mono">v{viewingBom.version}</span></span>
                  <span className={`px-2 py-0.5 rounded ${statusColor(viewingBom.status)}`}>{statusLabel(viewingBom.status)}</span>
                  <span>Category: <span className="text-white">{viewingBom.category?.replace(/_/g, ' ')}</span></span>
                </div>
              </div>
              <button onClick={() => { setViewOpen(false); setViewingBom(null); }} className="text-gray-400 hover:text-white text-2xl leading-none">&times;</button>
            </div>

            <div className="grid grid-cols-2 gap-6 mb-6">
              <div className="bg-[#121212] p-4 rounded border border-[#333]">
                <h4 className="text-xs font-bold text-gray-400 uppercase mb-3">📊 Batch Summary (per batch)</h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-gray-400">Yield %</span><span className="text-white font-bold">{viewingBom.yieldPercent}%</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Input (kg)</span><span className="text-white font-bold">{formatQty(viewingBom.batchInputKg)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Output (kg)</span><span className="text-white font-bold">{formatQty(viewingBom.batchOutputKg)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Ingredients</span><span className="text-white font-bold">{viewingBom.ingredients.length}</span></div>
                </div>
              </div>
              <div className="bg-[#121212] p-4 rounded border border-[#333]">
                <h4 className="text-xs font-bold text-gray-400 uppercase mb-3">📋 Expected for {form.plannedBatches} Batch(es)</h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-gray-400">Total Input (kg)</span><span className="text-white font-bold">{formatQty(viewingBom.batchInputKg * form.plannedBatches)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Expected Output (kg)</span><span className="text-white font-bold">{formatQty((viewingBom.batchInputKg * form.plannedBatches) * (viewingBom.yieldPercent || 100) / 100)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Batches</span><span className="text-white font-bold">{form.plannedBatches}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Yield %</span><span className="text-white font-bold">{viewingBom.yieldPercent}%</span></div>
                </div>
              </div>
            </div>

            {/* Ingredients Table with Batch Multiplication */}
            <div className="mb-6">
              <h4 className="text-xs font-bold text-gray-400 uppercase mb-3">🧪 Ingredients ({viewingBom.ingredients.length}) — Quantities × {form.plannedBatches} Batch(es)</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b-2 border-primary text-primary text-xs uppercase tracking-wider">
                      <th className="p-3">#</th>
                      <th className="p-3">🧪 Item</th>
                      <th className="p-3">🔢 Code</th>
                      <th className="p-3">⚖️ Per Batch (kg)</th>
                      <th className="p-3">⚖️ Total (kg)</th>
                      <th className="p-3">⚖️ Unit</th>
                      <th className="p-3">⭐ Critical</th>
                      <th className="p-3">📝 Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#333]">
                    {viewingBom.ingredients.map((ing, i) => (
                      <tr key={i} className="hover:bg-white/5">
                        <td className="p-3 text-white mono">{i + 1}</td>
                        <td className="p-3 text-white">{ing.itemName}</td>
                        <td className="p-3 text-gray-400 font-mono text-sm">{ing.itemCode || '—'}</td>
                        <td className="p-3 text-white">{formatQty(ing.kgPerBatch)}</td>
                        <td className="p-3 text-white font-bold">{formatQty(ing.kgPerBatch * form.plannedBatches)}</td>
                        <td className="p-3 text-white">{ing.unitOfMeasure}</td>
                        <td className="p-3 text-center">{ing.isCritical ? <span className="text-status-success">✅ Yes</span> : <span className="text-gray-400">No</span>}</td>
                        <td className="p-3 text-gray-400 text-sm">{ing.notes || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Approval History */}
            {viewingBom.approvalState && viewingBom.approvalState.steps && viewingBom.approvalState.steps.length > 0 && (
              <div className="mb-6">
                <h4 className="text-xs font-bold text-gray-400 uppercase mb-3">✅ Approval History</h4>
                <div className="space-y-2">
                  {viewingBom.approvalState.steps.map((step, i) => (
                    <div key={i} className="bg-[#121212] p-3 rounded border border-[#333] flex justify-between items-center">
                      <div className="flex items-center gap-3">
                        <span className={`px-2 py-1 rounded text-xs font-bold ${step.status === 'APPROVED' ? 'bg-status-success/20 text-status-success' : step.status === 'REJECTED' ? 'bg-status-danger/20 text-status-danger' : step.status === 'PENDING' ? 'bg-status-warning/20 text-status-warning' : 'bg-[#333] text-gray-400'}`}>
                          {step.status}
                        </span>
                        <span className="text-white">{step.label || step.role}</span>
                        {step.status === 'APPROVED' && step.approvedByName && <span className="text-xs text-gray-400">by {step.approvedByName}</span>}
                        {step.status === 'REJECTED' && step.rejectedByName && <span className="text-xs text-gray-400">by {step.rejectedByName}</span>}
                      </div>
                      <div className="text-right text-xs text-gray-400">
                        {step.approvedAt && <div>Approved: {new Date(step.approvedAt.seconds * 1000).toLocaleString()}</div>}
                        {step.rejectedAt && <div>Rejected: {new Date(step.rejectedAt.seconds * 1000).toLocaleString()}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-4 border-t border-[#333]">
              <button onClick={() => { setViewOpen(false); setViewingBom(null); }} className="px-4 py-2 rounded bg-[#333] text-white hover:bg-[#555]">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Variance Modal */}
      {varianceOpen && varianceOrder && varianceData && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 animate-[fadeIn_0.2s_ease]" onClick={() => { setVarianceOpen(false); setVarianceOrder(null); setVarianceData(null); }}>
          <div className="bg-[#1a1a1a] border border-[#444] rounded-xl p-6 w-full max-w-5xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6 border-b border-[#333] pb-4">
              <div>
                <h3 className="text-xl font-bold text-white">📊 Variance Report: {varianceOrder.orderNumber}</h3>
                <div className="flex items-center gap-4 text-sm text-gray-400 mt-1">
                  <span>{varianceOrder.bomName} v{varianceOrder.bomVersion}</span>
                  <span className="px-2 py-0.5 rounded bg-status-success/20 text-status-success">{varianceOrder.plannedBatches} batch(es)</span>
                </div>
              </div>
              <button onClick={() => { setVarianceOpen(false); setVarianceOrder(null); setVarianceData(null); }} className="text-gray-400 hover:text-white text-2xl leading-none">&times;</button>
            </div>

            {/* Order Header */}
            <div className="grid grid-cols-4 gap-4 mb-6">
              <div className="bg-[#121212] p-4 rounded border border-[#333]">
                <div className="text-gray-400 text-xs">Planned Powder</div>
                <div className="text-white font-bold text-lg">{varianceData.powder.planned.toLocaleString()} kg</div>
              </div>
              <div className="bg-[#121212] p-4 rounded border border-[#333]">
                <div className="text-gray-400 text-xs">Actual Powder</div>
                <div className="text-white font-bold text-lg">{varianceData.powder.actual.toLocaleString()} kg</div>
              </div>
              <div className="bg-[#121212] p-4 rounded border border-[#333]">
                <div className="text-gray-400 text-xs">Variance</div>
                <div className="text-white font-bold text-lg">
                  {varianceData.powder.variance > 0 ? '+' : ''}{varianceData.powder.variance.toLocaleString()} kg ({varianceData.powder.variancePercent > 0 ? '+' : ''}{varianceData.powder.variancePercent}%)
                </div>
              </div>
              <div className="bg-[#121212] p-4 rounded border border-[#333]">
                <div className="text-gray-400 text-xs">Actual Yield</div>
                <div className="text-white font-bold text-lg">{varianceData.powder.actualYieldPercent?.toFixed(2) || '—'}%</div>
              </div>
            </div>

            {/* Raw Material Variance Table */}
            <div className="mb-6">
              <h4 className="text-xs font-bold text-gray-400 uppercase mb-3">🧪 Raw Material Variance (Qty + Cost)</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b-2 border-primary text-primary text-xs uppercase tracking-wider">
                      <th className="p-3">🧪 Ingredient</th>
                      <th className="p-3">📋 Planned (kg)</th>
                      <th className="p-3">✅ Actual (kg)</th>
                      <th className="p-3">📊 Var (kg)</th>
                      <th className="p-3">📈 Var %</th>
                      <th className="p-3">💰 Planned Cost</th>
                      <th className="p-3">💰 Actual Cost</th>
                      <th className="p-3">💰 Cost Var</th>
                      <th className="p-3">📈 Cost Var %</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#333]">
                    {varianceData.rawMaterialVariance.map((r, i) => (
                      <tr key={i} className="hover:bg-white/5">
                        <td className="p-3 text-white">{r.itemName}</td>
                        <td className="p-3 text-gray-400 mono">{Number(r.plannedQty).toLocaleString()}</td>
                        <td className="p-3 text-white mono">{Number(r.actualQty).toLocaleString()}</td>
                        <td className="p-3 text-white mono">{r.variance > 0 ? '+' : ''}{Number(r.variance).toLocaleString()}</td>
                        <td className="p-3 text-white mono">{r.variancePercent > 0 ? '+' : ''}{r.variancePercent}%</td>
                        <td className="p-3 text-gray-400 mono">{Number(r.plannedCost).toLocaleString()}</td>
                        <td className="p-3 text-white mono">{Number(r.actualCost).toLocaleString()}</td>
                        <td className="p-3 text-white mono">{r.costVariance > 0 ? '+' : ''}{Number(r.costVariance).toLocaleString()}</td>
                        <td className="p-3 text-white mono">{r.costVariancePercent > 0 ? '+' : ''}{r.costVariancePercent}%</td>
                        <td className="p-3"><span className={`px-2 py-0.5 rounded text-xs ${r.status === 'OK' ? 'bg-status-success/20 text-status-success' : r.status === 'WARNING' ? 'bg-status-warning/20 text-status-warning' : 'bg-status-danger/20 text-status-danger'}`}>{r.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Packing Variance Table */}
            <div className="mb-6">
              <h4 className="text-xs font-bold text-gray-400 uppercase mb-3">📦 Packing Variance (Qty + Cost)</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b-2 border-primary text-primary text-xs uppercase tracking-wider">
                      <th className="p-3">📦 SKU</th>
                      <th className="p-3">📋 Planned Cartons</th>
                      <th className="p-3">✅ Actual Cartons</th>
                      <th className="p-3">📊 Var</th>
                      <th className="p-3">📈 Var %</th>
                      <th className="p-3">💰 Planned Cost</th>
                      <th className="p-3">💰 Actual Cost</th>
                      <th className="p-3">💰 Cost Var</th>
                      <th className="p-3">📈 Cost Var %</th>
                      <th className="p-3">💰 Planned Rev</th>
                      <th className="p-3">💰 Actual Rev</th>
                      <th className="p-3">💰 Rev Var</th>
                      <th className="p-3">📈 Rev Var %</th>
                      <th className="p-3">💰 Profit Var</th>
                      <th className="p-3">Margin Var</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#333]">
                    {varianceData.packing ? Object.entries(varianceData.packing).map(([sku, r]) => (
                      <tr key={sku} className="hover:bg-white/5">
                        <td className="p-3 text-white font-bold">{sku}g</td>
                        <td className="p-3 text-gray-400 mono">{Number(r.plannedCartons).toLocaleString()}</td>
                        <td className="p-3 text-white mono">{Number(r.actualCartons).toLocaleString()}</td>
                        <td className="p-3 text-white mono">{r.variance > 0 ? '+' : ''}{Number(r.variance).toLocaleString()}</td>
                        <td className="p-3 text-white mono">{r.variancePercent > 0 ? '+' : ''}{r.variancePercent}%</td>
                        <td className="p-3 text-gray-400 mono">{Number(r.plannedCost).toLocaleString()}</td>
                        <td className="p-3 text-white mono">{Number(r.actualCost).toLocaleString()}</td>
                        <td className="p-3 text-white mono">{r.costVariance > 0 ? '+' : ''}{Number(r.costVariance).toLocaleString()}</td>
                        <td className="p-3 text-white mono">{r.costVariancePercent > 0 ? '+' : ''}{r.costVariancePercent}%</td>
                        <td className="p-3 text-gray-400 mono">{Number(r.plannedRevenue || 0).toLocaleString()}</td>
                        <td className="p-3 text-white mono">{Number(r.actualRevenue || 0).toLocaleString()}</td>
                        <td className="p-3 text-white mono">{r.revenueVariance > 0 ? '+' : ''}{Number(r.revenueVariance || 0).toLocaleString()}</td>
                        <td className="p-3 text-white mono">{r.revenueVariancePercent > 0 ? '+' : ''}{r.revenueVariancePercent}%</td>
                        <td className="p-3 text-white mono">{r.profitVariance > 0 ? '+' : ''}{Number(r.profitVariance || 0).toLocaleString()}</td>
                        <td className="p-3 text-white mono">{r.marginVariance > 0 ? '+' : ''}{r.marginVariance}%</td>
                        <td className="p-3"><span className={`px-2 py-0.5 rounded text-xs ${r.status === 'OK' ? 'bg-status-success/20 text-status-success' : r.status === 'WARNING' ? 'bg-status-warning/20 text-status-warning' : 'bg-status-danger/20 text-status-danger'}`}>{r.status}</span></td>
                      </tr>
                    )) : (
                      <tr><td colSpan="16" className="p-6 text-center text-gray-500">No packing variance data</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Cost Summary Cards */}
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="bg-[#121212] p-4 rounded border border-[#333]">
                <h5 className="text-xs font-bold text-gray-400 uppercase mb-2">🧪 Raw Material Cost</h5>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between"><span className="text-gray-400">Planned</span><span className="text-white font-bold">{Number(varianceData.cost.ingredient.planned).toLocaleString()}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Actual</span><span className="text-white font-bold">{Number(varianceData.cost.ingredient.actual).toLocaleString()}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Variance</span><span className={`text-white font-bold ${varianceData.cost.ingredient.variance > 0 ? 'text-status-danger' : 'text-status-success'}`}>{varianceData.cost.ingredient.variance > 0 ? '+' : ''}{Number(varianceData.cost.ingredient.variance).toLocaleString()} ({varianceData.cost.ingredient.variancePercent > 0 ? '+' : ''}{varianceData.cost.ingredient.variancePercent}%)</span></div>
                </div>
              </div>
              <div className="bg-[#121212] p-4 rounded border border-[#333]">
                <h5 className="text-xs font-bold text-gray-400 uppercase mb-2">📦 Packing Cost</h5>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between"><span className="text-gray-400">Planned</span><span className="text-white font-bold">{Number(varianceData.cost.carton.planned).toLocaleString()}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Actual</span><span className="text-white font-bold">{Number(varianceData.cost.carton.actual).toLocaleString()}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Variance</span><span className={`text-white font-bold ${varianceData.cost.carton.variance > 0 ? 'text-status-danger' : 'text-status-success'}`}>{varianceData.cost.carton.variance > 0 ? '+' : ''}{Number(varianceData.cost.carton.variance).toLocaleString()} ({varianceData.cost.carton.variancePercent > 0 ? '+' : ''}{varianceData.cost.carton.variancePercent}%)</span></div>
                </div>
              </div>
              <div className="bg-[#121212] p-4 rounded border border-[#333]">
                <h5 className="text-xs font-bold text-gray-400 uppercase mb-2">⚖️ Cost per kg Output</h5>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between"><span className="text-gray-400">Planned</span><span className="text-white font-bold">{Number(varianceData.cost.costPerKg.planned).toLocaleString()}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Actual</span><span className="text-white font-bold">{Number(varianceData.cost.costPerKg.actual).toLocaleString()}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Variance</span><span className={`text-white font-bold ${varianceData.cost.costPerKg.variance > 0 ? 'text-status-danger' : 'text-status-success'}`}>{varianceData.cost.costPerKg.variance > 0 ? '+' : ''}{Number(varianceData.cost.costPerKg.variance).toLocaleString()} ({varianceData.cost.costPerKg.variancePercent > 0 ? '+' : ''}{varianceData.cost.costPerKg.variancePercent}%)</span></div>
                </div>
              </div>
            </div>

            {/* Revenue / Profit / Margin Breakdown */}
            {varianceData.revenue && varianceData.profit && varianceData.margin && (
              <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
                  <div className="text-xs text-gray-400 uppercase mb-3">Revenue</div>
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div><span className="text-gray-400">Planned</span> <div className="text-white font-bold">{Number(varianceData.revenue.planned).toLocaleString()}</div></div>
                    <div><span className="text-gray-400">Actual</span> <div className="text-white font-bold">{Number(varianceData.revenue.actual).toLocaleString()}</div></div>
                    <div><span className="text-gray-400">Variance</span> <div className="text-white font-bold {varianceColor(varianceData.revenue.variance)}">{varianceData.revenue.variance > 0 ? '+' : ''}{Number(varianceData.revenue.variance).toLocaleString()} ({varianceData.revenue.variancePercent > 0 ? '+' : ''}{varianceData.revenue.variancePercent}%)</div></div>
                  </div>
                </div>
                <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
                  <div className="text-xs text-gray-400 uppercase mb-3">Profit</div>
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div><span className="text-gray-400">Planned</span> <div className="text-white font-bold">{Number(varianceData.profit.planned).toLocaleString()}</div></div>
                    <div><span className="text-gray-400">Actual</span> <div className="text-white font-bold">{Number(varianceData.profit.actual).toLocaleString()}</div></div>
                    <div><span className="text-gray-400">Variance</span> <div className="text-white font-bold {varianceColor(varianceData.profit.variance)}">{varianceData.profit.variance > 0 ? '+' : ''}{Number(varianceData.profit.variance).toLocaleString()} ({varianceData.profit.variancePercent > 0 ? '+' : ''}{varianceData.profit.variancePercent}%)</div></div>
                  </div>
                </div>
                <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
                  <div className="text-xs text-gray-400 uppercase mb-3">Margin %</div>
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div><span className="text-gray-400">Planned</span> <div className="text-white font-bold">{varianceData.margin.plannedPercent}%</div></div>
                    <div><span className="text-gray-400">Actual</span> <div className="text-white font-bold">{varianceData.margin.actualPercent}%</div></div>
                    <div><span className="text-gray-400">Variance</span> <div className="text-white font-bold {varianceColor(varianceData.margin.variance)}">{varianceData.margin.variance > 0 ? '+' : ''}{varianceData.margin.variance}%</div></div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-4 border-t border-[#333]">
              <button onClick={() => { setVarianceOpen(false); setVarianceOrder(null); setVarianceData(null); }} className="px-4 py-2 rounded bg-[#333] text-white hover:bg-[#555]">Close</button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}