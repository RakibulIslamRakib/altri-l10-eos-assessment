"use client";

import React, { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { Star, ListTodo, Users, CheckCircle2 } from "lucide-react";

interface MeetingConcludeProps {
  meeting: any;
  teamId: string;
  currentUserId: string;
  isReadOnly?: boolean;
}

export function MeetingConclude({ meeting, teamId, currentUserId, isReadOnly = false }: MeetingConcludeProps) {
  const [createdTodos, setCreatedTodos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submittingRating, setSubmittingRating] = useState(false);

  const loadMeetingTodos = () => {
    setLoading(true);
    api.getTodos(teamId)
      .then((res) => {
        // Filter todos created since meeting.started_at
        const started = new Date(meeting.started_at).getTime();
        const duringMeeting = res.todos.filter((t: any) => {
          const cAt = new Date(t.created_at).getTime();
          return cAt >= started;
        });
        setCreatedTodos(duringMeeting);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  };

  useEffect(() => {
    loadMeetingTodos();
  }, [meeting.id, teamId]);

  const handleRate = async (score: number) => {
    if (isReadOnly || submittingRating) return;
    setSubmittingRating(true);
    try {
      await api.rateMeeting(teamId, meeting.id, score);
    } catch (err: any) {
      alert(err.message || "Failed to submit rating");
    } finally {
      setSubmittingRating(false);
    }
  };

  const myRatingObj = meeting.ratings.find((r: any) => r.user_id === currentUserId);
  const myRating = myRatingObj?.rating;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-indigo-100 bg-white p-5 shadow-sm space-y-4">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Meeting Conclusion & Rating</h2>
          <p className="text-xs text-gray-500">
            Recap new commitments, review attendee ratings, and bring the meeting to a close.
          </p>
        </div>

        {/* 1. New To-Dos Created During Meeting */}
        <div className="space-y-2 border-t pt-3">
          <div className="flex items-center gap-2">
            <ListTodo className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-gray-800">
              New To-Dos Created in this Meeting ({createdTodos.length})
            </h3>
          </div>

          {createdTodos.length === 0 ? (
            <div className="rounded-lg border border-dashed border-gray-200 p-4 text-center text-xs text-gray-400">
              No new To-Dos were created during this meeting.
            </div>
          ) : (
            <div className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-gray-50/50">
              {createdTodos.map((todo) => (
                <div key={todo.id} className="flex items-center justify-between p-2.5 text-xs">
                  <span className="font-semibold text-gray-900">{todo.title}</span>
                  <div className="flex items-center gap-3 text-gray-500">
                    <span>Owner: <strong className="text-gray-700">{todo.owner_name}</strong></span>
                    <span>Due: <strong className="text-gray-700 font-mono">{todo.due_date}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. Rating Selector for Attendee */}
        {!isReadOnly && (
          <div className="space-y-2 border-t pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
                Rate this meeting (1 to 10):
              </span>
              {myRating && (
                <span className="text-xs font-semibold text-indigo-700">
                  Your current rating: <strong>{myRating} / 10</strong>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => {
                const isSelected = myRating === num;
                return (
                  <button
                    key={num}
                    onClick={() => handleRate(num)}
                    disabled={submittingRating}
                    className={`flex h-10 w-10 items-center justify-center rounded-lg border text-sm font-bold transition-all ${
                      isSelected
                        ? "border-indigo-600 bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-300"
                        : "border-gray-200 bg-white text-gray-700 hover:border-indigo-400 hover:bg-indigo-50"
                    }`}
                  >
                    {num}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. Ratings Breakdown & Live Average */}
        <div className="space-y-3 border-t pt-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Star className="h-5 w-5 text-amber-500 fill-amber-400" />
              <span className="text-sm font-bold text-gray-800">Submitted Ratings:</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1 border border-amber-200">
              <span className="text-xs text-amber-800 font-medium">Average Rating:</span>
              <span className="text-base font-extrabold text-amber-900">
                {meeting.average_rating !== null ? meeting.average_rating : "Pending"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {meeting.ratings.map((r: any) => (
              <div
                key={r.user_id}
                className="flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2.5 py-1 text-xs shadow-2xs"
              >
                <span className="text-gray-600">{r.user_name}:</span>
                <span className="font-extrabold text-indigo-700">{r.rating}/10</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
