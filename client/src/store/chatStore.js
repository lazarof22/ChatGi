import { create } from 'zustand';
import { useAuthStore } from './authStore.js';

const byTimeAsc = (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || String(a._id).localeCompare(String(b._id));
const byActivityDesc = (a, b) => new Date(b.lastActivityAt || 0).getTime() - new Date(a.lastActivityAt || 0).getTime();

function sortConversations(list) {
  return [...list].sort(byActivityDesc);
}

function dedupeById(list) {
  const map = new Map();
  for (const item of list) map.set(item._id, item);
  return [...map.values()];
}

export const useChatStore = create((set, get) => ({
  conversations: [],
  conversationsLoaded: false,
  activeId: null,
  messages: {}, // convId -> Message[] (solo si la conversación fue cargada)
  hasMore: {}, // convId -> boolean
  loadingMessages: {}, // convId -> boolean
  loadingOlder: false,
  typing: {}, // convId -> [{_id, fullName}]
  connected: false,
  replyTo: null,
  editing: null,
  selectionMode: false,
  selectedIds: [],
  highlightId: null,
  forwardIds: [],
  searchJump: null,

  setConnected: (connected) => set({ connected }),

  setConversations: (list) => {
    const conversations = sortConversations(list || []);
    set({ conversations, conversationsLoaded: true });
  },

  upsertConversation: (conv) => {
    if (!conv) return;
    set((state) => {
      let incoming = conv;
      const isViewing = state.activeId === conv._id && typeof document !== 'undefined' && document.hasFocus();
      if (isViewing && incoming.unread > 0) incoming = { ...incoming, unread: 0 };
      const exists = state.conversations.some((c) => c._id === conv._id);
      let conversations;
      if (exists) conversations = state.conversations.map((c) => (c._id === conv._id ? { ...c, ...incoming } : c));
      else conversations = [...state.conversations, incoming];
      return { conversations: sortConversations(conversations) };
    });
  },

  removeConversation: (id) => {
    set((state) => {
      const messages = { ...state.messages };
      const hasMore = { ...state.hasMore };
      delete messages[id];
      delete hasMore[id];
      return {
        conversations: state.conversations.filter((c) => c._id !== id),
        activeId: state.activeId === id ? null : state.activeId,
        messages,
        hasMore,
        replyTo: state.activeId === id ? null : state.replyTo,
        editing: state.activeId === id ? null : state.editing,
        selectionMode: state.activeId === id ? false : state.selectionMode,
        selectedIds: state.activeId === id ? [] : state.selectedIds,
      };
    });
  },

  setActiveId: (id) => {
    set((state) => ({
      activeId: id,
      replyTo: null,
      editing: null,
      selectionMode: false,
      selectedIds: [],
      highlightId: null,
      searchJump: null,
      conversations: state.conversations.map((c) => (c._id === id ? { ...c, unread: 0 } : c)),
    }));
  },

  markConversationReadLocal: (id) => {
    set((state) => ({
      conversations: state.conversations.map((c) => (c._id === id ? { ...c, unread: 0 } : c)),
    }));
  },

  setLoadingMessages: (convId, value) => {
    set((state) => ({ loadingMessages: { ...state.loadingMessages, [convId]: value } }));
  },

  setMessages: (convId, list, { hasMore = false } = {}) => {
    set((state) => ({
      messages: { ...state.messages, [convId]: [...(list || [])].sort(byTimeAsc) },
      hasMore: { ...state.hasMore, [convId]: Boolean(hasMore) },
      loadingMessages: { ...state.loadingMessages, [convId]: false },
    }));
  },

  prependMessages: (convId, older, hasMore) => {
    set((state) => {
      const current = state.messages[convId] || [];
      const merged = dedupeById([...(older || []), ...current]).sort(byTimeAsc);
      return {
        messages: { ...state.messages, [convId]: merged },
        hasMore: { ...state.hasMore, [convId]: Boolean(hasMore) },
        loadingOlder: false,
      };
    });
  },

  setLoadingOlder: (value) => set({ loadingOlder: value }),

  receiveMessage: (message) => {
    if (!message?._id) return;
    const me = useAuthStore.getState().user?._id;
    const cid = message.conversation;
    set((state) => {
      const existing = state.messages[cid];
      let messages = state.messages;
      if (existing && !existing.some((m) => m._id === message._id)) {
        messages = { ...state.messages, [cid]: [...existing, message].sort(byTimeAsc) };
      }
      const fromMe = message.sender?._id === me;
      const isViewing = state.activeId === cid && typeof document !== 'undefined' && document.hasFocus();
      let conversations = state.conversations.map((c) => {
        if (c._id !== cid) return c;
        const unread = fromMe ? c.unread : isViewing ? c.unread : c.unread + 1;
        return { ...c, lastMessage: message, lastActivityAt: message.createdAt || c.lastActivityAt, unread };
      });
      return { messages, conversations: sortConversations(conversations) };
    });
  },

  updateMessage: (message) => {
    if (!message?._id) return;
    const cid = message.conversation;
    set((state) => {
      const existing = state.messages[cid];
      const messages = existing
        ? { ...state.messages, [cid]: existing.map((m) => (m._id === message._id ? { ...m, ...message } : m)) }
        : state.messages;
      const conversations = state.conversations.map((c) => {
        if (c._id !== cid) return c;
        if (c.lastMessage?._id === message._id) return { ...c, lastMessage: { ...c.lastMessage, ...message } };
        return c;
      });
      return { messages, conversations };
    });
  },

  removeMessages: (ids = []) => {
    if (!ids.length) return;
    const setIds = new Set(ids);
    set((state) => {
      const messages = {};
      for (const [cid, list] of Object.entries(state.messages)) {
        messages[cid] = list.filter((m) => !setIds.has(m._id));
      }
      const conversations = state.conversations.map((c) => {
        if (c.lastMessage && setIds.has(c.lastMessage._id)) return { ...c, lastMessage: null };
        return c;
      });
      const selectedIds = state.selectedIds.filter((id) => !setIds.has(id));
      return { messages, conversations, selectedIds, selectionMode: selectedIds.length > 0 ? state.selectionMode : false };
    });
  },

  updatePresence: ({ userId, status, lastSeen }) => {
    if (!userId) return;
    set((state) => ({
      conversations: state.conversations.map((c) => {
        const members = c.members?.some((m) => m._id === userId)
          ? c.members.map((m) => (m._id === userId ? { ...m, status, lastSeen: lastSeen || m.lastSeen } : m))
          : c.members;
        const otherUser = c.otherUser && c.otherUser._id === userId ? { ...c.otherUser, status, lastSeen: lastSeen || c.otherUser.lastSeen } : c.otherUser;
        return { ...c, members, otherUser };
      }),
    }));
  },

  setTyping: (convId, user, isTyping) => {
    if (!convId || !user?._id) return;
    set((state) => {
      const current = state.typing[convId] || [];
      const without = current.filter((u) => u._id !== user._id);
      const next = isTyping ? [...without, { _id: user._id, fullName: user.fullName, username: user.username }] : without;
      return { typing: { ...state.typing, [convId]: next } };
    });
  },

  clearTyping: (convId) => {
    set((state) => ({ typing: { ...state.typing, [convId]: [] } }));
  },

  clearMessages: (convId) => {
    set((state) => ({
      messages: { ...state.messages, [convId]: [] },
      hasMore: { ...state.hasMore, [convId]: false },
      replyTo: null,
      editing: null,
      selectionMode: false,
      selectedIds: [],
      conversations: state.conversations.map((c) => (c._id === convId ? { ...c, lastMessage: null, unread: 0 } : c)),
    }));
  },

  setReplyTo: (message) => set((state) => ({ replyTo: message, editing: null, selectionMode: false, selectedIds: [] })),
  setEditing: (message) => set((state) => ({ editing: message, replyTo: null, selectionMode: false, selectedIds: [] })),

  enterSelection: (messageId) =>
    set((state) => ({
      selectionMode: true,
      selectedIds: [messageId],
      replyTo: null,
      editing: null,
    })),

  toggleSelected: (messageId) =>
    set((state) => {
      const exists = state.selectedIds.includes(messageId);
      const selectedIds = exists ? state.selectedIds.filter((id) => id !== messageId) : [...state.selectedIds, messageId];
      return { selectedIds, selectionMode: selectedIds.length > 0 };
    }),

  exitSelection: () => set({ selectionMode: false, selectedIds: [] }),
  setHighlightId: (id) => set({ highlightId: id }),
  openForward: (messageIds) => set({ forwardIds: Array.isArray(messageIds) ? messageIds : [messageIds] }),
  closeForward: () => set({ forwardIds: [] }),

  reset: () =>
    set({
      conversations: [],
      conversationsLoaded: false,
      activeId: null,
      messages: {},
      hasMore: {},
      loadingMessages: {},
      loadingOlder: false,
      typing: {},
      connected: false,
      replyTo: null,
      editing: null,
      selectionMode: false,
      selectedIds: [],
      highlightId: null,
      forwardIds: [],
      searchJump: null,
    }),
}));
