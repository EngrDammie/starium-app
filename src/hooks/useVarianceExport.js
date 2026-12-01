// src/hooks/useVarianceExport.js
// Export variance data to PDF/CSV

import { useCallback } from 'react';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';

export function useVarianceExport() {
  const exportToCSV = useCallback((variance, order) => {
    const rows = [];

    // Header info
    rows.push(['Production Variance Report', '']);
    rows.push(['Order Number', order?.orderNumber || '']);
    rows.push(['BOM', `${order?.bomName || ''} v${order?.bomVersion || ''}`]);
    rows.push(['Date', order?.createdAt ? new Date(order.createdAt.seconds * 1000).toLocaleDateString() : '']);
    rows.push(['']);

    // Raw Material Variance
    rows.push(['RAW MATERIAL VARIANCE']);
    rows.push(['Ingredient', 'Planned (kg)', 'Actual (kg)', 'Variance (kg)', 'Var %', 'Planned Cost', 'Actual Cost', 'Cost Var', 'Cost Var %', 'Status']);
    variance.rawMaterialVariance?.forEach(r => {
      rows.push([
        r.itemName,
        r.plannedQty.toLocaleString(),
        r.actualQty.toLocaleString(),
        r.variance > 0 ? '+' + r.variance.toLocaleString() : r.variance.toLocaleString(),
        r.variancePercent > 0 ? '+' + r.variancePercent + '%' : r.variancePercent + '%',
        r.plannedCost.toLocaleString(),
        r.actualCost.toLocaleString(),
        r.costVariance > 0 ? '+' + r.costVariance.toLocaleString() : r.costVariance.toLocaleString(),
        r.costVariancePercent > 0 ? '+' + r.costVariancePercent + '%' : r.costVariancePercent + '%',
        r.status
      ]);
    });
    rows.push(['']);

    // Packing Variance
    rows.push(['PACKING VARIANCE']);
    rows.push(['SKU', 'Planned Cartons', 'Actual Cartons', 'Variance', 'Var %', 'Planned Cost', 'Actual Cost', 'Cost Var', 'Cost Var %', 'Planned Rev', 'Actual Rev', 'Rev Var', 'Rev Var %', 'Profit Var', 'Margin Var', 'Status']);
    Object.entries(variance.packing || {}).forEach(([sku, r]) => {
      rows.push([
        `${sku}g`,
        (r.plannedCartons || 0).toLocaleString(),
        (r.actualCartons || 0).toLocaleString(),
        r.variance > 0 ? '+' + r.variance.toLocaleString() : r.variance.toLocaleString(),
        r.variancePercent > 0 ? '+' + r.variancePercent + '%' : r.variancePercent + '%',
        (r.plannedCost || 0).toLocaleString(),
        (r.actualCost || 0).toLocaleString(),
        (r.costVariance || 0) > 0 ? '+' + (r.costVariance || 0).toLocaleString() : (r.costVariance || 0).toLocaleString(),
        (r.costVariancePercent || 0) > 0 ? '+' + (r.costVariancePercent || 0) + '%' : (r.costVariancePercent || 0) + '%',
        (r.plannedRevenue || 0).toLocaleString(),
        (r.actualRevenue || 0).toLocaleString(),
        (r.revenueVariance || 0) > 0 ? '+' + (r.revenueVariance || 0).toLocaleString() : (r.revenueVariance || 0).toLocaleString(),
        (r.revenueVariancePercent || 0) > 0 ? '+' + (r.revenueVariancePercent || 0) + '%' : (r.revenueVariancePercent || 0) + '%',
        (r.profitVariance || 0) > 0 ? '+' + (r.profitVariance || 0).toLocaleString() : (r.profitVariance || 0).toLocaleString(),
        (r.marginVariance || 0) > 0 ? '+' + (r.marginVariance || 0) + '%' : (r.marginVariance || 0) + '%',
        r.status
      ]);
    });
    rows.push(['']);

    // Cost Summary
    rows.push(['COST SUMMARY']);
    rows.push(['Category', 'Planned', 'Actual', 'Variance', 'Var %']);
    rows.push([
      'Raw Material Cost',
      variance.cost?.ingredient?.planned?.toLocaleString() || '0',
      variance.cost?.ingredient?.actual?.toLocaleString() || '0',
      (variance.cost?.ingredient?.variance || 0) > 0 ? '+' + (variance.cost?.ingredient?.variance || 0).toLocaleString() : (variance.cost?.ingredient?.variance || 0).toLocaleString(),
      (variance.cost?.ingredient?.variancePercent || 0) > 0 ? '+' + (variance.cost?.ingredient?.variancePercent || 0) + '%' : (variance.cost?.ingredient?.variancePercent || 0) + '%'
    ]);
    rows.push([
      'Packing Cost',
      variance.cost?.carton?.planned?.toLocaleString() || '0',
      variance.cost?.carton?.actual?.toLocaleString() || '0',
      (variance.cost?.carton?.variance || 0) > 0 ? '+' + (variance.cost?.carton?.variance || 0).toLocaleString() : (variance.cost?.carton?.variance || 0).toLocaleString(),
      (variance.cost?.carton?.variancePercent || 0) > 0 ? '+' + (variance.cost?.carton?.variancePercent || 0) + '%' : (variance.cost?.carton?.variancePercent || 0) + '%'
    ]);
    rows.push([
      'Total Cost',
      variance.cost?.total?.planned?.toLocaleString() || '0',
      variance.cost?.total?.actual?.toLocaleString() || '0',
      (variance.cost?.total?.variance || 0) > 0 ? '+' + (variance.cost?.total?.variance || 0).toLocaleString() : (variance.cost?.total?.variance || 0).toLocaleString(),
      (variance.cost?.total?.variancePercent || 0) > 0 ? '+' + (variance.cost?.total?.variancePercent || 0) + '%' : (variance.cost?.total?.variancePercent || 0) + '%'
    ]);
    rows.push([
      'Cost per kg',
      variance.cost?.costPerKg?.planned?.toLocaleString() || '0',
      variance.cost?.costPerKg?.actual?.toLocaleString() || '0',
      (variance.cost?.costPerKg?.variance || 0) > 0 ? '+' + (variance.cost?.costPerKg?.variance || 0).toLocaleString() : (variance.cost?.costPerKg?.variance || 0).toLocaleString(),
      (variance.cost?.costPerKg?.variancePercent || 0) > 0 ? '+' + (variance.cost?.costPerKg?.variancePercent || 0) + '%' : (variance.cost?.costPerKg?.variancePercent || 0) + '%'
    ]);
    rows.push(['']);

    // Revenue & Profit
    rows.push(['REVENUE & PROFIT']);
    rows.push(['Category', 'Planned', 'Actual', 'Variance', 'Var %']);
    rows.push([
      'Revenue',
      variance.revenue?.planned?.toLocaleString() || '0',
      variance.revenue?.actual?.toLocaleString() || '0',
      (variance.revenue?.variance || 0) > 0 ? '+' + (variance.revenue?.variance || 0).toLocaleString() : (variance.revenue?.variance || 0).toLocaleString(),
      (variance.revenue?.variancePercent || 0) > 0 ? '+' + (variance.revenue?.variancePercent || 0) + '%' : (variance.revenue?.variancePercent || 0) + '%'
    ]);
    rows.push([
      'Profit',
      variance.profit?.planned?.toLocaleString() || '0',
      variance.profit?.actual?.toLocaleString() || '0',
      (variance.profit?.variance || 0) > 0 ? '+' + (variance.profit?.variance || 0).toLocaleString() : (variance.profit?.variance || 0).toLocaleString(),
      (variance.profit?.variancePercent || 0) > 0 ? '+' + (variance.profit?.variancePercent || 0) + '%' : (variance.profit?.variancePercent || 0) + '%'
    ]);
    rows.push([
      'Margin %',
      (variance.margin?.plannedPercent || 0) + '%',
      (variance.margin?.actualPercent || 0) + '%',
      (variance.margin?.variance || 0) > 0 ? '+' + (variance.margin?.variance || 0) + '%' : (variance.margin?.variance || 0) + '%',
      ''
    ]);

    const csvContent = rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `variance_${order?.orderNumber || 'report'}_${new Date().toISOString().slice(0,10)}.csv`;
    link.click();
  }, []);

  const exportToPDF = useCallback((variance, order) => {
    const doc = new jsPDF();

    // Title
    doc.setFontSize(18);
    doc.setTextColor(0, 230, 118);
    doc.text('Production Variance Report', 14, 22);

    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Order: ${order?.orderNumber || ''}`, 14, 30);
    doc.text(`BOM: ${order?.bomName || ''} v${order?.bomVersion || ''}`, 14, 36);
    doc.text(`Date: ${order?.createdAt ? new Date(order.createdAt.seconds * 1000).toLocaleDateString() : ''}`, 14, 42);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 48);

    let y = 56;

    // Raw Material Variance
    doc.setFontSize(12);
    doc.setTextColor(0, 230, 118);
    doc.text('Raw Material Variance', 14, y);
    y += 6;

    const rmHeaders = ['Ingredient', 'Planned (kg)', 'Actual (kg)', 'Var (kg)', 'Var %', 'Planned Cost', 'Actual Cost', 'Cost Var', 'Cost Var %', 'Status'];
    const rmData = variance.rawMaterialVariance?.map(r => [
      r.itemName,
      r.plannedQty.toLocaleString(),
      r.actualQty.toLocaleString(),
      r.variance > 0 ? '+' + r.variance.toLocaleString() : r.variance.toLocaleString(),
      r.variancePercent > 0 ? '+' + r.variancePercent + '%' : r.variancePercent + '%',
      r.plannedCost.toLocaleString(),
      r.actualCost.toLocaleString(),
      r.costVariance > 0 ? '+' + r.costVariance.toLocaleString() : r.costVariance.toLocaleString(),
      r.costVariancePercent > 0 ? '+' + r.costVariancePercent + '%' : r.costVariancePercent + '%',
      r.status
    ]) || [];

    doc.autoTable({
      head: [rmHeaders],
      body: rmData,
      startY: y,
      margin: { left: 14, right: 14 },
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: [0, 230, 118], textColor: 0 },
      alternateRowStyles: { fillColor: [26, 26, 26] }
    });
    y = doc.lastAutoTable.finalY + 10;

    // Packing Variance
    doc.setFontSize(12);
    doc.setTextColor(255, 152, 0);
    doc.text('Packing Variance', 14, y);
    y += 6;

    const pkHeaders = ['SKU', 'Planned', 'Actual', 'Var', 'Var %', 'Planned Cost', 'Actual Cost', 'Cost Var', 'Cost Var %', 'Planned Rev', 'Actual Rev', 'Rev Var', 'Rev Var %', 'Profit Var', 'Margin Var', 'Status'];
    const pkData = Object.entries(variance.packing || {}).map(([sku, r]) => [
      `${sku}g`,
      (r.plannedCartons || 0).toLocaleString(),
      (r.actualCartons || 0).toLocaleString(),
      r.variance > 0 ? '+' + r.variance.toLocaleString() : r.variance.toLocaleString(),
      r.variancePercent > 0 ? '+' + r.variancePercent + '%' : r.variancePercent + '%',
      (r.plannedCost || 0).toLocaleString(),
      (r.actualCost || 0).toLocaleString(),
      (r.costVariance || 0) > 0 ? '+' + (r.costVariance || 0).toLocaleString() : (r.costVariance || 0).toLocaleString(),
      (r.costVariancePercent || 0) > 0 ? '+' + (r.costVariancePercent || 0) + '%' : (r.costVariancePercent || 0) + '%',
      (r.plannedRevenue || 0).toLocaleString(),
      (r.actualRevenue || 0).toLocaleString(),
      (r.revenueVariance || 0) > 0 ? '+' + (r.revenueVariance || 0).toLocaleString() : (r.revenueVariance || 0).toLocaleString(),
      (r.revenueVariancePercent || 0) > 0 ? '+' + (r.revenueVariancePercent || 0) + '%' : (r.revenueVariancePercent || 0) + '%',
      (r.profitVariance || 0) > 0 ? '+' + (r.profitVariance || 0).toLocaleString() : (r.profitVariance || 0).toLocaleString(),
      (r.marginVariance || 0) > 0 ? '+' + (r.marginVariance || 0) + '%' : (r.marginVariance || 0) + '%',
      r.status
    ]);

    doc.autoTable({
      head: [pkHeaders],
      body: pkData,
      startY: y,
      margin: { left: 14, right: 14 },
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: [255, 152, 0], textColor: 0 },
      alternateRowStyles: { fillColor: [26, 26, 26] }
    });
    y = doc.lastAutoTable.finalY + 10;

    // Cost Summary
    doc.setFontSize(12);
    doc.setTextColor(255, 193, 7);
    doc.text('Cost Summary', 14, y);
    y += 6;

    const costHeaders = ['Category', 'Planned', 'Actual', 'Variance', 'Var %'];
    const costData = [
      ['Raw Material Cost', variance.cost?.ingredient?.planned?.toLocaleString() || '0', variance.cost?.ingredient?.actual?.toLocaleString() || '0', (variance.cost?.ingredient?.variance || 0) > 0 ? '+' + (variance.cost?.ingredient?.variance || 0).toLocaleString() : (variance.cost?.ingredient?.variance || 0).toLocaleString(), (variance.cost?.ingredient?.variancePercent || 0) > 0 ? '+' + (variance.cost?.ingredient?.variancePercent || 0) + '%' : (variance.cost?.ingredient?.variancePercent || 0) + '%'],
      ['Packing Cost', variance.cost?.carton?.planned?.toLocaleString() || '0', variance.cost?.carton?.actual?.toLocaleString() || '0', (variance.cost?.carton?.variance || 0) > 0 ? '+' + (variance.cost?.carton?.variance || 0).toLocaleString() : (variance.cost?.carton?.variance || 0).toLocaleString(), (variance.cost?.carton?.variancePercent || 0) > 0 ? '+' + (variance.cost?.carton?.variancePercent || 0) + '%' : (variance.cost?.carton?.variancePercent || 0) + '%'],
      ['Total Cost', variance.cost?.total?.planned?.toLocaleString() || '0', variance.cost?.total?.actual?.toLocaleString() || '0', (variance.cost?.total?.variance || 0) > 0 ? '+' + (variance.cost?.total?.variance || 0).toLocaleString() : (variance.cost?.total?.variance || 0).toLocaleString(), (variance.cost?.total?.variancePercent || 0) > 0 ? '+' + (variance.cost?.total?.variancePercent || 0) + '%' : (variance.cost?.total?.variancePercent || 0) + '%'],
      ['Cost per kg', variance.cost?.costPerKg?.planned?.toLocaleString() || '0', variance.cost?.costPerKg?.actual?.toLocaleString() || '0', (variance.cost?.costPerKg?.variance || 0) > 0 ? '+' + (variance.cost?.costPerKg?.variance || 0).toLocaleString() : (variance.cost?.costPerKg?.variance || 0).toLocaleString(), (variance.cost?.costPerKg?.variancePercent || 0) > 0 ? '+' + (variance.cost?.costPerKg?.variancePercent || 0) + '%' : (variance.cost?.costPerKg?.variancePercent || 0) + '%']
    ];

    doc.autoTable({
      head: [costHeaders],
      body: costData,
      startY: y,
      margin: { left: 14, right: 14 },
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: [255, 193, 7], textColor: 0 }
    });
    y = doc.lastAutoTable.finalY + 10;

    // Revenue & Profit
    doc.setFontSize(12);
    doc.setTextColor(255, 193, 7);
    doc.text('Revenue & Profit', 14, y);
    y += 6;

    const revHeaders = ['Category', 'Planned', 'Actual', 'Variance', 'Var %'];
    const revData = [
      ['Revenue', variance.revenue?.planned?.toLocaleString() || '0', variance.revenue?.actual?.toLocaleString() || '0', (variance.revenue?.variance || 0) > 0 ? '+' + (variance.revenue?.variance || 0).toLocaleString() : (variance.revenue?.variance || 0).toLocaleString(), (variance.revenue?.variancePercent || 0) > 0 ? '+' + (variance.revenue?.variancePercent || 0) + '%' : (variance.revenue?.variancePercent || 0) + '%'],
      ['Profit', variance.profit?.planned?.toLocaleString() || '0', variance.profit?.actual?.toLocaleString() || '0', (variance.profit?.variance || 0) > 0 ? '+' + (variance.profit?.variance || 0).toLocaleString() : (variance.profit?.variance || 0).toLocaleString(), (variance.profit?.variancePercent || 0) > 0 ? '+' + (variance.profit?.variancePercent || 0) + '%' : (variance.profit?.variancePercent || 0) + '%'],
      ['Margin %', (variance.margin?.plannedPercent || 0) + '%', (variance.margin?.actualPercent || 0) + '%', (variance.margin?.variance || 0) > 0 ? '+' + (variance.margin?.variance || 0) + '%' : (variance.margin?.variance || 0) + '%', '']
    ];

    doc.autoTable({
      head: [revHeaders],
      body: revData,
      startY: y,
      margin: { left: 14, right: 14 },
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: [255, 193, 7], textColor: 0 }
    });

    doc.save(`variance_${order?.orderNumber || 'report'}_${new Date().toISOString().slice(0,10)}.pdf`);
  }, []);

  return { exportToCSV, exportToPDF };
}

export default useVarianceExport;