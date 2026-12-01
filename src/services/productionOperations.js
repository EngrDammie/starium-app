// src/services/productionOperations.js
//
// Production Order operations — plan from BOM, track actuals, calculate variance.

import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection,
  query, where, onSnapshot, orderBy, serverTimestamp, getDocs, writeBatch
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { initializeApprovalState, processApproval } from './approvalEngine';
import { createStockLedgerEntry } from './stockLedgerOperations';
import { getAllItems } from './inventoryOperations';
import { calculateSachetsAndCartons } from './resourcePlanning';

const PROD_ORDERS_COLLECTION = collection(db, 'production_orders');
const PACKING_ACTUALS_COLLECTION = collection(db, 'packing_actuals');
const CONFIG_COLLECTION = collection(db, 'config');

const SKU_IDS = ['22', '40', '45', '85', '125', '170', '850'];

// Fetch gramSpecs (packaging specs) from config/settings document
async function fetchGramSpecs() {
  const snap = await getDoc(doc(CONFIG_COLLECTION, 'settings'));
  if (!snap.exists()) return {};
  const data = snap.data();
  const pkgData = data.packagingCosts || {};
  const specs = {};
  for (const [sku, pkg] of Object.entries(pkgData || {})) {
    specs[sku] = {
      piecesPerCarton: pkg.piecesPerCarton || 0,
      packerBreakdown: pkg.packerBreakdown || '',
      bagCount: pkg.bagCount || 0,
      freebieCount: pkg.freebieCount || 0,
      minDensity: pkg.minDensity || 0.3,
      maxDensity: pkg.maxDensity || 0.6,
      cartonCost: pkg.cartonCost || 0,
      sellingPricePerCarton: pkg.sellingPricePerCarton || 0
    };
  }
  return specs;
}

async function ensureIngredientCosts(bom) {
  // Check if any ingredient is missing standardCost
  const missingCost = bom.ingredients.some(ing => !ing.standardCost || ing.standardCost === 0);
  if (!missingCost) return bom;

  // Fetch items to get standardCost
  const items = await getAllItems();
  const itemMap = new Map(items.map(i => [i.id, i]));

  return {
    ...bom,
    ingredients: bom.ingredients.map(ing => ({
      ...ing,
      standardCost: ing.standardCost || itemMap.get(ing.itemId)?.standardCost || 0
    }))
  };
}

async function calculateCostSummary(orderData, bom) {
  const enrichedBom = await ensureIngredientCosts(bom);

  const totalInputKg = enrichedBom.ingredients.reduce((sum, ing) => sum + Number(ing.kgPerBatch || 0), 0) * orderData.plannedBatches;
  const totalOutputKg = totalInputKg * (enrichedBom.yieldPercent || 100) / 100;

  // Ingredient cost: use standardCost from BOM ingredients
  const ingredientCost = enrichedBom.ingredients.reduce((sum, ing) => sum + Number(ing.kgPerBatch || 0) * Number(ing.standardCost || 0), 0) * orderData.plannedBatches;

  // Carton cost: use packagingCosts from config (passed in orderData or fetch from config)
  let cartonCost = 0;
  const packagingCosts = orderData.packagingCostsSnapshot || {};
  if (Object.keys(packagingCosts).length > 0) {
    cartonCost = SKU_IDS.reduce((sum, gram) => {
      const planPct = orderData.packingPlan[gram] || 0;
      if (planPct === 0) return sum;
      const pkg = packagingCosts[gram];
      if (!pkg || !pkg.cartonCost || !pkg.piecesPerCarton) return sum;
      const sachets = (totalOutputKg * 1000 / gram) * (planPct / 100);
      const cartons = sachets / pkg.piecesPerCarton;
      return sum + (cartons * pkg.cartonCost);
    }, 0);
  }

  const totalProductionCost = ingredientCost + cartonCost;
  const costPerKgOutput = totalOutputKg > 0 ? totalProductionCost / totalOutputKg : 0;

  return {
    ingredientCost: Number(ingredientCost.toFixed(2)),
    cartonCost: Number(cartonCost.toFixed(2)),
    totalCost: Number(totalProductionCost.toFixed(2)),
    costPerKgOutput: Number(costPerKgOutput.toFixed(2)),
    calculatedAt: serverTimestamp(),
    ratesSnapshot: {
      items: enrichedBom.ingredients.reduce((acc, ing) => {
        acc[ing.itemId] = ing.standardCost || 0;
        return acc;
      }, {}),
      packaging: packagingCosts
    }
  };
}

