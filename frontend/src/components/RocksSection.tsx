"use client";

import React, { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { ChevronDown, ChevronRight, CheckCircle2, AlertCircle, Sparkles } from "lucide-react";

interface RocksSectionProps {
  teamId: string;
}

export function RocksSection({ teamId }: RocksSectionProps) {
  const [rocks, setRocks] = useState<any[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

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

  const toggleExpand = (rockId: string) => {
    setExpanded((prev) => ({ ...prev, [rockId]: !prev[rockId] }));
  };

  if (loading) {
    return <div className="p-4 text-sm text-gray-500">Loading Rocks...</div>;
  }

  const getStatusBadge = (status: string) => {
    if (status === "complete") {
      return (
        <span className="inline-flex items-center gap-1 rounded bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-800">
          <Sparkles className="h-3 w-3" /> Complete
        </span>
      );
    }
    if (status === "off_track") {
      return (
        <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-800">
          <AlertCircle className="h-3 w-3" /> Off Track
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
        <CheckCircle2 className="h-3 w-3" /> On Track
      </span>
    );
  };

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-lg font-bold text-gray-900">Rocks (Quarterly 90-Day Goals)</h2>
        <p className="text-xs text-gray-500">
          Key quarterly priorities. Progress is calculated from milestone completion.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {rocks.map((rock) => {
          const isExp = Boolean(expanded[rock.id]);
          return (
            <div key={rock.id} className="rounded-lg border border-gray-200 bg-white p-3.5 shadow-sm space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-gray-900">{rock.title}</h3>
                  <div className="flex items-center gap-2 text-xs text-gray-500 mt-0.5">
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
                  <span className="text-gray-500">Milestone Progress:</span>
                  <span className="text-gray-900">{rock.progress_percent}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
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
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-600 hover:text-indigo-600"
                  >
                    {isExp ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                    {rock.milestones.length} Milestones
                  </button>

                  {isExp && (
                    <div className="mt-2 space-y-1 rounded border border-gray-100 bg-gray-50 p-2 text-xs">
                      {rock.milestones.map((ms: any) => (
                        <div key={ms.id} className="flex items-center justify-between text-gray-700 py-0.5">
                          <span className={ms.done ? "line-through text-gray-400" : ""}>
                            {ms.title}
                          </span>
                          <span className="text-[10px] font-mono text-gray-500">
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
    </div>
  );
}
