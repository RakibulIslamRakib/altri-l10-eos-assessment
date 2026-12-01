"use client";

import React, { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { AlertCircle, CheckCircle2, Clock, PlusCircle } from "lucide-react";

interface ScorecardSectionProps {
  teamId: string;
  isReadOnly?: boolean;
  onIssueCreated?: () => void;
}

export function ScorecardSection({ teamId, isReadOnly = false, onIssueCreated }: ScorecardSectionProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editingCell, setEditingCell] = useState<{ mId: string; week: string } | null>(null);
  const [tempValue, setTempValue] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const loadScorecard = () => {
    setLoading(true);
    api.getScorecard(teamId)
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
  }, [teamId]);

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

  if (loading) {
    return <div className="p-4 text-sm text-gray-500">Loading scorecard...</div>;
  }

  if (!data) {
    return <div className="p-4 text-sm text-red-500">Failed to load scorecard</div>;
  }

  const { weeks, current_week, last_closed_week, measurables } = data;

  const renderStatusIcon = (status: string) => {
    if (status === "on_track") return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />;
    if (status === "off_track") return <AlertCircle className="h-3.5 w-3.5 text-rose-600" />;
    return <Clock className="h-3.5 w-3.5 text-amber-500" />;
  };

  const formatGoal = (goal: any, unit: string) => {
    const u = unit === "count" ? "" : unit === "percent" || unit === "%" ? "%" : ` ${unit}`;
    const prefix = unit === "$k" ? "$" : "";
    const suffix = unit === "$k" ? "k" : u;
    if (goal.type === "at_least") return `≥ ${prefix}${goal.value}${suffix}`;
    if (goal.type === "at_most") return `≤ ${prefix}${goal.value}${suffix}`;
    if (goal.type === "between") return `${prefix}${goal.min}-${goal.max}${suffix}`;
    if (goal.type === "exactly") return `= ${prefix}${goal.value}${suffix}`;
    return "";
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Scorecard (Last 13 Weeks)</h2>
          <p className="text-xs text-gray-500">
            Track weekly numbers. Click on any score to edit inline. Off-track numbers can become an Issue.
          </p>
        </div>
        {message && (
          <div className="rounded bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 animate-fade-in">
            {message}
          </div>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-gray-200 text-left text-xs">
          <thead className="bg-gray-50 font-semibold text-gray-700">
            <tr>
              <th className="sticky left-0 z-10 bg-gray-50 px-3 py-2.5 shadow-sm min-w-[200px]">
                Measurable / Goal
              </th>
              <th className="px-2 py-2.5 min-w-[80px]">Owner</th>
              {weeks.map((w: string) => (
                <th
                  key={w}
                  className={`px-2 py-2.5 text-center min-w-[78px] ${
                    w === current_week
                      ? "bg-indigo-50/70 text-indigo-900 font-bold"
                      : w === last_closed_week
                      ? "bg-amber-50/70 text-amber-900 font-bold"
                      : ""
                  }`}
                >
                  <div>{w.slice(5)}</div>
                  {w === current_week && (
                    <div className="text-[9px] uppercase tracking-wider font-extrabold text-indigo-600">Current</div>
                  )}
                  {w === last_closed_week && (
                    <div className="text-[9px] uppercase tracking-wider font-extrabold text-amber-700">Last Closed</div>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {measurables.map((m: any) => (
              <tr key={m.id} className="hover:bg-gray-50/60 transition-colors">
                <td className="sticky left-0 z-10 bg-white px-3 py-2.5 shadow-sm">
                  <div className="font-semibold text-gray-900">{m.name}</div>
                  <div className="text-[11px] text-gray-500 font-mono">
                    Goal: {formatGoal(m.goal, m.unit)}
                  </div>
                </td>
                <td className="px-2 py-2.5 text-gray-600 whitespace-nowrap">
                  {m.owner_name}
                </td>
                {weeks.map((w: string) => {
                  const cell = m.scores[w] || { status: "pending", value: null };
                  const isEditing = editingCell?.mId === m.id && editingCell?.week === w;
                  const isOffTrack = cell.status === "off_track";

                  return (
                    <td
                      key={w}
                      className={`px-1 py-1.5 text-center align-middle relative group ${
                        w === current_week ? "bg-indigo-50/20" : ""
                      }`}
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
                            className="w-14 rounded border border-indigo-400 px-1 py-0.5 text-center text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          />
                          <button
                            onClick={() => handleSaveScore(m.id, w)}
                            className="text-[10px] bg-indigo-600 text-white px-1 py-0.5 rounded"
                          >
                            ✓
                          </button>
                        </div>
                      ) : (
                        <div
                          onClick={() => handleStartEdit(m.id, w, cell.value)}
                          className={`inline-flex flex-col items-center justify-center w-full px-1 py-1 rounded transition-colors ${
                            !isReadOnly ? "cursor-pointer hover:bg-gray-100" : ""
                          }`}
                        >
                          <div className="flex items-center gap-1 font-medium text-gray-800">
                            {cell.value !== null && cell.value !== undefined ? cell.value : "-"}
                            {renderStatusIcon(cell.status)}
                          </div>

                          {isOffTrack && !isReadOnly && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMakeIssue(m.id, w);
                              }}
                              title="Make it an Issue"
                              className="mt-1 inline-flex items-center gap-0.5 text-[9px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-1.5 py-0.5 rounded shadow-2xs"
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
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
