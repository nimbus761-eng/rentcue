"use client";

import { MessageSquare, Search } from "lucide-react";
import type { SupportTicketStatus, UserRole } from "@/types/database";
import {
  CATEGORY_LABELS,
  STATUS_STYLES,
  formatRelativeTime,
  type SupportTicketView,
} from "./types";

interface TicketListProps {
  tickets: SupportTicketView[];
  selectedTicketId: string | null;
  onSelect: (ticketId: string) => void;
  viewerRole: UserRole;
  search: string;
  onSearchChange: (value: string) => void;
  statusFilter: "all" | SupportTicketStatus;
  onStatusFilterChange: (status: "all" | SupportTicketStatus) => void;
  roleFilter?: "all" | "tenant" | "owner";
  onRoleFilterChange?: (role: "all" | "tenant" | "owner") => void;
}

const STATUS_TABS: { id: "all" | SupportTicketStatus; label: string }[] = [
  { id: "all", label: "All" },
  { id: "open", label: "Open" },
  { id: "in_progress", label: "In Progress" },
  { id: "resolved", label: "Resolved" },
  { id: "closed", label: "Closed" },
];

export function TicketList({
  tickets,
  selectedTicketId,
  onSelect,
  viewerRole,
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  roleFilter,
  onRoleFilterChange,
}: TicketListProps) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#DDE5E8] bg-white">
      {/* Filters */}
      <div className="space-y-3 border-b border-[#DDE5E8] p-3.5">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7D8C]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search ticket #, subject, or person…"
            className="h-9 w-full rounded-xl border border-[#DDE5E8] bg-[#F4F7F8]/60 pr-3 pl-9 text-xs text-[#1B2633] placeholder:text-[#6B7D8C] focus:border-[#158A82] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onStatusFilterChange(tab.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? "bg-[#1E2B3A] text-white"
                    : "text-[#4B5D6B] hover:bg-[#F4F7F8]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {roleFilter && onRoleFilterChange ? (
          <div className="flex items-center gap-1.5 border-t border-[#DDE5E8] pt-2.5 text-[11px]">
            <span className="text-[#6B7D8C]">From:</span>
            {(["all", "tenant", "owner"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onRoleFilterChange(r)}
                className={`rounded-md px-2 py-0.5 font-medium capitalize transition-colors ${
                  roleFilter === r
                    ? "bg-[#EDF7F6] text-[#0F6D67]"
                    : "text-[#4B5D6B] hover:bg-[#F4F7F8]"
                }`}
              >
                {r === "all" ? "All" : r === "tenant" ? "Tenants" : "Owners"}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Rows */}
      <div className="flex-1 divide-y divide-[#DDE5E8] overflow-y-auto scroll-smooth">
        {tickets.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <MessageSquare
              className="mx-auto h-6 w-6 text-[#6B7D8C]/50"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <p className="mt-2.5 text-xs font-semibold text-[#1B2633]">
              No tickets found
            </p>
            <p className="mt-1 text-[11px] text-[#6B7D8C]">
              Try clearing your filters or start a new conversation.
            </p>
          </div>
        ) : (
          tickets.map((ticket) => {
            const isSelected = ticket.id === selectedTicketId;
            const statusStyle = STATUS_STYLES[ticket.status];

            const counterpartLabel =
              viewerRole === "tenant"
                ? ticket.targetRole === "owner"
                  ? "Property Owner"
                  : "Platform Support"
                : viewerRole === "owner"
                  ? ticket.targetRole === "owner"
                    ? `${ticket.creatorName}${ticket.creatorUnitCode ? ` · ${ticket.creatorUnitCode}` : ""}`
                    : "Platform Support"
                  : `${ticket.creatorName} (${ticket.creatorRole === "tenant" ? (ticket.creatorUnitCode ?? "Tenant") : "Owner"})`;

            return (
              <button
                key={ticket.id}
                type="button"
                onClick={() => onSelect(ticket.id)}
                className={`block w-full px-4 py-3.5 text-left transition-colors ${
                  isSelected
                    ? "bg-[#EDF7F6]/70"
                    : "hover:bg-[#F4F7F8]/70"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#1B2633] tabular-nums">
                      {ticket.ticketNumber}
                    </span>
                    {ticket.priority === "urgent" ? (
                      <span className="rounded bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-semibold text-[#B91C1C]">
                        Urgent
                      </span>
                    ) : null}
                  </div>
                  <span className="font-mono text-[10px] text-[#6B7D8C] tabular-nums">
                    {formatRelativeTime(ticket.lastMessageAt)}
                  </span>
                </div>

                <p className="mt-1 truncate text-xs font-semibold text-[#1B2633]">
                  {ticket.subject}
                </p>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="truncate text-[11px] text-[#4B5D6B]">
                    {counterpartLabel} · {CATEGORY_LABELS[ticket.category]}
                  </span>
                  <span
                    className={`inline-flex shrink-0 rounded-md px-2 py-0.5 text-[10px] font-medium ${statusStyle.className}`}
                  >
                    {statusStyle.label}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
