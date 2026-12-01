"use client";

import React, { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { CheckCircle, Plus, Check, ChevronDown, ChevronRight, Calendar, User, ListTodo } from "lucide-react";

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
        // Eligible todo owners: Admins and Team Members (exclude observers)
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
    if (!priority) return <span className="text-gray-400 font-mono text-xs">-</span>;
    const colors: Record<number, string> = {
      5: "bg-red-100 text-red-800 border-red-300 font-bold",
      4: "bg-orange-100 text-orange-800 border-orange-300",
      3: "bg-amber-100 text-amber-800 border-amber-300",
      2: "bg-blue-100 text-blue-800 border-blue-300",
      1: "bg-slate-100 text-slate-700 border-slate-300",
    };
    return (
      <span className={`px-1.5 py-0.5 rounded border text-[11px] ${colors[priority] || ""}`}>
        P{priority}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Issues (IDS: Identify, Discuss, Solve)</h2>
          <p className="text-xs text-gray-500">
            Unsolved issues sorted by Priority (P5 down to P1, oldest first). Solve with a note or add a 7-day To-Do.
          </p>
        </div>
        {!isReadOnly && (
          <button
            onClick={() => setIsCreating(true)}
            className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" /> Add Issue
          </button>
        )}
      </div>

      {/* New Issue Form */}
      {isCreating && (
        <form onSubmit={handleCreateIssue} className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              placeholder="Issue title (required)..."
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="flex-1 rounded border border-gray-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
              autoFocus
            />
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value)}
              className="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm"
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
                className="flex-1 sm:flex-none rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="flex-1 sm:flex-none rounded border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Unsolved Issues Table */}
      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-gray-200 text-left text-xs">
          <thead className="bg-gray-50 font-semibold text-gray-700">
            <tr>
              <th className="px-3 py-2 w-14 text-center">Priority</th>
              <th className="px-3 py-2">Title</th>
              <th className="px-3 py-2 w-28">Owner</th>
              <th className="px-3 py-2 w-32">Source</th>
              <th className="px-3 py-2 w-28">Created</th>
              {!isReadOnly && <th className="px-3 py-2 w-36 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {unsolved.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-gray-400">
                  No unsolved issues. Great job!
                </td>
              </tr>
            ) : (
              unsolved.map((issue) => (
                <tr key={issue.id} className="hover:bg-gray-50/70 transition-colors">
                  <td className="px-3 py-2.5 text-center">
                    {isReadOnly ? (
                      getPriorityBadge(issue.priority)
                    ) : (
                      <select
                        value={issue.priority !== null && issue.priority !== undefined ? issue.priority : ""}
                        onChange={(e) => handlePriorityChange(issue.id, e.target.value)}
                        className="rounded border border-gray-200 bg-white text-[11px] font-semibold text-gray-800 px-1 py-0.5 cursor-pointer focus:outline-none"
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
                  <td className="px-3 py-2.5 font-medium text-gray-900">
                    {issue.title}
                  </td>
                  <td className="px-3 py-2.5 text-gray-600">
                    {issue.owner_name}
                  </td>
                  <td className="px-3 py-2.5 text-gray-500 text-[11px]">
                    {issue.measurable_id
                      ? `${issue.measurable_name || issue.measurable_id} (${issue.week_start})`
                      : "-"}
                  </td>
                  <td className="px-3 py-2.5 text-gray-500">
                    {new Date(issue.created_at).toLocaleDateString()}
                  </td>
                  {!isReadOnly && (
                    <td className="px-3 py-2.5 text-right space-x-1">
                      <button
                        onClick={() => setTodoIssueId(issue.id)}
                        className="inline-flex items-center gap-0.5 rounded bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 border border-blue-200"
                        title="Create linked 7-day To-Do"
                      >
                        <ListTodo className="h-3 w-3" /> To-Do
                      </button>
                      <button
                        onClick={() => {
                          setSolvingIssueId(issue.id);
                          setSolveNote("");
                        }}
                        className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100 border border-emerald-200"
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
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900"
        >
          {showSolved ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          Solved Issues ({solved.length})
        </button>

        {showSolved && (
          <div className="mt-2 rounded-lg border border-gray-200 bg-gray-50/50 p-2 space-y-2">
            {solved.length === 0 ? (
              <div className="text-xs text-gray-400 p-2">No solved issues yet.</div>
            ) : (
              solved.map((iss) => (
                <div key={iss.id} className="rounded border bg-white p-2.5 text-xs shadow-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-gray-900 line-through text-gray-500">
                      {iss.title}
                    </span>
                    <span className="text-[11px] text-gray-400">
                      Solved: {new Date(iss.solved_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="rounded bg-gray-50 p-1.5 text-gray-700 border border-gray-100">
                    <span className="font-semibold text-gray-500 text-[10px] uppercase">Resolution Note: </span>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl space-y-3">
            <h3 className="text-base font-bold text-gray-900">Solve Issue</h3>
            <p className="text-xs text-gray-500">
              Please enter the agreed resolution note. This is required to solve the issue.
            </p>
            <textarea
              rows={3}
              placeholder="Resolution note (required)..."
              value={solveNote}
              onChange={(e) => setSolveNote(e.target.value)}
              className="w-full rounded-md border border-gray-300 p-2 text-sm focus:border-emerald-500 focus:outline-none"
              autoFocus
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSolvingIssueId(null)}
                className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSolve}
                disabled={!solveNote.trim()}
                className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                Confirm Solution
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add To-Do Modal */}
      {todoIssueId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl space-y-3">
            <h3 className="text-base font-bold text-gray-900">Create Follow-up To-Do</h3>
            <p className="text-xs text-gray-500">
              The To-Do will be linked to this Issue and due in 7 days. Assignee must be an Admin or Team Member.
            </p>
            <div className="space-y-2">
              <div>
                <label className="text-[11px] font-semibold text-gray-700">To-Do Title:</label>
                <input
                  type="text"
                  placeholder="Task description..."
                  value={todoTitle}
                  onChange={(e) => setTodoTitle(e.target.value)}
                  className="w-full rounded-md border border-gray-300 p-2 text-sm focus:border-blue-500 focus:outline-none"
                  autoFocus
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-gray-700">Assignee:</label>
                <select
                  value={todoOwnerId}
                  onChange={(e) => setTodoOwnerId(e.target.value)}
                  className="w-full rounded-md border border-gray-300 p-2 text-sm focus:border-blue-500 focus:outline-none"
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
                className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateTodo}
                disabled={!todoTitle.trim()}
                className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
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
