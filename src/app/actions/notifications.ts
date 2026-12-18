"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/require-admin";
import { requireOwner } from "@/lib/auth/require-owner";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import type {
  NotificationAudienceType,
  NotificationLevel,
  NotificationSenderRole,
} from "@/types/database";
import type { ActionResult } from "./units";

export interface UserNotificationItem {
  id: string;
  sender_role: NotificationSenderRole;
  audience_type: NotificationAudienceType;
  title: string;
  body: string;
  level: NotificationLevel;
  is_pinned: boolean;
  created_at: string;
  is_read: boolean;
}

const optionalUuidSchema = z
  .union([z.string().uuid("Invalid recipient selection."), z.literal(""), z.null()])
  .optional()
  .transform((val) => (!val ? null : val));

const createAdminAnnouncementSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Title must be at least 2 characters.")
      .max(140, "Title must be 140 characters or fewer."),
    body: z
      .string()
      .trim()
      .min(2, "Message body is required.")
      .max(2000, "Message must be 2,000 characters or fewer."),
    audienceType: z.enum(["all", "owners", "tenants", "user"]),
    recipientUserId: optionalUuidSchema,
    level: z.enum(["info", "warning", "urgent"]).default("info"),
    isPinned: z.boolean().default(false),
  })
  .superRefine((val, ctx) => {
    if (val.audienceType === "user" && !val.recipientUserId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recipientUserId"],
        message: "Please select a recipient user.",
      });
    }
  });

const createOwnerNotificationSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Title must be at least 2 characters.")
      .max(140, "Title must be 140 characters or fewer."),
    body: z
      .string()
      .trim()
      .min(2, "Message body is required.")
      .max(2000, "Message must be 2,000 characters or fewer."),
    audienceType: z.enum(["owner_tenants", "user"]),
    recipientUserId: optionalUuidSchema,
    level: z.enum(["info", "warning", "urgent"]).default("info"),
    isPinned: z.boolean().default(false),
  })
  .superRefine((val, ctx) => {
    if (val.audienceType === "user" && !val.recipientUserId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recipientUserId"],
        message: "Please select a tenant.",
      });
    }
  });

const notificationIdSchema = z.string().uuid("Invalid notification identifier.");

export type CreateAdminAnnouncementInput = z.input<
  typeof createAdminAnnouncementSchema
>;
export type CreateOwnerNotificationInput = z.input<
  typeof createOwnerNotificationSchema
>;

function revalidateNotificationViews() {
  revalidatePath("/admin/announcements");
  revalidatePath("/admin/audit");
  revalidatePath("/owner");
  revalidatePath("/owner/notifications");
  revalidatePath("/portal");
}

export async function createAdminAnnouncementAction(
  input: CreateAdminAnnouncementInput
): Promise<ActionResult<{ id: string }>> {
  const { user: adminUser, supabase } = await requireAdmin();

  const parsed = createAdminAnnouncementSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Invalid announcement details.",
    };
  }

  const { title, body, audienceType, recipientUserId, level, isPinned } =
    parsed.data;

  let recipientName: string | null = null;
  if (audienceType === "user" && recipientUserId) {
    const { data: targetUser } = await supabase
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", recipientUserId)
      .maybeSingle();

    if (!targetUser) {
      return { ok: false, error: "Selected recipient could not be found." };
    }
    recipientName = targetUser.full_name;
  }

  const { data, error } = await supabase
    .from("notifications")
    .insert({
      sender_id: adminUser.id,
      sender_role: "admin",
      owner_id: null,
      audience_type: audienceType,
      recipient_user_id: audienceType === "user" ? recipientUserId : null,
      title,
      body,
      level,
      is_pinned: isPinned,
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error(
      "[notifications] createAdminAnnouncementAction failed:",
      error?.code,
      error?.message
    );
    return { ok: false, error: "Failed to publish announcement." };
  }

  const adminSupabase = createAdminClient();
  await adminSupabase.from("audit_logs").insert({
    actor_id: adminUser.id,
    action: "announcement_created",
    target_type: "notification",
    target_id: data.id,
    metadata: {
      title,
      audience_type: audienceType,
      recipient_user_id: audienceType === "user" ? recipientUserId : null,
      recipient_name: recipientName,
      level,
      is_pinned: isPinned,
    },
  });

  revalidateNotificationViews();
  return {
    ok: true,
    message: "Announcement published.",
    data: { id: data.id },
  };
}

export async function createOwnerNotificationAction(
  input: CreateOwnerNotificationInput
): Promise<ActionResult<{ id: string }>> {
  const { user: ownerUser, supabase } = await requireOwner();

  const parsed = createOwnerNotificationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Invalid notification details.",
    };
  }

  const { title, body, audienceType, recipientUserId, level, isPinned } =
    parsed.data;

  if (audienceType === "user" && recipientUserId) {
    const { data: targetTenant } = await supabase
      .from("profiles")
      .select("id, role, owner_id")
      .eq("id", recipientUserId)
      .eq("owner_id", ownerUser.id)
      .maybeSingle();

    if (!targetTenant || targetTenant.role !== "tenant") {
      return {
        ok: false,
        error: "Selected tenant does not belong to your property portfolio.",
      };
    }
  }

  const { data, error } = await supabase
    .from("notifications")
    .insert({
      sender_id: ownerUser.id,
      sender_role: "owner",
      owner_id: ownerUser.id,
      audience_type: audienceType,
      recipient_user_id: audienceType === "user" ? recipientUserId : null,
      title,
      body,
      level,
      is_pinned: isPinned,
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error(
      "[notifications] createOwnerNotificationAction failed:",
      error?.code,
      error?.message
    );
    return { ok: false, error: "Failed to send notification." };
  }

  revalidateNotificationViews();
  return {
    ok: true,
    message: "Notification sent to tenant(s).",
    data: { id: data.id },
  };
}

