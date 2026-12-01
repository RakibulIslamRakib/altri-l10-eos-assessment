"use client";

import React, { useState, useEffect, useMemo } from "react";
import { api } from "@/lib/api";
import { CheckSquare, Square, AlertTriangle, CheckCircle2, XCircle, Search, X } from "lucide-react";

interface TodosSectionProps {
  teamId: string;
  isReadOnly?: boolean;
  refreshKey?: number;
}

export function TodosSection({ teamId, isReadOnly = false, refreshKey = 0 }: TodosSectionProps) {
  const [todos, setTodos] = useState<any[]>([]);
  const [rateInfo, setRateInfo] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "overdue" | "done">("all");

  const loadTodos = () => {
    setLoading(true);
    api.getTodos(teamId)
      .then((res) => {
        setTodos(res.todos);
        setRateInfo(res.last_closed_week_completion);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  };

  useEffect(() => {
    loadTodos();
    window.addEventListener("altri_user_changed", loadTodos);
    return () => window.removeEventListener("altri_user_changed", loadTodos);
  }, [teamId, refreshKey]);

  const filteredTodos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return todos.filter((t) => {
      const matchesQ =
        !q ||
        t.title.toLowerCase().includes(q) ||
        (t.owner_name || "").toLowerCase().includes(q) ||
        (t.source_issue_title || "").toLowerCase().includes(q);
      if (!matchesQ) return false;
      const isDone = Boolean(t.done_at);
      if (statusFilter === "open") return !isDone;
      if (statusFilter === "overdue") return !isDone && t.is_overdue;
      if (statusFilter === "done") return isDone;
      return true;
    });
  }, [todos, searchQuery, statusFilter]);

  const handleToggle = async (todoId: string) => {
    if (isReadOnly) return;
    try {
      await api.toggleTodo(teamId, todoId);
      loadTodos();
    } catch (err: any) {
      alert(err.message || "Failed to toggle To-Do");
    }
  };

  if (loading) {
    return <div className="p-4 text-sm text-slate-500 dark:text-slate-400">Loading To-Dos...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">To-Dos (Weekly Commitments)</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            7-day action items. Target is ≥90% completion for the week.
          </p>
        </div>

        {/* Last Closed Week Completion Card */}
        {rateInfo ? (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm">
            <div className="flex flex-col">
              <span className="text-[10px] uppercase font-bold text-slate-400">
                Last Closed Week ({rateInfo.week_start}):
              </span>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold text-slate-900 dark:text-white">
                  {rateInfo.rate_percent}%
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  ({rateInfo.done}/{rateInfo.due} done)
                </span>
              </div>
            </div>
            {rateInfo.meets_target ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" /> Target Met (≥90%)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded bg-rose-100 dark:bg-rose-950/60 px-2 py-0.5 text-xs font-semibold text-rose-800 dark:text-rose-300">
                <XCircle className="h-3.5 w-3.5" /> Below Target (&lt;90%)
              </span>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-400">
            No To-Dos due in last closed week
          </div>
        )}
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search To-Dos by title, owner, or issue..."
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
              { id: "open", label: "Open" },
              { id: "overdue", label: "Overdue" },
              { id: "done", label: "Done" },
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

      {/* To-Dos Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-950/60 font-semibold text-slate-700 dark:text-slate-300">
            <tr>
              <th className="px-3 py-2.5 w-12 text-center">Status</th>
              <th className="px-3 py-2.5">Title</th>
              <th className="px-3 py-2.5 w-28">Owner</th>
              <th className="px-3 py-2.5 w-28">Due Date</th>
              <th className="px-3 py-2.5 w-44">Source Issue</th>
              <th className="px-3 py-2.5 w-28">Completed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
            {filteredTodos.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                  {todos.length === 0 ? "No To-Dos listed." : "No To-Dos match your search or filter."}
                </td>
              </tr>
            ) : (
              filteredTodos.map((todo) => {
                const isDone = Boolean(todo.done_at);
                return (
                  <tr key={todo.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-3 py-2.5 text-center">
                      <button
                        onClick={() => handleToggle(todo.id)}
                        disabled={isReadOnly}
                        className={`text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 ${
                          isReadOnly ? "cursor-default" : "cursor-pointer"
                        }`}
                      >
                        {isDone ? (
                          <CheckSquare className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className={`font-medium ${isDone ? "line-through text-slate-400" : "text-slate-900 dark:text-slate-100"}`}>
                          {todo.title}
                        </span>
                        {todo.is_overdue && !isDone && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-rose-100 dark:bg-rose-950/60 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                            <AlertTriangle className="h-3 w-3" /> Overdue
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{todo.owner_name}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-300">{todo.due_date}</td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {todo.source_issue_title
                        ? todo.source_issue_title
                        : todo.source_issue_id
                        ? `#${todo.source_issue_id}`
                        : "-"}
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-400">
                      {todo.done_at ? new Date(todo.done_at).toLocaleDateString() : "-"}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
