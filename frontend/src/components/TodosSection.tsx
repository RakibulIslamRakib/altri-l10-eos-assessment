"use client";

import React, { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { CheckSquare, Square, AlertTriangle, CheckCircle2, XCircle } from "lucide-react";

interface TodosSectionProps {
  teamId: string;
  isReadOnly?: boolean;
  refreshKey?: number;
}

export function TodosSection({ teamId, isReadOnly = false, refreshKey = 0 }: TodosSectionProps) {
  const [todos, setTodos] = useState<any[]>([]);
  const [rateInfo, setRateInfo] = useState<any>(null);
  const [loading, setLoading] = useState(true);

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
    return <div className="p-4 text-sm text-gray-500">Loading To-Dos...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900">To-Dos (Weekly Commitments)</h2>
          <p className="text-xs text-gray-500">
            7-day action items. Target is ≥90% completion for the week.
          </p>
        </div>

        {/* Last Closed Week Completion Card */}
        {rateInfo ? (
          <div className="flex items-center gap-3 rounded-lg border bg-white p-2.5 shadow-xs">
            <div className="flex flex-col">
              <span className="text-[10px] uppercase font-bold text-gray-400">
                Last Closed Week ({rateInfo.week_start}):
              </span>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold text-gray-900">
                  {rateInfo.rate_percent}%
                </span>
                <span className="text-xs text-gray-500">
                  ({rateInfo.done}/{rateInfo.due} done)
                </span>
              </div>
            </div>
            {rateInfo.meets_target ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" /> Target Met (≥90%)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-800">
                <XCircle className="h-3.5 w-3.5" /> Below Target (&lt;90%)
              </span>
            )}
          </div>
        ) : (
          <div className="rounded border bg-gray-50 px-3 py-1.5 text-xs text-gray-400">
            No To-Dos due in last closed week
          </div>
        )}
      </div>

      {/* To-Dos Table */}
      <div className="rounded-lg border border-gray-200 bg-white shadow-sm overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200 text-left text-xs">
          <thead className="bg-gray-50 font-semibold text-gray-700">
            <tr>
              <th className="px-3 py-2 w-10 text-center">Status</th>
              <th className="px-3 py-2">Title</th>
              <th className="px-3 py-2 w-28">Owner</th>
              <th className="px-3 py-2 w-28">Due Date</th>
              <th className="px-3 py-2 w-32">Source Issue</th>
              <th className="px-3 py-2 w-32">Completed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {todos.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-gray-400">
                  No To-Dos listed.
                </td>
              </tr>
            ) : (
              todos.map((todo) => {
                const isDone = Boolean(todo.done_at);
                return (
                  <tr key={todo.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="px-3 py-2.5 text-center">
                      <button
                        onClick={() => handleToggle(todo.id)}
                        disabled={isReadOnly}
                        className={`text-gray-400 hover:text-indigo-600 ${
                          isReadOnly ? "cursor-default" : "cursor-pointer"
                        }`}
                      >
                        {isDone ? (
                          <CheckSquare className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className={`font-medium ${isDone ? "line-through text-gray-400" : "text-gray-900"}`}>
                          {todo.title}
                        </span>
                        {todo.is_overdue && !isDone && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                            <AlertTriangle className="h-3 w-3" /> Overdue
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-gray-600">{todo.owner_name}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-gray-700">{todo.due_date}</td>
                    <td className="px-3 py-2.5 text-[11px] text-gray-500">
                      {todo.source_issue_title
                        ? todo.source_issue_title
                        : todo.source_issue_id
                        ? `#${todo.source_issue_id}`
                        : "-"}
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-gray-400">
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