export async function createProductionOrder(orderData, createdByUid, createdByName) {
  // Generate order number: PO-YYYY-MM-DD-####
  const today = new Date();
  const dateStr = today.toISOString().slice(0, 10);
  const existing = await getDocs(query(PROD_ORDERS_COLLECTION, where('orderNumber', '>=', `PO-${dateStr}-`), orderBy('orderNumber')));
  const seq = existing.size + 1;
  const orderNumber = `PO-${dateStr}-${String(seq).padStart(4, '0')}`;

  // Get BOM for planned consumption
  const bomSnap = await getDoc(doc(db, 'boms', orderData.bomId));
  const bom = bomSnap.exists() ? bomSnap.data() : null;

  let plannedConsumption = [];
  let plannedPowderKg = 0;

  if (bom) {
    plannedConsumption = bom.ingredients.map(ing => ({
      itemId: ing.itemId,
      itemName: ing.itemName,
      itemCode: ing.itemCode,
      plannedQty: ing.kgPerBatch * orderData.plannedBatches,
      unitOfMeasure: ing.unitOfMeasure
    }));
    plannedPowderKg = bom.batchOutputKg * orderData.plannedBatches;
  }

  const approvalState = initializeApprovalState('productionOrder', createdByUid);

  // Calculate cost summary
  const costSummary = bom ? await calculateCostSummary(orderData, bom) : {
    ingredientCost: 0, cartonCost: 0, totalCost: 0, costPerKgOutput: 0,
    calculatedAt: serverTimestamp(), ratesSnapshot: { items: {}, packaging: {} }
  };

  // Calculate planned sachets and cartons per SKU using resourcePlanning engine
  const gramSpecs = await fetchGramSpecs();
  const { skus: skuResults } = calculateSachetsAndCartons(
    plannedPowderKg,
    orderData.packingPlan || { '22': 0, '40': 0, '45': 0, '85': 0, '125': 0, '170': 0, '850': 0 },
    gramSpecs,
    0.45 // default density, could be made configurable
  );
  const plannedSachets = {};
  const plannedCartons = {};
  for (const sku of SKU_IDS) {
    plannedSachets[sku] = skuResults[sku]?.sachets || 0;
    plannedCartons[sku] = Math.round(skuResults[sku]?.cartons || 0);
  }

  const order = {
    orderNumber,
    bomId: orderData.bomId,
    bomName: bom?.name || 'Unknown BOM',
    bomVersion: bom?.version || 0,
    status: approvalState.status,
    plannedBatches: orderData.plannedBatches,
    plannedStartDate: orderData.plannedStartDate,
    plannedEndDate: orderData.plannedEndDate,
    actualStartDate: null,
    actualEndDate: null,
    plannedConsumption,
    actualConsumption: [],
    plannedPowderKg,
    actualPowderKg: 0,
    powderVariance: 0,
    powderVariancePercent: 0,
    actualYieldPercent: 0,
    inputLots: [],
    outputLotId: null,
    packingPlan: orderData.packingPlan || { '22': 0, '40': 0, '45': 0, '85': 0, '125': 0, '170': 0, '850': 0 },
    plannedSachets,
    plannedCartons,
    actualSachets: {},
    actualCartons: {},
    approvalState,
    currentApprovalStep: approvalState.currentStep,
    producedBy: createdByUid,
    producedByName: createdByName,
    recordedBy: null,
    recordedAt: null,
    notes: orderData.notes || '',
    sourceWarehouseId: orderData.sourceWarehouseId || '',   // warehouse for ingredients
    destinationWarehouseId: orderData.destinationWarehouseId || '', // warehouse for finished goods
    binAssignments: orderData.binAssignments || {}, // itemId -> { fromBinId: '', toBinId: '' }
    destinationBinId: orderData.destinationBinId || '', // Finished Goods bin for output
    costSummary,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  const ref = doc(db, 'production_orders', orderNumber);
  await setDoc(ref, order);
  return orderNumber;
}

export async function submitProductionOrder(orderNumber) {
  const ref = doc(db, 'production_orders', orderNumber);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Production order not found');
  const data = snap.data();

  if (data.status !== 'DRAFT' && data.status !== 'PLANNED') throw new Error('Only DRAFT/PLANNED orders can be submitted');

  const approvalState = initializeApprovalState('productionOrder', data.producedBy);
  await updateDoc(ref, {
    status: approvalState.status,
    currentApprovalStep: approvalState.currentStep,
    approvalState,
    submittedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  return approvalState;
}

export async function processProductionOrderApproval(orderNumber, action, actorRole, actorName, actorUid) {
  const ref = doc(db, 'production_orders', orderNumber);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Production order not found');
  const data = snap.data();

  const result = processApproval(data.approvalState, action, actorRole, actorName, actorUid);
  if (!result.success) throw new Error(result.message);

  const updates = {
    approvalState: { ...data.approvalState, steps: result.steps, ...result },
    currentApprovalStep: result.currentStep,
    status: result.newStatus,
    updatedAt: serverTimestamp()
  };

  if (result.approvedAt) updates.approvedAt = result.approvedAt;
  if (result.rejectedAt) updates.rejectedAt = result.rejectedAt;

  await updateDoc(ref, updates);
  return { ...result, orderNumber };
}

export async function startProductionOrder(orderNumber, startedByUid, startedByName) {
  const ref = doc(db, 'production_orders', orderNumber);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Production order not found');
  const data = snap.data();

  if (data.status !== 'APPROVED' && data.status !== 'RELEASED') throw new Error('Order must be APPROVED/RELEASED to start');

  // Validate bin assignments exist for all ingredients
  const binAssignments = data.binAssignments || {};
  for (const ing of data.plannedConsumption) {
    if (!binAssignments[ing.itemId] || !binAssignments[ing.itemId].fromBinId) {
      throw new Error(`No source bin assigned for ${ing.itemName}. Please select a bin before starting.`);
    }
  }

  // Post CONSUMPTION ledger entries from assigned bins
  const ledgerEntries = data.plannedConsumption.map(ing => {
    const assignment = binAssignments[ing.itemId] || {};
    return {
      itemId: ing.itemId,
      lotId: null,
      fromWarehouseId: null,
      toWarehouseId: null,
      fromBinId: assignment.fromBinId,
      toBinId: null,
      movementType: 'CONSUMPTION',
      qty: ing.plannedQty,
      unitOfMeasure: ing.unitOfMeasure,
      referenceType: 'PRODUCTION_ORDER',
      referenceId: orderNumber,
      performedBy: startedByUid,
      performedAt: serverTimestamp(),
      notes: `Production ${orderNumber} - CONSUMED ${ing.plannedQty} ${ing.unitOfMeasure} from bin ${assignment.fromBinId}`
    };
  });
  await createStockLedgerEntry(ledgerEntries, startedByUid);

  await updateDoc(ref, {
    status: 'IN_PROGRESS',
    actualStartDate: serverTimestamp(),
    startedBy: startedByUid,
    startedByName,
    updatedAt: serverTimestamp()
  });
}

export async function completeProductionOrder(orderNumber, completedByUid, completedByName, actualData) {
  const ref = doc(db, 'production_orders', orderNumber);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Production order not found');
  const data = snap.data();

  if (data.status !== 'IN_PROGRESS') throw new Error('Order must be IN_PROGRESS to complete');

  // Calculate variances
  const actualConsumption = actualData.actualConsumption || [];
  const actualPowderKg = actualData.actualPowderKg || 0;
  const outputLotId = actualData.outputLotId || `L-FG-${new Date().toISOString().slice(0, 10)}-${Math.random().toString(36).slice(2, 7)}`;

  // Build actual consumption with variance
  const actualConsumptionWithVariance = actualConsumption.map(act => {
    const planned = data.plannedConsumption.find(p => p.itemId === act.itemId) || {};
    const plannedQty = planned.plannedQty || 0;
    const actualQty = Number(act.actualQty) || 0;
    const variance = actualQty - plannedQty;
    const variancePercent = plannedQty > 0 ? (variance / plannedQty * 100) : 0;
    return {
      itemId: act.itemId,
      itemName: act.itemName,
      plannedQty,
      actualQty,
      unitOfMeasure: act.unitOfMeasure || planned.unitOfMeasure || 'kg',
      lotId: act.lotId,
      variance,
      variancePercent: Number(variancePercent.toFixed(2))
    };
  });

  // Powder variance
  const plannedPowder = data.plannedPowderKg;
  const powderVariance = actualPowderKg - plannedPowder;
  const powderVariancePercent = plannedPowder > 0 ? (powderVariance / plannedPowder * 100) : 0;
  const actualYieldPercent = plannedPowder > 0 ? (actualPowderKg / plannedPowder * 100) : 0;

  // Input lots for traceability
  const inputLots = actualConsumption.map(act => ({
    itemId: act.itemId,
    lotId: act.lotId,
    qtyUsed: Number(act.actualQty) || 0
  }));

  // Packing plan calculations
  const { calculateSachetsAndCartons } = await import('./resourcePlanning');
  const gramSpecs = await import('../config/firebase').then(() => import('../context/ConfigContext')).catch(() => ({ gramSpecs: {} }));
  // Note: In real implementation, would fetch from ConfigContext

  // Post stock ledger CONSUMPTION for actuals — from assigned bins
  const binAssignments = data.binAssignments || {};
  const ledgerEntries = actualConsumptionWithVariance.map(act => {
    const assignment = binAssignments[act.itemId] || {};
    return {
      itemId: act.itemId,
      lotId: act.lotId,
      fromWarehouseId: null,
      toWarehouseId: null,
      fromBinId: assignment.fromBinId,
      toBinId: null,
      movementType: 'CONSUMPTION',
      qty: act.actualQty,
      unitOfMeasure: act.unitOfMeasure,
      referenceType: 'PRODUCTION_ORDER',
      referenceId: orderNumber,
      performedBy: completedByUid,
      performedAt: serverTimestamp(),
      notes: `Production ${orderNumber} - CONSUMED ${act.actualQty} ${act.unitOfMeasure} from bin ${assignment.fromBinId}`
    };
  });
  await createStockLedgerEntry(ledgerEntries, completedByUid);

  // Post PRODUCTION_OUTPUT to destination bin
  const outputEntry = {
    itemId: 'FINISHED_POWDER',
    lotId: outputLotId,
    fromWarehouseId: null,
    toWarehouseId: null,
    fromBinId: null,
    toBinId: data.destinationBinId || null,
    movementType: 'PRODUCTION_OUTPUT',
    qty: actualPowderKg,
    unitOfMeasure: 'kg',
    referenceType: 'PRODUCTION_ORDER',
    referenceId: orderNumber,
    performedBy: completedByUid,
    performedAt: serverTimestamp(),
    notes: `Production ${orderNumber} - OUTPUT ${actualPowderKg} kg powder (Lot: ${outputLotId}) to bin ${data.destinationBinId || 'unspecified'}`
  };
  await createStockLedgerEntry([outputEntry], completedByUid);

  await updateDoc(doc(db, 'production_orders', orderNumber), {
    status: 'COMPLETED',
    actualEndDate: serverTimestamp(),
    actualConsumption: actualConsumptionWithVariance,
    actualPowderKg,
    powderVariance,
    powderVariancePercent,
    actualYieldPercent,
    inputLots,
    outputLotId,
    completedBy: completedByUid,
    completedByName,
    recordedBy: completedByUid,
    recordedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}

export async function recordActualConsumption(orderNumber, actualConsumption, recordedByUid, recordedByName) {
  const ref = doc(db, 'production_orders', orderNumber);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Production order not found');
  const data = snap.data();

  const actualConsumptionWithVariance = actualConsumption.map(act => {
    const planned = data.plannedConsumption.find(p => p.itemId === act.itemId) || {};
    const plannedQty = planned.plannedQty || 0;
    const actualQty = Number(act.actualQty) || 0;
    const variance = actualQty - plannedQty;
    const variancePercent = plannedQty > 0 ? (variance / plannedQty * 100) : 0;
    return {
      itemId: act.itemId,
      itemName: act.itemName,
      plannedQty,
      actualQty,
      unitOfMeasure: act.unitOfMeasure || planned.unitOfMeasure || 'kg',
      lotId: act.lotId,
      variance,
      variancePercent: Number(variancePercent.toFixed(2))
    };
  });

  await updateDoc(ref, {
    actualConsumption: actualConsumptionWithVariance,
    recordedBy: recordedByUid,
    recordedByName,
    recordedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}

export async function recordPowderOutput(orderNumber, actualPowderKg, outputLotId, recordedByUid) {
  const ref = doc(db, 'production_orders', orderNumber);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Production order not found');
  const data = snap.data();

  const plannedPowder = data.plannedPowderKg;
  const powderVariance = actualPowderKg - plannedPowder;
  const powderVariancePercent = plannedPowder > 0 ? (powderVariance / plannedPowder * 100) : 0;
  const actualYieldPercent = plannedPowder > 0 ? (actualPowderKg / plannedPowder * 100) : 0;

  await updateDoc(ref, {
    actualPowderKg,
    powderVariance,
    powderVariancePercent,
    actualYieldPercent,
    outputLotId: outputLotId || `L-FG-${new Date().toISOString().slice(0, 10)}-${Math.random().toString(36).slice(2, 7)}`,
    recordedBy: recordedByUid,
    recordedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}

export async function updatePackingPlan(orderNumber, packingPlan) {
  const ref = doc(db, 'production_orders', orderNumber);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Production order not found');
  const data = snap.data();

  // Calculate planned sachets/cartons from powder kg + packing plan + gram specs
  // This would use the resourcePlanning engine with gram specs
  const plannedSachets = {};
  const plannedCartons = {};

  await updateDoc(ref, {
    packingPlan,
    plannedSachets,
    plannedCartons,
    updatedAt: serverTimestamp()
  });
}

// ─── PACKING ACTUALS ────────────────────────────────────────────────

export async function recordPackingActuals(orderNumber, actuals) {
  // actuals: [{ sku, date, plannedSachets, actualSachets, plannedCartons, actualCartons }]
  const batch = writeBatch(db);
  for (const a of actuals) {
    const ref = doc(PACKING_ACTUALS_COLLECTION);
    batch.set(ref, {
      productionOrderId: orderNumber,
      sku: a.sku,
      date: a.date,
      plannedSachets: a.plannedSachets,
      actualSachets: a.actualSachets,
      plannedCartons: a.plannedCartons,
      actualCartons: a.actualCartons,
      varianceSachets: a.actualSachets - a.plannedSachets,
      variancePercent: a.plannedCartons > 0 ? ((a.actualCartons - a.plannedCartons) / a.plannedCartons * 100) : 0,
      recordedBy: a.recordedBy,
      recordedAt: serverTimestamp()
    });
  }
  await batch.commit();
}

export async function getPackingActuals(orderNumber) {
  const q = query(PACKING_ACTUALS_COLLECTION, where('productionOrderId', '==', orderNumber), orderBy('recordedAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// ─── GET / SUBSCRIBE ────────────────────────────────────────────────

export async function getProductionOrder(orderNumber) {
  const snap = await getDoc(doc(db, 'production_orders', orderNumber));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

export function subscribeToProductionOrders(callback, filter = {}) {
  let q = query(PROD_ORDERS_COLLECTION, orderBy('createdAt', 'desc'));
  if (filter.status) q = query(PROD_ORDERS_COLLECTION, where('status', '==', filter.status), orderBy('createdAt', 'desc'));
  if (filter.bomId) q = query(PROD_ORDERS_COLLECTION, where('bomId', '==', filter.bomId), orderBy('createdAt', 'desc'));
  if (filter.producedBy) q = query(PROD_ORDERS_COLLECTION, where('producedBy', '==', filter.producedBy), orderBy('createdAt', 'desc'));

  return onSnapshot(q, (snap) => {
    const orders = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    callback(orders);
  }, (err) => {
    if (err.code !== 'permission-denied') console.error('production orders subscription error:', err);
    callback([]);
  });
}

export async function getAllProductionOrders() {
  const q = query(PROD_ORDERS_COLLECTION, orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function getPendingApprovalsForRole(userRole) {
  const q = query(PROD_ORDERS_COLLECTION, orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  const all = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  return all.filter(order => {
    if (!order.approvalState || !order.approvalState.approvalEnabled) return false;
    if (order.approvalState.status !== 'PENDING_APPROVAL') return false;
    const step = order.approvalState.steps?.find(s => s.status === 'PENDING');
    return step ? step.role === userRole : false;
  });
}

// ─── VARIANCE CALCULATIONS ──────────────────────────────────────────

export async function calculateProductionVariance(productionOrder, packingActuals = []) {
  const { plannedConsumption, actualConsumption, plannedPowderKg, actualPowderKg, costSummary, packingPlan } = productionOrder;

  // Get rates from costSummary snapshot
  const itemRates = costSummary?.ratesSnapshot?.items || {};
  const packagingRatesSnapshot = costSummary?.ratesSnapshot?.packaging || {};

  // Fetch current packaging config for selling prices (may have been updated after order creation)
  let currentPackaging = {};
  try {
    const { doc, getDoc } = await import('firebase/firestore');
    const { db } = await import('../config/firebase');
    const snap = await getDoc(doc(db, 'config', 'settings'));
    if (snap.exists()) {
      const data = snap.data();
      currentPackaging = data.packagingCosts || {};
    }
  } catch (e) {
    console.warn('Could not fetch current packaging config:', e);
  }

  // Merge snapshot with current config (current takes precedence for selling prices AND piecesPerCarton)
  const packagingRates = {};
  for (const sku of SKU_IDS) {
    packagingRates[sku] = {
      ...packagingRatesSnapshot[sku],
      ...currentPackaging[sku],
      // Ensure sellingPricePerCarton comes from current config if available
      sellingPricePerCarton: currentPackaging[sku]?.sellingPricePerCarton || packagingRatesSnapshot[sku]?.sellingPricePerCarton || 0,
      // Ensure piecesPerCarton comes from current config for legacy order fallback
      piecesPerCarton: currentPackaging[sku]?.piecesPerCarton || packagingRatesSnapshot[sku]?.piecesPerCarton || 0
    };
  }

  // Aggregate actual cartons from packingActuals collection
  const actualCartonsFromPacking = {};
  for (const pa of packingActuals) {
    const sku = pa.sku?.toString() || '';
    actualCartonsFromPacking[sku] = (actualCartonsFromPacking[sku] || 0) + (pa.actualCartons || 0);
  }

  // Raw material variance (qty + cost)
  const rawMaterialVariance = actualConsumption.map(act => {
    const planned = plannedConsumption.find(p => p.itemId === act.itemId) || {};
    const plannedQty = planned.plannedQty || 0;
    const actualQty = act.actualQty || 0;
    const variance = actualQty - plannedQty;
    const variancePercent = plannedQty > 0 ? (variance / plannedQty * 100) : 0;
    const stdCost = itemRates[act.itemId] || act.standardCost || 0;
    const plannedCost = plannedQty * stdCost;
    const actualCost = actualQty * stdCost;
    const costVariance = actualCost - plannedCost;
    const costVariancePercent = plannedCost > 0 ? (costVariance / plannedCost * 100) : 0;
    return {
      itemId: act.itemId,
      itemName: act.itemName,
      plannedQty,
      actualQty,
      unitOfMeasure: act.unitOfMeasure,
      variance,
      variancePercent: Number(variancePercent.toFixed(2)),
      plannedCost: Number(plannedCost.toFixed(2)),
      actualCost: Number(actualCost.toFixed(2)),
      costVariance: Number(costVariance.toFixed(2)),
      costVariancePercent: Number(costVariancePercent.toFixed(2)),
      status: Math.abs(variancePercent) > 5 ? 'CRITICAL' : Math.abs(variancePercent) > 2 ? 'WARNING' : 'OK'
    };
  });

  // Powder variance
  const powderVariance = actualPowderKg - plannedPowderKg;
  const powderVariancePercent = plannedPowderKg > 0 ? (powderVariance / plannedPowderKg * 100) : 0;
  const actualYieldPercent = plannedPowderKg > 0 ? (actualPowderKg / plannedPowderKg * 100) : 0;

  // Packing variance (qty + cost) - using plannedCartons from order, packingActuals for actual
  // Fallback: if plannedCartons not populated (legacy orders), calculate from BOM/packingPlan
  const packingVariance = {};
  let totalPlannedCartonCost = 0;
  let totalActualCartonCost = 0;
  let totalPlannedRevenue = 0;
  let totalActualRevenue = 0;
  for (const sku of SKU_IDS) {
    let planned = productionOrder.plannedCartons?.[sku] || 0;
    // Fallback for legacy orders: calculate from packingPlan percentages
    if (planned === 0 && productionOrder.plannedPowderKg && productionOrder.packingPlan) {
      const pct = productionOrder.packingPlan[sku] || 0;
      if (pct > 0) {
        const spec = packagingRates[sku];
        const piecesPerCarton = spec?.piecesPerCarton || 0;
        if (piecesPerCarton > 0) {
          const powderForSku = productionOrder.plannedPowderKg * (pct / 100);
          const sachets = Math.floor((powderForSku * 1000) / Number(sku));
          planned = Math.round(sachets / piecesPerCarton);
        }
      }
    }
    const actual = actualCartonsFromPacking[sku] || 0;
    const variance = actual - planned;
    const variancePercent = planned > 0 ? (variance / planned * 100) : 0;
    
    // Carton cost variance
    const pkg = packagingRates[sku];
    const plannedCartonCost = planned * (pkg?.cartonCost || 0);
    const actualCartonCost = actual * (pkg?.cartonCost || 0);
    const cartonCostVariance = actualCartonCost - plannedCartonCost;
    const cartonCostVariancePercent = plannedCartonCost > 0 ? (cartonCostVariance / plannedCartonCost * 100) : 0;

    // Revenue & margin (using selling price from packaging config)
    const plannedRevenue = planned * (pkg?.sellingPricePerCarton || 0);
    const actualRevenue = actual * (pkg?.sellingPricePerCarton || 0);
    const revenueVariance = actualRevenue - plannedRevenue;
    const revenueVariancePercent = plannedRevenue > 0 ? (revenueVariance / plannedRevenue * 100) : 0;
    
    const plannedProfit = plannedRevenue - plannedCartonCost;
    const actualProfit = actualRevenue - actualCartonCost;
    const profitVariance = actualProfit - plannedProfit;
    const profitVariancePercent = plannedProfit > 0 ? (profitVariance / plannedProfit * 100) : 0;
    
    const plannedMarginPercent = plannedRevenue > 0 ? ((plannedProfit / plannedRevenue) * 100) : 0;
    const actualMarginPercent = actualRevenue > 0 ? ((actualProfit / actualRevenue) * 100) : 0;
    const marginVariance = actualMarginPercent - plannedMarginPercent;
    
    totalPlannedCartonCost += plannedCartonCost;
    totalActualCartonCost += actualCartonCost;
    totalPlannedRevenue += plannedRevenue;
    totalActualRevenue += actualRevenue;
    
    packingVariance[sku] = {
      plannedCartons: planned,
      actualCartons: actual,
      variance,
      variancePercent: Number(variancePercent.toFixed(2)),
      plannedCost: Number(plannedCartonCost.toFixed(2)),
      actualCost: Number(actualCartonCost.toFixed(2)),
      costVariance: Number(cartonCostVariance.toFixed(2)),
      costVariancePercent: Number(cartonCostVariancePercent.toFixed(2)),
      plannedRevenue: Number(plannedRevenue.toFixed(2)),
      actualRevenue: Number(actualRevenue.toFixed(2)),
      revenueVariance: Number(revenueVariance.toFixed(2)),
      revenueVariancePercent: Number(revenueVariancePercent.toFixed(2)),
      plannedProfit: Number(plannedProfit.toFixed(2)),
      actualProfit: Number(actualProfit.toFixed(2)),
      profitVariance: Number(profitVariance.toFixed(2)),
      profitVariancePercent: Number(profitVariancePercent.toFixed(2)),
      plannedMarginPercent: Number(plannedMarginPercent.toFixed(1)),
      actualMarginPercent: Number(actualMarginPercent.toFixed(1)),
      marginVariance: Number(marginVariance.toFixed(1)),
      status: Math.abs(variancePercent) > 5 ? 'CRITICAL' : Math.abs(variancePercent) > 2 ? 'WARNING' : 'OK'
    };
  }

  // Total cost variance
  const plannedIngredientCost = rawMaterialVariance.reduce((s, v) => s + v.plannedCost, 0);
  const actualIngredientCost = rawMaterialVariance.reduce((s, v) => s + v.actualCost, 0);
  const ingredientCostVariance = actualIngredientCost - plannedIngredientCost;
  const ingredientCostVariancePercent = plannedIngredientCost > 0 ? (ingredientCostVariance / plannedIngredientCost * 100) : 0;

  const cartonCostVariance = totalActualCartonCost - totalPlannedCartonCost;
  const cartonCostVariancePercent = totalPlannedCartonCost > 0 ? (cartonCostVariance / totalPlannedCartonCost * 100) : 0;

  // Revenue & margin totals
  const totalPlannedProfit = totalPlannedRevenue - totalPlannedCartonCost;
  const totalActualProfit = totalActualRevenue - totalActualCartonCost;
  const totalProfitVariance = totalActualProfit - totalPlannedProfit;
  const totalProfitVariancePercent = totalPlannedProfit > 0 ? (totalProfitVariance / totalPlannedProfit * 100) : 0;
  const plannedMarginPercent = totalPlannedRevenue > 0 ? ((totalPlannedProfit / totalPlannedRevenue) * 100) : 0;
  const actualMarginPercent = totalActualRevenue > 0 ? ((totalActualProfit / totalActualRevenue) * 100) : 0;
  const marginVariance = actualMarginPercent - plannedMarginPercent;

  const plannedTotalCost = plannedIngredientCost + totalPlannedCartonCost;
  const actualTotalCost = actualIngredientCost + totalActualCartonCost;
  const totalCostVariance = actualTotalCost - plannedTotalCost;
  const totalCostVariancePercent = plannedTotalCost > 0 ? (totalCostVariance / plannedTotalCost * 100) : 0;

  // Cost per kg output variance
  const plannedCostPerKg = costSummary?.costPerKgOutput || 0;
  const actualCostPerKg = actualPowderKg > 0 ? actualTotalCost / actualPowderKg : 0;
  const costPerKgVariance = actualCostPerKg - plannedCostPerKg;
  const costPerKgVariancePercent = plannedCostPerKg > 0 ? (costPerKgVariance / plannedCostPerKg * 100) : 0;

  return {
    rawMaterialVariance,
    powder: {
      planned: plannedPowderKg,
      actual: actualPowderKg,
      variance: powderVariance,
      variancePercent: Number(powderVariancePercent.toFixed(2)),
      actualYieldPercent: Number(actualYieldPercent.toFixed(2))
    },
    packing: packingVariance,
    cost: {
      ingredient: {
        planned: Number(plannedIngredientCost.toFixed(2)),
        actual: Number(actualIngredientCost.toFixed(2)),
        variance: Number(ingredientCostVariance.toFixed(2)),
        variancePercent: Number(ingredientCostVariancePercent.toFixed(2))
      },
      carton: {
        planned: Number(totalPlannedCartonCost.toFixed(2)),
        actual: Number(totalActualCartonCost.toFixed(2)),
        variance: Number(cartonCostVariance.toFixed(2)),
        variancePercent: Number(cartonCostVariancePercent.toFixed(2))
      },
      total: {
        planned: Number(plannedTotalCost.toFixed(2)),
        actual: Number(actualTotalCost.toFixed(2)),
        variance: Number(totalCostVariance.toFixed(2)),
        variancePercent: Number(totalCostVariancePercent.toFixed(2))
      },
      costPerKg: {
        planned: Number(plannedCostPerKg.toFixed(2)),
        actual: Number(actualCostPerKg.toFixed(2)),
        variance: Number(costPerKgVariance.toFixed(2)),
        variancePercent: Number(costPerKgVariancePercent.toFixed(2))
      }
    },
    revenue: {
      planned: Number(totalPlannedRevenue.toFixed(2)),
      actual: Number(totalActualRevenue.toFixed(2)),
      variance: Number((totalActualRevenue - totalPlannedRevenue).toFixed(2)),
      variancePercent: totalPlannedRevenue > 0 ? Number(((totalActualRevenue - totalPlannedRevenue) / totalPlannedRevenue * 100).toFixed(2)) : 0
    },
    profit: {
      planned: Number(totalPlannedProfit.toFixed(2)),
      actual: Number(totalActualProfit.toFixed(2)),
      variance: Number(totalProfitVariance.toFixed(2)),
      variancePercent: totalPlannedProfit > 0 ? Number((totalProfitVariance / totalPlannedProfit * 100).toFixed(2)) : 0
    },
    margin: {
      plannedPercent: Number(plannedMarginPercent.toFixed(1)),
      actualPercent: Number(actualMarginPercent.toFixed(1)),
      variance: Number(marginVariance.toFixed(1))
    }
  };
}