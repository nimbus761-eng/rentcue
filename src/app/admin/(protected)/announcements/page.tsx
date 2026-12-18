import { Suspense } from "react";
import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import { requireAdmin } from "@/lib/auth/require-admin";
import {
  AdminAnnouncementsManager,
  type AdminAnnouncementRow,
  type RecipientOption,
} from "@/components/admin/AdminAnnouncementsManager";

export const metadata: Metadata = {
  title: "Announcements — RentCue Super Admin",
  description:
    "Broadcast platform announcements to property owners, tenants, or individual users.",
};

async function AnnouncementsContent() {
  const { supabase } = await requireAdmin();

  const [notifsRes, readsRes, profilesRes] = await Promise.all([
    supabase
      .from("notifications")
      .select(
        "id, title, body, audience_type, recipient_user_id, level, is_pinned, created_at"
      )
      .eq("sender_role", "admin")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("notification_reads").select("notification_id"),
    supabase
      .from("profiles")
      .select("id, full_name, business_name, email, role")
      .in("role", ["owner", "tenant"])
      .order("full_name", { ascending: true }),
  ]);

  if (notifsRes.error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-status-overdue-text/25 bg-status-overdue-bg p-5 text-sm text-status-overdue-text"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">Unable to load announcements</p>
          <p className="mt-1 text-xs">{notifsRes.error.message}</p>
        </div>
      </div>
    );
  }

  const readCounts = new Map<string, number>();
  for (const r of readsRes.data ?? []) {
    readCounts.set(
      r.notification_id,
      (readCounts.get(r.notification_id) ?? 0) + 1
    );
  }

  const profileMap = new Map(
    (profilesRes.data ?? []).map((p) => [
      p.id,
      p.business_name ? `${p.full_name} (${p.business_name})` : p.full_name,
    ])
  );

  const announcements: AdminAnnouncementRow[] = (notifsRes.data ?? []).map(
    (row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      audience_type: row.audience_type,
      recipient_name: row.recipient_user_id
        ? (profileMap.get(row.recipient_user_id) ?? null)
        : null,
      level: row.level,
      is_pinned: Boolean(row.is_pinned),
      read_count: readCounts.get(row.id) ?? 0,
      created_at: row.created_at,
    })
  );

  const recipients: RecipientOption[] = (profilesRes.data ?? []).map((p) => ({
    id: p.id,
    label: p.business_name
      ? `${p.full_name} — ${p.business_name}`
      : p.full_name,
    role: p.role,
  }));

  return (
    <AdminAnnouncementsManager
      announcements={announcements}
      recipients={recipients}
    />
  );
}

export default function AdminAnnouncementsPage() {
  return (
    <div className="space-y-8">
      <header className="border-b border-border pb-6">
        <p className="eyebrow">Platform Broadcasts</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          Announcements
        </h1>
        <p className="mt-1 text-sm text-muted">
          Broadcast notices to all property owners, tenants, everyone, or an
          individual account.
        </p>
      </header>

      <Suspense
        fallback={
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="glass-card skeleton-shimmer h-96 rounded-2xl lg:col-span-5" />
            <div className="glass-card skeleton-shimmer h-96 rounded-2xl lg:col-span-7" />
          </div>
        }
      >
        <AnnouncementsContent />
      </Suspense>
    </div>
  );
}
