import type {
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
  UserRole,
} from "@/types/database";

export interface SupportMessageView {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  body: string;
  createdAt: string;
}

export interface SupportTicketView {
  id: string;
  ticketNumber: string;
  creatorId: string;
  creatorName: string;
  creatorRole: "tenant" | "owner";
  creatorUnitCode: string | null;
  targetRole: "owner" | "admin";
  ownerId: string | null;
  ownerName: string | null;
  category: SupportTicketCategory;
  subject: string;
  status: SupportTicketStatus;
  priority: SupportTicketPriority;
  lastMessageAt: string;
  createdAt: string;
  messages: SupportMessageView[];
}

export const CATEGORY_LABELS: Record<SupportTicketCategory, string> = {
  billing: "Billing",
  payment: "Payment",
  utility_meter: "Utility / Meter",
  account: "Account",
  bug: "Bug Report",
  general: "General",
};

export const STATUS_STYLES: Record<
  SupportTicketStatus,
  { label: string; className: string }
> = {
  open: { label: "Open", className: "bg-[#FFFBEB] text-[#B45309]" },
  in_progress: {
    label: "In Progress",
    className: "bg-[#EDF7F6] text-[#0F6D67]",
  },
  resolved: { label: "Resolved", className: "bg-[#EDF7F6] text-[#158A82]" },
  closed: { label: "Closed", className: "bg-[#EEF2F5] text-[#6B7D8C]" },
};

export function formatManilaTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60_000) return "Just now";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return iso.slice(0, 10);
}
