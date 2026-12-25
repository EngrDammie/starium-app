// src/pages/MessageThread.jsx
//
// Phase 1 — Open a conversation thread.
//
// Shows the full message at the top, then all replies underneath in order,
// like a text conversation on a phone. Each message is large, readable, and
// clearly shows who wrote it and when. Unread messages are marked as read when
// the user opens the thread.
// Offline-first: if the internet is down, replies wait in the outbox and send
// when reconnected. The offline state is obvious and readable.

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { subscribeToThreadMessages } from '../services/messageService';
import { useMessages } from '../context/MessageContext';
import Layout from '../components/Layout';

const STAFF_LIST = [
  { id: 'u_001', name: 'Damilare Ayodele', email: 'damilare.ayodele@stariumrafa.com', role: 'Plant Manager', department: 'Administration' },
  { id: 'u_002', name: 'Funmi Okafor', email: 'funmi.okafor@stariumrafa.com', role: 'QC Supervisor', department: 'Quality Control' },
  { id: 'u_003', name: 'Ibrahim Bello', email: 'ibrahim.bello@stariumrafa.com', role: 'QC Staff', department: 'Quality Control' },
  { id: 'u_004', name: 'Chidi Nwachukwu', email: 'chidi.nwachukwu@stariumrafa.com', role: 'QC Manager', department: 'Quality Control' },
  { id: 'u_005', name: 'Adebayo Samuel', email: 'adebayo.samuel@stariumrafa.com', role: 'Production Supervisor', department: 'Production' },
  { id: 'u_006', name: 'Grace Emmanuel', email: 'grace.emmanuel@stariumrafa.com', role: 'Warehouse Clerk', department: 'Warehouse' },
  { id: 'u_007', name: 'Kemi Adeyemi', email: 'kemi.adeyemi@stariumrafa.com', role: 'Warehouse Manager', department: 'Warehouse' },
  { id: 'u_008', name: 'Tunde Olajuwon', email: 'tunde.olajuwon@stariumrafa.com', role: 'Procurement Head', department: 'Procurement' },
  { id: 'u_009', name: 'Blessing Peter', email: 'blessing.peter@stariumrafa.com', role: 'Finance Manager', department: 'Finance' },
  { id: 'u_010', name: 'Segun Adebayo', email: 'segun.adebayo@stariumrafa.com', role: 'Maintenance Lead', department: 'Maintenance' },
  { id: 'u_011', name: 'Zainab Abdullahi', email: 'zainab.abdullahi@stariumrafa.com', role: 'HR Manager', department: 'Human Resources' },
  { id: 'u_012', name: 'Musa Garba', email: 'musa.garba@stariumrafa.com', role: 'Packaging Operator', department: 'Production' },
];

function staffName(uid) {
  const p = STAFF_LIST.find((s) => s.id === uid);
  return p ? p.name : uid;
}

