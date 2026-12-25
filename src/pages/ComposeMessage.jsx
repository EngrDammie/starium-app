// src/pages/ComposeMessage.jsx
//
// Phase 1 — Compose a new message.
//
// Manual recipient selection: pick individuals, roles, or everyone.
// No event-triggered sending (that is Phase 2).
// Offline-first: if the internet is down, the message waits in the outbox
// and sends automatically when reconnected.

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { useMessages } from '../context/MessageContext';
import Layout from '../components/Layout';

const STAFF_LIST = [
  { id: 'u_001', name: 'Damilare Ayodele', role: 'Plant Manager', department: 'Administration' },
  { id: 'u_002', name: 'Funmi Okafor', role: 'QC Supervisor', department: 'Quality Control' },
  { id: 'u_003', name: 'Ibrahim Bello', role: 'QC Staff', department: 'Quality Control' },
  { id: 'u_004', name: 'Chidi Nwachukwu', role: 'QC Manager', department: 'Quality Control' },
  { id: 'u_005', name: 'Adebayo Samuel', role: 'Production Supervisor', department: 'Production' },
  { id: 'u_006', name: 'Grace Emmanuel', role: 'Warehouse Clerk', department: 'Warehouse' },
  { id: 'u_007', name: 'Kemi Adeyemi', role: 'Warehouse Manager', department: 'Warehouse' },
  { id: 'u_008', name: 'Tunde Olajuwon', role: 'Procurement Head', department: 'Procurement' },
  { id: 'u_009', name: 'Blessing Peter', role: 'Finance Manager', department: 'Finance' },
  { id: 'u_010', name: 'Segun Adebayo', role: 'Maintenance Lead', department: 'Maintenance' },
  { id: 'u_011', name: 'Zainab Abdullahi', role: 'HR Manager', department: 'Human Resources' },
  { id: 'u_012', name: 'Musa Garba', role: 'Packaging Operator', department: 'Production' },
];

const ROLE_SHORTCUTS = [
  { label: 'Everyone at the Factory', toIds: STAFF_LIST.map((s) => s.id), icon: '🏭' },
  { label: 'All QC Staff', toIds: STAFF_LIST.filter((s) => s.department === 'Quality Control').map((s) => s.id), icon: '🔬' },
  { label: 'All Production', toIds: STAFF_LIST.filter((s) => s.department === 'Production').map((s) => s.id), icon: '⚙️' },
  { label: 'All Warehouse', toIds: STAFF_LIST.filter((s) => s.department === 'Warehouse').map((s) => s.id), icon: '📦' },
  { label: 'All Maintenance', toIds: STAFF_LIST.filter((s) => s.department === 'Maintenance').map((s) => s.id), icon: '🔧' },
  { label: 'All Procurement', toIds: STAFF_LIST.filter((s) => s.department === 'Procurement').map((s) => s.id), icon: '📋' },
  { label: 'All Finance', toIds: STAFF_LIST.filter((s) => s.department === 'Finance').map((s) => s.id), icon: '💰' },
  { label: 'All HR', toIds: STAFF_LIST.filter((s) => s.department === 'Human Resources').map((s) => s.id), icon: '👥' },
  { label: 'Night Shift Team', toIds: ['u_003', 'u_006', 'u_012'], icon: '🌙' },
];

