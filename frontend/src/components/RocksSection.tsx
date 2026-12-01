"use client";

import React, { useState, useEffect, useMemo } from "react";
import { api } from "@/lib/api";
import { ChevronDown, ChevronRight, CheckCircle2, AlertCircle, Sparkles, Search, X } from "lucide-react";

interface RocksSectionProps {
  teamId: string;
}

export function RocksSection({ teamId }: RocksSectionProps) {
  const [rocks, setRocks] = useState<any[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "on_track" | "off_track" | "complete">("all");

  const loadRocks = () => {
    setLoading(true);
    api.getRocks(teamId)
      .then((res) => {
        setRocks(res);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  };

  useEffect(() => {
    loadRocks();
    window.addEventListener("altri_user_changed", loadRocks);
    return () => window.removeEventListener("altri_user_changed", loadRocks);
  }, [teamId]);

  const filteredRocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rocks.filter((r) => {
      const matchesQ =
        !q ||
        r.title.toLowerCase().includes(q) ||
        (r.owner_name || "").toLowerCase().includes(q);
      if (!matchesQ) return false;
      if (statusFilter === "all") return true;
      return r.status === statusFilter;
    });
  }, [rocks, searchQuery, statusFilter]);

  const toggleExpand = (rockId: string) => {
    setExpanded((prev) => ({ ...prev, [rockId]: !prev[rockId] }));
  };

  if (loading) {
    return <div className="p-4 text-sm text-slate-500 dark:text-slate-400">Loading Rocks...</div>;
  }

  const getStatusBadge = (status: string) => {
    if (status === "complete") {
      return (
        <span className="inline-flex items-center gap-1 rounded bg-purple-100 dark:bg-purple-950/60 px-2 py-0.5 text-xs font-semibold text-purple-800 dark:text-purple-300">
          <Sparkles className="h-3 w-3" /> Complete
        </span>
      );
    }
    if (status === "off_track") {
      return (
        <span className="inline-flex items-center gap-1 rounded bg-rose-100 dark:bg-rose-950/60 px-2 py-0.5 text-xs font-semibold text-rose-800 dark:text-rose-300">
          <AlertCircle className="h-3 w-3" /> Off Track
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3" /> On Track
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Rocks (Quarterly 90-Day Goals)</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Key quarterly priorities. Progress is calculated from milestone completion.
        </p>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Rocks by title or owner..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-8 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: "All" },
              { id: "on_track", label: "On Track" },
              { id: "off_track", label: "Off Track" },
              { id: "complete", label: "Complete" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold border transition-colors ${
                statusFilter === f.id
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {filteredRocks.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-400">
          No Rocks match your search or filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredRocks.map((rock) => {
            const isExp = Boolean(expanded[rock.id]);
            return (
              <div key={rock.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{rock.title}</h3>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      <span>Owner: {rock.owner_name}</span>
                      <span>•</span>
                      <span className="font-mono">{rock.quarter}</span>
                    </div>
                  </div>
                  {getStatusBadge(rock.status)}
                </div>

                {/* Progress Bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-slate-500 dark:text-slate-400">Milestone Progress:</span>
                    <span className="text-slate-900 dark:text-slate-100">{rock.progress_percent}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full transition-all duration-300 ${
                        rock.status === "complete"
                          ? "bg-purple-600"
                          : rock.status === "off_track"
                          ? "bg-rose-500"
                          : "bg-emerald-500"
                      }`}
                      style={{ width: `${rock.progress_percent}%` }}
                    />
                  </div>
                </div>

                {/* Milestones Expandable */}
                {rock.milestones.length > 0 && (
                  <div className="pt-1">
                    <button
                      onClick={() => toggleExpand(rock.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400"
                    >
                      {isExp ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                      {rock.milestones.length} Milestones
                    </button>

                    {isExp && (
                      <div className="mt-2 space-y-1 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-2.5 text-xs">
                        {rock.milestones.map((ms: any) => (
                          <div key={ms.id} className="flex items-center justify-between text-slate-700 dark:text-slate-300 py-0.5">
                            <span className={ms.done ? "line-through text-slate-400" : ""}>
                              {ms.title}
                            </span>
                            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              Due: {ms.due_date} {ms.done && "✓"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
