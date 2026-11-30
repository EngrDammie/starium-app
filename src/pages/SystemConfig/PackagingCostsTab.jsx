// src/pages/SystemConfig/PackagingCostsTab.jsx
//
// Packaging Costs tab — configure carton cost per SKU size for production cost tracking.

import { useState, useEffect, useMemo } from 'react';

const SKU_IDS = ['22', '40', '45', '85', '125', '170', '850'];

export default function PackagingCostsTab({ config, packagingCostsSettings, setPackagingCostsSettings, updateDatabase }) {
  const gramSpecs = config?.gramSpecs || {};

  // Sync settings when config changes (gramSpecs may add/remove SKUs)
  useEffect(() => {
    const currentGrams = Object.keys(gramSpecs);
    if (currentGrams.length === 0) return;

    const merged = { ...packagingCostsSettings };
    let hasChanges = false;

    for (const gram of currentGrams) {
      if (!merged[gram]) {
        merged[gram] = { cartonCost: 0, piecesPerCarton: 0 };
        hasChanges = true;
      }
      // Sync piecesPerCarton from gramSpecs if not manually overridden
      if (gramSpecs[gram]?.piecesPerCarton && merged[gram].piecesPerCarton === 0) {
        merged[gram].piecesPerCarton = gramSpecs[gram].piecesPerCarton;
        hasChanges = true;
      }
    }

    // Remove entries for grams that no longer exist
    for (const gram of Object.keys(merged)) {
      if (!currentGrams.includes(gram)) {
        delete merged[gram];
        hasChanges = true;
      }
    }

    if (hasChanges) setPackagingCostsSettings(merged);
  }, [gramSpecs, packagingCostsSettings, setPackagingCostsSettings]);

  const handleChange = (gram, field, value) => {
    const numValue = value === '' ? 0 : Number(value);
    setPackagingCostsSettings(prev => ({
      ...prev,
      [gram]: { ...prev[gram], [field]: isNaN(numValue) ? 0 : numValue }
    }));
  };

  const handleSave = async () => {
    const success = await updateDatabase({ packagingCosts: packagingCostsSettings }, 'Packaging costs saved!');
    if (success) {
      // Toast shown by updateDatabase
    }
  };

  // Calculate derived values for display
  const calculations = useMemo(() => {
    const result = {};
    for (const gram of SKU_IDS) {
      const spec = gramSpecs[gram];
      const cost = packagingCostsSettings[gram] || { cartonCost: 0, piecesPerCarton: 0, sellingPricePerCarton: 0 };
      const pieces = cost.piecesPerCarton || spec?.piecesPerCarton || 0;
      const cartonCost = cost.cartonCost || 0;
      const sellingPrice = cost.sellingPricePerCarton || 0;

      result[gram] = {
        piecesPerCarton: pieces,
        costPerPiece: pieces > 0 ? (cartonCost / pieces) : 0,
        costPerKg: pieces > 0 ? (cartonCost / pieces) / (gram / 1000) : 0,
        revenuePerCarton: sellingPrice,
        profitPerCarton: sellingPrice - cartonCost,
        marginPercent: sellingPrice > 0 ? ((sellingPrice - cartonCost) / sellingPrice * 100) : 0,
        hasSpec: !!spec,
        hasCost: cartonCost > 0,
        hasPrice: sellingPrice > 0
      };
    }
    return result;
  }, [gramSpecs, packagingCostsSettings]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-white">💰 Packaging Costs</h2>
        <button onClick={handleSave} className="bg-primary text-black px-4 py-2 rounded-lg font-bold hover:bg-primary-dark">
          💾 Save Changes
        </button>
      </div>

      <p className="text-gray-400 text-sm mb-4">
        Set the carton cost (₦), selling price per carton (₦), and pieces per carton for each SKU size.
        These are used to calculate packaging cost, revenue, and margin in Production Orders.
        <br />
        <span className="text-primary">piecesPerCarton</span> auto-syncs from Gram Specs but can be overridden.
      </p>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b-2 border-primary text-primary text-xs uppercase tracking-wider">
              <th className="p-3">SKU</th>
              <th className="p-3">Pieces/Carton</th>
              <th className="p-3">Carton Cost (₦)</th>
              <th className="p-3">Selling Price/Carton (₦)</th>
              <th className="p-3">Cost/Piece (₦)</th>
              <th className="p-3">Cost/kg (₦)</th>
              <th className="p-3">Revenue/Carton (₦)</th>
              <th className="p-3">Profit/Carton (₦)</th>
              <th className="p-3">Margin %</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#333]">
            {SKU_IDS.map(gram => {
              const calc = calculations[gram];
              const spec = gramSpecs[gram];
              const cost = packagingCostsSettings[gram] || { cartonCost: 0, piecesPerCarton: 0, sellingPricePerCarton: 0 };
              return (
                <tr key={gram} className={`hover:bg-white/5 ${!calc.hasSpec ? 'opacity-50' : ''}`}>
                  <td className="p-3">
                    <span className="font-bold text-white">{gram}g</span>
                    {!calc.hasSpec && <span className="ml-2 text-xs text-gray-500">(no gram spec)</span>}
                  </td>
                  <td className="p-3">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={cost.piecesPerCarton || ''}
                      onChange={e => handleChange(gram, 'piecesPerCarton', e.target.value)}
                      className="w-28 p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary text-center"
                      disabled={!calc.hasSpec}
                    />
                    {spec?.piecesPerCarton && cost.piecesPerCarton !== spec.piecesPerCarton && (
                      <span className="text-xs text-primary ml-1">(spec: {spec.piecesPerCarton})</span>
                    )}
                  </td>
                  <td className="p-3">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={cost.cartonCost || ''}
                      onChange={e => handleChange(gram, 'cartonCost', e.target.value)}
                      className="w-28 p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary text-center"
                      disabled={!calc.hasSpec}
                    />
                  </td>
                  <td className="p-3">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={cost.sellingPricePerCarton || ''}
                      onChange={e => handleChange(gram, 'sellingPricePerCarton', e.target.value)}
                      className="w-28 p-2 bg-[#121212] border border-[#444] rounded text-white outline-none focus:border-primary text-center"
                      disabled={!calc.hasSpec}
                    />
                  </td>
                  <td className="p-3 text-right font-mono text-sm text-status-success">
                    {calc.costPerPiece > 0 ? calc.costPerPiece.toFixed(2) : '—'}
                  </td>
                  <td className="p-3 text-right font-mono text-sm text-status-warning">
                    {calc.costPerKg > 0 ? calc.costPerKg.toFixed(2) : '—'}
                  </td>
                  <td className="p-3 text-right font-mono text-sm text-primary">
                    {calc.revenuePerCarton > 0 ? calc.revenuePerCarton.toLocaleString() : '—'}
                  </td>
                  <td className="p-3 text-right font-mono text-sm text-status-success">
                    {calc.profitPerCarton !== 0 ? calc.profitPerCarton.toLocaleString() : '—'}
                  </td>
                  <td className="p-3 text-right font-mono text-sm text-status-success">
                    {calc.hasPrice ? calc.marginPercent.toFixed(1) + '%' : '—'}
                  </td>
                  <td className="p-3">
                    {!calc.hasSpec ? (
                      <span className="text-xs text-gray-500">No gram spec</span>
                    ) : calc.hasCost && calc.hasPrice ? (
                      <span className="text-xs text-status-success">✅ Complete</span>
                    ) : calc.hasCost ? (
                      <span className="text-xs text-status-warning">⚠️ Missing selling price</span>
                    ) : (
                      <span className="text-xs text-status-warning">⚠️ Missing cost</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Summary card */}
      <div className="bg-[#0a0a0a] border border-primary/30 rounded-lg p-4">
        <h4 className="text-xs font-bold text-gray-400 uppercase mb-3 flex items-center gap-2">📊 Revenue & Margin Summary (per carton)</h4>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          {SKU_IDS.filter(g => calculations[g].hasSpec && calculations[g].hasCost).map(gram => {
            const calc = calculations[gram];
            const cost = packagingCostsSettings[gram] || { cartonCost: 0, piecesPerCarton: 0, sellingPricePerCarton: 0 };
            return (
              <div key={gram} className="bg-[#121212] p-3 rounded border border-[#333]">
                <div className="text-xs text-gray-400">{gram}g</div>
                <div className="font-bold text-white">₦{cost.cartonCost.toLocaleString()}</div>
                <div className="text-xs text-gray-500">{cost.piecesPerCarton} pcs/ctn</div>
                <div className="text-xs text-status-success">₦{calc.costPerPiece.toFixed(2)}/pc</div>
                {calc.hasPrice && (
                  <>
                    <div className="text-xs text-primary">₦{calc.revenuePerCarton.toLocaleString()} revenue</div>
                    <div className={`text-xs ${calc.profitPerCarton >= 0 ? 'text-status-success' : 'text-status-danger'}`}>₦{calc.profitPerCarton.toLocaleString()} profit</div>
                    <div className="text-xs text-status-success">{calc.marginPercent.toFixed(1)}% margin</div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}