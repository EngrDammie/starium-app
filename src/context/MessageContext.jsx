// src/context/MessageContext.jsx
//
// Phase 1 — Inbox Messaging context.
//
// Provides:
//   threads          — the current user's conversation threads
//   unreadCount      — total unread messages across all threads
//   outboxCount      — messages waiting to be sent (offline)
//   isOnline         — whether the network is up
//   sendMessage      — compose + send a new message
//   markThreadRead   — mark all messages in a thread as read
//   flushOutbox      — retry sending queued messages
//
// Manual messages only in Phase 1. Event triggers come in Phase 2.

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { useNetwork } from './NetworkContext';
import {
  subscribeToMyThreads,
  subscribeToThreadMessages,
  sendMessage as svcSendMessage,
  markThreadAsRead,
  flushOutbox as svcFlushOutbox,
  getOrCreateThread,
  getOutboxLength,
} from '../services/messageService';

const MessageContext = createContext();

export function MessageProvider({ children }) {
  const { currentUser, userFullName } = useAuth();
  const { isOnline } = useNetwork();

  const [threads, setThreads] = useState([]);
  const [outboxCount, setOutboxCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [flushError, setFlushError] = useState(null);

  const myUid = currentUser?.uid || null;
  const myName = userFullName || 'You';

  // ── Subscribe to my threads ────────────────────────────────
  useEffect(() => {
    if (!myUid) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = subscribeToMyThreads(myUid, (fetched) => {
      setThreads(fetched);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [myUid]);

  // ── Poll outbox length ─────────────────────────────────────
  useEffect(() => {
    const interval = setInterval(() => {
      setOutboxCount(getOutboxLength());
    }, 4000);
    setOutboxCount(getOutboxLength());
    return () => clearInterval(interval);
  }, []);

  // ── Flush outbox when coming back online ───────────────────
  useEffect(() => {
    if (!isOnline || !myUid) return;

    let cancelled = false;
    (async () => {
      try {
        const result = await svcFlushOutbox();
        if (!cancelled) {
          setOutboxCount(getOutboxLength());
          if (result.failed > 0) {
            setFlushError(`${result.failed} message(s) still waiting`);
          } else {
            setFlushError(null);
          }
        }
      } catch (err) {
        if (!cancelled) setFlushError('Outbox sync failed');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOnline, myUid]);

  // ── Send a message ─────────────────────────────────────────
  const sendMessage = useCallback(
    async ({ toIds, subject, body }) => {
      if (!myUid) throw new Error('Not signed in');

      // Create or find the thread.
      const threadId = await getOrCreateThread(toIds, subject, myUid, myName);

      const isOffline = !isOnline;
      const result = await svcSendMessage({
        threadId,
        subject,
        body,
        toIds,
        fromId: myUid,
        fromName: myName,
        isOffline,
      });

      setOutboxCount(getOutboxLength());
      return result;
    },
    [myUid, myName, isOnline]
  );

  // ── Mark a thread as read ──────────────────────────────────
  const markThreadRead = useCallback(
    async (threadId) => {
      if (!myUid) return;
      await markThreadAsRead(threadId, myUid);
    },
    [myUid]
  );

  // ── Manual flush ───────────────────────────────────────────
  const flushOutbox = useCallback(async () => {
    if (!myUid) return;
    const result = await svcFlushOutbox();
    setOutboxCount(getOutboxLength());
    return result;
  }, [myUid]);

  const unreadCount = threads.reduce(
    (sum, t) => sum + (t.unreadCount || 0),
    0
  );

  return (
    <MessageContext.Provider
      value={{
        threads,
        unreadCount,
        outboxCount,
        isOnline,
        loading,
        flushError,
        sendMessage,
        markThreadRead,
        flushOutbox,
        myUid,
        myName,
      }}
    >
      {children}
    </MessageContext.Provider>
  );
}

export const useMessages = () => useContext(MessageContext);
