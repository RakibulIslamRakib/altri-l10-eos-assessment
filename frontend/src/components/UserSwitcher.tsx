"use client";

import React, { useEffect, useState } from "react";
import { api, getCurrentUserId, setCurrentUserId } from "@/lib/api";
import { UserCheck, ShieldAlert, Eye, User as UserIcon } from "lucide-react";

export function UserSwitcher() {
  const [users, setUsers] = useState<any[]>([]);
  const [currentId, setCurrentId] = useState<string>("u1");

  useEffect(() => {
    setCurrentId(getCurrentUserId());
    api.getUsers().then(setUsers).catch(console.error);

    const handleUserChanged = () => {
      setCurrentId(getCurrentUserId());
    };
    window.addEventListener("altri_user_changed", handleUserChanged);
    return () => window.removeEventListener("altri_user_changed", handleUserChanged);
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newId = e.target.value;
    setCurrentUserId(newId);
    setCurrentId(newId);
  };

  const currentUser = users.find((u) => u.id === currentId);

  const getRoleBadge = (role?: string) => {
    if (role === "admin") {
      return (
        <span className="inline-flex items-center gap-1 rounded bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-800">
          <ShieldAlert className="h-3 w-3" /> Admin
        </span>
      );
    }
    if (role === "observer") {
      return (
        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
          <Eye className="h-3 w-3" /> Observer
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800">
        <UserCheck className="h-3 w-3" /> Team Member
      </span>
    );
  };

  return (
    <div className="flex items-center gap-2 rounded-lg border bg-white px-3 py-1.5 shadow-sm">
      <UserIcon className="h-4 w-4 text-gray-500" />
      <div className="flex flex-col">
        <span className="text-[10px] uppercase font-bold text-gray-600">Simulate User:</span>
        <select
          value={currentId}
          onChange={handleChange}
          className="bg-transparent text-sm font-medium text-gray-900 focus:outline-none cursor-pointer"
        >
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} ({u.role})
            </option>
          ))}
        </select>
      </div>
      {currentUser && getRoleBadge(currentUser.role)}
    </div>
  );
}