export async function markNotificationReadAction(
  notificationId: string
): Promise<ActionResult> {
  const parsedId = notificationIdSchema.safeParse(notificationId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid notification identifier." };
  }

  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Unauthorized." };
  }

  const { error } = await supabase.from("notification_reads").upsert(
    {
      notification_id: parsedId.data,
      user_id: user.id,
    },
    { onConflict: "notification_id,user_id", ignoreDuplicates: true }
  );

  if (error) {
    console.error(
      "[notifications] markNotificationReadAction failed:",
      error.code,
      error.message
    );
    return { ok: false, error: "Failed to mark notification as read." };
  }

  revalidatePath("/portal");
  revalidatePath("/owner");
  revalidatePath("/owner/notifications");
  return { ok: true };
}

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Unauthorized." };
  }

  const [{ data: profile }, { data: notifications }, { data: reads }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("notifications")
        .select("id, sender_role, owner_id")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("notification_reads")
        .select("notification_id")
        .eq("user_id", user.id),
    ]);

  const readSet = new Set((reads ?? []).map((r) => r.notification_id));
  const inboxItems = (notifications ?? []).filter((n) => {
    // Owners' own sent notices aren't part of their incoming inbox
    if (
      profile?.role === "owner" &&
      n.sender_role === "owner" &&
      n.owner_id === user.id
    ) {
      return false;
    }
    return !readSet.has(n.id);
  });

  if (inboxItems.length > 0) {
    const { error } = await supabase.from("notification_reads").upsert(
      inboxItems.map((item) => ({
        notification_id: item.id,
        user_id: user.id,
      })),
      { onConflict: "notification_id,user_id", ignoreDuplicates: true }
    );

    if (error) {
      console.error(
        "[notifications] markAllNotificationsReadAction failed:",
        error.code,
        error.message
      );
      return { ok: false, error: "Failed to mark notifications as read." };
    }
  }

  revalidatePath("/portal");
  revalidatePath("/owner");
  revalidatePath("/owner/notifications");
  return { ok: true };
}

export async function deleteNotificationAction(
  notificationId: string
): Promise<ActionResult> {
  const parsedId = notificationIdSchema.safeParse(notificationId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid notification identifier." };
  }

  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Unauthorized." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, status, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (
    !profile ||
    profile.status !== "active" ||
    !profile.is_active ||
    (profile.role !== "admin" && profile.role !== "owner")
  ) {
    return { ok: false, error: "Forbidden." };
  }

  if (profile.role === "admin") {
    const { data: target } = await supabase
      .from("notifications")
      .select("id, title")
      .eq("id", parsedId.data)
      .maybeSingle();

    const { error } = await supabase
      .from("notifications")
      .delete()
      .eq("id", parsedId.data);

    if (error) {
      console.error(
        "[notifications] admin delete failed:",
        error.code,
        error.message
      );
      return { ok: false, error: "Failed to delete announcement." };
    }

    const adminSupabase = createAdminClient();
    await adminSupabase.from("audit_logs").insert({
      actor_id: user.id,
      action: "announcement_deleted",
      target_type: "notification",
      target_id: parsedId.data,
      metadata: { title: target?.title ?? null },
    });
  } else {
    const { error } = await supabase
      .from("notifications")
      .delete()
      .eq("id", parsedId.data)
      .eq("sender_id", user.id)
      .eq("sender_role", "owner");

    if (error) {
      console.error(
        "[notifications] owner delete failed:",
        error.code,
        error.message
      );
      return { ok: false, error: "Failed to delete notification." };
    }
  }

  revalidateNotificationViews();
  return { ok: true, message: "Notification deleted." };
}

export async function getUserNotificationFeed(
  userId: string,
  role: "owner" | "tenant"
): Promise<UserNotificationItem[]> {
  try {
    const supabase = await createServerSupabase();

    const [notifRes, readsRes] = await Promise.all([
      supabase
        .from("notifications")
        .select(
          "id, sender_role, owner_id, audience_type, title, body, level, is_pinned, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(25),
      supabase
        .from("notification_reads")
        .select("notification_id")
        .eq("user_id", userId),
    ]);

    if (notifRes.error || !notifRes.data) {
      return [];
    }

    const readIds = new Set((readsRes.data ?? []).map((r) => r.notification_id));

    return notifRes.data
      .filter((row) => {
        // For owners, only show incoming RentCue Admin notifications in their bell inbox
        if (
          role === "owner" &&
          row.sender_role === "owner" &&
          row.owner_id === userId
        ) {
          return false;
        }
        return true;
      })
      .map((row) => ({
        id: row.id,
        sender_role: row.sender_role,
        audience_type: row.audience_type,
        title: row.title,
        body: row.body,
        level: row.level,
        is_pinned: Boolean(row.is_pinned),
        created_at: row.created_at,
        is_read: readIds.has(row.id),
      }));
  } catch {
    return [];
  }
}
