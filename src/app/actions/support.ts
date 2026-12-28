"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import type {
  SupportTicketPriority,
  SupportTicketStatus,
} from "@/types/database";
import type { ActionResult } from "./units";

const createSupportTicketSchema = z.object({
  targetRole: z.enum(["owner", "admin"]),
  category: z.enum([
    "billing",
    "payment",
    "utility_meter",
    "account",
    "bug",
    "general",
  ]),
  subject: z
    .string()
    .trim()
    .min(3, "Subject must be at least 3 characters.")
    .max(120, "Subject must be 120 characters or fewer."),
  message: z
    .string()
    .trim()
    .min(5, "Message must be at least 5 characters.")
    .max(2000, "Message must be 2,000 characters or fewer."),
});

const replySupportTicketSchema = z.object({
  ticketId: z.string().uuid("Invalid ticket identifier."),
  body: z
    .string()
    .trim()
    .min(1, "Reply message cannot be empty.")
    .max(2000, "Reply must be 2,000 characters or fewer."),
});

const updateStatusSchema = z.object({
  ticketId: z.string().uuid("Invalid ticket identifier."),
  status: z.enum(["open", "in_progress", "resolved", "closed"]),
});

const updatePrioritySchema = z.object({
  ticketId: z.string().uuid("Invalid ticket identifier."),
  priority: z.enum(["normal", "urgent"]),
});

export type CreateSupportTicketInput = z.input<
  typeof createSupportTicketSchema
>;

function revalidateSupportViews() {
  revalidatePath("/portal/support");
  revalidatePath("/owner/support");
  revalidatePath("/owner");
  revalidatePath("/admin/support");
  revalidatePath("/admin");
  revalidatePath("/admin/audit");
}

async function getAuthenticatedActiveProfile() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Unauthorized: You must be signed in." as const };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, role, status, is_active, owner_id")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.status !== "active" || !profile.is_active) {
    return { error: "Forbidden: Active account required." as const };
  }

  return { supabase, user, profile };
}

export async function createSupportTicketAction(
  input: CreateSupportTicketInput
): Promise<ActionResult<{ id: string; ticketNumber: string }>> {
  const auth = await getAuthenticatedActiveProfile();
  if ("error" in auth) {
    return { ok: false, error: auth.error ?? "Unauthorized." };
  }
  const { supabase, user, profile } = auth;

  if (profile.role !== "tenant" && profile.role !== "owner") {
    return {
      ok: false,
      error: "Only tenants and property owners can open support tickets.",
    };
  }

  const parsed = createSupportTicketSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid ticket details.",
    };
  }

  const { targetRole, category, subject, message } = parsed.data;

  // Enforce role routing strictly server-side
  const effectiveTargetRole: "owner" | "admin" =
    profile.role === "owner" ? "admin" : targetRole;

  let resolvedOwnerId: string | null = null;
  if (profile.role === "tenant") {
    if (effectiveTargetRole === "owner") {
      if (!profile.owner_id) {
        return {
          ok: false,
          error:
            "No property owner is linked to your account. Contact Platform Support instead.",
        };
      }
      resolvedOwnerId = profile.owner_id;
    } else {
      resolvedOwnerId = profile.owner_id ?? null;
    }
  }

  const nowIso = new Date().toISOString();

  const { data: ticket, error: ticketError } = await supabase
    .from("support_tickets")
    .insert({
      ticket_number: "",
      creator_id: user.id,
      creator_role: profile.role,
      target_role: effectiveTargetRole,
      owner_id: resolvedOwnerId,
      category,
      subject,
      status: "open",
      priority: "normal",
      last_message_at: nowIso,
      updated_at: nowIso,
    })
    .select("id, ticket_number")
    .single();

  if (ticketError || !ticket) {
    console.error(
      "[support] createSupportTicketAction ticket insert failed:",
      ticketError?.code,
      ticketError?.message
    );
    return { ok: false, error: "Failed to create support ticket." };
  }

  const { error: msgError } = await supabase.from("support_messages").insert({
    ticket_id: ticket.id,
    sender_id: user.id,
    sender_role: profile.role,
    body: message,
  });

  if (msgError) {
    console.error(
      "[support] createSupportTicketAction initial message failed:",
      msgError.code,
      msgError.message
    );
    return {
      ok: false,
      error: "Ticket created, but failed to save your initial message.",
    };
  }

  // Optional in-app notification alert to owner when a tenant submits an inquiry
  if (effectiveTargetRole === "owner" && resolvedOwnerId) {
    try {
      const adminSupabase = createAdminClient();
      await adminSupabase.from("notifications").insert({
        sender_id: user.id,
        sender_role: "admin",
        owner_id: null,
        audience_type: "user",
        recipient_user_id: resolvedOwnerId,
        title: `New Tenant Support Ticket (${ticket.ticket_number})`,
        body: `${profile.full_name}: ${subject}`,
        level: "info",
        is_pinned: false,
      });
    } catch {
      // Non-blocking alert
    }
  }

  revalidateSupportViews();
  return {
    ok: true,
    message: `Ticket ${ticket.ticket_number} submitted.`,
    data: { id: ticket.id, ticketNumber: ticket.ticket_number },
  };
}

