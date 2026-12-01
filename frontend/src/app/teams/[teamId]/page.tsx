"use client";

import { useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { ScorecardSection } from "@/components/ScorecardSection";
import { IssuesSection } from "@/components/IssuesSection";
import { TodosSection } from "@/components/TodosSection";
import { RocksSection } from "@/components/RocksSection";
import { Play, ShieldAlert, Radio, BarChart3, AlertCircle, CheckSquare, Target } from "lucide-react";

type TabId = "scorecard" | "issues" | "todos" | "rocks";

const TABS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "scorecard", label: "Scorecard", icon: BarChart3 },
  { id: "issues", label: "Issues (IDS)", icon: AlertCircle },
  { id: "todos", label: "To-Dos", icon: CheckSquare },
  { id: "rocks", label: "Rocks", icon: Target },
];

export default function TeamPage() {
  const params = useParams();
  const router = useRouter();
  const teamId = params?.teamId as string;

  const [team, setTeam] = useState<any>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [activeMeeting, setActiveMeeting] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("scorecard");
  const [issuesRefreshKey, setIssuesRefreshKey] = useState(0);
  const [todosRefreshKey, setTodosRefreshKey] = useState(0);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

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

  const handleSelectTab = (tabId: TabId) => {
    setActiveTab(tabId);
    tabRefs.current[tabId]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = TABS[(idx + 1) % TABS.length];
      handleSelectTab(next.id);
      tabRefs.current[next.id]?.focus();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prev = TABS[(idx - 1 + TABS.length) % TABS.length];
      handleSelectTab(prev.id);
      tabRefs.current[prev.id]?.focus();
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="text-sm text-slate-500 dark:text-slate-400 font-medium">Loading team workspace...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-lg mt-12 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-6 text-center space-y-3">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600 dark:text-rose-400" />
        <h2 className="text-lg font-bold text-rose-900 dark:text-rose-200">Access Restricted</h2>
        <p className="text-xs text-rose-700 dark:text-rose-300">{error}</p>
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
    <div className="space-y-6 pb-12">
      {/* Team Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">{team?.name} Team</h1>
            {isObserver && (
              <span className="rounded bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                Observer View (Read-Only)
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Weekly Measurables, Commitments (Rocks &amp; To-Dos), and IDS Problems.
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

      {/* Section Navigation Menu (Single-Row Accessible Tablist) */}
      <div
        role="tablist"
        aria-label="Team Workspace Sections"
        className="flex overflow-x-auto border-b border-slate-200 dark:border-slate-800 gap-1"
      >
        {TABS.map((tab, idx) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => handleSelectTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`flex-none inline-flex items-center gap-2 px-4 py-2.5 text-sm transition-colors whitespace-nowrap ${
                isSelected
                  ? "text-indigo-600 dark:text-indigo-400 font-semibold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Tab Panel */}
      <div role="tabpanel" aria-labelledby={`tab-${activeTab}`} tabIndex={0} className="focus:outline-none">
        {activeTab === "scorecard" && (
          <ScorecardSection
            teamId={teamId}
            isReadOnly={isObserver}
            onIssueCreated={() => setIssuesRefreshKey((k) => k + 1)}
          />
        )}
        {activeTab === "issues" && (
          <IssuesSection
            teamId={teamId}
            isReadOnly={isObserver}
            refreshKey={issuesRefreshKey}
            onTodoCreated={() => setTodosRefreshKey((k) => k + 1)}
          />
        )}
        {activeTab === "todos" && (
          <TodosSection teamId={teamId} isReadOnly={isObserver} refreshKey={todosRefreshKey} />
        )}
        {activeTab === "rocks" && <RocksSection teamId={teamId} />}
      </div>
    </div>
  );
}