export default function ComposeMessage() {
  const { currentUser, userFullName } = useAuth();
  const { isOnline } = useNetwork();
  const { sendMessage, outboxCount } = useMessages();
  const navigate = useNavigate();

  const [toIds, setToIds] = useState([]);
  const [selectedShortcut, setSelectedShortcut] = useState(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  [userFullName];

  const [sending, setSending] = useState(false);
  const [sendStatus, setSendStatus] = useState(null); // 'sent' | 'queued' | 'error'
  const [customAddEmails, setCustomAddEmails] = useState('');

  // ── Filtered staff list for individual picker ──────────────
  const filteredStaff = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    if (!term) return STAFF_LIST;
    return STAFF_LIST.filter(
      (s) =>
        s.name.toLowerCase().includes(term) ||
        s.role.toLowerCase().includes(term) ||
        s.department.toLowerCase().includes(term)
    );
  }, [searchTerm]);

  const isEveryoneSelected = toIds.length === STAFF_LIST.length && STAFF_LIST.length > 0;

  // ── Apply a role shortcut ──────────────────────────────────
  const applyShortcut = (shortcut) => {
    setSelectedShortcut(shortcut);
    setToIds([...shortcut.toIds]);
  };

  const toggleIndividual = (uid) => {
    setToIds((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]));
    setSelectedShortcut(null);
  };

  const toggleAll = () => {
    if (isEveryoneSelected) {
      setToIds([]);
      setSelectedShortcut(null);
    } else {
      setToIds([...STAFF_LIST.map((s) => s.id)]);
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
        fromId: currentUser?.uid || '',
        fromName: userFullName || '',
        fromEmail: currentUser?.email || '',
      });

      if (result.queued) {
        setSendStatus('queued');
      } else {
        setSendStatus('sent');
      }

      // Reset form after a short delay so the user sees confirmation.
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
    if (!isOnline) return 'You are offline — this message will wait and send when you reconnect.';
    if (sendStatus === 'queued') return 'Message queued — it will send as soon as you are back online.';
    if (sendStatus === 'sent') return 'Message sent — delivered to their trays.';
    if (sendStatus === 'error') return 'Could not send right now — it has been saved and will retry.';
    return '';
  }, [isOnline, sendStatus]);

  const isStatusPositive = sendStatus === 'sent' || sendStatus === 'queued';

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
            <p className="text-xs opacity-90">Your message will wait here and send automatically when the internet returns. Nothing is lost.</p>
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
            {ROLE_SHORTCUTS.map((shortcut) => {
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
            {isEveryoneSelected ? '✕ Everyone deselected' : '🏭 Everyone at the Factory'}
          </button>

          {/* Individual picker */}
          <div className="mt-4">
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search people by name, role, or department…"
                className="flex-1 px-3 py-2 rounded-lg bg-[#1a1a1a] border border-[#333] text-white text-sm outline-none focus:border-forest placeholder-gray-500"
              />
              <button
                type="button"
                onClick={() => {
                  const email = customAddEmails.trim();
                  if (!email) return;
                  // Allow adding by email placeholder — matches a staff member by name for demo
                  const match = STAFF_LIST.find(
                    (s) => s.name.toLowerCase().includes(email.toLowerCase()) || s.role.toLowerCase().includes(email.toLowerCase())
                  );
                  if (match && !toIds.includes(match.id)) {
                    setToIds((prev) => [...prev, match.id]);
                  }
                  setCustomAddEmails('');
                }}
                disabled={!customAddEmails.trim()}
                className="px-3 py-2 rounded-lg bg-forest text-white text-sm font-bold hover:bg-green disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Add
              </button>
            </div>
            <input
              type="text"
              value={customAddEmails}
              onChange={(e) => setCustomAddEmails(e.target.value)}
              placeholder="Type a name to add someone individually…"
              className="w-full px-3 py-2 rounded-lg bg-[#1a1a1a] border border-[#333] text-white text-sm outline-none focus:border-forest placeholder-gray-500"
            />

            <div className="mt-2 max-h-40 overflow-y-auto custom-scrollbar border border-[#333] rounded-lg bg-[#121212]">
              {filteredStaff.length === 0 && (
                <div className="p-3 text-center text-xs text-gray-500">No one matches.</div>
              )}
              {filteredStaff.map((person) => (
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
                    <span className="text-xs text-gray-500">{person.role}</span>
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
                const person = STAFF_LIST.find((s) => s.id === uid);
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
