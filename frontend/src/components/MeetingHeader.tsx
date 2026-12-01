"use client";

import React from "react";
import { formatTimeSeconds } from "@/lib/utils";
import { Clock, AlertTriangle, ArrowRight, CheckCircle2, UserCheck } from "lucide-react";

interface MeetingHeaderProps {
  meeting: any;
  currentUserId: string;
  displaySeconds: number;
  onAdvance: (nextSection: string) => void;
  onEnd: () => void;
  isFacilitator: boolean;
}

export function MeetingHeader({
  meeting,
  currentUserId,
  displaySeconds,
  onAdvance,
  onEnd,
  isFacilitator,
}: MeetingHeaderProps) {
  const sections = [
    { id: "scorecard", label: "1. Scorecard", duration: 300, desc: "5 min" },
    { id: "ids", label: "2. IDS", duration: 3600, desc: "60 min" },
    { id: "conclude", label: "3. Conclude", duration: 600, desc: "10 min" },
  ];

  const currentSecObj = sections.find((s) => s.id === meeting.current_section) || sections[0];
  const allocated = currentSecObj.duration;
  const remaining = allocated - displaySeconds;
  const isOverrun = remaining < 0;

  return (
    <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-4">
      {/* Top Bar: Title & Timer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-600 text-white font-black text-sm">
            L10
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">Level 10 Weekly Meeting</h1>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Facilitator: <strong className="text-slate-700 dark:text-slate-200">{meeting.facilitator_name}</strong></span>
              <span>•</span>
              <span className="font-mono text-slate-400">ID: {meeting.id}</span>
            </div>
          </div>
        </div>

        {/* Server Timer */}
        <div className="flex flex-wrap items-center gap-3">
          <div
            className={`flex items-center gap-2 rounded-lg px-4 py-2 border font-mono font-bold text-lg transition-colors ${
              isOverrun
                ? "border-rose-400 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 animate-pulse"
                : "border-indigo-100 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200"
            }`}
          >
            <Clock className="h-5 w-5" />
            <span>{isOverrun ? `+${formatTimeSeconds(Math.abs(remaining))}` : formatTimeSeconds(remaining)}</span>
            {isOverrun && (
              <span className="inline-flex items-center gap-0.5 text-xs font-sans font-extrabold uppercase tracking-wider text-rose-600">
                <AlertTriangle className="h-3.5 w-3.5" /> Over Time
              </span>
            )}
          </div>

          {/* Action Button */}
          {isFacilitator && (
            <div>
              {meeting.current_section === "scorecard" && (
                <button
                  onClick={() => onAdvance("ids")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-indigo-700"
                >
                  Next: IDS <ArrowRight className="h-4 w-4" />
                </button>
              )}
              {meeting.current_section === "ids" && (
                <button
                  onClick={() => onAdvance("conclude")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-indigo-700"
                >
                  Next: Conclude <ArrowRight className="h-4 w-4" />
                </button>
              )}
              {meeting.current_section === "conclude" && (
                <button
                  onClick={onEnd}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4" /> End Meeting
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Agenda Progression Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {sections.map((sec, idx) => {
          const isCurrent = sec.id === meeting.current_section;
          const isPassed =
            (sec.id === "scorecard" && (meeting.current_section === "ids" || meeting.current_section === "conclude")) ||
            (sec.id === "ids" && meeting.current_section === "conclude");

          return (
            <div
              key={sec.id}
              className={`rounded-lg border p-2.5 text-center transition-all ${
                isCurrent
                  ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40 shadow-sm ring-1 ring-indigo-600 font-bold text-indigo-900 dark:text-indigo-200"
                  : isPassed
                  ? "border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 text-slate-500 line-through"
                  : "border-slate-100 dark:border-slate-800 text-slate-400"
              }`}
            >
              <div className="text-xs uppercase tracking-wider font-mono">{sec.label}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans mt-0.5">{sec.desc}</div>
            </div>
          );
        })}
      </div>

      {/* Attendees Ribbon */}
      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-500 dark:text-slate-400">
        <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
        <span className="font-semibold text-slate-700 dark:text-slate-200">Attendees ({meeting.attendee_ids.length}):</span>
        <div className="flex flex-wrap gap-1">
          {meeting.attendee_ids.map((id: string) => (
            <span
              key={id}
              className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${
                id === currentUserId
                  ? "bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 font-bold border border-indigo-200 dark:border-indigo-800"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
              }`}
            >
              {id} {id === meeting.facilitator_id && "(Facilitator)"}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
