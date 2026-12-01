"use client";

import React, { useState, useEffect, useMemo } from "react";
import { api } from "@/lib/api";
import { AlertCircle, CheckCircle2, Clock, PlusCircle, Search, X, ChevronLeft, ChevronRight, Calendar } from "lucide-react";

interface ScorecardSectionProps {
  teamId: string;
  isReadOnly?: boolean;
  onIssueCreated?: () => void;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatWeekHeader(weekStart: string): { short: string; range: string } {
  const [y, m, d] = weekStart.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, d));
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);

  const sMonth = MONTHS[start.getUTCMonth()];
  const eMonth = MONTHS[end.getUTCMonth()];
  const sDay = start.getUTCDate();
  const eDay = end.getUTCDate();

  return {
    short: `${sMonth} ${sDay}`,
    range: sMonth === eMonth ? `${sMonth} ${sDay}–${eDay}` : `${sMonth} ${sDay}–${eMonth} ${eDay}`,
  };
}

function formatCellValue(value: number | null | undefined, unit: string): string {
  if (value === null || value === undefined) return "—";
  if (unit === "$k") return `$${value}k`;
  if (unit === "%" || unit === "percent") return `${value}%`;
  if (unit === "hours") return `${value}h`;
  return `${value}`;
}

export function ScorecardSection({ teamId, isReadOnly = false, onIssueCreated }: ScorecardSectionProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editingCell, setEditingCell] = useState<{ mId: string; week: string } | null>(null);
  const [tempValue, setTempValue] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "off_track" | "on_track">("all");
  const [weekOffset, setWeekOffset] = useState<number>(0);

  const loadScorecard = () => {
    setLoading(true);
    api.getScorecard(teamId, weekOffset)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  };

  useEffect(() => {
    loadScorecard();
    window.addEventListener("altri_user_changed", loadScorecard);
    return () => window.removeEventListener("altri_user_changed", loadScorecard);
  }, [teamId, weekOffset]);

  const handleStartEdit = (mId: string, week: string, currentVal?: number) => {
    if (isReadOnly) return;
    setEditingCell({ mId, week });
    setTempValue(currentVal !== undefined && currentVal !== null ? currentVal.toString() : "");
  };

  const handleSaveScore = async (mId: string, week: string) => {
    if (tempValue.trim() === "") return;
    const val = parseFloat(tempValue);
    if (isNaN(val)) return;

    try {
      await api.updateScore(teamId, mId, week, val);
      setEditingCell(null);
      loadScorecard();
    } catch (err: any) {
      alert(err.message || "Failed to update score");
    }
  };

  const handleMakeIssue = async (mId: string, week: string) => {
    if (isReadOnly || submitting) return;
    setSubmitting(true);
    setMessage(null);
    try {
      const issue = await api.makeItAnIssue(teamId, mId, week);
      setMessage(`Issue linked: "${issue.title}" (#${issue.id})`);
      if (onIssueCreated) onIssueCreated();
    } catch (err: any) {
      alert(err.message || "Failed to create issue");
    } finally {
      setSubmitting(false);
    }
  };

  const filteredMeasurables = useMemo(() => {
    if (!data?.measurables) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.measurables.filter((m: any) => {
      const matchesQuery =
        !q ||
        m.name.toLowerCase().includes(q) ||
        (m.owner_name || "").toLowerCase().includes(q);
      if (!matchesQuery) return false;
      if (statusFilter === "all") return true;
      const lastClosedCell = m.scores[data.last_closed_week];
      return lastClosedCell?.status === statusFilter;
    });
  }, [data, searchQuery, statusFilter]);

  if (loading) {
    return <div className="p-4 text-sm text-slate-500 dark:text-slate-400">Loading scorecard...</div>;
  }

  if (!data) {
    return <div className="p-4 text-sm text-rose-500">Failed to load scorecard</div>;
  }

  const { weeks, current_week, last_closed_week } = data;

  const renderStatusIcon = (status: string) => {
    if (status === "on_track") return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    if (status === "off_track") return <AlertCircle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400 shrink-0" />;
    return <Clock className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400 shrink-0" />;
  };

  const getCellBg = (status: string, isCurrent: boolean, isLastClosed: boolean) => {
    if (status === "off_track") return "bg-rose-50/70 dark:bg-rose-950/30";
    if (status === "on_track") return "bg-emerald-50/40 dark:bg-emerald-950/20";
    if (isCurrent) return "bg-indigo-50/40 dark:bg-indigo-950/20";
    if (isLastClosed) return "bg-amber-50/40 dark:bg-amber-950/15";
    return "";
  };

  const formatGoal = (goal: any, unit: string) => {
    const u = unit === "count" ? "" : unit === "percent" || unit === "%" ? "%" : ` ${unit}`;
    const prefix = unit === "$k" ? "$" : "";
    const suffix = unit === "$k" ? "k" : u;
    if (goal.type === "at_least") return `≥ ${prefix}${goal.value}${suffix}`;
    if (goal.type === "at_most") return `≤ ${prefix}${goal.value}${suffix}`;
    if (goal.type === "between") return `${prefix}${goal.min}–${goal.max}${suffix}`;
    if (goal.type === "exactly") return `= ${prefix}${goal.value}${suffix}`;
    return "";
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Weekly Scorecard (13-Week Rolling)</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Each column is a Monday–Sunday week. Click any score cell to edit inline. Off-track metrics can be escalated to an Issue.
          </p>
        </div>
        {message && (
          <div className="rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            {message}
          </div>
        )}
      </div>

      {/* Status Legend + Search & Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search measurables or owner..."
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
                { id: "off_track", label: "Off Track (Last Closed)" },
                { id: "on_track", label: "On Track (Last Closed)" },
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

        {/* Sliding 13-Week Window Controls + Visual Legend */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w - 13)}
              title="Previous 13 weeks"
              className="inline-flex items-center gap-0.5 rounded px-2 py-1 font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev 13w
            </button>
            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              disabled={weekOffset === 0}
              className="inline-flex items-center gap-1 rounded px-2 py-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              <Calendar className="h-3 w-3" /> Current
            </button>
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w + 13)}
              title="Next 13 weeks"
              className="inline-flex items-center gap-0.5 rounded px-2 py-1 font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Next 13w <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> On Track
            </span>
            <span className="inline-flex items-center gap-1">
              <AlertCircle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" /> Off Track
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" /> Pending
            </span>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-950/60 font-semibold text-slate-700 dark:text-slate-300">
            <tr>
              <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-900 px-3 py-2.5 shadow-sm min-w-[210px]">
                <div>Measurable</div>
                <div className="text-[10px] font-normal text-slate-400">Target Goal &amp; Unit</div>
              </th>
              <th className="px-2.5 py-2.5 min-w-[95px]">Owner</th>
              {weeks.map((w: string) => {
                const { short, range } = formatWeekHeader(w);
                const isCurrent = w === current_week;
                const isLastClosed = w === last_closed_week;
                return (
                  <th
                    key={w}
                    title={`Week of ${range} (${w})`}
                    className={`px-2 py-2 text-center min-w-[86px] ${
                      isCurrent
                        ? "bg-indigo-50/80 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200 font-bold"
                        : isLastClosed
                        ? "bg-amber-50/80 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 font-bold"
                        : ""
                    }`}
                  >
                    <div className="text-xs font-bold">{short}</div>
                    <div className="text-[10px] font-normal text-slate-400 dark:text-slate-500">{range}</div>
                    {isCurrent && (
                      <div className="mt-0.5 text-[9px] uppercase tracking-wider font-extrabold text-indigo-600 dark:text-indigo-400">
                        Current
                      </div>
                    )}
                    {isLastClosed && (
                      <div className="mt-0.5 text-[9px] uppercase tracking-wider font-extrabold text-amber-700 dark:text-amber-400">
                        Last Closed
                      </div>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
            {filteredMeasurables.length === 0 ? (
              <tr>
                <td colSpan={weeks.length + 2} className="px-4 py-8 text-center text-slate-400">
                  No measurables match your search or filter.
                </td>
              </tr>
            ) : (
              filteredMeasurables.map((m: any) => (
                <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 px-3 py-2.5 shadow-sm">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{m.name}</div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        Goal: {formatGoal(m.goal, m.unit)}
                      </span>
                      <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        {m.unit}
                      </span>
                    </div>
                  </td>
                  <td className="px-2.5 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {m.owner_name}
                  </td>
                  {weeks.map((w: string) => {
                    const cell = m.scores[w] || { status: "pending", value: null };
                    const isEditing = editingCell?.mId === m.id && editingCell?.week === w;
                    const isOffTrack = cell.status === "off_track";
                    const isCurrent = w === current_week;
                    const isLastClosed = w === last_closed_week;

                    return (
                      <td
                        key={w}
                        className={`px-1.5 py-1.5 text-center align-middle relative group border-l border-slate-100 dark:border-slate-800/60 ${getCellBg(
                          cell.status,
                          isCurrent,
                          isLastClosed
                        )}`}
                      >
                        {isEditing ? (
                          <div className="flex items-center justify-center gap-1">
                            <input
                              type="number"
                              step="any"
                              value={tempValue}
                              onChange={(e) => setTempValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") handleSaveScore(m.id, w);
                                if (e.key === "Escape") setEditingCell(null);
                              }}
                              autoFocus
                              className="w-14 rounded border border-indigo-400 bg-white dark:bg-slate-800 dark:text-white px-1 py-0.5 text-center text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            />
                            <button
                              onClick={() => handleSaveScore(m.id, w)}
                              className="text-[10px] bg-indigo-600 text-white px-1.5 py-0.5 rounded"
                            >
                              ✓
                            </button>
                          </div>
                        ) : (
                          <div
                            onClick={() => handleStartEdit(m.id, w, cell.value)}
                            className={`inline-flex flex-col items-center justify-center w-full px-1 py-1 rounded transition-colors ${
                              !isReadOnly ? "cursor-pointer hover:bg-black/5 dark:hover:bg-white/5" : ""
                            }`}
                          >
                            <div className="flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-100">
                              <span>{formatCellValue(cell.value, m.unit)}</span>
                              {renderStatusIcon(cell.status)}
                            </div>

                            {isOffTrack && !isReadOnly && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMakeIssue(m.id, w);
                                }}
                                title="Make it an Issue"
                                className="mt-1 inline-flex items-center gap-0.5 text-[9px] font-bold text-rose-700 dark:text-rose-300 bg-white dark:bg-rose-950/80 hover:bg-rose-100 dark:hover:bg-rose-900/80 border border-rose-200 dark:border-rose-800 px-1.5 py-0.5 rounded shadow-sm"
                              >
                                <PlusCircle className="h-2.5 w-2.5" /> Issue
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
