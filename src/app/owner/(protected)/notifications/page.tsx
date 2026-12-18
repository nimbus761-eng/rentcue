import { Suspense } from "react";
import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";
import { requireOwner } from "@/lib/auth/require-owner";
import { getUserNotificationFeed } from "@/app/actions/notifications";
import {
  OwnerNotificationsManager,
  type OwnerSentNotificationRow,
  type OwnerTenantOption,
} from "@/components/owner/OwnerNotificationsManager";

export const metadata: Metadata = {
  title: "Notifications — RentCue Owner",
  description:
    "Send announcements to your tenants and review RentCue platform notices.",
};

async function OwnerNotificationsContent() {
  const { supabase, user } = await requireOwner();

  const [sentRes, readsRes, tenantsRes, unitsRes, adminFeed] =
    await Promise.all([
      supabase
        .from("notifications")
        .select(
          "id, title, body, audience_type, recipient_user_id, level, is_pinned, created_at"
        )
        .eq("sender_role", "owner")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase.from("notification_reads").select("notification_id"),
      supabase
        .from("profiles")
        .select("id, full_name")
        .eq("role", "tenant")
        .eq("owner_id", user.id)
        .order("full_name", { ascending: true }),
      supabase
        .from("units")
        .select("unit_code, rentee_id")
        .eq("owner_id", user.id)
        .not("rentee_id", "is", null),
      getUserNotificationFeed(user.id, "owner"),
    ]);

  if (sentRes.error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-xl border border-status-overdue-text/25 bg-status-overdue-bg p-5 text-sm text-status-overdue-text"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">Unable to load notifications</p>
          <p className="mt-1 text-xs">{sentRes.error.message}</p>
        </div>
      </div>
    );
  }

  const unitByTenant = new Map<string, string>();
  for (const u of unitsRes.data ?? []) {
    if (u.rentee_id) {
      unitByTenant.set(u.rentee_id, u.unit_code);
    }
  }

  const tenantLabelMap = new Map<string, string>();
  const tenants: OwnerTenantOption[] = (tenantsRes.data ?? []).map((t) => {
    const unitCode = unitByTenant.get(t.id);
    const label = unitCode ? `${unitCode} · ${t.full_name}` : t.full_name;
    tenantLabelMap.set(t.id, label);
    return { id: t.id, label };
  });

  const readCounts = new Map<string, number>();
  for (const r of readsRes.data ?? []) {
    readCounts.set(
      r.notification_id,
      (readCounts.get(r.notification_id) ?? 0) + 1
    );
  }

  const sentNotifications: OwnerSentNotificationRow[] = (sentRes.data ?? []).map(
    (row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      audience_type: row.audience_type,
      recipient_label: row.recipient_user_id
        ? (tenantLabelMap.get(row.recipient_user_id) ?? "Tenant")
        : null,
      level: row.level,
      is_pinned: Boolean(row.is_pinned),
      read_count: readCounts.get(row.id) ?? 0,
      created_at: row.created_at,
    })
  );

  return (
    <OwnerNotificationsManager
      sentNotifications={sentNotifications}
      adminAnnouncements={adminFeed}
      tenants={tenants}
    />
  );
}

export default function OwnerNotificationsPage() {
  return (
    <div className="space-y-8">
      <header className="border-b border-border pb-6">
        <p className="eyebrow">Tenant Communication</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          Notifications
        </h1>
        <p className="mt-1 text-sm text-muted">
          Send announcements to all of your tenants or a specific unit, and
          review platform updates from RentCue.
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
        <OwnerNotificationsContent />
      </Suspense>
    </div>
  );
}
