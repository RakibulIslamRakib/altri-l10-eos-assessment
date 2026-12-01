"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { api, getCurrentUserId } from "@/lib/api";

export function useMeetingSync(teamId: string) {
  const [meeting, setMeeting] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<any>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const syncAnchorRef = useRef<{ baseElapsed: number; receivedAt: number }>({
    baseElapsed: 0,
    receivedAt: Date.now(),
  });

  const updateMeetingState = useCallback((data: any) => {
    setMeeting(data);
    if (data && typeof data.elapsed_seconds === "number") {
      syncAnchorRef.current = {
        baseElapsed: data.elapsed_seconds,
        receivedAt: Date.now(),
      };
    }
  }, []);

  const fetchCurrentMeeting = useCallback(async () => {
    try {
      setError(null);
      const data = await api.getCurrentMeeting(teamId);
      updateMeetingState(data);
    } catch (e: any) {
      setError(e.message || "Failed to access team meeting");
      setMeeting(null);
    } finally {
      setLoading(false);
    }
  }, [teamId, updateMeetingState]);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const connectWs = () => {
      if (disposed) return;
      const wsUrl = (process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000").trim();
      const userId = getCurrentUserId();
      socket = new WebSocket(`${wsUrl}/ws/meetings/${teamId}?user_id=${encodeURIComponent(userId)}`);
      wsRef.current = socket;

      socket.onopen = () => {
        api.getCurrentMeeting(teamId)
          .then((m) => {
            if (m && !m.ended_at) {
              updateMeetingState(m);
              api.joinMeeting(teamId, m.id).catch(() => {});
            }
          })
          .catch(() => {});
      };

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (
            payload.type === "meeting_started" ||
            payload.type === "section_advanced" ||
            payload.type === "attendee_joined" ||
            payload.type === "rating_updated"
          ) {
            updateMeetingState(payload.data);
          } else if (payload.type === "meeting_ended") {
            setMeeting(null);
            setSummary(payload.data);
          }
        } catch (e) {
          console.error("WS error parsing message", e);
        }
      };

      socket.onclose = () => {
        if (!disposed) {
          reconnectTimer = setTimeout(connectWs, 2000);
        }
      };
    };

    fetchCurrentMeeting();
    connectWs();

    const handleUserChanged = () => {
      if (socket) {
        socket.onclose = null;
        socket.close();
      }
      fetchCurrentMeeting();
      connectWs();
    };

    window.addEventListener("altri_user_changed", handleUserChanged);
    const interval = setInterval(fetchCurrentMeeting, 5000);

    return () => {
      disposed = true;
      window.removeEventListener("altri_user_changed", handleUserChanged);
      clearInterval(interval);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (socket) {
        socket.onclose = null;
        socket.close();
      }
    };
  }, [teamId, fetchCurrentMeeting, updateMeetingState]);

  const [displaySeconds, setDisplaySeconds] = useState(0);

  useEffect(() => {
    if (!meeting || meeting.current_section === "ended") return;

    const tick = () => {
      const { baseElapsed, receivedAt } = syncAnchorRef.current;
      const delta = Math.floor((Date.now() - receivedAt) / 1000);
      setDisplaySeconds(Math.max(0, baseElapsed + delta));
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [meeting]);

  return {
    meeting,
    summary,
    loading,
    error,
    displaySeconds,
    refresh: fetchCurrentMeeting,
    setSummary,
  };
}
