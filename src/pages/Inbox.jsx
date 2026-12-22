// src/pages/Inbox.jsx
//
// Phase 1 — Inbox: the user's letter tray.
//
// Shows all conversation threads, newest at the top. Each row shows who sent
// the last message, the subject preview, the first few words, and the time.
// Unread messages stand out clearly (like an unopened envelope on a desk).
// Tapping a thread opens the full conversation.
// Offline-first: threads are stored locally via Firestore persistence; when
// offline the user can still read their existing messages and compose new ones
// that wait in the outbox.

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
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

function staffName(uid) {
  const p = STAFF_LIST.find((s) => s.id === uid);
  return p ? p.name : 'Someone';
}

function formatTime(timestamp) {
  if (!timestamp) return '';
  const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  return d.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatDate(timestamp) {
  if (!timestamp) return '';
  const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const msgDay = new Date(d);
  msgDay.setHours(0, 0, 0, 0);
  if (msgDay.getTime() === today.getTime()) return 'Today';
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (msgDay.getTime() === yesterday.getTime()) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function Inbox() {
  const { threads, unreadCount, outboxCount, isOnline, loading, flushError } = useMessages();
  const { currentUser } = useAuth();
  const { isOnline: netIsOnline } = useNetwork();
  const navigate = useNavigate();
  const location = useLocation();

  const [composeOpen, setComposeOpen] = useState(false);

  const myUid = currentUser?.uid || null;

  // ── Sort threads: unread first, then by last message time ────
  const sortedThreads = useMemo(() => {
    return [...threads].sort((a, b) => {
      const aUnread = (a.unreadCount || 0) > 0;
      const bUnread = (b.unreadCount || 0) > 0;
      if (aUnread && !bUnread) return -1;
      if (!aUnread && bUnread) return 1;
      const aTime = a.lastMessageAt ? (a.lastMessageAt.toDate ? a.lastMessageAt.toDate().getTime() : new Date(a.lastMessageAt).getTime()) : 0;
      const bTime = b.lastMessageAt ? (b.lastMessageAt.toDate ? b.lastMessageAt.toDate().getTime() : new Date(b.lastMessageAt).getTime()) : 0;
      return bTime - aTime;
    });
  }, [threads]);

  // ── Open compose ─────────────────────────────────────────────
  const openCompose = useCallback(() => {
    setComposeOpen(true);
  }, []);

  // ── Go to thread ─────────────────────────────────────────────
  const goToThread = useCallback(
    (thread) => {
      navigate(`/messages/${thread.id}`);
    },
    [navigate]
  );

  // ── Empty state ──────────────────────────────────────────────
  if (loading) {
    return (
      <Layout title="Inbox" subtitle="Your messages" maxWidth="max-w-4xl">
        <div className="flex flex-col items-center justify-center h-[50vh] text-center">
          <div className="w-16 h-16 rounded-full bg-[#1a1a1a] border border-[#333] flex items-center justify-center text-2xl mb-4 animate-pulse">
            ✉️
          </div>
          <p className="text-lg text-gray-400 font-medium">Opening your letter tray…</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Inbox" subtitle={`${unreadCount} new` + (unreadCount > 0 ? ' message' + (unreadCount > 1 ? 's' : '') : '') + ` · ${threads.length} conversation` + (threads.length !== 1 ? 's' : '')} maxWidth="max-w-4xl">
      {/* Offline banner — obvious and readable */}
      {!netIsOnline && (
        <div
          className="mb-6 p-5 rounded-xl bg-status-danger/10 border-2 border-status-danger/50 text-status-danger text-sm font-medium flex items-start gap-3 animate-[fadeIn_0.3s_ease-out]"
        >
          <span className="text-xl">📴</span>
          <div>
            <p className="font-bold">You are offline.</p>
            <p className="text-xs opacity-90">You can still read your existing messages here. New replies you write will wait in your outbox and send when you reconnect.</p>
          </div>
        </div>
      )}

      {flushError && (
        <div className="mb-6 p-4 rounded-xl bg-status-danger/10 border border-status-danger/30 text-status-danger text-sm font-medium flex items-center gap-2 animate-[fadeIn_0.3s_ease-out]">
          <span>⚠️</span>
          {flushError}
        </div>
      )}

      {/* Header actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-black text-white tracking-tight mb-1">Inbox</h1>
          <p className="text-gray-400 text-sm">
            {threads.length === 0
              ? 'Your letter tray is empty. Send your first message.'
              : unreadCount > 0
                ? `${unreadCount} unread` + (unreadCount === 1 ? ' message' : ' messages')
                : 'All caught up.'}
          </p>
        </div>

        <button
          onClick={openCompose}
          className="flex items-center gap-2.5 px-6 py-3 rounded-xl bg-forest text-white font-black uppercase tracking-wider text-sm shadow-[0_0_20px_rgba(11,61,38,0.6)] hover:bg-green hover:shadow-[0_0_25px_rgba(11,61,38,0.8)] transition-all"
        >
          <span className="text-lg">✉️</span>
          New Message
        </button>
      </div>

      {/* Threads list */}
      <section className="space-y-2">
        {threads.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-20 h-20 rounded-full bg-[#1a1a1a] border border-[#333] flex items-center justify-center text-3xl mb-6 opacity-50">
              📭
            </div>
            <h3 className="text-xl font-bold text-white mb-2">No messages yet</h3>
            <p className="text-gray-400 text-sm max-w-xs mx-auto">
              Your letter tray is waiting. Send a message to a colleague and their reply will appear here.
            </p>
            <button
              onClick={openCompose}
              className="mt-6 px-6 py-2.5 rounded-xl bg-forest text-white font-bold uppercase tracking-wider text-sm hover:bg-green transition-colors shadow-[0_0_15px_rgba(11,61,38,0.4)]"
            >
              Write your first message
            </button>
          </div>
        ) : (
          sortedThreads.map((thread) => {
            const isUnread = (thread.unreadCount || 0) > 0;
            const lastAt = thread.lastMessageAt;
            const timeStr = lastAt ? formatTime(lastAt) : '--:--';
            const dateStr = lastAt ? formatDate(lastAt) : '';
            const otherParticipants = (thread.participants || []).filter((id) => id !== myUid);
            const preview = thread.lastMessagePreview || 'No messages yet';

            return (
              <button
                key={thread.id}
                onClick={() => goToThread(thread)}
                className={`w-full flex items-center gap-4 p-5 rounded-2xl border transition-all ${
                  isUnread
                    ? 'bg-[#1a1a1a]/60 border-forest/50 shadow-[0_0_20px_rgba(11,61,38,0.2)]'
                    : 'bg-[#1a1a1a] border-[#333] hover:bg-[#222] hover:border-[#444]'
                } group`}
              >
                {/* Thread avatar */}
                <div className="w-14 h-14 rounded-xl bg-[#222] border border-[#333] flex items-center justify-center text-xl shrink-0">
                  ✉️
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className={`text-lg font-bold ${isUnread ? 'text-white' : 'text-gray-300'}`}>
                      {thread.subject || '(no subject)'}
                    </h3>
                    {isUnread && (
                      <span className="w-2.5 h-2.5 rounded-full bg-status-danger shadow-[0_0_8px_rgba(220,38,38,0.6)] animate-pulse"></span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-sm text-gray-400 mb-1">
                    <span>With {otherParticipants.map((id) => staffName(id)).join(', ')}</span>
                    <span className="mx-1">•</span>
                    <span>{dateStr}</span>
                    <span className="ml-1">{timeStr}</span>
                  </div>
                  <p className={`text-sm ${isUnread ? 'text-gray-200 font-medium' : 'text-gray-500'} truncate`}>
                    "{preview}"
                  </p>
                  {isUnread && (
                    <p className="text-xs text-forest font-bold mt-1">↪ Unread — tap to open</p>
                  )}
                </div>

                {/* Unread dot on the right */}
                {isUnread && (
                  <div className="w-3 h-3 rounded-full bg-status-danger shadow-[0_0_10px_rgba(220,38,38,0.7)] animate-pulse"></div>
                )}
              </button>
            );
          })
        )}
      </section>

      {/* Outbox reminder when offline */}
      {!netIsOnline && outboxCount > 0 && (
        <div className="mt-8 p-5 rounded-xl bg-status-warning/10 border border-status-warning/30 text-status-warning text-sm font-medium flex items-center gap-3">
          <span>📦</span>
          <div>
            <p className="font-bold">{outboxCount} message(s) waiting to send</p>
            <p className="text-xs opacity-90">They will go out as soon as you are back online.</p>
          </div>
        </div>
      )}
    </Layout>
  );
}
