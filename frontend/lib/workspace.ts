"use client";

import { useSyncExternalStore } from "react";

type RecentBuild = { id: number; title: string; position: string };
type Favorite = { id: string; title: string };
type SavedFilter = { area: "builds" | "history"; query: string };
type Workspace = { recent: RecentBuild[]; favorites: Favorite[]; filters: SavedFilter[] };

const storageKey = "build-triage:workspace:v1";
const changeEvent = "triage-workspace-change";
const empty: Workspace = { recent: [], favorites: [], filters: [] };
const MAX_RECENT = 8;
const MAX_FAVORITES = 50;
const MAX_FILTERS = 12;
let lastRead: string | null = null;
let current = empty;
let memoryOnly = false;

export function isReportId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(value);
}

function isRecent(item: unknown): item is RecentBuild {
  if (!item || typeof item !== "object" || !("id" in item) || !("title" in item) || !("position" in item)) return false;
  return typeof item.id === "number" && Number.isSafeInteger(item.id) && item.id > 0
    && typeof item.title === "string" && typeof item.position === "string" && item.position.length <= 1000;
}

function isFavorite(item: unknown): item is Favorite {
  return !!item && typeof item === "object" && "id" in item && "title" in item
    && isReportId(item.id) && typeof item.title === "string";
}

function isSavedFilter(item: unknown): item is SavedFilter {
  return !!item && typeof item === "object" && "area" in item && "query" in item
    && (item.area === "builds" || item.area === "history") && typeof item.query === "string"
    && item.query.length > 0 && item.query.length <= 1000;
}

function parse(value: string | null): Workspace {
  if (!value) return empty;
  try {
    const data = JSON.parse(value);
    if (!data || typeof data !== "object") return empty;
    return {
      recent: Array.isArray(data.recent) ? data.recent.filter(isRecent).slice(0, MAX_RECENT) : [],
      favorites: Array.isArray(data.favorites) ? data.favorites.filter(isFavorite).slice(0, MAX_FAVORITES) : [],
      filters: Array.isArray(data.filters) ? data.filters.filter(isSavedFilter).slice(0, MAX_FILTERS) : [],
    };
  } catch {
    return empty;
  }
}

function snapshot() {
  if (memoryOnly) return current;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw !== lastRead) {
      lastRead = raw;
      current = parse(raw);
    }
  } catch {
    memoryOnly = true;
  }
  return current;
}

function subscribe(onChange: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) onChange();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changeEvent, onChange);
  };
}

export function useWorkspace() {
  return useSyncExternalStore(subscribe, snapshot, () => empty);
}

function save(update: (state: Workspace) => Workspace) {
  const state = snapshot();
  const next = update(state);
  if (state === next) return;
  current = next;
  try {
    lastRead = JSON.stringify(next);
    localStorage.setItem(storageKey, lastRead);
  } catch {
    memoryOnly = true;
  }
  window.dispatchEvent(new Event(changeEvent));
}

export function rememberBuild(build: RecentBuild) {
  save((state) => {
    const first = state.recent[0];
    if (first?.id === build.id && first.position === build.position && first.title === build.title) return state;
    return { ...state, recent: [build, ...state.recent.filter((item) => item.id !== build.id)].slice(0, MAX_RECENT) };
  });
}

export function toggleFavorite(report: Favorite) {
  save((state) => {
    const others = state.favorites.filter((item) => item.id !== report.id);
    const favorites = others.length < state.favorites.length ? others : [report, ...others].slice(0, MAX_FAVORITES);
    return { ...state, favorites };
  });
}

export function toggleFilter(filter: SavedFilter) {
  save((state) => {
    const others = state.filters.filter((item) => item.area !== filter.area || item.query !== filter.query);
    const filters = others.length < state.filters.length ? others : [filter, ...others].slice(0, MAX_FILTERS);
    return { ...state, filters };
  });
}

export function filterUrl({ area, query }: SavedFilter) {
  return (area === "builds" ? "/" : "/analysis-history") + "?" + query;
}
