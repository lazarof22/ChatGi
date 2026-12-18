import { create } from 'zustand';
import { api } from '../services/api.js';
import { disconnectSocket } from '../services/socket.js';

export const useAuthStore = create((set, get) => ({
  user: null,
  status: 'loading', // loading | authenticated | anonymous
  authNotice: null,

  fetchMe: async () => {
    try {
      const data = await api('/auth/me', { silent401: true });
      set({ user: data.user, status: 'authenticated' });
      return data.user;
    } catch {
      set({ user: null, status: 'anonymous' });
      return null;
    }
  },

  login: async ({ identifier, password, remember }) => {
    const data = await api('/auth/login', { method: 'POST', body: { identifier, password, remember } });
    set({ user: data.user, status: 'authenticated', authNotice: null });
    return data.user;
  },

  logout: async ({ silent = false } = {}) => {
    try {
      await api('/auth/logout', { method: 'POST', silent401: true });
    } catch (err) {
      if (err?.code === 'NETWORK') {
        // continuar con la limpieza local aunque el servidor no responda
      }
    }
    disconnectSocket();
    set({ user: null, status: 'anonymous', authNotice: silent ? get().authNotice : null });
  },

  clearUser: (notice = null) => {
    disconnectSocket();
    set({ user: null, status: 'anonymous', authNotice: notice });
  },

  setUser: (user) => set({ user }),
  setAuthNotice: (authNotice) => set({ authNotice }),
}));
