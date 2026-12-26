// src/services/messageService.js
//
// Phase 1 — Inbox Messaging service layer.
//
// Manual messages only (no event-triggered sends yet).
// Offline-first: messages written while offline go to a localStorage outbox
// and flush to Firestore automatically when the connection returns.
// Every message is a letter in someone's tray — it stays until read.

import {
  doc, getDoc, setDoc, updateDoc, collection,
  query, where, orderBy, onSnapshot, serverTimestamp, getDocs, writeBatch
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { pushToQueue, readQueue, writeQueue, removeFromQueue, getQueueLength } from './queueStore';

const THREADS_COLLECTION = collection(db, 'message_threads');
const MESSAGES_COLLECTION = collection(db, 'messages');
const USER_ROLES_COLLECTION = collection(db, 'user_roles');
const OUTBOX_KEY = 'starium_messages_outbox';

// Look up a user's display name and email from their user_roles record.
// Falls back to the uid and an empty email if no record exists.
export async function getUserInfo(uid) {
  try {
    const snap = await getDoc(doc(USER_ROLES_COLLECTION, uid));
    if (!snap.exists()) return { name: uid, email: '' };
    const data = snap.data();
    const fName = data.firstName || '';
    const lName = data.lastName || '';
    const name = fName && lName
      ? `${fName.charAt(0).toUpperCase() + fName.slice(1)} ${lName.charAt(0).toUpperCase() + lName.slice(1)}`
      : (data.email?.split('@')[0] || uid);
    return { name, email: data.email || '' };
  } catch {
    return { name: uid, email: '' };
  }
}

// ─────────────────────────────────────────────────────────────
// Offline outbox helpers
// ─────────────────────────────────────────────────────────────

export function getOutboxLength() {
  return getQueueLength(OUTBOX_KEY);
}

export function readOutbox() {
  return readQueue(OUTBOX_KEY);
}

// ─────────────────────────────────────────────────────────────
// Threads
// ─────────────────────────────────────────────────────────────

export async function getOrCreateThread(participantUids, subject, myUid, myName) {
  // Normalise participants — always include the sender.
  const participants = Array.from(new Set([...participantUids, myUid])).sort();

  // Look for an existing thread with exactly these participants.
  const existing = await getDocs(
    query(THREADS_COLLECTION, where('participants', '==', participants))
  );

  if (!existing.empty) {
    return existing.docs[0].id;
  }

  // Create a new thread.
  const threadRef = doc(THREADS_COLLECTION);
  await setDoc(threadRef, {
    participants,
    subject: subject || '(no subject)',
    lastMessagePreview: '',
    lastMessageAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return threadRef.id;
}

export function subscribeToMyThreads(myUid, onChange) {
  const q = query(
    THREADS_COLLECTION,
    where('participants', 'array-contains', myUid),
    orderBy('lastMessageAt', 'desc')
  );
  return onSnapshot(q, (snapshot) => {
    const threads = snapshot.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    }));
    onChange(threads);
  });
}

export async function updateThreadLastMessage(threadId, preview, at) {
  await updateDoc(doc(THREADS_COLLECTION, threadId), {
    lastMessagePreview: preview,
    lastMessageAt: at || serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

// ─────────────────────────────────────────────────────────────
// Messages
// ─────────────────────────────────────────────────────────────

export function subscribeToThreadMessages(threadId, onChange) {
  const q = query(
    MESSAGES_COLLECTION,
    where('threadId', '==', threadId),
    orderBy('sentAt', 'asc')
  );
  return onSnapshot(q, (snapshot) => {
    const messages = snapshot.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    }));
    onChange(messages);
  });
}

export async function markThreadAsRead(threadId, myUid) {
  // Mark all unread messages in this thread as read by me.
  // NOTE: Firestore has no "array-contains-not" operator, so we fetch all
  // messages for the thread and filter client-side for ones that don't yet
  // include myUid in their readBy array.
  const q = query(
    MESSAGES_COLLECTION,
    where('threadId', '==', threadId)
  );
  const snapshot = await getDocs(q);
  const unreadDocs = snapshot.docs.filter(
    (d) => !(d.data().readBy || []).includes(myUid)
  );
  if (unreadDocs.length === 0) return;

  const batch = writeBatch(db);
  unreadDocs.forEach((d) => {
    batch.update(d.ref, { readBy: [...(d.data().readBy || []), myUid] });
  });
  await batch.commit();
}

