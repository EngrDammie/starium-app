// src/pages/Dashboard.jsx
import { useState, useEffect, useMemo } from 'react';
import Layout from '../components/Layout';
import { useConfig } from '../context/ConfigContext';
import { useAuth } from '../context/AuthContext';
import { subscribeToShiftTests } from '../services/qcOperations';
import { subscribeToActiveUsers } from '../services/presenceOperations';
import { subscribeToActiveEmptySilos, getQueuedEmptySilos } from '../services/emptySiloOperations';
import { subscribeToActiveStoppedMachines } from '../services/stoppedMachineOperations';
import { subscribeToShiftCartonRecords } from '../services/cartonOperations';
import { subscribeToShiftLaminateRecords } from '../services/laminateOperations';
import { subscribeToShiftPalletTransfers } from '../services/palletTransferOperations';
import { subscribeToProductionOrders } from '../services/productionOperations';
import { Link } from 'react-router-dom';
import { subscribeToAllStringWeights, getShiftDateInfo } from '../services/qcStringWeightOperations';
import { subscribeToAllBagInspections } from '../services/qcBagInspectionOperations';
import { subscribeToAllCartonInspections } from '../services/qcCartonInspectionOperations';
import { subscribeToLeaveRequests } from '../services/leaveOperations';
import { currentStageIndex, userCanActAtStage } from '../services/leaveWorkflow';
import { toLocalDate } from '../services/leaveCalculations';
import { pluralize } from '../services/formatUtils';
import { calculateStringWeightAverages } from '../services/stringWeightAverages';

