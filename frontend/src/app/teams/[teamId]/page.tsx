"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api, getCurrentUserId } from "@/lib/api";
import { ScorecardSection } from "@/components/ScorecardSection";
import { IssuesSection } from "@/components/IssuesSection";
import { TodosSection } from "@/components/TodosSection";
import { RocksSection } from "@/components/RocksSection";
import { Play, ShieldAlert, Users, Radio } from "lucide-react";

export default function TeamPage() {
  const params = useParams();
  const router = useRouter();
  const teamId = params?.teamId as string;

  const [team, setTeam] = useState<any>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [activeMeeting, setActiveMeeting] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [issuesRefreshKey, setIssuesRefreshKey] = useState(0);
  const [todosRefreshKey, setTodosRefreshKey] = useState(0);

  const loadPageData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [teamDetail, me, meeting] = await Promise.all([
        api.getTeamDetail(teamId),
        api.getMe(),
        api.getCurrentMeeting(teamId),
      ]);
      setTeam(teamDetail);
      setCurrentUser(me.user);
      setActiveMeeting(meeting);
      setLoading(false);
    } catch (err: any) {
      setError(err.message || "Failed to load team data. Access denied.");
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPageData();
    window.addEventListener("altri_user_changed", loadPageData);
    return () => window.removeEventListener("altri_user_changed", loadPageData);
  }, [teamId]);

  const handleStartOrJoinMeeting = async () => {
    if (activeMeeting) {
      router.push(`/meetings/${teamId}`);
      return;
    }
    try {
      await api.startMeeting(teamId);
      router.push(`/meetings/${teamId}`);
    } catch (err: any) {
      alert(err.message || "Failed to start meeting");
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="text-sm text-gray-500 font-medium">Loading team workspace...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-lg mt-12 rounded-xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
        <h2 className="text-lg font-bold text-rose-900">Access Restricted</h2>
        <p className="text-xs text-rose-700">{error}</p>
        <button
          onClick={() => router.push("/")}
          className="mt-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
        >
          Return to My Teams
        </button>
      </div>
    );
  }

  const isObserver = currentUser?.role === "observer";

  return (
    <div className="space-y-8 pb-12">
      {/* Team Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black tracking-tight text-gray-900">{team?.name} Team</h1>
            {isObserver && (
              <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                Observer View (Read-Only)
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Weekly Measurables, Commitments (Rocks & To-Dos), and IDS Problems.
          </p>
        </div>

        {/* Meeting Launch Action */}
        <div>
          {activeMeeting ? (
            <button
              onClick={() => router.push(`/meetings/${teamId}`)}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white shadow-md hover:bg-rose-700 animate-pulse"
            >
              <Radio className="h-4 w-4" /> Join Active L10 Meeting
            </button>
          ) : (
            <button
              onClick={handleStartOrJoinMeeting}
              disabled={isObserver}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
            >
              <Play className="h-4 w-4 fill-white" /> Start Level 10 Meeting
            </button>
          )}
        </div>
      </div>

      {/* 1. Scorecard Section */}
      <section className="space-y-4">
        <ScorecardSection
          teamId={teamId}
          isReadOnly={isObserver}
          onIssueCreated={() => setIssuesRefreshKey((k) => k + 1)}
        />
      </section>

      {/* 2. Issues Section */}
      <section className="space-y-4">
        <IssuesSection
          teamId={teamId}
          isReadOnly={isObserver}
          refreshKey={issuesRefreshKey}
          onTodoCreated={() => setTodosRefreshKey((k) => k + 1)}
        />
      </section>

      {/* 3. To-Dos Section */}
      <section className="space-y-4">
        <TodosSection teamId={teamId} isReadOnly={isObserver} refreshKey={todosRefreshKey} />
      </section>

      {/* 4. Rocks & Milestones Section */}
      <section className="space-y-4">
        <RocksSection teamId={teamId} />
      </section>
    </div>
  );
}
