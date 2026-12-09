export interface TelegramUserInfo {
  id: number;
  firstName: string;
  username: string;
  isTelegramEnvironment: boolean;
}

interface TelegramWebAppInstance {
  ready?: () => void;
  expand?: () => void;
  isVersionAtLeast?: (version: string) => boolean;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
  };
  initDataUnsafe?: {
    user?: {
      id?: number;
      first_name?: string;
      username?: string;
    };
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppInstance;
    };
  }
}

export function initTelegramWebApp(): TelegramUserInfo {
  const tg = typeof window !== 'undefined' ? window.Telegram?.WebApp : undefined;

  if (tg) {
    try {
      tg.ready?.();
      tg.expand?.();
      if (tg.isVersionAtLeast?.('6.1')) {
        tg.setHeaderColor?.('#09090b');
        tg.setBackgroundColor?.('#09090b');
      }
    } catch {
      // Safe fallback outside Telegram client
    }

    const user = tg.initDataUnsafe?.user;
    if (user?.first_name || user?.username) {
      return {
        id: user.id ?? 8492014,
        firstName: user.first_name ?? 'Collector',
        username: user.username ? `@${user.username}` : '@ton_collector',
        isTelegramEnvironment: true,
      };
    }
  }

  return {
    id: 8492014,
    firstName: 'Alexey',
    username: '@ton_whale',
    isTelegramEnvironment: false,
  };
}

export function triggerHaptic(type: 'light' | 'medium' | 'success' | 'error'): void {
  const tg = typeof window !== 'undefined' ? window.Telegram?.WebApp : undefined;
  if (!tg || !tg.isVersionAtLeast?.('6.1')) return;
  try {
    if (type === 'success' || type === 'error') {
      tg.HapticFeedback?.notificationOccurred?.(type);
    } else {
      tg.HapticFeedback?.impactOccurred?.(type);
    }
  } catch {
    // Ignore outside Telegram
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for sandboxed frames
    }
  }

  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  }

  return false;
}
