export function notificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function notificationPermission() {
  if (!notificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission() {
  if (!notificationSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

function absoluteUrl(url) {
  if (!url) return `${window.location.origin}/icons/icon-192.png`;
  try {
    return new URL(url, window.location.origin).href;
  } catch {
    return `${window.location.origin}/icons/icon-192.png`;
  }
}

/**
 * Muestra una notificación de escritorio. Usa el Service Worker (PWA) cuando está disponible.
 */
export async function showDesktopNotification({ title, body, icon, conversationId, tag }) {
  if (!notificationSupported() || Notification.permission !== 'granted') return false;
  const options = {
    body,
    icon: absoluteUrl(icon),
    badge: absoluteUrl('/icons/icon-192.png'),
    tag: tag || `chatgi-${conversationId}`,
    renotify: true,
    silent: true,
    data: { conversationId, url: `/?c=${conversationId}` },
  };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, options);
        return true;
      }
    }
    const n = new Notification(title, options);
    n.onclick = () => {
      window.focus();
      window.dispatchEvent(new CustomEvent('chatgi:open-conversation', { detail: { conversationId } }));
      n.close();
    };
    return true;
  } catch {
    try {
      new Notification(title, { body, icon: options.icon });
      return true;
    } catch {
      return false;
    }
  }
}