export default function Dashboard() {
  const { config, loadingConfig } = useConfig();
  const { currentUser, systemRole, departmentRoles, actionRoles, firstName } = useAuth();

  const [level9Count, setLevel9Count] = useState(0);
  const [botCount, setBotCount] = useState(0);
  const [activeUsersCount, setActiveUsersCount] = useState(0);
  const [emptySilosCount, setEmptySilosCount] = useState(0);
  const [stoppedCount, setStoppedCount] = useState(0);
  const [cartonWaste, setCartonWaste] = useState({ wasted: 0, wastePercent: 0 });
  const [laminateWaste, setLaminateWaste] = useState({ wasteCollected: 0, wastePercent: 0 });
  const [currentShift, setCurrentShift] = useState('--');
  const [swCount, setSwCount] = useState(0);
  const [biCount, setBiCount] = useState(0);
  const [ciCount, setCiCount] = useState(0);
  const [palletTransfer, setPalletTransfer] = useState({ totalPallets: 0, totalCartons: 0, perGram: {} });
  // Leave, for the card below. One subscription serves both facts the card
  // shows; filtering per-purpose would subscribe twice to the same list.
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [varianceMetrics, setVarianceMetrics] = useState({
    totalOrders: 0,
    avgCostVariance: 0,
    avgYieldVariance: 0,
    avgMarginPercent: 0,
    criticalCount: 0,
    warningCount: 0
  });

  const sachetTotal = swCount + biCount + ciCount;

// String Weight Averages state
const [stringWeightAverages, setStringWeightAverages] = useState({
  totalChecks: 0,
  totalWeightReadings: 0,
  perGram: {},
  overallAvg: null,
  gramOrder: []
});

  useEffect(() => {
    if (loadingConfig) return;
    const currentHour = new Date().getHours();
    setCurrentShift((currentHour >= config.dayShiftStart && currentHour < config.nightShiftStart) ? 'DAY' : 'NIGHT');
  }, [config, loadingConfig]);

  useEffect(() => {
    if (loadingConfig) return;

    const unsubLevel9 = subscribeToShiftTests('level9', config, (tests) => {
      setLevel9Count(tests.length);
    });
    
    const unsubBot = subscribeToShiftTests('bot', config, (tests) => {
      setBotCount(tests.length);
    });

    const unsubPresence = subscribeToActiveUsers((users) => {
      setActiveUsersCount(users.length);
    });

    const unsubEmpty = subscribeToActiveEmptySilos((records) => {
      const queued = getQueuedEmptySilos();
      setEmptySilosCount(records.length + queued.filter(r => !r.noLongerEmptyAt).length);
    });

    const unsubStopped = subscribeToActiveStoppedMachines((records) => {
      setStoppedCount(records.filter(r => !r.startedAt).length);
    });

    const unsubCarton = subscribeToShiftCartonRecords(config, (records) => {
      const totalWasted = records.reduce((sum, r) => sum + (r.wasted || 0), 0);
      const totalUsed = records.reduce((sum, r) => sum + (r.used || 0), 0);
      const totalProcessed = totalUsed + totalWasted;
      setCartonWaste({
        wasted: totalWasted,
        wastePercent: totalProcessed > 0 ? Math.round((totalWasted / totalProcessed) * 10000) / 100 : 0
      });
    });

    const unsubLaminate = subscribeToShiftLaminateRecords(config, (records) => {
      const machinesMap = {};
      for (const r of records) {
        if (!machinesMap[r.machineId]) {
          machinesMap[r.machineId] = { totalLaminateUsed: 0, totalWasteCollected: 0 };
        }
        machinesMap[r.machineId].totalLaminateUsed = r.totalLaminateUsed || 0;
        machinesMap[r.machineId].totalWasteCollected += (r.wasteCollected || 0);
      }
      const machineTotals = Object.values(machinesMap);
      const totalWaste = machineTotals.reduce((s, m) => s + m.totalWasteCollected, 0);
      const totalUsed = machineTotals.reduce((s, m) => s + m.totalLaminateUsed, 0);
      setLaminateWaste({
        wasteCollected: totalWaste,
        wastePercent: totalUsed > 0 ? Math.round((totalWaste / totalUsed) * 10000) / 100 : 0
      });
    });

    const unsubPallet = subscribeToShiftPalletTransfers(config, (records) => {
      const syncedRecords = records.filter(r => r.synced);
      const perGram = {};
      let pallets = 0;
      let cartons = 0;
      for (const r of syncedRecords) {
        pallets += r.palletCount || 0;
        cartons += r.totalCartons || 0;
        if (!perGram[r.gram]) perGram[r.gram] = { pallets: 0, cartons: 0 };
        perGram[r.gram].pallets += r.palletCount || 0;
        perGram[r.gram].cartons += r.totalCartons || 0;
      }
      setPalletTransfer({ totalPallets: pallets, totalCartons: cartons, perGram });
    });

    return () => {
      unsubLevel9();
      unsubBot();
      unsubPresence();
      unsubEmpty();
      unsubStopped();
      unsubCarton();
      unsubLaminate();
      unsubPallet();
    };
  }, [config, loadingConfig]);

  // Leave data for the card below. Needs no config and no shift, so it
  // subscribes unconditionally rather than waiting on the factory setup.
  useEffect(() => {
    const unsubLeave = subscribeToLeaveRequests(setLeaveRequests);
    return () => { unsubLeave(); };
  }, []);

  // QC Sachet subscriptions
  useEffect(() => {
    if (loadingConfig) return;
    const { shift, date } = getShiftDateInfo(config);
    const docId = `qc_string_weight_${shift}_${date}`;
    const unsubSW = subscribeToAllStringWeights(docId, (records) => setSwCount(records.length));
    const unsubBI = subscribeToAllBagInspections(docId, (records) => setBiCount(records.length));
    const unsubCI = subscribeToAllCartonInspections(docId, (records) => setCiCount(records.length));
    return () => { unsubSW(); unsubBI(); unsubCI(); };
  }, [config, loadingConfig]);

  // String Weight Averages subscription — real-time running averages per gram
  useEffect(() => {
    if (loadingConfig) return;
    const { shift, date } = getShiftDateInfo(config);
    const docId = `qc_string_weight_${shift}_${date}`;
    
    // Subscribe to Firestore records
    const unsubSW = subscribeToAllStringWeights(docId, (records) => {
      const averages = calculateStringWeightAverages(records, config);
      setStringWeightAverages(averages);
    });

    // Also include queued (offline) records for instant feedback
    const updateFromQueue = () => {
      const queue = JSON.parse(localStorage.getItem('starium_qc_string_weight_queue') || '[]')
        .filter(q => q.approvalDocId === docId);
      if (queue.length) {
        const allRecords = [...records, ...queue];
        const averages = calculateStringWeightAverages(allRecords, config);
        setStringWeightAverages(averages);
      }
    };

    const queueInterval = setInterval(updateFromQueue, 2000);

    return () => { unsubSW(); clearInterval(queueInterval); };
  }, [config, loadingConfig]);

  // Variance metrics subscription
  useEffect(() => {
    const unsub = subscribeToProductionOrders((orders) => {
      const completed = orders.filter(o => o.status === 'COMPLETED');
      const withVariance = completed.filter(o => o.variance);
      
      if (withVariance.length === 0) {
        setVarianceMetrics({ totalOrders: 0, avgCostVariance: 0, avgYieldVariance: 0, avgMarginPercent: 0, criticalCount: 0, warningCount: 0 });
        return;
      }

      const avgCostVariance = withVariance.reduce((sum, o) => sum + (o.variance?.cost?.total?.variancePercent || 0), 0) / withVariance.length;
      const avgYieldVariance = withVariance.reduce((sum, o) => sum + (o.variance?.powder?.variancePercent || 0), 0) / withVariance.length;
      const avgMarginPercent = withVariance.reduce((sum, o) => sum + (o.variance?.margin?.variance || 0), 0) / withVariance.length;
      const criticalCount = withVariance.reduce((sum, o) => {
        let count = 0;
        if (Math.abs(o.variance?.cost?.total?.variancePercent || 0) > 5) count++;
        if (Math.abs(o.variance?.powder?.variancePercent || 0) > 5) count++;
        return sum + count;
      }, 0);
      const warningCount = withVariance.reduce((sum, o) => {
        let count = 0;
        const costVar = Math.abs(o.variance?.cost?.total?.variancePercent || 0);
        const yieldVar = Math.abs(o.variance?.powder?.variancePercent || 0);
        if (costVar > 2 && costVar <= 5) count++;
        if (yieldVar > 2 && yieldVar <= 5) count++;
        return sum + count;
      }, 0);

      setVarianceMetrics({
        totalOrders: completed.length,
        avgCostVariance: Number(avgCostVariance.toFixed(2)),
        avgYieldVariance: Number(avgYieldVariance.toFixed(2)),
        avgMarginPercent: Number(avgMarginPercent.toFixed(2)),
        criticalCount,
        warningCount
      });
    });
    return () => unsub();
  }, []);

  const isAdminOrQcManager = systemRole === 'super_admin' || (departmentRoles || []).includes('qc_manager');

  // ─── The leave card's two facts (blueprint section 12) ────────────────────
  //
  // FACT 1: who is away today. NAMES AND DATES ONLY — never the reason. A
  // compassionate leave reason can involve family bereavement or illness, and
  // the whole factory floor can see this dashboard. Approving someone is a
  // different thing from being entitled to know why they are ill.
  const policy = config?.leavePolicy;
  const awayToday = useMemo(() => {
    const today = toLocalDate(new Date());
    return leaveRequests.filter(r => {
      if (r.status !== 'approved') return false;
      const start = toLocalDate(r.leaveCommences);
      const end = toLocalDate(r.leaveEnds);
      return start && end && today >= start && today <= end;
    }).sort((a, b) => (a.employeeName || '').localeCompare(b.employeeName || ''));
  }, [leaveRequests]);

  // FACT 2: requests waiting on THIS viewer's signature — only shown to the
  // people who can actually act, so a machine operator's dashboard never
  // advertises a queue that is none of their business.
  const waitingOnMe = useMemo(() => {
    if (!policy) return [];
    const user = { uid: currentUser?.uid, systemRole, actionRoles: actionRoles || [] };
    return leaveRequests.filter(r => {
      const at = currentStageIndex(r, policy);
      if (at === -1) return false;
      return userCanActAtStage({ request: r, policy, stageIndex: at, user }).can;
    });
  }, [leaveRequests, policy, currentUser?.uid, systemRole, actionRoles]);


  // 🎯 TRUE ENTERPRISE FIX: 100% Dynamic! No hardcoded maps allowed.
  const userCategories = [...new Set(
    departmentRoles.map(roleId => {
      // Find the exact role in the live database configuration
      const roleDef = (config?.departmentRoles || []).find(r => r.id === roleId);
      
      // If found, use the official database Category. 
      // If not, just format the raw ID (e.g. "new_dept" -> "New Dept") so it never crashes.
      return roleDef ? roleDef.category : roleId.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    }).filter(Boolean)
  )];

  return (
    <Layout title="Factory Command Center" subtitle={`Live Overview • ${currentShift} Shift`} maxWidth="max-w-7xl">
      
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-primary/20 to-transparent border-l-4 border-primary p-6 rounded-r-xl mb-8 animate-[fadeIn_0.5s_ease-out]">
        <h2 className="text-2xl font-bold text-white mb-1">
          Welcome back, <span className="text-primary">{firstName || 'Operator'}</span>
        </h2>
        <p className="text-gray-400 text-sm mb-2 font-mono">{currentUser?.email}</p>
        
        <div className="flex flex-col gap-1 mt-3 pt-3 border-t border-primary/20">
          <p className="text-gray-400 text-sm">
            System Role: <span className="uppercase font-bold text-white tracking-wider">{systemRole.replace('_', ' ')}</span>
          </p>
          
          {systemRole === 'super_admin' ? (
             <p className="text-gray-400 text-sm">
              Departments: <span className="font-bold text-white">Full Factory Access</span>
            </p>
          ) : (
            userCategories.length > 0 && (
              <p className="text-gray-400 text-sm">
                Departments: <span className="font-bold text-white">{userCategories.join(', ')}</span>
              </p>
            )
          )}
        </div>
      </div>

      {/* Main Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6 mb-8">

        {/* Metric 1: Live Users */}
        {systemRole === 'super_admin' ? (
          <Link to="/active-users" className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-[0_0_20px_rgba(0,230,118,0.1)] relative overflow-hidden group hover:border-status-success/50 transition-colors animate-[fadeIn_0.5s_ease-out] block cursor-pointer">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">👥</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-status-success animate-pulse shadow-[0_0_8px_rgba(0,230,118,0.8)]"></span>
              Live Users
            </h3>
            <div className="text-5xl font-black text-white mb-1">{activeUsersCount} <span className="text-xl font-bold text-gray-400">{pluralize(activeUsersCount, 'user')}</span></div>
            <div className="text-status-success text-xs font-bold uppercase tracking-wider">Active Now</div>
          </Link>
        ) : (
          <div className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-[0_0_20px_rgba(0,230,118,0.1)] relative overflow-hidden group hover:border-status-success/50 transition-colors animate-[fadeIn_0.5s_ease-out]">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">👥</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-status-success animate-pulse shadow-[0_0_8px_rgba(0,230,118,0.8)]"></span>
              Live Users
            </h3>
            <div className="text-5xl font-black text-white mb-1">{activeUsersCount} <span className="text-xl font-bold text-gray-400">{pluralize(activeUsersCount, 'user')}</span></div>
            <div className="text-status-success text-xs font-bold uppercase tracking-wider">Active Now</div>
          </div>
        )}

        {/* Leave: away today + (for approvers) waiting on your signature.
            Names and dates ONLY — a compassionate leave reason is deeply
            personal, and everyone in the factory can see this card. */}
        <Link to="/my-leave" className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_0.5s_ease-out] block cursor-pointer">
          <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">🗓️</div>
          <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-status-warning animate-pulse shadow-[0_0_8px_rgba(255,152,0,0.8)]"></span>
            On Leave Today
          </h3>
          <div className="text-5xl font-black text-white mb-1">
            {awayToday.length} <span className="text-xl font-bold text-gray-400">{pluralize(awayToday.length, 'person')}</span>
          </div>
          {awayToday.length > 0 ? (
            <div className="text-gray-400 text-xs font-bold uppercase tracking-wider truncate">
              {awayToday.slice(0, 2).map(r => r.employeeName).join(', ')}
              {awayToday.length > 2 ? ` +${awayToday.length - 2} more` : ''}
            </div>
          ) : (
            <div className="text-status-success text-xs font-bold uppercase tracking-wider">Full attendance</div>
          )}
          {waitingOnMe.length > 0 && (
            <div className="mt-3 px-2 py-1 rounded-md bg-status-warning/20 text-status-warning text-[10px] font-bold uppercase tracking-wider text-center">
              ⏳ {waitingOnMe.length} waiting on your signature
            </div>
          )}
        </Link>

        {/* Metric 2: Level 9 Tests */}
        {systemRole === 'super_admin' || departmentRoles.some(r => ['qc_manager', 'prod_manager'].includes(r)) ? (
          <Link to="/level9-exec" className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_0.6s_ease-out] block cursor-pointer">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">🏭</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2">🏭 Level 9 Tests</h3>
            <div className="text-5xl font-black text-white mb-1">{level9Count} <span className="text-xl font-bold text-gray-400">{pluralize(level9Count, 'buggy', 'buggies')}</span></div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider">This Shift</div>
          </Link>
        ) : (
          <div className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_0.6s_ease-out]">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">🏭</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2">🏭 Level 9 Tests</h3>
            <div className="text-5xl font-black text-white mb-1">{level9Count} <span className="text-xl font-bold text-gray-400">{pluralize(level9Count, 'buggy', 'buggies')}</span></div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider">This Shift</div>
          </div>
        )}

        {/* Metric 3: BOT Tests */}
        {systemRole === 'super_admin' || departmentRoles.some(r => ['qc_manager', 'prod_manager'].includes(r)) ? (
          <Link to="/bot-exec" className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_0.7s_ease-out] block cursor-pointer">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">🤖</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2">🤖 BOT Tests</h3>
            <div className="text-5xl font-black text-white mb-1">{botCount} <span className="text-xl font-bold text-gray-400">{pluralize(botCount, 'test')}</span></div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider">This Shift</div>
          </Link>
        ) : (
          <div className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_0.7s_ease-out]">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">🤖</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2">🤖 BOT Tests</h3>
            <div className="text-5xl font-black text-white mb-1">{botCount} <span className="text-xl font-bold text-gray-400">{pluralize(botCount, 'test')}</span></div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider">This Shift</div>
          </div>
        )}

        {/* Metric 4: Empty Silos 🛢️ */}
        {systemRole === 'super_admin' || departmentRoles.some(r => ['qc_staff', 'qc_manager'].includes(r)) ? (
          <Link to="/empty-silos-report" className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-status-danger/50 transition-colors animate-[fadeIn_0.8s_ease-out] block cursor-pointer">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">🛢️</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-status-danger animate-pulse shadow-[0_0_8px_rgba(244,67,54,0.8)]"></span>
              🛢️ Empty Silos
            </h3>
            <div className="text-5xl font-black text-white mb-1">{emptySilosCount}<span className="text-2xl text-gray-500">/{config?.machines?.length || 0}</span></div>
            <div className="text-status-danger text-xs font-bold uppercase tracking-wider">Needs Fill</div>
          </Link>
        ) : (
          <div className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-status-danger/50 transition-colors animate-[fadeIn_0.8s_ease-out]">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">🛢️</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-status-danger animate-pulse shadow-[0_0_8px_rgba(244,67,54,0.8)]"></span>
              🛢️ Empty Silos
            </h3>
            <div className="text-5xl font-black text-white mb-1">{emptySilosCount}<span className="text-2xl text-gray-500">/{config?.machines?.length || 0}</span></div>
            <div className="text-status-danger text-xs font-bold uppercase tracking-wider">Needs Fill</div>
          </div>
        )}

        {/* Metric 5: Stopped Machines 🛑 */}
        {systemRole === 'super_admin' || departmentRoles.some(r => ['qc_staff', 'qc_manager'].includes(r)) ? (
          <Link to="/stopped-machines-report" className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-status-danger/50 transition-colors animate-[fadeIn_0.9s_ease-out] block cursor-pointer">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">🛑</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-status-danger animate-pulse shadow-[0_0_8px_rgba(244,67,54,0.8)]"></span>
              🛑 Stopped Machines
            </h3>
            <div className="text-5xl font-black text-white mb-1">{stoppedCount}<span className="text-2xl text-gray-500">/{config?.machines?.length || 0}</span></div>
            <div className="text-status-danger text-xs font-bold uppercase tracking-wider">Not Running</div>
          </Link>
        ) : (
          <div className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-status-danger/50 transition-colors animate-[fadeIn_0.9s_ease-out]">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">🛑</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-status-danger animate-pulse shadow-[0_0_8px_rgba(244,67,54,0.8)]"></span>
              🛑 Stopped Machines
            </h3>
            <div className="text-5xl font-black text-white mb-1">{stoppedCount}<span className="text-2xl text-gray-500">/{config?.machines?.length || 0}</span></div>
            <div className="text-status-danger text-xs font-bold uppercase tracking-wider">Not Running</div>
          </div>
        )}


        {/* Metric 6: Carton Waste */}
        {systemRole === 'super_admin' || departmentRoles.some(r => ['prod_manager', 'qc_manager', 'packaging_manager'].includes(r)) ? (
          <Link to="/carton-waste-report" className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_1s_ease-out] block cursor-pointer">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">📦</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2">📦 Carton Waste</h3>
            <div className="text-5xl font-black text-white mb-1">{cartonWaste.wasted.toLocaleString()} <span className="text-xl font-bold text-gray-400">{pluralize(cartonWaste.wasted, 'carton')}</span></div>
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: cartonWaste.wastePercent > (config?.cartonWaste?.targetWastePercent ?? 5) ? '#F44336' : '#00E676' }}>
              Waste {cartonWaste.wastePercent}%
            </div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider mt-1">This Shift</div>
          </Link>
        ) : (
          <div className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_1s_ease-out]">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">📦</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2">📦 Carton Waste</h3>
            <div className="text-5xl font-black text-white mb-1">{cartonWaste.wasted.toLocaleString()} <span className="text-xl font-bold text-gray-400">{pluralize(cartonWaste.wasted, 'carton')}</span></div>
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: cartonWaste.wastePercent > (config?.cartonWaste?.targetWastePercent ?? 5) ? '#F44336' : '#00E676' }}>
              Waste {cartonWaste.wastePercent}%
            </div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider mt-1">This Shift</div>
          </div>
        )}

        {/* Metric 7: Laminate Waste */}
        {systemRole === 'super_admin' || departmentRoles.some(r => ['prod_manager', 'qc_manager', 'packaging_manager'].includes(r)) ? (
          <Link to="/laminate-waste-report" className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_1s_ease-out] block cursor-pointer">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">🗑️</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2">🗑️ Laminate Waste</h3>
            <div className="text-5xl font-black text-white mb-1">{laminateWaste.wasteCollected.toFixed(2)} <span className="text-xl font-bold text-gray-400">kg</span></div>
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: laminateWaste.wastePercent > (config?.laminateWaste?.targetWastePercent ?? 5) ? '#F44336' : '#00E676' }}>
              Waste {laminateWaste.wastePercent}%
            </div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider mt-1">This Shift</div>
          </Link>
        ) : (
          <div className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_1s_ease-out]">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">🗑️</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2">🗑️ Laminate Waste</h3>
            <div className="text-5xl font-black text-white mb-1">{laminateWaste.wasteCollected.toFixed(2)} <span className="text-xl font-bold text-gray-400">kg</span></div>
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: laminateWaste.wastePercent > (config?.laminateWaste?.targetWastePercent ?? 5) ? '#F44336' : '#00E676' }}>
              Waste {laminateWaste.wastePercent}%
            </div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider mt-1">This Shift</div>
          </div>
        )}

        {/* Metric 8: Pallet Transfer */}
        {systemRole === 'super_admin' || departmentRoles.some(r => ['prod_manager', 'packaging_manager', 'qc_manager'].includes(r)) ? (
          <Link to="/pallet-transfer-report" className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_1s_ease-out] block cursor-pointer">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">📦</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2">📦 Cartons → Warehouse</h3>
            <div className="text-5xl font-black text-white mb-1">{palletTransfer.totalPallets} <span className="text-xl font-bold text-gray-400">{pluralize(palletTransfer.totalPallets, 'pallet')}</span></div>
            <div className="text-xs text-gray-400 mb-2">{palletTransfer.totalCartons.toLocaleString()} {pluralize(palletTransfer.totalCartons, 'carton')}</div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {Object.entries(palletTransfer.perGram).sort(([a],[b]) => Number(a)-Number(b)).map(([g, t]) => (
                <span key={g} className="bg-primary/10 text-primary text-[10px] px-2 py-0.5 rounded-full font-bold">{g}g: {t.cartons}</span>
              ))}
            </div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider mt-1">📊 View Report →</div>
          </Link>
        ) : (
          <div className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_1s_ease-out]">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">📦</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2">📦 Cartons → Warehouse</h3>
            <div className="text-5xl font-black text-white mb-1">{palletTransfer.totalPallets} <span className="text-xl font-bold text-gray-400">{pluralize(palletTransfer.totalPallets, 'pallet')}</span></div>
            <div className="text-xs text-gray-400 mb-2">{palletTransfer.totalCartons.toLocaleString()} {pluralize(palletTransfer.totalCartons, 'carton')}</div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {Object.entries(palletTransfer.perGram).sort(([a],[b]) => Number(a)-Number(b)).map(([g, t]) => (
                <span key={g} className="bg-primary/10 text-primary text-[10px] px-2 py-0.5 rounded-full font-bold">{g}g: {t.cartons}</span>
              ))}
            </div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider mt-1">This Shift</div>
          </div>
        )}

        {/* Metric 9: Production Variance — Cost */}
        {systemRole === 'super_admin' || departmentRoles.some(r => ['prod_manager', 'qc_manager', 'finance_manager', 'packaging_manager'].includes(r)) ? (
          <Link to="/production-variance" className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_1s_ease-out] block cursor-pointer">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">📊</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-primary animate-pulse shadow-[0_0_8px_rgba(0,230,118,0.8)]"></span>
              📊 Prod Variance — Cost
            </h3>
            <div className="text-5xl font-black text-white mb-1">
              {varianceMetrics.avgCostVariance > 0 ? '+' : ''}{varianceMetrics.avgCostVariance.toFixed(2)}%
            </div>
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: Math.abs(varianceMetrics.avgCostVariance) > 5 ? '#F44336' : Math.abs(varianceMetrics.avgCostVariance) > 2 ? '#FF9800' : '#00E676' }}>
              Avg Cost Variance
            </div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider mt-1">Last {varianceMetrics.totalOrders} completed</div>
          </Link>
        ) : (
          <div className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_1s_ease-out]">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">📊</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-primary animate-pulse shadow-[0_0_8px_rgba(0,230,118,0.8)]"></span>
              📊 Prod Variance — Cost
            </h3>
            <div className="text-5xl font-black text-white mb-1">
              {varianceMetrics.avgCostVariance > 0 ? '+' : ''}{varianceMetrics.avgCostVariance.toFixed(2)}%
            </div>
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: Math.abs(varianceMetrics.avgCostVariance) > 5 ? '#F44336' : Math.abs(varianceMetrics.avgCostVariance) > 2 ? '#FF9800' : '#00E676' }}>
              Avg Cost Variance
            </div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider mt-1">Last {varianceMetrics.totalOrders} completed</div>
          </div>
        )}

        {/* Metric 10: Production Variance — Yield */}
        {systemRole === 'super_admin' || departmentRoles.some(r => ['prod_manager', 'qc_manager', 'finance_manager', 'packaging_manager'].includes(r)) ? (
          <Link to="/production-variance" className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_1s_ease-out] block cursor-pointer">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">📈</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-status-warning animate-pulse shadow-[0_0_8px_rgba(255,152,0,0.8)]"></span>
              📈 Prod Variance — Yield
            </h3>
            <div className="text-5xl font-black text-white mb-1">
              {varianceMetrics.avgYieldVariance > 0 ? '+' : ''}{varianceMetrics.avgYieldVariance.toFixed(2)}%
            </div>
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: Math.abs(varianceMetrics.avgYieldVariance) > 5 ? '#F44336' : Math.abs(varianceMetrics.avgYieldVariance) > 2 ? '#FF9800' : '#00E676' }}>
              Avg Yield Variance
            </div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider mt-1">Last {varianceMetrics.totalOrders} completed</div>
          </Link>
        ) : (
          <div className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_1s_ease-out]">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">📈</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-status-warning animate-pulse shadow-[0_0_8px_rgba(255,152,0,0.8)]"></span>
              📈 Prod Variance — Yield
            </h3>
            <div className="text-5xl font-black text-white mb-1">
              {varianceMetrics.avgYieldVariance > 0 ? '+' : ''}{varianceMetrics.avgYieldVariance.toFixed(2)}%
            </div>
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: Math.abs(varianceMetrics.avgYieldVariance) > 5 ? '#F44336' : Math.abs(varianceMetrics.avgYieldVariance) > 2 ? '#FF9800' : '#00E676' }}>
              Avg Yield Variance
            </div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider mt-1">Last {varianceMetrics.totalOrders} completed</div>
          </div>
        )}

        {/* Metric 11: Production Variance — Margin */}
        {systemRole === 'super_admin' || departmentRoles.some(r => ['prod_manager', 'qc_manager', 'finance_manager', 'packaging_manager'].includes(r)) ? (
          <Link to="/production-variance" className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-warning/50 transition-colors animate-[fadeIn_1s_ease-out] block cursor-pointer">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">💰</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-warning animate-pulse shadow-[0_0_8px_rgba(255,193,7,0.8)]"></span>
              💰 Prod Variance — Margin
            </h3>
            <div className="text-5xl font-black text-white mb-1">
              {varianceMetrics.avgMarginPercent > 0 ? '+' : ''}{varianceMetrics.avgMarginPercent.toFixed(2)}%
            </div>
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: Math.abs(varianceMetrics.avgMarginPercent) > 5 ? '#F44336' : Math.abs(varianceMetrics.avgMarginPercent) > 2 ? '#FF9800' : '#00E676' }}>
              Avg Margin Variance
            </div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider mt-1">Last {varianceMetrics.totalOrders} completed</div>
          </Link>
        ) : (
          <div className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-warning/50 transition-colors animate-[fadeIn_1s_ease-out]">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">💰</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-warning animate-pulse shadow-[0_0_8px_rgba(255,193,7,0.8)]"></span>
              💰 Prod Variance — Margin
            </h3>
            <div className="text-5xl font-black text-white mb-1">
              {varianceMetrics.avgMarginPercent > 0 ? '+' : ''}{varianceMetrics.avgMarginPercent.toFixed(2)}%
            </div>
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: Math.abs(varianceMetrics.avgMarginPercent) > 5 ? '#F44336' : Math.abs(varianceMetrics.avgMarginPercent) > 2 ? '#FF9800' : '#00E676' }}>
              Avg Margin Variance
            </div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider mt-1">Last {varianceMetrics.totalOrders} completed</div>
          </div>
        )}

        {/* Metric 12: Variance Alerts */}
        {systemRole === 'super_admin' || departmentRoles.some(r => ['prod_manager', 'qc_manager', 'finance_manager', 'packaging_manager'].includes(r)) ? (
          <Link to="/production-variance" className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-status-danger/50 transition-colors animate-[fadeIn_1s_ease-out] block cursor-pointer">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">🚨</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-status-danger animate-pulse shadow-[0_0_8px_rgba(244,67,54,0.8)]"></span>
              🚨 Variance Alerts
            </h3>
            <div className="text-5xl font-black text-white mb-1">{varianceMetrics.criticalCount}</div>
            <div className="flex gap-4 text-xs text-gray-400 mb-1">
              <span>Critical: <strong className="text-status-danger">{varianceMetrics.criticalCount}</strong></span>
              <span>Warning: <strong className="text-status-warning">{varianceMetrics.warningCount}</strong></span>
            </div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider mt-1">📊 View Variance →</div>
          </Link>
        ) : (
          <div className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-status-danger/50 transition-colors animate-[fadeIn_1s_ease-out]">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">🚨</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-status-danger animate-pulse shadow-[0_0_8px_rgba(244,67,54,0.8)]"></span>
              🚨 Variance Alerts
            </h3>
            <div className="text-5xl font-black text-white mb-1">{varianceMetrics.criticalCount}</div>
            <div className="flex gap-4 text-xs text-gray-400 mb-1">
              <span>Critical: <strong className="text-status-danger">{varianceMetrics.criticalCount}</strong></span>
              <span>Warning: <strong className="text-status-warning">{varianceMetrics.warningCount}</strong></span>
            </div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider mt-1">This Shift</div>
          </div>
        )}

        {/* Metric 13: QC Sachet Checks */}
        {isAdminOrQcManager ? (
          <Link to="/qc-sachet-report" className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_1s_ease-out] block cursor-pointer">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">✅</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2">🔬 QC Sachet Checks</h3>
            <div className="text-5xl font-black text-white mb-1">{sachetTotal} <span className="text-xl font-bold text-gray-400">{pluralize(sachetTotal, 'check')}</span></div>
            <div className="flex gap-3 text-[10px] text-gray-500 mt-1">
              <span>SW: <strong className="text-white">{swCount}</strong></span>
              <span>BI: <strong className="text-white">{biCount}</strong></span>
              <span>CI: <strong className="text-white">{ciCount}</strong></span>
            </div>
            <div className="text-primary text-[10px] font-bold uppercase tracking-wider mt-1">📊 View Reports →</div>
            <div className="text-primary text-[10px] font-bold uppercase tracking-wider">This Shift</div>
          </Link>
        ) : (
          <div className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_1s_ease-out]">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">✅</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2">🔬 QC Sachet Checks</h3>
            <div className="text-5xl font-black text-white mb-1">{sachetTotal} <span className="text-xl font-bold text-gray-400">{pluralize(sachetTotal, 'check')}</span></div>
            <div className="flex gap-3 text-[10px] text-gray-500 mt-1">
              <span>SW: <strong className="text-white">{swCount}</strong></span>
              <span>BI: <strong className="text-white">{biCount}</strong></span>
              <span>CI: <strong className="text-white">{ciCount}</strong></span>
            </div>
            <div className="text-gray-600 text-[10px] font-bold uppercase tracking-wider mt-1">Total Records This Shift</div>
            <div className="text-gray-600 text-[10px] font-bold uppercase tracking-wider">This Shift</div>
          </div>
        )}

        {/* Metric 10: String Weight Averages */}
        {isAdminOrQcManager ? (
          <div className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_1s_ease-out]">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">⚖️</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2">⚖️ Average String Weights</h3>
            
            {/* Main Number: Total Checks */}
            <div className="text-5xl font-black text-white mb-1">
              {stringWeightAverages.totalChecks} 
              <span className="text-xl font-bold text-gray-400">
                {pluralize(stringWeightAverages.totalChecks, 'check')}
              </span>
            </div>
            
            {/* Overall Average */}
            {stringWeightAverages.overallAvg !== null && (
              <div className="text-primary text-sm font-bold mb-3">
                Overall Avg: {stringWeightAverages.overallAvg}g
              </div>
            )}
            
            {/* Per-Gram Breakdown — Like Carton Warehouse card */}
            <div className="flex flex-wrap gap-1.5 mb-2">
              {stringWeightAverages.gramOrder.map(g => {
                const data = stringWeightAverages.perGram[g];
                if (!data) return null;
                const isOnTarget = data.target !== null && Math.abs(data.avg - data.target) <= 0.02;
                return (
                  <span key={g} className={`px-2 py-1 rounded-full text-[10px] font-bold ${
                    isOnTarget ? 'bg-green-500/20 text-green-400 border border-green-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                  }`}>
                    {g}g: {data.avg}g ({data.count})
                  </span>
                );
              })}
            </div>
            
            <div className="text-primary text-xs font-bold uppercase tracking-wider mt-1">📊 View Report →</div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider">This Shift</div>
          </div>
        ) : (
          <div className="bg-gradient-to-br from-[#1E1E1E] to-[#252525] border border-[#333] p-6 rounded-2xl shadow-lg relative overflow-hidden group hover:border-primary/50 transition-colors animate-[fadeIn_1s_ease-out]">
            <div className="absolute top-0 right-0 p-4 opacity-10 text-5xl">⚖️</div>
            <h3 className="text-gray-400 text-xs font-bold uppercase tracking-wider mb-2">⚖️ Average String Weights</h3>
            <div className="text-5xl font-black text-white mb-1">
              {stringWeightAverages.totalChecks} <span className="text-xl font-bold text-gray-400">{pluralize(stringWeightAverages.totalChecks, 'check')}</span>
            </div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {stringWeightAverages.gramOrder.map(g => {
                const data = stringWeightAverages.perGram[g];
                if (!data) return null;
                return (
                  <span key={g} className="bg-primary/10 text-primary text-[10px] px-2 py-0.5 rounded-full font-bold">{g}g: {data.avg}g</span>
                );
              })}
            </div>
            <div className="text-primary text-xs font-bold uppercase tracking-wider mt-1">This Shift</div>
          </div>
        )}

      </div>

      {/* Quick Action Links */}
      <h3 className="text-primary font-bold uppercase tracking-wider mb-4 border-b border-[#333] pb-2 animate-[fadeIn_1s_ease-out]">🚀 Quick Actions</h3>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-[fadeIn_1.1s_ease-out]">
        
        {(systemRole === 'super_admin' || departmentRoles.some(r => ['qc_staff', 'qc_manager', 'prod_staff', 'prod_manager'].includes(r))) && (
          <>
            <Link to="/powder-density" className="bg-[#1a1a1a] border border-[#444] p-5 rounded-xl flex items-center gap-4 hover:border-primary hover:bg-[#222] transition-all group">
              <div className="text-3xl group-hover:scale-110 transition-transform">📝</div>
              <div>
                <div className="text-white font-bold text-lg">Powder Density Tests</div>
                <div className="text-gray-400 text-sm">Enter QC data for Level 9 & BOT</div>
              </div>
            </Link>

            {(systemRole === 'super_admin' || departmentRoles.some(r => ['qc_staff', 'qc_manager'].includes(r))) && (
              <Link to="/qc-sachet-production-checks" className="bg-[#1a1a1a] border border-[#444] p-5 rounded-xl flex items-center gap-4 hover:border-primary hover:bg-[#222] transition-all group">
                <div className="text-3xl group-hover:scale-110 transition-transform">✅</div>
                <div>
                  <div className="text-white font-bold text-lg">QC Sachet Production Checks</div>
                  <div className="text-gray-400 text-sm">String weight, bag & carton inspection</div>
                </div>
              </Link>
            )}

            {(systemRole === 'super_admin' || (departmentRoles || []).includes('qc_manager')) && (
              <Link to="/qc-sachet-report" className="bg-[#1a1a1a] border border-[#444] p-5 rounded-xl flex items-center gap-4 hover:border-primary hover:bg-[#222] transition-all group">
                <div className="text-3xl group-hover:scale-110 transition-transform">📊</div>
                <div>
                  <div className="text-white font-bold text-lg">QC Sachet Report</div>
                  <div className="text-gray-400 text-sm">Printable reports & CSV export</div>
                </div>
              </Link>
            )}

            {(systemRole === 'super_admin' || departmentRoles.some(r => ['qc_staff', 'qc_manager'].includes(r))) && (
              <Link to="/empty-silos" className="bg-[#1a1a1a] border border-[#444] p-5 rounded-xl flex items-center gap-4 hover:border-primary hover:bg-[#222] transition-all group">
                <div className="text-3xl group-hover:scale-110 transition-transform">🛢️</div>
                <div>
                  <div className="text-white font-bold text-lg">Report Empty Silos</div>
                  <div className="text-gray-400 text-sm">Mark machines as empty</div>
                </div>
              </Link>
            )}

            {(systemRole === 'super_admin' || departmentRoles.some(r => ['qc_staff', 'qc_manager'].includes(r))) && (
              <Link to="/stop-machine" className="bg-[#1a1a1a] border border-[#444] p-5 rounded-xl flex items-center gap-4 hover:border-primary hover:bg-[#222] transition-all group">
                <div className="text-3xl group-hover:scale-110 transition-transform">🛑</div>
                <div>
                  <div className="text-white font-bold text-lg">Report Stopped Machine</div>
                  <div className="text-gray-400 text-sm">Report & resolve machine issues</div>
                </div>
              </Link>
            )}

            {(systemRole === 'super_admin' || departmentRoles.some(r => ['prod_staff', 'prod_manager', 'qc_manager'].includes(r))) && (
              <Link to="/carton-waste" className="bg-[#1a1a1a] border border-[#444] p-5 rounded-xl flex items-center gap-4 hover:border-primary hover:bg-[#222] transition-all group">
                <div className="text-3xl group-hover:scale-110 transition-transform">📦</div>
                <div>
                  <div className="text-white font-bold text-lg">Carton Waste Tracking</div>
                  <div className="text-gray-400 text-sm">Enter carton waste data per machine</div>
                </div>
              </Link>
            )}

            {(systemRole === 'super_admin' || departmentRoles.some(r => ['prod_staff', 'prod_manager', 'qc_manager'].includes(r))) && (
              <Link to="/laminate-waste" className="bg-[#1a1a1a] border border-[#444] p-5 rounded-xl flex items-center gap-4 hover:border-primary hover:bg-[#222] transition-all group">
                <div className="text-3xl group-hover:scale-110 transition-transform">🗑️</div>
                <div>
                  <div className="text-white font-bold text-lg">Laminate Waste Tracking</div>
                  <div className="text-gray-400 text-sm">Enter laminate waste data per machine</div>
                </div>
              </Link>
            )}

            {(systemRole === 'super_admin' || departmentRoles.some(r => ['prod_staff', 'packaging_staff', 'prod_manager', 'packaging_manager'].includes(r))) && (
              <Link to="/pallet-transfer" className="bg-[#1a1a1a] border border-[#444] p-5 rounded-xl flex items-center gap-4 hover:border-primary hover:bg-[#222] transition-all group">
                <div className="text-3xl group-hover:scale-110 transition-transform">📦</div>
                <div>
                  <div className="text-white font-bold text-lg">Pallet Transfer</div>
                  <div className="text-gray-400 text-sm">Record carton transfers to warehouse</div>
                </div>
              </Link>
            )}
          </>
        )}

        {(systemRole === 'super_admin' || departmentRoles.some(r => ['qc_manager', 'prod_manager'].includes(r))) && (
          <>
            <Link to="/level9-exec" className="bg-[#1a1a1a] border border-[#444] p-5 rounded-xl flex items-center gap-4 hover:border-primary hover:bg-[#222] transition-all group">
              <div className="text-3xl group-hover:scale-110 transition-transform">🏭</div>
              <div>
                <div className="text-white font-bold text-lg">Level 9 Dashboard</div>
                <div className="text-gray-400 text-sm">Live views & shift approvals</div>
              </div>
            </Link>

            <Link to="/qc-density-report" className="bg-[#1a1a1a] border border-[#444] p-5 rounded-xl flex items-center gap-4 hover:border-primary hover:bg-[#222] transition-all group">
              <div className="text-3xl group-hover:scale-110 transition-transform">📊</div>
              <div>
                <div className="text-white font-bold text-lg">QC Density Report</div>
                <div className="text-gray-400 text-sm">Generate & export PDF/CSV</div>
              </div>
            </Link>
          </>
        )}

        {(systemRole === 'super_admin' || departmentRoles.some(r => ['qc_manager', 'prod_manager', 'packaging_manager'].includes(r))) && (
          <>
            <Link to="/empty-silos-report" className="bg-[#1a1a1a] border border-[#444] p-5 rounded-xl flex items-center gap-4 hover:border-primary hover:bg-[#222] transition-all group">
              <div className="text-3xl group-hover:scale-110 transition-transform">📋</div>
              <div>
                <div className="text-white font-bold text-lg">Empty Silos Report</div>
                <div className="text-gray-400 text-sm">Real-time empty status overview</div>
              </div>
            </Link>

            <Link to="/stopped-machines-report" className="bg-[#1a1a1a] border border-[#444] p-5 rounded-xl flex items-center gap-4 hover:border-primary hover:bg-[#222] transition-all group">
              <div className="text-3xl group-hover:scale-110 transition-transform">📊</div>
              <div>
                <div className="text-white font-bold text-lg">Stopped Machines Report</div>
                <div className="text-gray-400 text-sm">Real-time machine issues overview</div>
              </div>
            </Link>

            <Link to="/carton-waste-report" className="bg-[#1a1a1a] border border-[#444] p-5 rounded-xl flex items-center gap-4 hover:border-primary hover:bg-[#222] transition-all group">
              <div className="text-3xl group-hover:scale-110 transition-transform">📊</div>
              <div>
                <div className="text-white font-bold text-lg">Carton Waste Report</div>
                <div className="text-gray-400 text-sm">Waste analysis & cross-shift comparison</div>
              </div>
            </Link>

            <Link to="/laminate-waste-report" className="bg-[#1a1a1a] border border-[#444] p-5 rounded-xl flex items-center gap-4 hover:border-primary hover:bg-[#222] transition-all group">
              <div className="text-3xl group-hover:scale-110 transition-transform">🗑️</div>
              <div>
                <div className="text-white font-bold text-lg">Laminate Waste Report</div>
                <div className="text-gray-400 text-sm">Laminate waste analysis & cross-shift comparison</div>
              </div>
            </Link>

            {(systemRole === 'super_admin' || departmentRoles.some(r => ['prod_manager', 'packaging_manager', 'qc_manager'].includes(r))) && (
              <Link to="/pallet-transfer-report" className="bg-[#1a1a1a] border border-[#444] p-5 rounded-xl flex items-center gap-4 hover:border-primary hover:bg-[#222] transition-all group">
                <div className="text-3xl group-hover:scale-110 transition-transform">📊</div>
                <div>
                  <div className="text-white font-bold text-lg">Pallet Transfer Report</div>
                  <div className="text-gray-400 text-sm">Carton transfer analysis & weekly trends</div>
                </div>
              </Link>
            )}
          </>
        )}
      </div>

    </Layout>
  );
}