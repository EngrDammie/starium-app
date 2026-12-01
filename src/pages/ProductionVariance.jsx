// src/pages/ProductionVariance.jsx
//
// Production Variance — Plan vs Actual for raw materials, packing, and costs.

import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import { subscribeToProductionOrders, getProductionOrder, calculateProductionVariance, getPackingActuals } from '../services/productionOperations';
import Layout from '../components/Layout';
import { IngredientVarianceChart, MarginBreakdownChart, PackingVarianceChart } from '../components/VarianceCharts';
import useVarianceExport from '../hooks/useVarianceExport';

export default function ProductionVariance() {
  const { currentUser } = useAuth();
  const { config } = useConfig();
  const [orders, setOrders] = useState([]);
  const [selectedOrderNumber, setSelectedOrderNumber] = useState('');
  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState(null);
  const [variance, setVariance] = useState(null);
  const [toast, setToast] = useState({ show: false, message: '', isError: false });
  const { exportToCSV, exportToPDF } = useVarianceExport();

  useEffect(() => {
    const unsub = subscribeToProductionOrders((o) => {
      setOrders(o.filter(ord => ord.status === 'COMPLETED'));
      setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!selectedOrderNumber) {
      setOrder(null);
      setVariance(null);
      return;
    }
    const loadData = async () => {
      const ord = await getProductionOrder(selectedOrderNumber);
      const packingActuals = await getPackingActuals(selectedOrderNumber);
      setOrder(ord);
      if (ord) {
        const v = await calculateProductionVariance(ord, packingActuals);
        setVariance(v);
      }
    };
    loadData();
  }, [selectedOrderNumber]);

  const showToast = (msg, isError) => {
    setToast({ show: true, message: msg, isError });
    setTimeout(() => setToast({ show: false, message: '', isError: false }), 3000);
  };

  const formatQty = (val) => Number(val).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const formatCurrency = (val) => Number(val).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  const statusBadge = (status) => {
    const colors = {
      OK: 'bg-status-success/20 text-status-success',
      WARNING: 'bg-status-warning/20 text-status-warning',
      CRITICAL: 'bg-status-danger/20 text-status-danger'
    };
    return <span className={`px-2 py-0.5 rounded text-xs ${colors[status] || 'bg-[#333] text-gray-400'}`}>{status}</span>;
  };

  const varianceColor = (val) => {
    if (val > 0) return 'text-status-danger';
    if (val < 0) return 'text-status-success';
    return 'text-white';
  };

  return (
    <Layout title="📊 Production Variance" subtitle="Planned vs Actual — raw materials, packing, and costs" maxWidth="max-w-7xl">
      <div className="mb-6">
        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-primary">Production Variance</h2>
            <p className="text-gray-400 text-sm">Compare planned vs actual for completed production orders.</p>
          </div>
          <select
            value={selectedOrderNumber}
            onChange={e => setSelectedOrderNumber(e.target.value)}
            className="w-full sm:w-64 p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary"
            disabled={loading}
          >
            <option value="">Select Completed Order</option>
            {orders.map(o => (
              <option key={o.orderNumber} value={o.orderNumber}>
                {o.orderNumber} — {o.bomName} v{o.bomVersion}
              </option>
            ))}
          </select>
        </div>
      </div>

      {toast.show && (
        <div className={`mb-4 p-3 rounded-lg text-sm font-bold ${toast.isError ? 'bg-status-danger/20 text-status-danger' : 'bg-status-success/20 text-status-success'}`}>
          {toast.message}
        </div>
      )}

      {loading && <div className="text-center text-gray-400 py-8">Loading orders...</div>}

      {!loading && !selectedOrderNumber && (
        <div className="text-center text-gray-400 py-8">
          Select a completed production order to view variance analysis.
        </div>
      )}

      {order && variance && (
        <>
          {/* Order Header */}
          <div className="mb-6 p-4 bg-[#121212] border border-[#333] rounded-xl">
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">{order.orderNumber}</h3>
                <div className="text-sm text-gray-400">{order.bomName} v{order.bomVersion}</div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
                <div><span className="text-gray-400">Planned Powder</span> <div className="text-white font-bold">{formatQty(order.plannedPowderKg)} kg</div></div>
                <div><span className="text-gray-400">Actual Powder</span> <div className="text-white font-bold">{formatQty(order.actualPowderKg)} kg</div></div>
                <div><span className="text-gray-400">Yield</span> <div className="text-white font-bold">{variance.powder.actualYieldPercent}%</div></div>
                <div><span className="text-gray-400">Output Lot</span> <div className="text-white font-bold mono text-xs">{order.outputLotId}</div></div>
                <div><span className="text-gray-400">Completed</span> <div className="text-white font-bold">{order.actualEndDate ? new Date(order.actualEndDate.seconds * 1000).toLocaleDateString() : '—'}</div></div>
              </div>
            </div>
          </div>

          {/* Export Buttons */}
          <div className="mb-6 flex flex-wrap gap-2">
            <button onClick={() => exportToCSV(variance, order)} className="bg-primary/20 text-primary px-4 py-2 rounded hover:bg-primary hover:text-white text-sm font-bold flex items-center gap-2">
              📊 Export CSV
            </button>
            <button onClick={() => exportToPDF(variance, order)} className="bg-warning/20 text-warning px-4 py-2 rounded hover:bg-warning hover:text-white text-sm font-bold flex items-center gap-2">
              📄 Export PDF
            </button>
          </div>

          {/* Charts */}
          <div className="mb-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <IngredientVarianceChart data={variance.rawMaterialVariance} />
            <MarginBreakdownChart variance={variance} />
          </div>
          <div className="mb-8">
            <PackingVarianceChart variance={variance} />
          </div>

          {/* Powder Output Variance */}
          <div className="mb-8">
            <h4 className="text-sm font-bold text-gray-400 uppercase mb-3 flex items-center gap-2">🏭 Powder Output Variance</h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
                <div className="text-xs text-gray-400 uppercase">Planned (kg)</div>
                <div className="text-2xl font-bold text-white">{formatQty(variance.powder.planned)}</div>
              </div>
              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
                <div className="text-xs text-gray-400 uppercase">Actual (kg)</div>
                <div className="text-2xl font-bold text-white">{formatQty(variance.powder.actual)}</div>
              </div>
              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
                <div className="text-xs text-gray-400 uppercase">Variance (kg)</div>
                <div className="text-2xl font-bold {varianceColor(variance.powder.variance)}">{variance.powder.variance > 0 ? '+' : ''}{formatQty(variance.powder.variance)}</div>
              </div>
              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
                <div className="text-xs text-gray-400 uppercase">Variance %</div>
                <div className="text-2xl font-bold {varianceColor(variance.powder.variancePercent)}">{variance.powder.variancePercent > 0 ? '+' : ''}{variance.powder.variancePercent}%</div>
              </div>
            </div>
          </div>

          {/* Raw Material Variance */}
          <div className="mb-8">
            <h4 className="text-sm font-bold text-gray-400 uppercase mb-3 flex items-center gap-2">🧪 Raw Material Variance (Qty + Cost)</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b-2 border-primary text-primary text-xs uppercase tracking-wider">
                    <th className="p-3">🧪 Ingredient</th>
                    <th className="p-3">📋 Planned (kg)</th>
                    <th className="p-3">✅ Actual (kg)</th>
                    <th className="p-3">📊 Variance (kg)</th>
                    <th className="p-3">📈 Variance %</th>
                    <th className="p-3">⚠️ Qty Status</th>
                    <th className="p-3">💰 Planned Cost (₦)</th>
                    <th className="p-3">💰 Actual Cost (₦)</th>
                    <th className="p-3">💰 Cost Variance (₦)</th>
                    <th className="p-3">📈 Cost Variance %</th>
                    <th className="p-3">⚠️ Cost Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#333]">
                  {variance.rawMaterialVariance.map((r) => (
                    <tr key={r.itemId} className="hover:bg-white/5">
                      <td className="p-3 text-white">{r.itemName}</td>
                      <td className="p-3 text-gray-400 mono">{formatQty(r.plannedQty)}</td>
                      <td className="p-3 text-white mono">{formatQty(r.actualQty)}</td>
                      <td className="p-3 text-white mono {varianceColor(r.variance)}">{r.variance > 0 ? '+' : ''}{formatQty(r.variance)}</td>
                      <td className="p-3 text-white mono {varianceColor(r.variancePercent)}">{r.variancePercent > 0 ? '+' : ''}{r.variancePercent}%</td>
                      <td className="p-3">{statusBadge(r.status)}</td>
                      <td className="p-3 text-gray-400 mono">{formatCurrency(r.plannedCost)}</td>
                      <td className="p-3 text-white mono">{formatCurrency(r.actualCost)}</td>
                      <td className="p-3 text-white mono {varianceColor(r.costVariance)}">{r.costVariance > 0 ? '+' : ''}{formatCurrency(r.costVariance)}</td>
                      <td className="p-3 text-white mono {varianceColor(r.costVariancePercent)}">{r.costVariancePercent > 0 ? '+' : ''}{r.costVariancePercent}%</td>
                      <td className="p-3">{statusBadge(Math.abs(r.costVariancePercent) > 5 ? 'CRITICAL' : Math.abs(r.costVariancePercent) > 2 ? 'WARNING' : 'OK')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Packing Variance (Qty + Cost) */}
          <div className="mb-8">
            <h4 className="text-sm font-bold text-gray-400 uppercase mb-3 flex items-center gap-2">📦 Packing Variance (Qty + Cost)</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b-2 border-primary text-primary text-xs uppercase tracking-wider">
                    <th className="p-3">📦 SKU</th>
                    <th className="p-3">📋 Planned Cartons</th>
                    <th className="p-3">✅ Actual Cartons</th>
                    <th className="p-3">📊 Variance</th>
                    <th className="p-3">📈 Variance %</th>
                    <th className="p-3">⚠️ Qty Status</th>
                    <th className="p-3">💰 Planned Cost (₦)</th>
                    <th className="p-3">💰 Actual Cost (₦)</th>
                    <th className="p-3">💰 Cost Variance (₦)</th>
                    <th className="p-3">📈 Cost Variance %</th>
                    <th className="p-3">⚠️ Cost Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#333]">
                  {Object.entries(variance.packing).map(([sku, r]) => (
                    <tr key={sku} className="hover:bg-white/5">
                      <td className="p-3 text-status-warning font-bold">{sku}g</td>
                      <td className="p-3 text-gray-400 mono">{r.plannedCartons.toLocaleString()}</td>
                      <td className="p-3 text-white mono">{r.actualCartons.toLocaleString()}</td>
                      <td className="p-3 text-white mono {varianceColor(r.variance)}">{r.variance > 0 ? '+' : ''}{r.variance.toLocaleString()}</td>
                      <td className="p-3 text-white mono {varianceColor(r.variancePercent)}">{r.variancePercent > 0 ? '+' : ''}{r.variancePercent}%</td>
                      <td className="p-3">{statusBadge(r.status)}</td>
                      <td className="p-3 text-gray-400 mono">{formatCurrency(r.plannedCost)}</td>
                      <td className="p-3 text-white mono">{formatCurrency(r.actualCost)}</td>
                      <td className="p-3 text-white mono {varianceColor(r.costVariance)}">{r.costVariance > 0 ? '+' : ''}{formatCurrency(r.costVariance)}</td>
                      <td className="p-3 text-white mono {varianceColor(r.costVariancePercent)}">{r.costVariancePercent > 0 ? '+' : ''}{r.costVariancePercent}%</td>
                      <td className="p-3">{statusBadge(Math.abs(r.costVariancePercent) > 5 ? 'CRITICAL' : Math.abs(r.costVariancePercent) > 2 ? 'WARNING' : 'OK')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Cost Summary */}
          <div className="mb-8">
            <h4 className="text-sm font-bold text-gray-400 uppercase mb-3 flex items-center gap-2">💰 Total Cost Variance Summary</h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
                <div className="text-xs text-gray-400 uppercase">Planned Total Cost</div>
                <div className="text-2xl font-bold text-white">{formatCurrency(variance.cost.total.planned)}</div>
              </div>
              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
                <div className="text-xs text-gray-400 uppercase">Actual Total Cost</div>
                <div className="text-2xl font-bold text-white">{formatCurrency(variance.cost.total.actual)}</div>
              </div>
              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
                <div className="text-xs text-gray-400 uppercase">Cost Variance</div>
                <div className="text-2xl font-bold {varianceColor(variance.cost.total.variance)}">{variance.cost.total.variance > 0 ? '+' : ''}{formatCurrency(variance.cost.total.variance)}</div>
              </div>
              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
                <div className="text-xs text-gray-400 uppercase">Cost Variance %</div>
                <div className="text-2xl font-bold {varianceColor(variance.cost.total.variancePercent)}">{variance.cost.total.variancePercent > 0 ? '+' : ''}{variance.cost.total.variancePercent}%</div>
              </div>
            </div>

            {/* Breakdown */}
            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
                <div className="text-xs text-gray-400 uppercase mb-3">Raw Material Cost</div>
                <div className="grid grid-cols-3 gap-2 text-sm">
                  <div><span className="text-gray-400">Planned</span> <div className="text-white font-bold">{formatCurrency(variance.cost.ingredient.planned)}</div></div>
                  <div><span className="text-gray-400">Actual</span> <div className="text-white font-bold">{formatCurrency(variance.cost.ingredient.actual)}</div></div>
                  <div><span className="text-gray-400">Variance</span> <div className="text-white font-bold {varianceColor(variance.cost.ingredient.variance)}">{variance.cost.ingredient.variance > 0 ? '+' : ''}{formatCurrency(variance.cost.ingredient.variance)} ({variance.cost.ingredient.variancePercent > 0 ? '+' : ''}{variance.cost.ingredient.variancePercent}%)</div></div>
                </div>
              </div>
              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
                <div className="text-xs text-gray-400 uppercase mb-3">Carton Cost</div>
                <div className="grid grid-cols-3 gap-2 text-sm">
                  <div><span className="text-gray-400">Planned</span> <div className="text-white font-bold">{formatCurrency(variance.cost.carton.planned)}</div></div>
                  <div><span className="text-gray-400">Actual</span> <div className="text-white font-bold">{formatCurrency(variance.cost.carton.actual)}</div></div>
                  <div><span className="text-gray-400">Variance</span> <div className="text-white font-bold {varianceColor(variance.cost.carton.variance)}">{variance.cost.carton.variance > 0 ? '+' : ''}{formatCurrency(variance.cost.carton.variance)} ({variance.cost.carton.variancePercent > 0 ? '+' : ''}{variance.cost.carton.variancePercent}%)</div></div>
                </div>
              </div>
              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
                <div className="text-xs text-gray-400 uppercase mb-3">Revenue</div>
                <div className="grid grid-cols-3 gap-2 text-sm">
                  <div><span className="text-gray-400">Planned</span> <div className="text-white font-bold">{formatCurrency(variance.revenue?.planned || 0)}</div></div>
                  <div><span className="text-gray-400">Actual</span> <div className="text-white font-bold">{formatCurrency(variance.revenue?.actual || 0)}</div></div>
                  <div><span className="text-gray-400">Variance</span> <div className="text-white font-bold {varianceColor(variance.revenue?.variance || 0)}">{variance.revenue?.variance > 0 ? '+' : ''}{formatCurrency(variance.revenue?.variance || 0)} ({variance.revenue?.variancePercent > 0 ? '+' : ''}{variance.revenue?.variancePercent}%)</div></div>
                </div>
              </div>
              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
                <div className="text-xs text-gray-400 uppercase mb-3">Profit</div>
                <div className="grid grid-cols-3 gap-2 text-sm">
                  <div><span className="text-gray-400">Planned</span> <div className="text-white font-bold">{formatCurrency(variance.profit?.planned || 0)}</div></div>
                  <div><span className="text-gray-400">Actual</span> <div className="text-white font-bold">{formatCurrency(variance.profit?.actual || 0)}</div></div>
                  <div><span className="text-gray-400">Variance</span> <div className="text-white font-bold {varianceColor(variance.profit?.variance || 0)}">{variance.profit?.variance > 0 ? '+' : ''}{formatCurrency(variance.profit?.variance || 0)} ({variance.profit?.variancePercent > 0 ? '+' : ''}{variance.profit?.variancePercent}%)</div></div>
                </div>
              </div>
              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333] md:col-span-2">
                <div className="text-xs text-gray-400 uppercase mb-3">Margin %</div>
                <div className="grid grid-cols-3 gap-2 text-sm">
                  <div><span className="text-gray-400">Planned</span> <div className="text-white font-bold">{variance.margin?.plannedPercent || 0}%</div></div>
                  <div><span className="text-gray-400">Actual</span> <div className="text-white font-bold">{variance.margin?.actualPercent || 0}%</div></div>
                  <div><span className="text-gray-400">Variance</span> <div className="text-white font-bold {varianceColor(variance.margin?.variance || 0)}">{variance.margin?.variance > 0 ? '+' : ''}{variance.margin?.variance}%</div></div>
                </div>
              </div>
              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333] md:col-span-2">
                <div className="text-xs text-gray-400 uppercase mb-3">Cost per kg Output</div>
                <div className="grid grid-cols-3 gap-2 text-sm">
                  <div><span className="text-gray-400">Planned</span> <div className="text-white font-bold">{formatCurrency(variance.cost.costPerKg.planned)}</div></div>
                  <div><span className="text-gray-400">Actual</span> <div className="text-white font-bold">{formatCurrency(variance.cost.costPerKg.actual)}</div></div>
                  <div><span className="text-gray-400">Variance</span> <div className="text-white font-bold {varianceColor(variance.cost.costPerKg.variance)}">{variance.cost.costPerKg.variance > 0 ? '+' : ''}{formatCurrency(variance.cost.costPerKg.variance)} ({variance.cost.costPerKg.variancePercent > 0 ? '+' : ''}{variance.cost.costPerKg.variancePercent}%)</div></div>
                </div>
              </div>
            </div>
          </div>

          {/* Variance Thresholds */}
          <div className="mt-8 p-4 bg-[#121212] border border-[#333] rounded-xl">
            <h5 className="text-xs font-bold text-gray-400 uppercase mb-3">Variance Thresholds</h5>
            <div className="text-sm text-gray-300 space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded bg-status-success/20 text-status-success flex items-center justify-center text-xs">✓</span>
                <span>OK: less than 2% variance</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded bg-status-warning/20 text-status-warning flex items-center justify-center text-xs">⚠</span>
                <span>WARNING: 2% – 5% variance</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded bg-status-danger/20 text-status-danger flex items-center justify-center text-xs">✗</span>
                <span>CRITICAL: greater than 5% variance</span>
              </div>
              <p className="text-xs text-gray-500 mt-4">Threshold (5%) is configurable in System Config → Approval Chains.</p>
            </div>
          </div>
        </>
      )}
    </Layout>
  );
}