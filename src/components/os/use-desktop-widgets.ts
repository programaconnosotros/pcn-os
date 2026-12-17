'use client';

import { useSyncExternalStore } from 'react';

/**
 * Which decorative widgets the PCN OS wallpaper shows. People can close them from their title
 * bar and bring them back from the PCN_OS menu; the hidden ones are remembered in
 * localStorage, and a closed widget unmounts, so its timers stop too.
 */
export type DesktopWidgetId = 'htop' | 'agent' | 'events' | 'netmon' | 'photos';

export const DESKTOP_WIDGETS: { id: DesktopWidgetId; label: string; closeLabel: string }[] = [
  { id: 'htop', label: 'Procesos (htop)', closeLabel: 'Cerrar htop' },
  { id: 'agent', label: 'Agente', closeLabel: 'Cerrar agente' },
  { id: 'events', label: 'Eventos en vivo', closeLabel: 'Cerrar eventos en vivo' },
  { id: 'netmon', label: 'Monitor de red', closeLabel: 'Cerrar monitor de red' },
  { id: 'photos', label: 'Fotos de la galería', closeLabel: 'Cerrar fotos de la galería' },
];

export const WIDGETS_STORAGE_KEY = 'pcn-os-widgets';
const WIDGETS_CHANGE = 'pcn-os-widgets-change';

const isWidgetId = (value: unknown): value is DesktopWidgetId =>
  DESKTOP_WIDGETS.some((widget) => widget.id === value);

const NONE_HIDDEN: readonly DesktopWidgetId[] = [];

/** Parses whatever is stored; anything unexpected means "show everything". */
export const parseHiddenWidgets = (raw: string | null): readonly DesktopWidgetId[] => {
  if (!raw) return NONE_HIDDEN;
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return NONE_HIDDEN;
    return DESKTOP_WIDGETS.map((widget) => widget.id).filter((id) => value.includes(id));
  } catch {
    return NONE_HIDDEN;
  }
};

// Blocked or full storage still has to work for the current page: the choice lives here too.
let memoryRaw: string | null = null;
let usingMemory = false;

const readRaw = () => {
  if (usingMemory) return memoryRaw;
  try {
    return localStorage.getItem(WIDGETS_STORAGE_KEY);
  } catch {
    return memoryRaw;
  }
};

// useSyncExternalStore needs the same array back while the stored value doesn't change.
let cachedRaw: string | null = null;
let cachedHidden: readonly DesktopWidgetId[] = NONE_HIDDEN;

const readHidden = () => {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedHidden = parseHiddenWidgets(raw);
  }
  return cachedHidden;
};

const writeHidden = (hidden: readonly DesktopWidgetId[]) => {
  memoryRaw = hidden.length === 0 ? null : JSON.stringify(hidden);
  try {
    if (memoryRaw === null) localStorage.removeItem(WIDGETS_STORAGE_KEY);
    else localStorage.setItem(WIDGETS_STORAGE_KEY, memoryRaw);
    usingMemory = false;
  } catch {
    usingMemory = true;
  }
  window.dispatchEvent(new Event(WIDGETS_CHANGE));
};

export const setWidgetVisible = (id: DesktopWidgetId, visible: boolean) => {
  if (!isWidgetId(id)) return;
  const hidden = readHidden().filter((other) => other !== id);
  writeHidden(visible ? hidden : [...hidden, id]);
};

export const showAllWidgets = () => writeHidden([]);
export const hideAllWidgets = () => writeHidden(DESKTOP_WIDGETS.map((widget) => widget.id));

const subscribe = (onChange: () => void) => {
  const onStorage = (event: StorageEvent) => {
    if (event.key === WIDGETS_STORAGE_KEY || event.key === null) onChange();
  };
  window.addEventListener(WIDGETS_CHANGE, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(WIDGETS_CHANGE, onChange);
    window.removeEventListener('storage', onStorage);
  };
};

/**
 * Live list of hidden widgets. The server and hydration see every widget, like the server
 * rendered them; the stored choice applies right after.
 */
export const useHiddenWidgets = () =>
  useSyncExternalStore(subscribe, readHidden, () => NONE_HIDDEN);

/** Whether one widget is showing. */
export const useWidgetVisible = (id: DesktopWidgetId) => !useHiddenWidgets().includes(id);
