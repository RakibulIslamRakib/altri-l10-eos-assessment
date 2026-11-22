"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Users, ArrowRight, Activity } from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  const [teams, setTeams] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getTeams()
      .then((res) => {
        setTeams(res);
        if (res.length > 0) {
          router.replace(`/teams/${res[0].id}`);
        } else {
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, [router]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Activity className="h-5 w-5 animate-spin text-indigo-600" />
          <span>Loading workspace...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto mt-12 space-y-4">
      <h1 className="text-xl font-bold text-gray-900">Select a Team</h1>
      <div className="divide-y divide-gray-200 rounded-xl border bg-white shadow-sm">
        {teams.map((t) => (
          <button
            key={t.id}
            onClick={() => router.push(`/teams/${t.id}`)}
            className="flex w-full items-center justify-between p-4 text-left hover:bg-gray-50"
          >
            <div className="flex items-center gap-3">
              <Users className="h-5 w-5 text-indigo-600" />
              <span className="font-semibold text-gray-800">{t.name}</span>
            </div>
            <ArrowRight className="h-4 w-4 text-gray-400" />
          </button>
        ))}
      </div>
    </div>
  );
}
