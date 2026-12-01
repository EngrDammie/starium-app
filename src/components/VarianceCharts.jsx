// src/components/VarianceCharts.jsx
// Chart components for variance visualization

import { useEffect, useRef, useMemo } from 'react';
import { Chart, registerables } from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';

Chart.register(...registerables);

const darkTheme = {
  backgroundColor: '#1a1a1a',
  borderColor: '#333',
  textColor: '#fff',
  gridColor: '#333',
  fontColor: '#aaa'
};

// Bar chart for ingredient cost variance
export function IngredientVarianceChart({ data }) {
  const chartData = useMemo(() => {
    const items = data.slice(0, 10).reverse(); // Top 10, reversed for horizontal look
    return {
      labels: items.map(d => d.itemName),
      datasets: [
        {
          label: 'Planned Cost',
          data: items.map(d => d.plannedCost),
          backgroundColor: 'rgba(0, 230, 118, 0.6)',
          borderColor: '#00E676',
          borderWidth: 1
        },
        {
          label: 'Actual Cost',
          data: items.map(d => d.actualCost),
          backgroundColor: 'rgba(244, 67, 54, 0.6)',
          borderColor: '#F44336',
          borderWidth: 1
        }
      ]
    };
  }, [data]);

  return (
    <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
      <h4 className="text-xs font-bold text-gray-400 uppercase mb-3 flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-primary"></span>
        Ingredient Cost: Planned vs Actual
      </h4>
      <div style={{ height: 300 }}>
        <Bar
          data={chartData}
          options={{
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: true, labels: { color: darkTheme.textColor, font: { size: 10 } } },
              tooltip: {
                backgroundColor: '#222',
                titleColor: '#fff',
                bodyColor: '#fff',
                callbacks: {
                  label: ctx => `${ctx.dataset.label}: ${Number(ctx.raw).toLocaleString()}`
                }
              }
            },
            scales: {
              x: {
                grid: { color: darkTheme.gridColor },
                ticks: { color: darkTheme.fontColor, callback: v => Number(v).toLocaleString() }
              },
              y: { grid: { display: false }, ticks: { color: darkTheme.fontColor } }
            }
          }}
        />
      </div>
    </div>
  );
}

// Doughnut chart for margin breakdown
export function MarginBreakdownChart({ variance }) {
  const chartData = useMemo(() => {
    const plannedRevenue = variance.revenue?.planned || 0;
    const actualRevenue = variance.revenue?.actual || 0;
    const plannedCost = variance.cost?.total?.planned || 0;
    const actualCost = variance.cost?.total?.actual || 0;
    const plannedProfit = plannedRevenue - plannedCost;
    const actualProfit = actualRevenue - actualCost;

    return {
      labels: ['Revenue', 'Cost', 'Profit'],
      datasets: [
        {
          data: [actualRevenue, actualCost, actualProfit],
          backgroundColor: ['rgba(0, 230, 118, 0.8)', 'rgba(244, 67, 54, 0.8)', 'rgba(255, 193, 7, 0.8)'],
          borderColor: ['#00E676', '#F44336', '#FFC107'],
          borderWidth: 2
        }
      ]
    };
  }, [variance]);

  return (
    <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
      <h4 className="text-xs font-bold text-gray-400 uppercase mb-3 flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-warning"></span>
        Revenue / Cost / Profit Breakdown
      </h4>
      <div style={{ height: 250 }}>
        <Doughnut
          data={chartData}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: true, labels: { color: darkTheme.textColor, font: { size: 10 } } },
              tooltip: {
                backgroundColor: '#222',
                titleColor: '#fff',
                bodyColor: '#fff',
                callbacks: {
                  label: ctx => `${ctx.label}: ${Number(ctx.raw).toLocaleString()}`
                }
              }
            }
          }}
        />
      </div>
    </div>
  );
}

// Packing variance chart
export function PackingVarianceChart({ variance }) {
  const chartData = useMemo(() => {
    const packing = variance.packing || {};
    const skus = Object.entries(packing).map(([sku, r]) => ({
      sku: `${sku}g`,
      planned: r.plannedCartons || 0,
      actual: r.actualCartons || 0
    }));

    return {
      labels: skus.map(s => s.sku),
      datasets: [
        {
          label: 'Planned Cartons',
          data: skus.map(s => s.planned),
          backgroundColor: 'rgba(0, 230, 118, 0.6)',
          borderColor: '#00E676',
          borderWidth: 1
        },
        {
          label: 'Actual Cartons',
          data: skus.map(s => s.actual),
          backgroundColor: 'rgba(244, 67, 54, 0.6)',
          borderColor: '#F44336',
          borderWidth: 1
        }
      ]
    };
  }, [variance]);

  return (
    <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
      <h4 className="text-xs font-bold text-gray-400 uppercase mb-3 flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-primary"></span>
        Packing: Planned vs Actual Cartons
      </h4>
      <div style={{ height: 250 }}>
        <Bar
          data={chartData}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: true, labels: { color: darkTheme.textColor, font: { size: 10 } } },
              tooltip: { backgroundColor: '#222', titleColor: '#fff', bodyColor: '#fff' }
            },
            scales: {
              y: { grid: { color: darkTheme.gridColor }, ticks: { color: darkTheme.fontColor } },
              x: { grid: { display: false }, ticks: { color: darkTheme.fontColor } }
            }
          }}
        />
      </div>
    </div>
  );
}

// Cost trend sparkline
export function CostSparkline({ label, planned, actual, variance }) {
  return (
    <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333]">
      <div className="flex justify-between items-center mb-2">
        <span className="text-xs font-bold text-gray-400 uppercase">{label}</span>
        <span className={`text-sm font-bold ${variance > 0 ? 'text-status-danger' : 'text-status-success'}`}>
          {variance > 0 ? '+' : ''}{variance.toFixed(1)}%
        </span>
      </div>
      <div className="grid grid-cols-2 gap-4 text-sm">
        <div><span className="text-gray-400">Planned</span> <div className="text-white font-bold">{Number(planned).toLocaleString()}</div></div>
        <div><span className="text-gray-400">Actual</span> <div className="text-white font-bold">{Number(actual).toLocaleString()}</div></div>
      </div>
    </div>
  );
}

export default {
  IngredientVarianceChart,
  MarginBreakdownChart,
  PackingVarianceChart,
  CostSparkline
};