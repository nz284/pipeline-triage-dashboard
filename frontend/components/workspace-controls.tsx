"use client";

import { Bookmark, Star } from "lucide-react";
import { toggleFavorite, toggleFilter, useWorkspace } from "@/lib/workspace";

export function FavoriteButton({ id, title }: { id: string; title: string }) {
  const { favorites } = useWorkspace();
  const saved = favorites.some((item) => item.id === id);
  return (
    <button type="button" className="button labeled-button" aria-pressed={saved}
      onClick={() => toggleFavorite({ id, title })}>
      <Star size={15} fill={saved ? "currentColor" : "none"} />
      {saved ? "Favorited" : "Favorite report"}
    </button>
  );
}

export function SaveFilterButton({ area, query }: { area: "builds" | "history"; query: string }) {
  const { filters } = useWorkspace();
  const saved = filters.some((item) => item.area === area && item.query === query);
  return (
    <button type="button" className="button labeled-button" disabled={!query} aria-pressed={saved}
      onClick={() => toggleFilter({ area, query })}>
      <Bookmark size={15} fill={saved ? "currentColor" : "none"} />
      {saved ? "Filters saved" : "Save current filters"}
    </button>
  );
}
