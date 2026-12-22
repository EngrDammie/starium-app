// src/components/InboxButton.jsx
//
// Phase 1 — Inbox button with conspicuous, pulsating notification badge.
//
// The badge is a red circle with the unread count. It pulses (scale + opacity)
// to catch the eye. When there are unread messages it is impossible to miss.
// When the user is offline, an "offline" overlay appears on the button so the
// user knows messages will wait in the outbox until signal returns.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { useMessages } from '../context/MessageContext';

const PULSE_VARIANTS = [
  'scale-100 opacity-100',
  'scale-110 opacity-70',
  'scale-100 opacity-100',
];

export default function InboxButton({ showLabel = true }) {
  const { unreadCount, outboxCount, isOnline, flushError } = useMessages();
  const { currentUser } = useAuth();
  const { isOnline: netIsOnline } = useNetwork();
  const navigate = useNavigate();

  const [badgePulse, setBadgePulse] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  // Start pulsing when there are unread messages.
  useState(() => {
    if (unreadCount > 0) {
      const id = setInterval(() => setBadgePulse((p) => !p), 900);
      return () => clearInterval(id);
    }
  }, []); // eslint-disable-line react-hooks/rules-of-hooks

  const totalUnread = unreadCount;

  return (
    <button
      onClick={() => navigate('/messages')}
      className="fixed bottom-6 right-6 z-50 w-16 h-16 bg-forest text-white rounded-full flex items-center justify-center shadow-[0_0_30px_rgba(11,61,38,0.6)] hover:bg-green transition-all duration-300 transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-forest focus:ring-offset-2 focus:ring-offset-[#121212] group"
      aria-label="Messages"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Envelope icon */}
      <span className="text-2xl filter drop-shadow-[0_2px_4px_rgba(0,0,0,0.3)]">
        ✉️
      </span>

      {/* Pulsating notification badge */}
      {totalUnread > 0 && (
        <span
          className={`absolute -top-1 -right-1 flex items-center justify-center min-w-6 h-6 bg-status-danger text-white text-xs font-black rounded-full border-2 border-white shadow-[0_0_12px_rgba(220,38,38,0.8)] animate-pulse group-hover:animate-none transition-all duration-300 ${badgePulse ? 'scale-125' : 'scale-100'}`}
        >
          {totalUnread > 9 ? '9+' : totalUnread}
        </span>
      )}

      {/* Offline indicator — obvious and readable */}
      {!netIsOnline && (
        <span
          className="absolute -bottom-1 -left-1 flex items-center justify-center w-5 h-5 bg-status-warning text-black text-[10px] font-black rounded-full border-2 border-white shadow-[0_0_8px_rgba(255,152,0,0.6)] animate-pulse"
          title="Offline — messages will wait and send when you reconnect"
        >
          📴
        </span>
      )}

      {/* Outbox pending indicator */}
      {outboxCount > 0 && netIsOnline && (
        <span
          className="absolute -bottom-1 -right-1 flex items-center justify-center w-5 h-5 bg-gold text-black text-[10px] font-black rounded-full border-2 border-white shadow-[0_0_8px_rgba(217,164,65,0.6)]"
          title={`${outboxCount} message(s) waiting to send`}
        >
          ⏳
        </span>
      )}

      {/* Label on hover or when unread */}
      {showLabel && (
        <span
          className={`absolute left-[-110px] top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all duration-300 ${
            isHovered || totalUnread > 0
              ? 'bg-forest text-white opacity-100 shadow-[0_0_15px_rgba(11,61,38,0.5)]'
              : 'bg-[#1a1a1a] text-gray-400 opacity-0 pointer-events-none'
          }`}
        >
          {totalUnread > 0 ? `${totalUnread} new` : 'Messages'}
        </span>
      )}

      {/* Flush error banner (temporary, shown when outbox sync fails) */}
      {flushError && (
        <span
          className="absolute left-[-150px] top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-status-danger text-white opacity-100 shadow-[0_0_15px_rgba(220,38,38,0.6)] animate-[bounce_1s_ease-in-out_infinite]"
        >
          {flushError}
        </span>
      )}
    </button>
  );
}
