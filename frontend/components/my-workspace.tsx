"use client";

import { Bookmark, Clock3, Star, X } from "lucide-react";
import Link from "next/link";
import { filterUrl, toggleFavorite, toggleFilter, useWorkspace } from "@/lib/workspace";

export function MyWorkspace() {
  const { recent, favorites, filters } = useWorkspace();

  return (
    <>
      <div className="page-heading">
        <div><h1>My workspace</h1><p>Recent positions, favorites, and filters saved in this browser.</p></div>
      </div>
      <div className="personal-workspace">
        <section className="panel" aria-labelledby="recent-heading">
          <div className="panel-heading"><h2 id="recent-heading"><Clock3 size={17} /> Recently viewed builds</h2></div>
          {recent.length ? <ul className="workspace-list">{recent.map((item) => (
            <li key={item.id}><Link className="run-title" href={"/builds/" + item.id + (item.position ? "?" + item.position : "")}>{item.title}</Link></li>
          ))}</ul> : <p className="empty-note">Open a build to save its position here.</p>}
        </section>
        <section className="panel" aria-labelledby="favorites-heading">
          <div className="panel-heading"><h2 id="favorites-heading"><Star size={17} /> Favorite reports</h2></div>
          {favorites.length ? <ul className="workspace-list">{favorites.map((report) => (
            <li key={report.id}>
              <Link className="run-title" href={"/analysis-history/" + report.id}>{report.title}</Link>
              <button className="icon-button" type="button" aria-label={"Remove favorite " + report.title} onClick={() => toggleFavorite(report)}><X size={15} /></button>
            </li>
          ))}</ul> : <p className="empty-note">Favorite an archived diagnosis to find it here.</p>}
        </section>
        <section className="panel" aria-labelledby="filters-heading">
          <div className="panel-heading"><h2 id="filters-heading"><Bookmark size={17} /> Saved filters</h2></div>
          {filters.length ? <ul className="workspace-list">{filters.map((filter) => {
            const criteria = [...new URLSearchParams(filter.query)].map(([key, value]) => {
              const label = key === "q" ? "Search" : key === "mode" ? "Source" : key === "status" ? "Status" : "Branch";
              return label + " · " + value;
            }).join(" / ");
            return (
              <li key={filter.area + "|" + filter.query}>
                <Link className="run-title" href={filterUrl(filter)}>
                  {filter.area === "builds" ? "Pipeline runs" : "Analysis history"}
                  <span className="run-meta stored-filter">{criteria}</span>
                </Link>
                <button className="icon-button" type="button" aria-label={"Remove filter " + criteria} onClick={() => toggleFilter(filter)}><X size={15} /></button>
              </li>
            );
          })}</ul> : <p className="empty-note">Save the current filters from Builds or Analysis history.</p>}
        </section>
      </div>
    </>
  );
}
