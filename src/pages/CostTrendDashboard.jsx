// src/pages/CostTrendDashboard.jsx
//
// Cost Trend Dashboard — historical cost tracking per BOM, per ingredient, per SKU.

import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import { subscribeToProductionOrders, getPackingActuals, calculateProductionVariance } from '../services/productionOperations';
import Layout from '../components/Layout';

export default function CostTrendDashboard() {
  const { currentUser, systemRole, departmentRoles, actionRoles } = useAuth();
  const { config } = useConfig();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState('30d'); // 7d, 30d, 90d, all
  const [viewMode, setViewMode] = useState('bom'); // bom, ingredient, sku
  const [varianceCache, setVarianceCache] = useState({});

  // Filter orders by time range
  const filteredOrders = useMemo(() => {
    const now = Date.now();
    const ranges = {
      '7d': 7 * 24 * 60 * 60 * 1000,
      '30d': 30 * 24 * 60 * 60 * 1000,
      '90d': 90 * 24 * 60 * 60 * 1000,
      'all': Infinity
    };
    const cutoff = now - ranges[timeRange];
    return orders.filter(o => {
      if (!o.createdAt) return false;
      const created = o.createdAt.seconds ? o.createdAt.seconds * 1000 : new Date(o.createdAt).getTime();
      return created >= cutoff && o.status === 'COMPLETED';
    });
  }, [orders, timeRange]);

  // Calculate variance for completed orders on-the-fly
  useEffect(() => {
    const completedOrders = filteredOrders.filter(o => o.status === 'COMPLETED');
    if (completedOrders.length === 0) return;

    const computeVariance = async () => {
      const cache = {};
      for (const o of completedOrders) {
        try {
          const packingActuals = await getPackingActuals(o.orderNumber);
          const variance = await calculateProductionVariance(o, packingActuals);
          cache[o.orderNumber] = variance;
        } catch (e) {
          console.warn('Variance calc failed for', o.orderNumber, e);
        }
      }
      setVarianceCache(cache);
    };
    computeVariance();
  }, [filteredOrders]);

  // Aggregate by BOM
  const bomTrends = useMemo(() => {
    const agg = {};
    for (const o of filteredOrders) {
      const v = varianceCache[o.orderNumber] || {};
      const key = `${o.bomId}-v${o.bomVersion}`;
      if (!agg[key]) {
        agg[key] = {
          bomId: o.bomId,
          bomName: o.bomName,
          version: o.bomVersion,
          count: 0,
          totalPlannedCost: 0,
          totalActualCost: 0,
          totalPlannedRevenue: 0,
          totalActualRevenue: 0,
          totalProfit: 0,
          avgCostPerKg: 0,
          avgMarginPercent: 0,
          avgYieldPercent: 0
        };
      }
      const cost = v.cost || {};
      const rev = v.revenue || {};
      const prof = v.profit || {};
      const margin = v.margin || {};
      const pow = v.powder || {};
      agg[key].count++;
      agg[key].totalPlannedCost += cost.total?.planned || 0;
      agg[key].totalActualCost += cost.total?.actual || 0;
      agg[key].totalPlannedRevenue += rev.planned || 0;
      agg[key].totalActualRevenue += rev.actual || 0;
      agg[key].totalProfit += prof.actual || 0;
      agg[key].avgCostPerKg += cost.costPerKg?.actual || 0;
      agg[key].avgMarginPercent += margin.actualPercent || 0;
      agg[key].avgYieldPercent += pow.actualYieldPercent || 0;
    }
    // Calculate averages
    for (const key of Object.keys(agg)) {
      const a = agg[key];
      if (a.count > 0) {
        a.avgCostPerKg = a.avgCostPerKg / a.count;
        a.avgMarginPercent = a.avgMarginPercent / a.count;
        a.avgYieldPercent = a.avgYieldPercent / a.count;
        a.avgTotalCost = a.totalActualCost / a.count;
        a.avgTotalRevenue = a.totalActualRevenue / a.count;
        a.avgProfit = a.totalProfit / a.count;
        a.marginPercent = a.totalActualRevenue > 0 ? (a.totalProfit / a.totalActualRevenue * 100) : 0;
      }
    }
    return Object.values(agg).sort((a, b) => b.count - a.count);
  }, [filteredOrders, varianceCache]);

  // Aggregate by Ingredient
  const ingredientTrends = useMemo(() => {
    const agg = {};
    for (const o of filteredOrders) {
      const v = varianceCache[o.orderNumber] || {};
      const rm = v.rawMaterialVariance || [];
      for (const r of rm) {
        const key = r.itemId;
        if (!agg[key]) {
          agg[key] = {
            itemId: r.itemId,
            itemName: r.itemName,
            count: 0,
            totalPlannedQty: 0,
            totalActualQty: 0,
            totalPlannedCost: 0,
            totalActualCost: 0,
            avgCostPerKg: 0,
            avgVariancePercent: 0
          };
        }
        agg[key].count++;
        agg[key].totalPlannedQty += r.plannedQty || 0;
        agg[key].totalActualQty += r.actualQty || 0;
        agg[key].totalPlannedCost += r.plannedCost || 0;
        agg[key].totalActualCost += r.actualCost || 0;
        agg[key].avgCostPerKg += r.actualCost / (r.actualQty || 1);
        agg[key].avgVariancePercent += r.variancePercent || 0;
      }
    }
    for (const key of Object.keys(agg)) {
      const a = agg[key];
      if (a.count > 0) {
        a.avgCostPerKg = a.avgCostPerKg / a.count;
        a.avgVariancePercent = a.avgVariancePercent / a.count;
        a.avgPlannedCost = a.totalPlannedCost / a.count;
        a.avgActualCost = a.totalActualCost / a.count;
      }
    }
    return Object.values(agg).sort((a, b) => b.totalActualCost - a.totalActualCost);
  }, [filteredOrders, varianceCache]);

  // Aggregate by SKU
  const skuTrends = useMemo(() => {
    const agg = {};
    for (const o of filteredOrders) {
      const v = varianceCache[o.orderNumber] || {};
      const packing = v.packing || {};
      for (const [sku, r] of Object.entries(packing)) {
        if (!agg[sku]) {
          agg[sku] = {
            sku,
            count: 0,
            totalPlannedCartons: 0,
            totalActualCartons: 0,
            totalPlannedCost: 0,
            totalActualCost: 0,
            totalPlannedRevenue: 0,
            totalActualRevenue: 0,
            totalProfit: 0,
            avgMarginPercent: 0
          };
        }
        agg[sku].count++;
        agg[sku].totalPlannedCartons += r.plannedCartons || 0;
        agg[sku].totalActualCartons += r.actualCartons || 0;
        agg[sku].totalPlannedCost += r.plannedCost || 0;
        agg[sku].totalActualCost += r.actualCost || 0;
        agg[sku].totalPlannedRevenue += r.plannedRevenue || 0;
        agg[sku].totalActualRevenue += r.actualRevenue || 0;
        agg[sku].totalProfit += r.actualProfit || 0;
      }
    }
    for (const key of Object.keys(agg)) {
      const a = agg[key];
      if (a.count > 0) {
        a.avgMarginPercent = a.totalActualRevenue > 0 ? (a.totalProfit / a.totalActualRevenue * 100) : 0;
        a.avgCostPerCarton = a.totalActualCost / (a.totalActualCartons || 1);
        a.avgRevenuePerCarton = a.totalActualRevenue / (a.totalActualCartons || 1);
      }
    }
    return Object.values(agg).sort((a, b) => Number(b.sku) - Number(a.sku));
  }, [filteredOrders, varianceCache]);

  useEffect(() => {
    const unsub = subscribeToProductionOrders((data) => {
      setOrders(data);
      setLoading(false);
    }, {});
    return () => unsub();
  }, []);

  const canView = systemRole === 'super_admin' || departmentRoles?.some(r => 
    ['prod_manager', 'qc_manager', 'finance_manager', 'packaging_manager'].includes(r)
  );

  if (!canView) {
    return (
      <Layout title="📈 Cost Trend Dashboard" subtitle="Historical cost tracking per BOM, ingredient, SKU">
        <div className="text-center py-12">
          <div className="text-6xl mb-4">🔒</div>
          <h2 className="text-xl font-bold text-white mb-2">Access Restricted</h2>
          <p className="text-gray-400">Requires Production Manager, QC Manager, Finance Manager, or Packaging Manager role.</p>
        </div>
      </Layout>
    );
  }

  const formatCurrency = (val) => Number(val).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const formatQty = (val) => Number(val).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  return (
    <Layout title="📈 Cost Trend Dashboard" subtitle="Historical cost tracking per BOM, ingredient, SKU" maxWidth="max-w-7xl">
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-primary">Cost Trend Dashboard</h2>
        <div className="flex gap-2">
          <select value={timeRange} onChange={e => setTimeRange(e.target.value)} className="p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary">
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="all">All time</option>
          </select>
          <select value={viewMode} onChange={e => setViewMode(e.target.value)} className="p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary">
            <option value="bom">By BOM/Recipe</option>
            <option value="ingredient">By Ingredient</option>
            <option value="sku">By SKU</option>
          </select>
        </div>
      </div>

      {loading && <div className="text-center text-gray-400 py-8">Loading production orders...</div>}

      {!loading && filteredOrders.length === 0 && (
        <div className="text-center text-gray-400 py-8">
          No completed orders in selected time range.
        </div>
      )}

      {/* Summary Cards */}
      {!loading && filteredOrders.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-[#1a1a1a] border border-[#333] p-4 rounded-xl">
            <div className="text-xs text-gray-400 uppercase">Completed Orders</div>
            <div className="text-3xl font-bold text-white">{filteredOrders.length}</div>
          </div>
          <div className="bg-[#1a1a1a] border border-[#333] p-4 rounded-xl">
            <div className="text-xs text-gray-400 uppercase">Avg Cost/kg</div>
            <div className="text-3xl font-bold text-white">
              {viewMode === 'bom' 
                ? formatCurrency(bomTrends.reduce((s, a) => s + a.avgCostPerKg, 0) / (bomTrends.length || 1))
                : viewMode === 'ingredient'
                  ? formatCurrency(ingredientTrends.reduce((s, a) => s + a.avgCostPerKg, 0) / (ingredientTrends.length || 1))
                  : formatCurrency(skuTrends.reduce((s, a) => s + a.avgCostPerCarton, 0) / (skuTrends.length || 1))
              }
            </div>
          </div>
          <div className="bg-[#1a1a1a] border border-[#333] p-4 rounded-xl">
            <div className="text-xs text-gray-400 uppercase">Avg Margin %</div>
            <div className="text-3xl font-bold text-white">
              {viewMode === 'bom' 
                ? (bomTrends.reduce((s, a) => s + a.marginPercent, 0) / (bomTrends.length || 1)).toFixed(1) + '%'
                : viewMode === 'ingredient'
                  ? '—'
                  : (skuTrends.reduce((s, a) => s + a.avgMarginPercent, 0) / (skuTrends.length || 1)).toFixed(1) + '%'
              }
            </div>
          </div>
          <div className="bg-[#1a1a1a] border border-[#333] p-4 rounded-xl">
            <div className="text-xs text-gray-400 uppercase">Total Revenue</div>
            <div className="text-3xl font-bold text-white">
              {viewMode === 'bom' 
                ? formatCurrency(bomTrends.reduce((s, a) => s + a.totalActualRevenue, 0))
                : viewMode === 'ingredient'
                  ? '—'
                  : formatCurrency(skuTrends.reduce((s, a) => s + a.totalActualRevenue, 0))
              }
            </div>
          </div>
        </div>
      )}

      {/* BOM Trends Table */}
      {viewMode === 'bom' && !loading && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-primary text-primary text-xs uppercase tracking-wider">
                <th className="p-3">BOM</th>
                <th className="p-3">Version</th>
                <th className="p-3">Runs</th>
                <th className="p-3">Avg Cost/kg</th>
                <th className="p-3">Avg Margin %</th>
                <th className="p-3">Avg Yield %</th>
                <th className="p-3">Total Revenue</th>
                <th className="p-3">Total Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#333]">
              {bomTrends.map((t, i) => (
                <tr key={i} className="hover:bg-white/5">
                  <td className="p-3 text-white font-bold">{t.bomName}</td>
                  <td className="p-3 text-gray-400">v{t.version}</td>
                  <td className="p-3 text-white">{t.count}</td>
                  <td className="p-3 text-white mono">{formatCurrency(t.avgCostPerKg)}</td>
                  <td className="p-3 text-white mono">{t.marginPercent.toFixed(1)}%</td>
                  <td className="p-3 text-white mono">{t.avgYieldPercent.toFixed(2)}%</td>
                  <td className="p-3 text-white mono">{formatCurrency(t.totalActualRevenue)}</td>
                  <td className="p-3 text-white mono">{formatCurrency(t.totalProfit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Ingredient Trends Table */}
      {viewMode === 'ingredient' && !loading && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-primary text-primary text-xs uppercase tracking-wider">
                <th className="p-3">Ingredient</th>
                <th className="p-3">Runs</th>
                <th className="p-3">Avg Cost/kg</th>
                <th className="p-3">Avg Planned Cost</th>
                <th className="p-3">Avg Actual Cost</th>
                <th className="p-3">Avg Variance %</th>
                <th className="p-3">Total Qty Used</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#333]">
              {ingredientTrends.slice(0, 20).map((t, i) => (
                <tr key={i} className="hover:bg-white/5">
                  <td className="p-3 text-white font-bold">{t.itemName}</td>
                  <td className="p-3 text-white">{t.count}</td>
                  <td className="p-3 text-white mono">{formatCurrency(t.avgCostPerKg)}</td>
                  <td className="p-3 text-gray-400 mono">{formatCurrency(t.avgPlannedCost)}</td>
                  <td className="p-3 text-white mono">{formatCurrency(t.avgActualCost)}</td>
                  <td className="p-3 text-white mono">{t.avgVariancePercent > 0 ? '+' : ''}{t.avgVariancePercent.toFixed(2)}%</td>
                  <td className="p-3 text-white mono">{formatQty(t.totalActualQty)} kg</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* SKU Trends Table */}
      {viewMode === 'sku' && !loading && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-primary text-primary text-xs uppercase tracking-wider">
                <th className="p-3">SKU</th>
                <th className="p-3">Runs</th>
                <th className="p-3">Total Cartons</th>
                <th className="p-3">Avg Cost/Carton</th>
                <th className="p-3">Avg Revenue/Carton</th>
                <th className="p-3">Avg Margin %</th>
                <th className="p-3">Total Revenue</th>
                <th className="p-3">Total Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#333]">
              {skuTrends.map((t, i) => (
                <tr key={i} className="hover:bg-white/5">
                  <td className="p-3 text-white font-bold">{t.sku}g</td>
                  <td className="p-3 text-white">{t.count}</td>
                  <td className="p-3 text-white mono">{formatQty(t.totalActualCartons)}</td>
                  <td className="p-3 text-white mono">{formatCurrency(t.avgCostPerCarton)}</td>
                  <td className="p-3 text-white mono">{formatCurrency(t.avgRevenuePerCarton)}</td>
                  <td className="p-3 text-white mono">{t.avgMarginPercent.toFixed(1)}%</td>
                  <td className="p-3 text-white mono">{formatCurrency(t.totalActualRevenue)}</td>
                  <td className="p-3 text-white mono">{formatCurrency(t.totalProfit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Layout>
  );
}