// ─────────────────────────────────────────────────────────────
// Sending (online + offline queue)
// ─────────────────────────────────────────────────────────────

export async function sendMessage({
  toIds,
  subject,
  body,
  fromId,
  fromName,
  fromEmail,
  isOffline = false,
}) {
  const message = {
    fromId,
    fromName,
    fromEmail,
    body,
    subject: subject || '(no subject)',
    sentAt: serverTimestamp(),
    status: isOffline ? 'pending' : 'sending',
    readBy: [fromId], // sender has "read" their own message
  };

  if (isOffline) {
    // Queue for later delivery.
    const queued = {
      ...message,
      sentAt: new Date().toISOString(), // ISO string for local storage
      status: 'pending',
      toIds,
      createdAt: new Date().toISOString(),
    };
    pushToQueue(OUTBOX_KEY, queued);
    return { ok: true, queued: true, message: queued };
  }

  try {
    // Resolve or create the thread, then write the message.
    const threadId = await getOrCreateThread(toIds, subject, fromId, fromName);

    const ref = doc(MESSAGES_COLLECTION);
    await setDoc(ref, { ...message, threadId });

    // Update the thread's last-message preview.
    await updateThreadLastMessage(threadId, body, new Date().toISOString());

    return { ok: true, messageId: ref.id };
  } catch (error) {
    // If anything fails (thread creation or message write), fall back to
    // the outbox so the message is never lost.
    const queued = {
      ...message,
      sentAt: new Date().toISOString(),
      status: 'pending',
      toIds,
      createdAt: new Date().toISOString(),
    };
    pushToQueue(OUTBOX_KEY, queued);
    return { ok: true, queued: true, message: queued, error };
  }
}

// ─────────────────────────────────────────────────────────────
// Outbox flush — called when coming back online
// ─────────────────────────────────────────────────────────────

export async function flushOutbox() {
  const queue = readOutbox();
  if (!queue.length) return { synced: 0, failed: 0 };

  const remaining = [];
  let synced = 0;
  let failed = 0;
  const dedupeWindowMs = 10 * 60 * 1000; // 10 minutes

  for (const item of queue) {
    try {
      // Resolve or create the thread.
      const threadId = await getOrCreateThread(
        item.toIds || [],
        item.subject,
        item.fromId,
        item.fromName
      );

      // ── Deduplication: skip if this exact message already exists ──
      const now = Date.now();
      const windowStart = new Date(now - dedupeWindowMs).toISOString();
      const existing = await getDocs(
        query(
          MESSAGES_COLLECTION,
          where('threadId', '==', threadId),
          where('fromId', '==', item.fromId),
          where('body', '==', item.body)
        )
      );
      const alreadyExists = existing.docs.some((d) => {
        const sentAt = d.data().sentAt;
        const sentTime = sentAt
          ? sentAt.toDate
            ? sentAt.toDate().toISOString()
            : new Date(sentAt).toISOString()
          : '';
        return sentTime >= windowStart;
      });
      if (alreadyExists) {
        synced++; // Already delivered — count as synced, don't re-queue
        continue;
      }

      await setDoc(doc(MESSAGES_COLLECTION), {
        threadId,
        fromId: item.fromId,
        fromName: item.fromName,
        fromEmail: item.fromEmail || '',
        body: item.body,
        subject: item.subject || '(no subject)',
        sentAt: serverTimestamp(),
        status: 'sent',
        readBy: [item.fromId],
      });

      await updateThreadLastMessage(threadId, item.body, item.sentAt);
      synced++;
    } catch (error) {
      console.error('[Message outbox flush] failed:', error);
      failed++;
      remaining.push(item);
    }
  }

  writeQueue(OUTBOX_KEY, remaining);
  return { synced, failed };
}

export const syncMessagesOfflineQueue = flushOutbox;
