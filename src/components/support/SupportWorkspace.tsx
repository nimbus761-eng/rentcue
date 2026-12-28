"use client";

import { useMemo, useState } from "react";
import { LifeBuoy, Plus } from "lucide-react";
import type { SupportTicketStatus, UserRole } from "@/types/database";
import { NewTicketModal } from "./NewTicketModal";
import { TicketList } from "./TicketList";
import { TicketThread } from "./TicketThread";
import type { SupportTicketView } from "./types";

interface SupportWorkspaceProps {
  tickets: SupportTicketView[];
  currentUserId: string;
  viewerRole: UserRole;
  hasOwner?: boolean;
}

export function SupportWorkspace({
  tickets,
  currentUserId,
  viewerRole,
  hasOwner = false,
}: SupportWorkspaceProps) {
  const [ownerTab, setOwnerTab] = useState<"from_tenants" | "platform">(
    "from_tenants"
  );
  const [adminScope, setAdminScope] = useState<"platform" | "owner_tickets">(
    "platform"
  );
  const [roleFilter, setRoleFilter] = useState<"all" | "tenant" | "owner">(
    "all"
  );
  const [statusFilter, setStatusFilter] = useState<
    "all" | SupportTicketStatus
  >("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const scopedTickets = useMemo(() => {
    const q = search.trim().toLowerCase();

    return tickets.filter((t) => {
      if (viewerRole === "owner") {
        if (ownerTab === "from_tenants") {
          if (!(t.targetRole === "owner" && t.ownerId === currentUserId)) {
            return false;
          }
        } else {
          if (!(t.creatorId === currentUserId && t.targetRole === "admin")) {
            return false;
          }
        }
      }

      if (viewerRole === "admin") {
        if (adminScope === "platform" && t.targetRole !== "admin") return false;
        if (adminScope === "owner_tickets" && t.targetRole !== "owner") {
          return false;
        }
        if (roleFilter !== "all" && t.creatorRole !== roleFilter) return false;
      }

      if (statusFilter !== "all" && t.status !== statusFilter) return false;

      if (!q) return true;
      return (
        t.ticketNumber.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.creatorName.toLowerCase().includes(q) ||
        (t.creatorUnitCode?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [
    tickets,
    viewerRole,
    ownerTab,
    adminScope,
    roleFilter,
    statusFilter,
    search,
    currentUserId,
  ]);

  const effectiveSelectedId =
    selectedId && scopedTickets.some((t) => t.id === selectedId)
      ? selectedId
      : (scopedTickets[0]?.id ?? null);

  const selectedTicket =
    scopedTickets.find((t) => t.id === effectiveSelectedId) ?? null;

  const ownerFromTenantsOpen = useMemo(
    () =>
      tickets.filter(
        (t) =>
          t.targetRole === "owner" &&
          t.ownerId === currentUserId &&
          (t.status === "open" || t.status === "in_progress")
      ).length,
    [tickets, currentUserId]
  );

  const canCreateTicket = viewerRole === "tenant" || viewerRole === "owner";

  return (
    <div className="space-y-5">
      {/* Top Action / Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {viewerRole === "owner" ? (
          <div className="inline-flex gap-1 rounded-xl border border-[#DDE5E8] bg-white p-1">
            <button
              type="button"
              onClick={() => {
                setOwnerTab("from_tenants");
                setMobileShowThread(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                ownerTab === "from_tenants"
                  ? "bg-[#1E2B3A] text-white"
                  : "text-[#4B5D6B] hover:bg-[#F4F7F8]"
              }`}
            >
              From Tenants
              {ownerFromTenantsOpen > 0 ? (
                <span className="rounded bg-[#158A82] px-1.5 py-0.5 font-mono text-[10px] text-white tabular-nums">
                  {ownerFromTenantsOpen}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => {
                setOwnerTab("platform");
                setMobileShowThread(false);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                ownerTab === "platform"
                  ? "bg-[#1E2B3A] text-white"
                  : "text-[#4B5D6B] hover:bg-[#F4F7F8]"
              }`}
            >
              Platform Support
            </button>
          </div>
        ) : viewerRole === "admin" ? (
          <div className="inline-flex gap-1 rounded-xl border border-[#DDE5E8] bg-white p-1">
            <button
              type="button"
              onClick={() => {
                setAdminScope("platform");
                setMobileShowThread(false);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                adminScope === "platform"
                  ? "bg-[#1E2B3A] text-white"
                  : "text-[#4B5D6B] hover:bg-[#F4F7F8]"
              }`}
            >
              Platform Support Queue
            </button>
            <button
              type="button"
              onClick={() => {
                setAdminScope("owner_tickets");
                setMobileShowThread(false);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                adminScope === "owner_tickets"
                  ? "bg-[#1E2B3A] text-white"
                  : "text-[#4B5D6B] hover:bg-[#F4F7F8]"
              }`}
            >
              Owner Tickets (Read-only)
            </button>
          </div>
        ) : (
          <div />
        )}

        {canCreateTicket ? (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#158A82] px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0F6D67]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Ticket
          </button>
        ) : null}
      </div>

      {/* Split View (Desktop) / Drill-in (Mobile) */}
      <div className="grid min-h-[540px] gap-5 lg:grid-cols-12">
        <div
          className={`lg:col-span-5 ${
            mobileShowThread ? "hidden lg:block" : "block"
          }`}
        >
          <TicketList
            tickets={scopedTickets}
            selectedTicketId={effectiveSelectedId}
            onSelect={(id) => {
              setSelectedId(id);
              setMobileShowThread(true);
            }}
            viewerRole={viewerRole}
            search={search}
            onSearchChange={setSearch}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            roleFilter={viewerRole === "admin" ? roleFilter : undefined}
            onRoleFilterChange={
              viewerRole === "admin" ? setRoleFilter : undefined
            }
          />
        </div>

        <div
          className={`lg:col-span-7 ${
            mobileShowThread ? "block" : "hidden lg:block"
          }`}
        >
          {selectedTicket ? (
            <TicketThread
              key={selectedTicket.id}
              ticket={selectedTicket}
              currentUserId={currentUserId}
              viewerRole={viewerRole}
              canManageStatus={
                viewerRole === "admin"
                  ? selectedTicket.targetRole === "admin"
                  : viewerRole === "owner"
                    ? selectedTicket.targetRole === "owner" &&
                      selectedTicket.ownerId === currentUserId
                    : false
              }
              readOnly={
                viewerRole === "admin" && adminScope === "owner_tickets"
              }
              onBack={() => setMobileShowThread(false)}
            />
          ) : (
            <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-2xl border border-[#DDE5E8] bg-white p-8 text-center">
              <LifeBuoy
                className="h-7 w-7 text-[#6B7D8C]/50"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-semibold text-[#1B2633]">
                Select a ticket to view the conversation
              </p>
              <p className="mt-1 max-w-xs text-xs text-[#6B7D8C]">
                {canCreateTicket
                  ? "Choose a ticket from the list or open a new support request."
                  : "Choose a ticket from the queue to respond or update its status."}
              </p>
            </div>
          )}
        </div>
      </div>

      {canCreateTicket ? (
        <NewTicketModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          creatorRole={viewerRole}
          hasOwner={hasOwner}
          onCreated={(newId) => {
            if (viewerRole === "owner") setOwnerTab("platform");
            setSelectedId(newId);
            setMobileShowThread(true);
          }}
        />
      ) : null}
    </div>
  );
}
