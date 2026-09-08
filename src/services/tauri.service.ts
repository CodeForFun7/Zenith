import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';

/**
 * Checks if the current runtime is inside Tauri desktop environment
 */
export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function minimizeWindow(): Promise<void> {
  if (isTauri()) {
    try {
      const win = getCurrentWindow();
      await win.minimize();
    } catch (e) {
      console.warn('Tauri minimize failed:', e);
    }
  } else {
    console.log('[Browser Fallback] Minimize window');
  }
}

export async function toggleMaximizeWindow(): Promise<void> {
  if (isTauri()) {
    try {
      const win = getCurrentWindow();
      await win.toggleMaximize();
    } catch (e) {
      console.warn('Tauri toggleMaximize failed:', e);
    }
  } else {
    console.log('[Browser Fallback] Toggle maximize window');
  }
}

export async function closeWindow(): Promise<void> {
  if (isTauri()) {
    try {
      const win = getCurrentWindow();
      await win.close();
    } catch (e) {
      console.warn('Tauri close failed:', e);
    }
  } else {
    console.log('[Browser Fallback] Close window');
  }
}

export async function startDragging(): Promise<void> {
  if (isTauri()) {
    try {
      const win = getCurrentWindow();
      await win.startDragging();
    } catch (e) {
      // Ignored for non-draggable elements
    }
  }
}

export async function callTauriCommand<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  if (isTauri()) {
    try {
      return await invoke<T>(cmd, args);
    } catch (err) {
      console.warn(`Error invoking Tauri command "${cmd}":`, err);
      return null;
    }
  }
  return null;
}
