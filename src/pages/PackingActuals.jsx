// src/pages/PackingActuals.jsx
//
// Packing Actuals — record actual sachets/cartons per shift per SKU for a Production Order.

import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import { subscribeToProductionOrders } from '../services/productionOperations';
import { recordPackingActuals, getPackingActuals } from '../services/productionOperations';
import Layout from '../components/Layout';

const SKU_IDS = ['22', '40', '45', '85', '125', '170', '850'];

export default function PackingActuals() {
  const { currentUser } = useAuth();
  const { config } = useConfig();
  const [orders, setOrders] = useState([]);
  const [selectedOrderNumber, setSelectedOrderNumber] = useState('');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ show: false, message: '', isError: false });
  const [records, setRecords] = useState([]);
  const [saving, setSaving] = useState(false);

  // Load production orders
  useEffect(() => {
    const unsub = subscribeToProductionOrders((o) => {
      setOrders(o.filter(ord => ord.status === 'COMPLETED' || ord.status === 'IN_PROGRESS'));
      setLoading(false);
    });
    return () => unsub();
  }, []);

  // Load packing actuals for selected order
  useEffect(() => {
    if (!selectedOrderNumber) {
      setRecords([]);
      return;
    }
    getPackingActuals(selectedOrderNumber).then(setRecords);
  }, [selectedOrderNumber]);

  const showToast = (msg, isError) => {
    setToast({ show: true, message: msg, isError });
    setTimeout(() => setToast({ show: false, message: '', isError: false }), 3000);
  };

  const selectedOrder = orders.find(o => o.orderNumber === selectedOrderNumber);

  // Get piecesPerCarton from gramSpecs in config
  const gramSpecs = config?.gramSpecs || {};

  // Calculate planned sachets/cartons from order's packingPlan + actual powder kg
  const plannedPacking = useMemo(() => {
    if (!selectedOrder) return {};
    const actualPowder = selectedOrder.actualPowderKg || selectedOrder.plannedPowderKg || 0;
    const plan = selectedOrder.packingPlan || {};
    const result = {};
    for (const gram of SKU_IDS) {
      const pct = plan[gram] || 0;
      if (pct === 0) continue;
      const sachets = Math.round((actualPowder * 1000 / gram) * (pct / 100));
      const piecesPerCarton = gramSpecs[gram]?.piecesPerCarton || 1;
      const cartons = Math.round(sachets / piecesPerCarton);
      result[gram] = { sachets, cartons };
    }
    return result;
  }, [selectedOrder, gramSpecs]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selectedOrderNumber) return showToast('Select a production order first', true);
    if (records.length === 0) return showToast('No records to save', true);

    setSaving(true);
    try {
      const actuals = records.map(r => ({
        sku: r.sku,
        shift: r.shift,
        team: r.team,
        date: r.date,
        plannedSachets: plannedPacking[r.sku]?.sachets || 0,
        actualSachets: r.actualSachets,
        plannedCartons: plannedPacking[r.sku]?.cartons || 0,
        actualCartons: r.actualCartons,
        recordedBy: currentUser?.email
      }));
      await recordPackingActuals(selectedOrderNumber, actuals);
      showToast('Packing actuals saved!', false);
    } catch (err) {
      showToast('Error: ' + err.message, true);
    } finally {
      setSaving(false);
    }
  };

  const addRecord = () => {
    const today = new Date().toISOString().split('T')[0];
    setRecords(prev => [...prev, {
      sku: '22',
      shift: 'DAY',
      team: 'A',
      date: today,
      actualSachets: 0,
      actualCartons: 0
    }]);
  };

  const updateRecord = (index, field, value) => {
    const num = field.includes('Sachets') || field.includes('Cartons') ? (Number(value) || 0) : value;
    setRecords(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: num };
      return next;
    });
  };

  const removeRecord = (index) => {
    setRecords(prev => prev.filter((_, i) => i !== index));
  };

  const varianceClass = (actual, planned) => {
    if (!planned) return '';
    const pct = Math.abs((actual - planned) / planned * 100);
    if (pct > 5) return 'text-status-danger';
    if (pct > 2) return 'text-status-warning';
    return 'text-status-success';
  };

  return (
    <Layout title="📦 Packing Actuals" subtitle="Record actual sachets and cartons per shift" maxWidth="max-w-7xl">
      <div className="mb-6">
        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-primary">Packing Actuals</h2>
            <p className="text-gray-400 text-sm">Enter actual packing numbers per shift per SKU for a completed production order.</p>
          </div>
          <select
            value={selectedOrderNumber}
            onChange={e => setSelectedOrderNumber(e.target.value)}
            className="w-full sm:w-64 p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary"
            disabled={loading}
          >
            <option value="">Select Production Order</option>
            {orders.map(o => (
              <option key={o.orderNumber} value={o.orderNumber}>
                {o.orderNumber} — {o.bomName} v{o.bomVersion} ({o.actualPowderKg || o.plannedPowderKg} kg)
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
          Select a production order to record packing actuals.
        </div>
      )}

      {selectedOrder && (
        <>
          {/* Order Summary */}
          <div className="mb-6 p-4 bg-[#121212] border border-[#333] rounded-xl">
            <h4 className="text-sm font-bold text-gray-400 uppercase mb-3">{selectedOrder.orderNumber} — {selectedOrder.bomName} v{selectedOrder.bomVersion}</h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div><span className="text-gray-400">Actual Powder</span> <div className="text-white font-bold">{selectedOrder.actualPowderKg || selectedOrder.plannedPowderKg} kg</div></div>
              <div><span className="text-gray-400">Yield</span> <div className="text-white font-bold">{selectedOrder.actualYieldPercent || '—'}%</div></div>
              <div><span className="text-gray-400">Output Lot</span> <div className="text-white font-bold mono text-xs">{selectedOrder.outputLotId || '—'}</div></div>
              <div><span className="text-gray-400">Completed</span> <div className="text-white font-bold">{selectedOrder.actualEndDate ? new Date(selectedOrder.actualEndDate.seconds * 1000).toLocaleDateString() : '—'}</div></div>
            </div>
          </div>

          {/* Planned Packing Reference */}
          <div className="mb-6 p-4 bg-[#0a0a0a] border border-primary/30 rounded-xl">
            <h5 className="text-xs font-bold text-gray-400 uppercase mb-3">📋 Planned Packing (from order)</h5>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#333] text-primary text-xs uppercase tracking-wider">
                    <th className="p-2">SKU</th>
                    <th className="p-2 text-right">Planned Sachets</th>
                    <th className="p-2 text-right">Planned Cartons</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#333]">
                  {SKU_IDS.map(gram => {
                    const plan = plannedPacking[gram];
                    if (!plan) return null;
                    return (
                      <tr key={gram} className="hover:bg-white/5">
                        <td className="p-2 text-white font-bold">{gram}g</td>
                        <td className="p-2 text-right text-gray-400 mono">{plan.sachets.toLocaleString()}</td>
                        <td className="p-2 text-right text-gray-400 mono">{plan.cartons.toLocaleString()}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Actuals Entry */}
          <div className="mb-6">
            <div className="flex justify-between items-center mb-3">
              <h4 className="text-sm font-bold text-gray-400 uppercase">✅ Actual Packing Records</h4>
              <button onClick={addRecord} className="bg-primary text-black px-3 py-1 rounded text-xs font-bold hover:bg-primary-dark">➕ Add Record</button>
            </div>
            {records.length === 0 ? (
              <div className="text-center text-gray-500 py-8">No records yet. Click "Add Record" to start.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b-2 border-primary text-primary text-xs uppercase tracking-wider">
                      <th className="p-3">📅 Date</th>
                      <th className="p-3">☀️ Shift</th>
                      <th className="p-3">👥 Team</th>
                      <th className="p-3">📦 SKU</th>
                      <th className="p-3">📋 Planned Sachets</th>
                      <th className="p-3">✅ Actual Sachets</th>
                      <th className="p-3">📦 Planned Cartons</th>
                      <th className="p-3">✅ Actual Cartons</th>
                      <th className="p-3">📊 Variance %</th>
                      <th className="p-3">🗑️</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#333]">
                    {records.map((r, i) => {
                      const plan = plannedPacking[r.sku] || { sachets: 0, cartons: 0 };
                      const sachetVar = plan.sachets ? ((r.actualSachets - plan.sachets) / plan.sachets * 100).toFixed(2) : '—';
                      const cartonVar = plan.cartons ? ((r.actualCartons - plan.cartons) / plan.cartons * 100).toFixed(2) : '—';
                      return (
                        <tr key={i} className="hover:bg-white/5">
                          <td className="p-3"><input type="date" value={r.date} onChange={e => updateRecord(i, 'date', e.target.value)} className="w-full p-2 bg-[#1a1a1a] border border-[#444] rounded text-white outline-none focus:border-primary text-sm" /></td>
                          <td className="p-3">
                            <select value={r.shift} onChange={e => updateRecord(i, 'shift', e.target.value)} className="w-full p-2 bg-[#1a1a1a] border border-[#444] rounded text-white outline-none focus:border-primary text-sm">
                              <option value="DAY">DAY</option>
                              <option value="NIGHT">NIGHT</option>
                            </select>
                          </td>
                          <td className="p-3">
                            <select value={r.team} onChange={e => updateRecord(i, 'team', e.target.value)} className="w-full p-2 bg-[#1a1a1a] border border-[#444] rounded text-white outline-none focus:border-primary text-sm">
                              <option value="A">A</option>
                              <option value="B">B</option>
                              <option value="C">C</option>
                            </select>
                          </td>
                          <td className="p-3">
                            <select value={r.sku} onChange={e => updateRecord(i, 'sku', e.target.value)} className="w-full p-2 bg-[#1a1a1a] border border-[#444] rounded text-white outline-none focus:border-primary text-sm">
                              {SKU_IDS.map(g => <option key={g} value={g}>{g}g</option>)}
                            </select>
                          </td>
                          <td className="p-3 text-right text-gray-400 mono">{plan.sachets.toLocaleString()}</td>
                          <td className="p-3"><input type="number" min="0" value={r.actualSachets} onChange={e => updateRecord(i, 'actualSachets', e.target.value)} className="w-full p-2 bg-[#1a1a1a] border border-[#444] rounded text-white outline-none focus:border-primary text-sm text-right mono" /></td>
                          <td className="p-3 text-right text-gray-400 mono">{plan.cartons.toLocaleString()}</td>
                          <td className="p-3"><input type="number" min="0" value={r.actualCartons} onChange={e => updateRecord(i, 'actualCartons', e.target.value)} className="w-full p-2 bg-[#1a1a1a] border border-[#444] rounded text-white outline-none focus:border-primary text-sm text-right mono" /></td>
                          <td className="p-3 text-right">
                            <span className={`font-mono ${varianceClass(r.actualCartons, plan.cartons)}`}>{cartonVar}%</span>
                          </td>
                          <td className="p-3 text-center"><button onClick={() => removeRecord(i)} className="text-status-danger hover:text-white">🗑️</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end gap-2 mt-4">
              <button onClick={handleSave} disabled={saving} className="px-6 py-2 bg-primary text-black rounded font-bold hover:bg-primary-dark disabled:opacity-50">
                {saving ? '⏳ Saving...' : '💾 Save Packing Actuals'}
              </button>
            </div>
          </div>
        </>
      )}
    </Layout>
  );
}