export async function replySupportTicketAction(
  ticketId: string,
  body: string
): Promise<ActionResult> {
  const auth = await getAuthenticatedActiveProfile();
  if ("error" in auth) {
    return { ok: false, error: auth.error ?? "Unauthorized." };
  }
  const { supabase, user, profile } = auth;

  const parsed = replySupportTicketSchema.safeParse({ ticketId, body });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid reply message.",
    };
  }

  const { data: ticket, error: lookupError } = await supabase
    .from("support_tickets")
    .select("id, creator_id, target_role, owner_id, status")
    .eq("id", parsed.data.ticketId)
    .maybeSingle();

  if (lookupError || !ticket) {
    return { ok: false, error: "Support ticket could not be found." };
  }

  // Verify participation permission
  const canParticipate =
    profile.role === "admin" ||
    ticket.creator_id === user.id ||
    (profile.role === "owner" &&
      ticket.target_role === "owner" &&
      ticket.owner_id === user.id);

  if (!canParticipate) {
    return {
      ok: false,
      error: "You do not have permission to reply to this ticket.",
    };
  }

  if (ticket.status === "closed") {
    return {
      ok: false,
      error:
        "This ticket is closed. Reopen it or create a new support ticket to continue.",
    };
  }

  const { error: insertError } = await supabase
    .from("support_messages")
    .insert({
      ticket_id: ticket.id,
      sender_id: user.id,
      sender_role: profile.role,
      body: parsed.data.body,
    });

  if (insertError) {
    console.error(
      "[support] replySupportTicketAction insert failed:",
      insertError.code,
      insertError.message
    );
    return { ok: false, error: "Failed to send reply." };
  }

  const nowIso = new Date().toISOString();
  const nextStatus: SupportTicketStatus =
    ticket.status === "resolved" && ticket.creator_id === user.id
      ? "open"
      : ticket.status;

  // Use admin client for ticket metadata/auto-reopen update because ticket
  // creators intentionally have no UPDATE RLS policy on support_tickets.
  const adminSupabase = createAdminClient();
  const { error: touchError } = await adminSupabase
    .from("support_tickets")
    .update({
      status: nextStatus,
      last_message_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", ticket.id);

  if (touchError) {
    console.error(
      "[support] replySupportTicketAction ticket timestamp update failed:",
      touchError.code,
      touchError.message
    );
  }

  revalidateSupportViews();
  return { ok: true, message: "Reply sent." };
}

export async function updateSupportTicketStatusAction(
  ticketId: string,
  status: SupportTicketStatus
): Promise<ActionResult> {
  const auth = await getAuthenticatedActiveProfile();
  if ("error" in auth) {
    return { ok: false, error: auth.error ?? "Unauthorized." };
  }
  const { supabase, user, profile } = auth;

  const parsed = updateStatusSchema.safeParse({ ticketId, status });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid status update.",
    };
  }

  const { data: ticket, error: lookupError } = await supabase
    .from("support_tickets")
    .select("id, ticket_number, creator_id, target_role, owner_id, status")
    .eq("id", parsed.data.ticketId)
    .maybeSingle();

  if (lookupError || !ticket) {
    return { ok: false, error: "Support ticket could not be found." };
  }

  const isCreator = ticket.creator_id === user.id;
  const isAdminPlatformTicket =
    profile.role === "admin" && ticket.target_role === "admin";
  const isAssignedOwner =
    profile.role === "owner" &&
    ticket.target_role === "owner" &&
    ticket.owner_id === user.id;

  if (isCreator || (!isAdminPlatformTicket && !isAssignedOwner)) {
    return {
      ok: false,
      error: "Only the support responder can update this ticket status.",
    };
  }

  const { error: updateError } = await supabase
    .from("support_tickets")
    .update({
      status: parsed.data.status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", ticket.id);

  if (updateError) {
    console.error(
      "[support] updateSupportTicketStatusAction failed:",
      updateError.code,
      updateError.message
    );
    return { ok: false, error: "Failed to update ticket status." };
  }

  if (isAdminPlatformTicket) {
    const adminSupabase = createAdminClient();
    await adminSupabase.from("audit_logs").insert({
      actor_id: user.id,
      action: "support_ticket_status_updated",
      target_type: "support_ticket",
      target_id: ticket.id,
      metadata: {
        ticket_number: ticket.ticket_number,
        previous_status: ticket.status,
        new_status: parsed.data.status,
      },
    });
  }

  revalidateSupportViews();
  return {
    ok: true,
    message: `Ticket marked as ${parsed.data.status.replace("_", " ")}.`,
  };
}

export async function updateSupportTicketPriorityAction(
  ticketId: string,
  priority: SupportTicketPriority
): Promise<ActionResult> {
  const auth = await getAuthenticatedActiveProfile();
  if ("error" in auth) {
    return { ok: false, error: auth.error ?? "Unauthorized." };
  }
  const { supabase, user, profile } = auth;

  const parsed = updatePrioritySchema.safeParse({ ticketId, priority });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid priority update.",
    };
  }

  const { data: ticket, error: lookupError } = await supabase
    .from("support_tickets")
    .select("id, ticket_number, creator_id, target_role, owner_id, priority")
    .eq("id", parsed.data.ticketId)
    .maybeSingle();

  if (lookupError || !ticket) {
    return { ok: false, error: "Support ticket could not be found." };
  }

  const isAdminPlatformTicket =
    profile.role === "admin" && ticket.target_role === "admin";
  const isAssignedOwner =
    profile.role === "owner" &&
    ticket.target_role === "owner" &&
    ticket.owner_id === user.id;

  if (!isAdminPlatformTicket && !isAssignedOwner) {
    return {
      ok: false,
      error: "You do not have permission to change this ticket's priority.",
    };
  }

  const { error: updateError } = await supabase
    .from("support_tickets")
    .update({
      priority: parsed.data.priority,
      updated_at: new Date().toISOString(),
    })
    .eq("id", ticket.id);

  if (updateError) {
    console.error(
      "[support] updateSupportTicketPriorityAction failed:",
      updateError.code,
      updateError.message
    );
    return { ok: false, error: "Failed to update ticket priority." };
  }

  if (isAdminPlatformTicket) {
    const adminSupabase = createAdminClient();
    await adminSupabase.from("audit_logs").insert({
      actor_id: user.id,
      action: "support_ticket_priority_updated",
      target_type: "support_ticket",
      target_id: ticket.id,
      metadata: {
        ticket_number: ticket.ticket_number,
        previous_priority: ticket.priority,
        new_priority: parsed.data.priority,
      },
    });
  }

  revalidateSupportViews();
  return {
    ok: true,
    message: `Ticket priority set to ${parsed.data.priority}.`,
  };
}
