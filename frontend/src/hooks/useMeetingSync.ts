"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { api, getCurrentUserId } from "@/lib/api";

export function useMeetingSync(teamId: string) {
  const [meeting, setMeeting] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<any>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const fetchCurrentMeeting = useCallback(async () => {
    try {
      const data = await api.getCurrentMeeting(teamId);
      setMeeting(data);
    } catch (e) {
      console.error("Failed to fetch meeting", e);
    } finally {
      setLoading(false);
    }
  }, [teamId]);

  useEffect(() => {
    fetchCurrentMeeting();

    // Setup WebSocket
    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000";
    let socket: WebSocket | null = null;
    let reconnectTimer: any = null;

    const connectWs = () => {
      socket = new WebSocket(`${wsUrl}/ws/meetings/${teamId}`);
      wsRef.current = socket;

      socket.onopen = () => {
        // Automatically join meeting if active
        api.getCurrentMeeting(teamId).then((m) => {
          if (m && !m.ended_at) {
            api.joinMeeting(teamId, m.id).catch(() => {});
          }
        });
      };

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === "meeting_started" || payload.type === "section_advanced" || payload.type === "attendee_joined" || payload.type === "rating_updated") {
            setMeeting(payload.data);
          } else if (payload.type === "meeting_ended") {
            setMeeting(null);
            setSummary(payload.data);
          }
        } catch (e) {
          console.error("WS error parsing message", e);
        }
      };

      socket.onclose = () => {
        reconnectTimer = setTimeout(connectWs, 2000);
      };
    };

    connectWs();

    // Fallback polling every 5 seconds to ensure absolute state consistency
    const interval = setInterval(fetchCurrentMeeting, 5000);

    return () => {
      clearInterval(interval);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (socket) {
        socket.onclose = null;
        socket.close();
      }
    };
  }, [teamId, fetchCurrentMeeting]);

  // Client timer tick
  const [displaySeconds, setDisplaySeconds] = useState(0);

  useEffect(() => {
    if (!meeting || meeting.current_section === "ended") return;

    const tick = () => {
      if (meeting.section_started_at) {
        const started = new Date(meeting.section_started_at).getTime();
        const now = Date.now();
        // Fallback approximation while relying on server sync
        const elapsed = Math.floor((now - started) / 1000);
        setDisplaySeconds(Math.max(0, elapsed));
      }
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [meeting?.section_started_at, meeting?.current_section]);

  return {
    meeting,
    summary,
    loading,
    displaySeconds,
    refresh: fetchCurrentMeeting,
    setSummary
  };
}
