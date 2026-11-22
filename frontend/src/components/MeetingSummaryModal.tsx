"use client";

import React from "react";
import { Star, CheckCircle, CheckSquare, Users, Calendar } from "lucide-react";

interface MeetingSummaryModalProps {
  summary: any;
  onClose: () => void;
}

export function MeetingSummaryModal({ summary, onClose }: MeetingSummaryModalProps) {
  if (!summary) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl space-y-5 animate-scale-in">
        <div className="flex items-center justify-between border-b pb-3">
          <div>
            <h2 className="text-xl font-black text-gray-900">Meeting Summary</h2>
            <p className="text-xs text-gray-500">
              The Level 10 meeting has concluded. Here is the final record.
            </p>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 border border-amber-200">
            <Star className="h-4 w-4 text-amber-500 fill-amber-400" />
            <span className="text-sm font-black text-amber-900">
              {summary.rating !== null ? `${summary.rating} / 10` : "Unrated"}
            </span>
          </div>
        </div>

        <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
          {/* Reviewed Scorecard Week */}
          <div className="rounded-lg border bg-gray-50 p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-gray-700">
              <Calendar className="h-4 w-4 text-indigo-600" />
              <span>Scorecard Week Reviewed: {summary.scorecard_week}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 text-xs">
              {Object.entries(summary.measurable_status || {}).map(([mId, stat]: [string, any]) => (
                <div key={mId} className="flex items-center justify-between bg-white px-2 py-1 rounded border">
                  <span className="font-mono font-medium text-gray-600">{mId}</span>
                  <span
                    className={`font-bold uppercase text-[10px] ${
                      stat === "on_track" ? "text-emerald-700" : stat === "off_track" ? "text-rose-700" : "text-amber-700"
                    }`}
                  >
                    {stat}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Issues Solved */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-gray-700">
              <CheckCircle className="h-4 w-4 text-emerald-600" />
              <span>Issues Solved ({summary.issues_solved.length}):</span>
            </div>
            {summary.issues_solved.length === 0 ? (
              <p className="text-xs text-gray-400 italic pl-5">None solved during meeting</p>
            ) : (
              <div className="flex flex-wrap gap-1.5 pl-5">
                {summary.issues_solved.map((id: string) => (
                  <span key={id} className="rounded bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 text-xs font-mono font-semibold">
                    #{id}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* To-Dos Created */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-gray-700">
              <CheckSquare className="h-4 w-4 text-blue-600" />
              <span>To-Dos Created ({summary.todos_created.length}):</span>
            </div>
            {summary.todos_created.length === 0 ? (
              <p className="text-xs text-gray-400 italic pl-5">None created during meeting</p>
            ) : (
              <div className="flex flex-wrap gap-1.5 pl-5">
                {summary.todos_created.map((id: string) => (
                  <span key={id} className="rounded bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 text-xs font-mono font-semibold">
                    #{id}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Attendees */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-gray-700">
              <Users className="h-4 w-4 text-purple-600" />
              <span>Attendees ({summary.attendee_ids.length}):</span>
            </div>
            <div className="flex flex-wrap gap-1 pl-5">
              {summary.attendee_ids.map((id: string) => (
                <span key={id} className="rounded bg-gray-100 text-gray-700 px-2 py-0.5 text-xs font-mono">
                  {id}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t">
          <button
            onClick={onClose}
            className="rounded-lg bg-gray-900 px-4 py-2 text-xs font-bold text-white hover:bg-black"
          >
            Close Summary
          </button>
        </div>
      </div>
    </div>
  );
}
