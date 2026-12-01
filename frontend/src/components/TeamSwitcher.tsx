"use client";

import React, { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { api } from "@/lib/api";
import { Users } from "lucide-react";

export function TeamSwitcher() {
  const router = useRouter();
  const params = useParams();
  const currentTeamId = params?.teamId as string;

  const [teams, setTeams] = useState<any[]>([]);

  const loadTeams = () => {
    api.getTeams().then(setTeams).catch(console.error);
  };

  useEffect(() => {
    loadTeams();
    window.addEventListener("altri_user_changed", loadTeams);
    return () => window.removeEventListener("altri_user_changed", loadTeams);
  }, []);

  const handleSelectTeam = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selected = e.target.value;
    if (selected) {
      router.push(`/teams/${selected}`);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Users className="h-5 w-5 text-slate-500 dark:text-slate-400" />
      <select
        value={currentTeamId || ""}
        onChange={handleSelectTeam}
        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <option value="" disabled>
          Select Team...
        </option>
        {teams.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
    </div>
  );
}
