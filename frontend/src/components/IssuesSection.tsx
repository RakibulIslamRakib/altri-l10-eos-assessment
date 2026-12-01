"use client";

import React, { useState, useEffect, useMemo } from "react";
import { api } from "@/lib/api";
import { Plus, Check, ChevronDown, ChevronRight, ListTodo, Search, X } from "lucide-react";

interface IssuesSectionProps {
  teamId: string;
  isReadOnly?: boolean;
  onTodoCreated?: () => void;
  refreshKey?: number;
}

export function IssuesSection({ teamId, isReadOnly = false, onTodoCreated, refreshKey = 0 }: IssuesSectionProps) {
  const [unsolved, setUnsolved] = useState<any[]>([]);
  const [solved, setSolved] = useState<any[]>([]);
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSolved, setShowSolved] = useState(false);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");

  // Modal / Input states
  const [newTitle, setNewTitle] = useState("");
  const [newPriority, setNewPriority] = useState<string>("");
  const [isCreating, setIsCreating] = useState(false);

  // Solve Modal
  const [solvingIssueId, setSolvingIssueId] = useState<string | null>(null);
  const [solveNote, setSolveNote] = useState("");

  // Add Todo Modal
  const [todoIssueId, setTodoIssueId] = useState<string | null>(null);
  const [todoTitle, setTodoTitle] = useState("");
  const [todoOwnerId, setTodoOwnerId] = useState("");

  const loadData = () => {
    setLoading(true);
    Promise.all([api.getIssues(teamId), api.getTeamDetail(teamId)])
      .then(([issuesRes, teamDetail]) => {
        setUnsolved(issuesRes.unsolved);
        setSolved(issuesRes.solved);
        const eligible = teamDetail.members.filter((m: any) => m.role !== "observer");
        setTeamMembers(eligible);
        if (eligible.length > 0) {
          setTodoOwnerId((prev) =>
            eligible.some((m: any) => m.id === prev) ? prev : eligible[0].id
          );
        }
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
    window.addEventListener("altri_user_changed", loadData);
    return () => window.removeEventListener("altri_user_changed", loadData);
  }, [teamId, refreshKey]);

  const filteredUnsolved = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unsolved.filter((issue) => {
      const matchesQ =
        !q ||
        issue.title.toLowerCase().includes(q) ||
        (issue.owner_name || "").toLowerCase().includes(q) ||
        (issue.measurable_name || "").toLowerCase().includes(q);
      if (!matchesQ) return false;
      if (priorityFilter === "all") return true;
      if (priorityFilter === "none") return issue.priority === null || issue.priority === undefined;
      return String(issue.priority) === priorityFilter;
    });
  }, [unsolved, searchQuery, priorityFilter]);

  const filteredSolved = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return solved;
    return solved.filter(
      (iss) =>
        iss.title.toLowerCase().includes(q) ||
        (iss.resolution_note || "").toLowerCase().includes(q)
    );
  }, [solved, searchQuery]);

  const handleCreateIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || isReadOnly) return;
    try {
      const prio = newPriority ? parseInt(newPriority) : undefined;
      await api.createIssue(teamId, newTitle.trim(), prio);
      setNewTitle("");
      setNewPriority("");
      setIsCreating(false);
      loadData();
    } catch (err: any) {
      alert(err.message || "Failed to create issue");
    }
  };

  const handlePriorityChange = async (issueId: string, prioStr: string) => {
    if (isReadOnly) return;
    try {
      const prio = prioStr === "" ? null : parseInt(prioStr);
      await api.setIssuePriority(teamId, issueId, prio);
      loadData();
    } catch (err: any) {
      alert(err.message || "Failed to update priority");
    }
  };

  const handleSolve = async () => {
    if (!solvingIssueId || !solveNote.trim() || isReadOnly) return;
    try {
      await api.solveIssue(teamId, solvingIssueId, solveNote.trim());
      setSolvingIssueId(null);
      setSolveNote("");
      loadData();
    } catch (err: any) {
      alert(err.message || "Failed to solve issue");
    }
  };

  const handleCreateTodo = async () => {
    if (!todoIssueId || !todoTitle.trim() || !todoOwnerId || isReadOnly) return;
    try {
      await api.createTodoFromIssue(teamId, todoIssueId, todoTitle.trim(), todoOwnerId);
      setTodoIssueId(null);
      setTodoTitle("");
      if (onTodoCreated) onTodoCreated();
    } catch (err: any) {
      alert(err.message || "Failed to create To-Do");
    }
  };

  const getPriorityBadge = (priority?: number) => {
    if (!priority) return <span className="text-slate-400 font-mono text-xs">-</span>;
    const colors: Record<number, string> = {
      5: "bg-red-100 text-red-800 border-red-300 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800 font-bold",
      4: "bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800",
      3: "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
      2: "bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800",
      1: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    };
    return (
      <span className={`px-1.5 py-0.5 rounded border text-[11px] ${colors[priority] || ""}`}>
        P{priority}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Issues (IDS: Identify, Discuss, Solve)</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Unsolved issues sorted by Priority (P5 down to P1, oldest first). Solve with a note or add a 7-day To-Do.
          </p>
        </div>
        {!isReadOnly && (
          <button
            onClick={() => setIsCreating(true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" /> Add Issue
          </button>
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
            placeholder="Search issues by title, owner, or source..."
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

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <option value="all">All Priorities</option>
          <option value="5">Priority 5 (Highest)</option>
          <option value="4">Priority 4</option>
          <option value="3">Priority 3</option>
          <option value="2">Priority 2</option>
          <option value="1">Priority 1</option>
          <option value="none">Unprioritized</option>
        </select>
      </div>

      {/* New Issue Form */}
      {isCreating && (
        <form onSubmit={handleCreateIssue} className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-950/30 p-3 space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              placeholder="Issue title (required)..."
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
              autoFocus
            />
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-white px-2.5 py-1.5 text-sm"
            >
              <option value="">No Priority</option>
              <option value="5">Priority 5 (Highest)</option>
              <option value="4">Priority 4</option>
              <option value="3">Priority 3</option>
              <option value="2">Priority 2</option>
              <option value="1">Priority 1 (Lowest)</option>
            </select>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 sm:flex-none rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="flex-1 sm:flex-none rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Unsolved Issues Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-950/60 font-semibold text-slate-700 dark:text-slate-300">
            <tr>
              <th className="px-3 py-2.5 w-16 text-center">Priority</th>
              <th className="px-3 py-2.5">Title</th>
              <th className="px-3 py-2.5 w-28">Owner</th>
              <th className="px-3 py-2.5 w-40">Source</th>
              <th className="px-3 py-2.5 w-28">Created</th>
              {!isReadOnly && <th className="px-3 py-2.5 w-36 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                  Loading issues...
                </td>
              </tr>
            ) : filteredUnsolved.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                  {unsolved.length === 0 ? "No unsolved issues. Great job!" : "No issues match your search or filter."}
                </td>
              </tr>
            ) : (
              filteredUnsolved.map((issue) => (
                <tr key={issue.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="px-3 py-2.5 text-center">
                    {isReadOnly ? (
                      getPriorityBadge(issue.priority)
                    ) : (
                      <select
                        value={issue.priority !== null && issue.priority !== undefined ? issue.priority : ""}
                        onChange={(e) => handlePriorityChange(issue.id, e.target.value)}
                        className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-800 dark:text-slate-100 px-1.5 py-0.5 cursor-pointer focus:outline-none"
                      >
                        <option value="">-</option>
                        <option value="5">5</option>
                        <option value="4">4</option>
                        <option value="3">3</option>
                        <option value="2">2</option>
                        <option value="1">1</option>
                      </select>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                    {issue.title}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                    {issue.owner_name}
                  </td>
                  <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400 text-[11px]">
                    {issue.measurable_id
                      ? `${issue.measurable_name || issue.measurable_id} (${issue.week_start})`
                      : "-"}
                  </td>
                  <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400">
                    {new Date(issue.created_at).toLocaleDateString()}
                  </td>
                  {!isReadOnly && (
                    <td className="px-3 py-2.5 text-right space-x-1 whitespace-nowrap">
                      <button
                        onClick={() => setTodoIssueId(issue.id)}
                        className="inline-flex items-center gap-0.5 rounded bg-blue-50 dark:bg-blue-950/60 px-2 py-1 text-[11px] font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800"
                        title="Create linked 7-day To-Do"
                      >
                        <ListTodo className="h-3 w-3" /> To-Do
                      </button>
                      <button
                        onClick={() => {
                          setSolvingIssueId(issue.id);
                          setSolveNote("");
                        }}
                        className="inline-flex items-center gap-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800"
                        title="Solve issue with note"
                      >
                        <Check className="h-3 w-3" /> Solve
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Solved Issues Accordion */}
      <div>
        <button
          onClick={() => setShowSolved(!showSolved)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
        >
          {showSolved ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          Solved Issues ({filteredSolved.length})
        </button>

        {showSolved && (
          <div className="mt-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-2.5 space-y-2">
            {filteredSolved.length === 0 ? (
              <div className="text-xs text-slate-400 p-2">No solved issues match.</div>
            ) : (
              filteredSolved.map((iss) => (
                <div key={iss.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-xs shadow-sm space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold line-through text-slate-500 dark:text-slate-400">
                      {iss.title}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Solved: {new Date(iss.solved_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="rounded bg-slate-50 dark:bg-slate-950/60 p-2 text-slate-700 dark:text-slate-300 border border-slate-100 dark:border-slate-800">
                    <span className="font-semibold text-slate-500 dark:text-slate-400 text-[10px] uppercase">Resolution Note: </span>
                    {iss.resolution_note}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Solve Modal */}
      {solvingIssueId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Solve Issue</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Please enter the agreed resolution note. This is required to solve the issue.
            </p>
            <textarea
              rows={3}
              placeholder="Resolution note (required)..."
              value={solveNote}
              onChange={(e) => setSolveNote(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white p-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              autoFocus
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSolvingIssueId(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSolve}
                disabled={!solveNote.trim()}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                Confirm Solution
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add To-Do Modal */}
      {todoIssueId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Create Follow-up To-Do</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              The To-Do will be linked to this Issue and due in 7 days. Assignee must be an Admin or Team Member.
            </p>
            <div className="space-y-2.5">
              <div>
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">To-Do Title:</label>
                <input
                  type="text"
                  placeholder="Task description..."
                  value={todoTitle}
                  onChange={(e) => setTodoTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white p-2 text-sm focus:border-blue-500 focus:outline-none"
                  autoFocus
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Assignee:</label>
                <select
                  value={todoOwnerId}
                  onChange={(e) => setTodoOwnerId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white p-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  {teamMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.role})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTodoIssueId(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateTodo}
                disabled={!todoTitle.trim()}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Create To-Do
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
