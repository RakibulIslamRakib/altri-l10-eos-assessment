"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api, getCurrentUserId } from "@/lib/api";
import { useMeetingSync } from "@/hooks/useMeetingSync";
import { MeetingHeader } from "@/components/MeetingHeader";
import { ScorecardSection } from "@/components/ScorecardSection";
import { IssuesSection } from "@/components/IssuesSection";
import { MeetingConclude } from "@/components/MeetingConclude";
import { MeetingSummaryModal } from "@/components/MeetingSummaryModal";
import { ArrowLeft, Play, ShieldAlert } from "lucide-react";

export default function MeetingPage() {
  const params = useParams();
  const router = useRouter();
  const teamId = params?.teamId as string;

  const [currentUserId, setCurrentUserId] = useState<string>("u1");
  const { meeting, summary, loading, error, displaySeconds, refresh, setSummary } = useMeetingSync(teamId);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [issuesRefreshKey, setIssuesRefreshKey] = useState(0);

  const loadUser = () => {
    setCurrentUserId(getCurrentUserId());
    api.getMe().then((res) => setCurrentUser(res.user)).catch(console.error);
  };

  useEffect(() => {
    loadUser();
    window.addEventListener("altri_user_changed", loadUser);
    return () => window.removeEventListener("altri_user_changed", loadUser);
  }, []);

  const handleAdvance = async (nextSection: string) => {
    if (!meeting) return;
    try {
      await api.advanceMeeting(teamId, meeting.id, nextSection);
    } catch (err: any) {
      alert(err.message || "Failed to advance section");
    }
  };

  const handleEnd = async () => {
    if (!meeting) return;
    try {
      const sumRes = await api.endMeeting(teamId, meeting.id);
      setSummary(sumRes);
    } catch (err: any) {
      alert(err.message || "Failed to end meeting");
    }
  };

  const handleStartMeeting = async () => {
    try {
      await api.startMeeting(teamId);
      refresh();
    } catch (err: any) {
      alert(err.message || "Failed to start meeting");
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="text-sm font-medium text-gray-500">Connecting to meeting room...</div>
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

  // Summary Modal if meeting was ended
  if (summary) {
    return (
      <MeetingSummaryModal
        summary={summary}
        onClose={() => {
          setSummary(null);
          router.push(`/teams/${teamId}`);
        }}
      />
    );
  }

  // No active meeting
  if (!meeting || meeting.current_section === "ended") {
    const isObserver = currentUser?.role === "observer";
    return (
      <div className="mx-auto max-w-lg mt-16 rounded-2xl border border-gray-200 bg-white p-8 text-center space-y-4 shadow-sm">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-indigo-600 mx-auto">
          <Play className="h-6 w-6 ml-0.5" />
        </div>
        <h2 className="text-xl font-bold text-gray-900">No Active Meeting</h2>
        <p className="text-xs text-gray-500">
          There is currently no Level 10 meeting in progress for this team.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <button
            onClick={() => router.push(`/teams/${teamId}`)}
            className="rounded-lg border border-gray-300 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            Back to Team Page
          </button>
          {!isObserver && (
            <button
              onClick={handleStartMeeting}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
            >
              Start Level 10 Meeting
            </button>
          )}
        </div>
      </div>
    );
  }

  const isFacilitator = meeting.facilitator_id === currentUserId;
  const isObserver = currentUser?.role === "observer";

  return (
    <div className="space-y-6 pb-16">
      {/* Back button */}
      <div>
        <button
          onClick={() => router.push(`/teams/${teamId}`)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-gray-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Exit to Team Workspace
        </button>
      </div>

      {/* Synchronized Header & Agenda */}
      <MeetingHeader
        meeting={meeting}
        currentUserId={currentUserId}
        displaySeconds={displaySeconds}
        onAdvance={handleAdvance}
        onEnd={handleEnd}
        isFacilitator={isFacilitator}
      />

      {/* Dynamic Meeting Body according to Section */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-sm">
        {meeting.current_section === "scorecard" && (
          <div className="space-y-4">
            <div className="rounded-md bg-indigo-50/50 dark:bg-indigo-950/40 p-2.5 text-xs text-indigo-900 dark:text-indigo-200 border border-indigo-100 dark:border-indigo-900 font-medium">
              Agenda Step 1: Review last closed week&apos;s scores. Off-track numbers should be flagged as Issues.
            </div>
            <ScorecardSection
              teamId={teamId}
              isReadOnly={isObserver}
              onIssueCreated={() => setIssuesRefreshKey((k) => k + 1)}
            />
          </div>
        )}

        {meeting.current_section === "ids" && (
          <div className="space-y-4">
            <div className="rounded-md bg-indigo-50/50 dark:bg-indigo-950/40 p-2.5 text-xs text-indigo-900 dark:text-indigo-200 border border-indigo-100 dark:border-indigo-900 font-medium">
              Agenda Step 2: Work the issues list in priority order. Solve issues with a resolution note and assign follow-up 7-day To-Dos.
            </div>
            <IssuesSection teamId={teamId} isReadOnly={isObserver} refreshKey={issuesRefreshKey} />
          </div>
        )}

        {meeting.current_section === "conclude" && (
          <MeetingConclude
            meeting={meeting}
            teamId={teamId}
            currentUserId={currentUserId}
            isReadOnly={isObserver}
          />
        )}
      </div>
    </div>
  );
}
