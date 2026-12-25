// src/pages/ComposeMessage.jsx
//
// Phase 1 — Compose a new message.
//
// Manual recipient selection: pick real users from the database (user_roles),
// roles/departments, or everyone at the factory.
// No event-triggered sending (that is Phase 2).
// Offline-first: if the internet is down, the message waits in the outbox
// and sends automatically when reconnected.

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { useMessages } from '../context/MessageContext';
import { getUserInfo } from '../services/messageService';
import { doc, getDoc, collection, getDocs } from 'firebase/firestore';
import { db } from '../config/firebase';
import Layout from '../components/Layout';

export default function ComposeMessage() {
  const { currentUser, userFullName } = useAuth();
  const { isOnline } = useNetwork();
  const { sendMessage, outboxCount } = useMessages();
  const navigate = useNavigate();

  const myUid = currentUser?.uid || '';
  const myEmail = currentUser?.email || '';

  // ── Fetch all real users from user_roles ──
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);

  useEffect(() => {
    const loadUsers = async () => {
      try {
        const snapshot = await getDocs(collection(db, 'user_roles'));
        const list = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const uid = docSnap.id;
          // Skip the current user — you don't message yourself
          if (uid === myUid) return;
          const fName = data.firstName || '';
          const lName = data.lastName || '';
          const name = fName && lName
            ? `${fName.charAt(0).toUpperCase() + fName.slice(1)} ${lName.charAt(0).toUpperCase() + lName.slice(1)}`
            : (data.email?.split('@')[0] || uid);
          const email = data.email || '';
          const deptRoles = data.departmentRoles || [];
          const actionRoles = data.actionRoles || data.approvalRoles || [];
          const systemRole = data.systemRole || '';
          list.push({
            id: uid,
            name,
            email,
            departmentRoles: deptRoles,
            actionRoles,
            systemRole,
            // Primary department for grouping shortcuts
            primaryDept: deptRoles[0] || '',
          });
        });
        setUsers(list);
      } catch (err) {
        console.error('Failed to load users:', err);
        setUsers([]);
      } finally {
        setLoadingUsers(false);
      }
    };
    loadUsers();
  }, [myUid]);

  // ── Build role shortcuts from real department data ──
  const deptGroups = useMemo(() => {
    const groups = {};
    users.forEach((u) => {
      const dept = u.primaryDept || 'other';
      if (!groups[dept]) groups[dept] = [];
      groups[dept].push(u.id);
    });
    return groups;
  }, [users]);

  const deptLabels = {
    qc_staff: 'All QC Staff',
    qc_manager: 'All QC Managers',
    prod_staff: 'All Production Staff',
    prod_manager: 'All Production Managers',
    warehouse_clerk: 'All Warehouse Clerks',
    warehouse_manager: 'All Warehouse Managers',
    procurement_staff: 'All Procurement Staff',
    procurement_manager: 'All Procurement Managers',
    finance_manager: 'All Finance',
    hr_staff: 'All HR Staff',
    hr_manager: 'All HR Managers',
    packaging_staff: 'All Packaging Staff',
    packaging_manager: 'All Packaging Managers',
    super_admin: 'All Admins',
    other: 'Everyone Else',
  };

  const deptIcons = {
    qc_staff: '🔬',
    qc_manager: '🔬',
    prod_staff: '⚙️',
    prod_manager: '⚙️',
    warehouse_clerk: '📦',
    warehouse_manager: '📦',
    procurement_staff: '📋',
    procurement_manager: '📋',
    finance_manager: '💰',
    hr_staff: '👥',
    hr_manager: '👥',
    packaging_staff: '📦',
    packaging_manager: '📦',
    super_admin: '🛡️',
    other: '👤',
  };

  const roleShortcuts = useMemo(() => {
    const shortcuts = [];
    // Everyone first
    shortcuts.push({
      label: 'Everyone at the Factory',
      toIds: users.map((u) => u.id),
      icon: '🏭',
    });
    // Then each department that has members
    Object.entries(deptGroups).forEach(([dept, ids]) => {
      if (ids.length === 0) return;
      shortcuts.push({
        label: deptLabels[dept] || dept,
        toIds: ids,
        icon: deptIcons[dept] || '👤',
      });
    });
    return shortcuts;
  }, [users, deptGroups]);

  // ── State ──
  const [toIds, setToIds] = useState([]);
  const [selectedShortcut, setSelectedShortcut] = useState(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [customAddTerm, setCustomAddTerm] = useState('');

  const [sending, setSending] = useState(false);
  const [sendStatus, setSendStatus] = useState(null); // 'sent' | 'queued' | 'error'

  // ── Filtered user list for individual picker ──
  const filteredUsers = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    if (!term) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(term) ||
        u.email.toLowerCase().includes(term)
    );
  }, [users, searchTerm]);

  const isEveryoneSelected =
    toIds.length === users.length && users.length > 0;

  // ── Apply a role shortcut ──────────────────────────────────
  const applyShortcut = (shortcut) => {
    setSelectedShortcut(shortcut);
    setToIds([...shortcut.toIds]);
  };

  const toggleIndividual = (uid) => {
    setToIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
    setSelectedShortcut(null);
  };

  const toggleAll = () => {
    if (isEveryoneSelected) {
      setToIds([]);
      setSelectedShortcut(null);
    } else {
      setToIds([...users.map((u) => u.id)]);
      setSelectedShortcut(null);
    }
  };

  const isSelected = (uid) => toIds.includes(uid);

  const hasRecipients = toIds.length > 0;
  const hasBody = body.trim().length > 0;
  const canSend = hasRecipients && hasBody && !sending;

  // ── Handle send ────────────────────────────────────────────
  const handleSend = async (e) => {
    e.preventDefault();
    if (!canSend) return;

    setSending(true);
    setSendStatus(null);

    try {
      const result = await sendMessage({
        toIds: [...toIds],
        subject: subject.trim(),
        body: body.trim(),
        fromId: myUid,
        fromName: userFullName || '',
        fromEmail: myEmail,
      });

      if (result.queued) {
        setSendStatus('queued');
      } else {
        setSendStatus('sent');
      }

      setTimeout(() => {
        setToIds([]);
        setSelectedShortcut(null);
        setSubject('');
        setBody('');
        setSending(false);
        setSendStatus(null);
        navigate('/messages');
      }, 1500);
    } catch (err) {
      setSendStatus('error');
      setSending(false);
    }
  };

  // ── Status label ───────────────────────────────────────────
  const statusLabel = useMemo(() => {
    if (!isOnline)
      return 'You are offline — this message will wait and send when you reconnect.';
    if (sendStatus === 'queued')
      return 'Message queued — it will send as soon as you are back online.';
    if (sendStatus === 'sent') return 'Message sent — delivered to their trays.';
    if (sendStatus === 'error')
      return 'Could not send right now — it has been saved and will retry.';
    return '';
  }, [isOnline, sendStatus]);

  const isStatusPositive =
    sendStatus === 'sent' || sendStatus === 'queued';

  // ── Loading state ──
  if (loadingUsers) {
    return (
      <Layout title="New Message" subtitle="Loading contacts…" maxWidth="max-w-3xl">
        <div className="flex flex-col items-center justify-center h-[50vh] text-center">
          <div className="w-12 h-12 rounded-full bg-[#1a1a1a] border border-[#333] flex items-center justify-center text-2xl mb-4 animate-pulse">
            👥
          </div>
          <p className="text-lg text-gray-400 font-medium">Loading contacts…</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="New Message" subtitle="Write a letter to your colleagues" maxWidth="max-w-3xl">
      {/* Offline banner — obvious and readable */}
      {!isOnline && (
        <div
          className="mb-6 p-5 rounded-xl bg-status-danger/10 border-2 border-status-danger/50 text-status-danger text-sm font-medium flex items-start gap-3 animate-[fadeIn_0.3s_ease-out]"
        >
          <span className="text-xl">📴</span>
          <div>
            <p className="font-bold">You are offline.</p>
            <p className="text-xs opacity-90">
              Your message will wait here and send automatically when the internet returns. Nothing is lost.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSend} className="space-y-6">
        {/* ── Recipients ── */}
        <section className="space-y-3">
          <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-1">
            To
          </label>

          {/* Role shortcuts */}
          <div className="flex flex-wrap gap-2 mb-3">
            {roleShortcuts.map((shortcut) => {
              const active = selectedShortcut === shortcut;
              return (
                <button
                  key={shortcut.label}
                  onClick={() => applyShortcut(shortcut)}
                  className={`px-3 py-2 rounded-lg text-sm font-medium border transition-all ${
                    active
                      ? 'bg-forest text-white border-forest shadow-[0_0_12px_rgba(11,61,38,0.4)]'
                      : 'bg-[#1a1a1a] text-gray-300 border-[#333] hover:bg-[#222] hover:text-white'
                  }`}
                >
                  <span className="mr-2">{shortcut.icon}</span>
                  {shortcut.label}
                </button>
              );
            })}
          </div>

          {/* Everyone button */}
          <button
            onClick={toggleAll}
            className={`w-full py-2.5 rounded-lg text-sm font-bold border transition-all ${
              isEveryoneSelected
                ? 'bg-forest text-white border-forest'
                : 'bg-[#1a1a1a] text-gray-300 border-[#333] hover:bg-[#222] hover:text-white'
            }`}
          >
            {isEveryoneSelected
              ? '✕ Everyone deselected'
              : `🏭 Everyone at the Factory (${users.length})`}
          </button>

          {/* Individual picker */}
          <div className="mt-4">
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search people by name or email…"
                className="flex-1 px-3 py-2 rounded-lg bg-[#1a1a1a] border border-[#333] text-white text-sm outline-none focus:border-forest placeholder-gray-500"
              />
              <button
                type="button"
                onClick={() => {
                  const term = customAddTerm.trim();
                  if (!term) return;
                  const match = users.find(
                    (u) =>
                      u.name.toLowerCase().includes(term.toLowerCase()) ||
                      u.email.toLowerCase().includes(term.toLowerCase())
                  );
                  if (match && !toIds.includes(match.id)) {
                    setToIds((prev) => [...prev, match.id]);
                  }
                  setCustomAddTerm('');
                }}
                disabled={!customAddTerm.trim()}
                className="px-3 py-2 rounded-lg bg-forest text-white text-sm font-bold hover:bg-green disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Add
              </button>
            </div>
            <input
              type="text"
              value={customAddTerm}
              onChange={(e) => setCustomAddTerm(e.target.value)}
              placeholder="Type a name or email to add someone…"
              className="w-full px-3 py-2 rounded-lg bg-[#1a1a1a] border border-[#333] text-white text-sm outline-none focus:border-forest placeholder-gray-500"
            />

            <div className="mt-2 max-h-40 overflow-y-auto custom-scrollbar border border-[#333] rounded-lg bg-[#121212]">
              {filteredUsers.length === 0 && (
                <div className="p-3 text-center text-xs text-gray-500">No one matches.</div>
              )}
              {filteredUsers.map((person) => (
                <button
                  key={person.id}
                  onClick={() => toggleIndividual(person.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm transition-all ${
                    isSelected(person.id)
                      ? 'bg-forest/20 text-white border border-forest/50'
                      : 'bg-transparent text-gray-300 hover:bg-[#222] hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-sm">{person.name}</span>
                    {person.email && (
                      <span className="text-[11px] text-gray-500 uppercase tracking-wider">
                        {person.email}
                      </span>
                    )}
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold border ${
                      isSelected(person.id)
                        ? 'bg-forest text-white border-forest'
                        : 'border-[#333] text-gray-500'
                    }`}
                  >
                    {isSelected(person.id) ? '✓' : '○'}
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {toIds.map((uid) => {
                const person = users.find((u) => u.id === uid);
                if (!person) return null;
                return (
                  <span
                    key={uid}
                    className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-forest text-white text-xs font-bold"
                  >
                    {person.name}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleIndividual(uid);
                      }}
                      className="text-white/70 hover:text-white"
                    >
                      ×
                    </button>
                  </span>
                );
              })}
              {toIds.length === 0 && (
                <span className="text-xs text-gray-500 italic">No recipients chosen yet.</span>
              )}
            </div>
          </div>
        </section>

        {/* ── Subject ── */}
        <section className="space-y-2">
          <label className="block text-xs font-bold uppercase tracking-widest text-gray-400">
            Subject
          </label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. Machine 3 needs a new belt"
            className="w-full px-4 py-3 rounded-lg bg-[#1a1a1a] border border-[#333] text-white text-lg outline-none focus:border-forest placeholder-gray-500"
          />
        </section>

        {/* ── Body ── */}
        <section className="space-y-2">
          <label className="block text-xs font-bold uppercase tracking-widest text-gray-400">
            Message
          </label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write your message in everyday words. It will wait in their tray until they read it…"
            rows="6"
            className="w-full px-4 py-3 rounded-lg bg-[#1a1a1a] border border-[#333] text-white text-lg outline-none focus:border-forest placeholder-gray-500 resize-y"
          />
          <p className="text-xs text-gray-500">
            This is a letter, not a phone call. They will read it when they can.
          </p>
        </section>

        {/* ── Send status ── */}
        {sendStatus && (
          <div
            className={`p-4 rounded-xl text-sm font-medium border transition-all duration-300 ${
              isStatusPositive
                ? 'bg-status-success/10 text-status-success border-status-success/30'
                : 'bg-status-danger/10 text-status-danger border-status-danger/30'
            }`}
          >
            {statusLabel}
          </div>
        )}

        {/* ── Outbox reminder ── */}
        {outboxCount > 0 && !isOnline && (
          <div className="p-4 rounded-xl bg-status-warning/10 text-status-warning text-sm font-medium border border-status-warning/30">
            📦 {outboxCount} message(s) waiting in your outbox. They will send when you reconnect.
          </div>
        )}

        {/* ── Send button ── */}
        <button
          type="submit"
          disabled={!canSend}
          className={`w-full py-4 rounded-xl text-lg font-black uppercase tracking-wider transition-all shadow-lg ${
            canSend
              ? 'bg-forest text-white shadow-[0_0_20px_rgba(11,61,38,0.6)] hover:bg-green hover:shadow-[0_0_25px_rgba(11,61,38,0.8)]'
              : 'bg-[#333] text-gray-500 border border-[#444] cursor-not-allowed'
          }`}
        >
          {sending ? 'Sending…' : 'Send Message'}
        </button>

        <p className="text-center text-xs text-gray-500">
          {toIds.length === 1
            ? '1 recipient'
            : toIds.length > 0
              ? `${toIds.length} recipients`
              : 'Choose who should receive this message.'}
        </p>
      </form>
    </Layout>
  );
}