function staffEmail(uid) {
  const p = STAFF_LIST.find((s) => s.id === uid);
  return p ? p.email : '';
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
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function MessageThread() {
  const { threadId } = useParams();
  const { currentUser, userFullName } = useAuth();
  const { isOnline } = useNetwork();
  const { threads, markThreadRead, sendMessage, outboxCount } = useMessages();
  const navigate = useNavigate();

  const [replyBody, setReplyBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sendStatus, setSendStatus] = useState(null); // 'sent' | 'queued' | 'error'
  const [messages, setMessages] = useState([]);

  const myUid = currentUser?.uid || null;
  const myName = userFullName || 'You';

  const thread = useMemo(() => threads.find((t) => t.id === threadId), [threads, threadId]);
  const participants = thread?.participants || [];
  const otherParticipants = participants.filter((id) => id !== myUid);

  // ── Mark thread as read when opened ────────────────────────
  useEffect(() => {
    if (threadId && myUid) {
      markThreadRead(threadId);
    }
  }, [threadId, myUid, markThreadRead]);

  // ── Subscribe to messages in this thread ───────────────────
  useEffect(() => {
    if (!threadId) return;
    const unsubscribe = subscribeToThreadMessages(threadId, (fetched) => {
      setMessages(fetched);
    });
    return () => unsubscribe();
  }, [threadId]);

  // ── Handle reply send ──────────────────────────────────────
  const handleSend = async (e) => {
    e.preventDefault();
    if (!replyBody.trim() || !threadId || sending) return;

    setSending(true);
    setSendStatus(null);

    try {
      const result = await sendMessage({
        toIds: otherParticipants,
        subject: thread?.subject || '(no subject)',
        body: replyBody.trim(),
      });

      if (result.queued) {
        setSendStatus('queued');
      } else {
        setSendStatus('sent');
      }

      setTimeout(() => {
        setReplyBody('');
        setSending(false);
        setSendStatus(null);
      }, 1500);
    } catch (err) {
      setSendStatus('error');
      setSending(false);
    }
  };

  const isStatusPositive = sendStatus === 'sent' || sendStatus === 'queued';
  const statusLabel = useMemo(() => {
    if (!isOnline) return 'You are offline — this reply will wait and send when you reconnect.';
    if (sendStatus === 'queued') return 'Reply queued — it will send as soon as you are back online.';
    if (sendStatus === 'sent') return 'Reply sent.';
    if (sendStatus === 'error') return 'Could not send right now — it has been saved and will retry.';
    return '';
  }, [isOnline, sendStatus]);

  // ── Recipient chips ────────────────────────────────────────
  const recipientLabels = otherParticipants.map((id) => staffName(id)).join(', ') || 'You';

  return (
    <Layout
      title={thread ? thread.subject : 'Loading…'}
      subtitle={`Conversation with ${recipientLabels}`}
      maxWidth="max-w-4xl"
    >
      {/* Offline banner — obvious and readable */}
      {!isOnline && (
        <div
          className="mb-6 p-5 rounded-xl bg-status-danger/10 border-2 border-status-danger/50 text-status-danger text-sm font-medium flex items-start gap-3 animate-[fadeIn_0.3s_ease-out]"
        >
          <span className="text-xl">📴</span>
          <div>
            <p className="font-bold">You are offline.</p>
            <p className="text-xs opacity-90">Replies typed here will wait in your outbox and send automatically when the internet returns. Nothing is lost.</p>
          </div>
        </div>
      )}

      {/* Thread header card */}
      <section className="mb-6 p-6 rounded-2xl border border-[#333] bg-[#1a1a1a] shadow-[0_0_25px_rgba(0,0,0,0.3)]">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-forest flex items-center justify-center text-white font-black text-lg shadow-[0_0_15px_rgba(11,61,38,0.4)]">
            ✉️
          </div>
          <div className="flex-1">
            <h2 className="text-2xl font-bold text-white mb-1">{thread ? thread.subject : '(no subject)'}</h2>
            <p className="text-sm text-gray-400 mb-3">
              {thread?.participants?.length > 0 ? (
                <div className="flex flex-col gap-1">
                  {thread.participants.map((id) => (
                    <span
                      key={id}
                      className="flex flex-col items-start gap-0.5"
                    >
                      <span className="text-sm text-gray-300 font-medium">
                        {staffName(id)}
                      </span>
                      <span className="text-[11px] text-gray-500 uppercase tracking-wider">
                        {staffEmail(id)}
                      </span>
                    </span>
                  ))}
                </div>
              ) : (
                'No participants'
              )}
            </p>
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <span className="flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-status-success' : 'bg-status-danger'} animate-pulse`}></span>
                {isOnline ? 'Online' : 'Offline'}
              </span>
              {outboxCount > 0 && (
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-gold animate-pulse"></span>
                  {outboxCount} waiting
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Messages area — real conversation */}
      <section className="mb-8 min-h-[400px]">
        <div className="flex flex-col h-full">
          <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 space-y-6 pb-8">
            {messages.length === 0 && (
              <div className="text-center py-20 text-gray-500">
                <span className="text-4xl mb-3 block">💬</span>
                <p className="text-lg font-medium">No messages yet in this thread.</p>
                <p className="text-sm text-gray-400 mt-2">Send a reply to start the conversation.</p>
              </div>
            )}
            {messages.map((msg) => {
              const isMine = msg.fromId === myUid;
              const senderName = isMine ? 'You' : staffName(msg.fromId);
              const senderEmail = isMine ? currentUser?.email || '' : staffEmail(msg.fromId);
              const sentAt = msg.sentAt;
              const timeStr = sentAt
                ? new Date(sentAt.toDate ? sentAt.toDate() : sentAt).toLocaleTimeString('en-GB', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  })
                : '';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isMine ? 'justify-end' : 'justify-start'} animate-[fadeIn_0.3s_ease-out]`}
                >
                  <div
                    className={`max-w-[80%] px-4 py-3 rounded-2xl text-sm font-medium leading-relaxed shadow-lg ${
                      isMine
                        ? 'bg-forest text-white rounded-tr-none rounded-tl-none shadow-[0_0_15px_rgba(11,61,38,0.4)]'
                        : 'bg-[#1a1a1a] text-gray-200 border border-[#333] rounded-tl-none rounded-tr-none'
                    }`}
                  >
                    <div className="flex flex-col items-start gap-0.5 mb-1">
                      <span className={`text-xs font-bold uppercase tracking-wider ${isMine ? 'text-forest' : 'text-gray-500'}`}>
                        {senderName}
                      </span>
                      {senderEmail && (
                        <span className="text-[10px] text-gray-500 uppercase tracking-wider">
                          {senderEmail}
                        </span>
                      )}
                      {timeStr && (
                        <span className="text-[10px] text-gray-500 mt-0.5">{timeStr}</span>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap">{msg.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Reply composer — always visible at the bottom */}
      <section
        className={`sticky bottom-0 z-20 w-full border-t border-[#333] bg-[#121212] pt-4 pb-6 px-4 shadow-[0_-10px_30px_rgba(0,0,0,0.4)] ${
          !isOnline ? 'bg-[#121212]/90 backdrop-blur-sm' : ''
        }`}
      >
        {!isOnline && (
          <div className="mb-3 p-3 rounded-xl bg-status-danger/10 border border-status-danger/30 text-status-danger text-xs font-medium flex items-center gap-2">
            <span>📴</span>
            Offline — reply will wait in outbox
          </div>
        )}
        <form onSubmit={handleSend} className="space-y-3">
          <div className="relative">
            <textarea
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
              placeholder="Write your reply…"
              rows="2"
              className="w-full px-4 py-3 rounded-2xl bg-[#1a1a1a] border border-[#333] text-white text-lg outline-none focus:border-forest placeholder-gray-500 resize-none peer min-h-[52px] md:min-h-[48px]"
            />
            <button
              type="submit"
              disabled={!replyBody.trim() || sending}
              className="absolute right-3 top-3 bg-forest text-white p-2 rounded-lg shadow-[0_0_15px_rgba(11,61,38,0.4)] hover:bg-green transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              title="Send reply"
            >
              <span className="text-lg">{sending ? '⏳' : '→'}</span>
            </button>
          </div>

          {sendStatus && (
            <div
              className={`text-xs font-medium px-3 py-2 rounded-lg border ${
                isStatusPositive
                  ? 'bg-status-success/10 text-status-success border-status-success/30'
                  : 'bg-status-danger/10 text-status-danger border-status-danger/30'
              }`}
            >
              {statusLabel}
            </div>
          )}

          <p className="text-center text-xs text-gray-500">
            {outboxCount > 0
              ? `📦 ${outboxCount} message(s) waiting in your outbox`
              : 'Letters, not phone calls — they will read it when they can.'}
          </p>
        </form>
      </section>
    </Layout>
  );
}
