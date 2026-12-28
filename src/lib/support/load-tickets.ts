import type { createClient as createServerSupabase } from "@/lib/supabase/server";
import type { SupportTicketView } from "@/components/support/types";

type ServerSupabase = Awaited<ReturnType<typeof createServerSupabase>>;

export async function loadSupportTicketsForUser(
  supabase: ServerSupabase
): Promise<{ tickets: SupportTicketView[]; error: string | null }> {
  const { data: rows, error } = await supabase
    .from("support_tickets")
    .select(
      `
      id,
      ticket_number,
      creator_id,
      creator_role,
      target_role,
      owner_id,
      category,
      subject,
      status,
      priority,
      last_message_at,
      created_at,
      creator:profiles!support_tickets_creator_id_fkey (
        id,
        full_name
      ),
      owner:profiles!support_tickets_owner_id_fkey (
        id,
        full_name,
        business_name
      ),
      support_messages (
        id,
        sender_id,
        sender_role,
        body,
        created_at,
        sender:profiles!support_messages_sender_id_fkey (
          id,
          full_name
        )
      )
    `
    )
    .order("last_message_at", { ascending: false })
    .limit(100);

  if (error) {
    return { tickets: [], error: error.message };
  }

  const tenantCreatorIds = [
    ...new Set(
      (rows ?? [])
        .filter((r) => r.creator_role === "tenant")
        .map((r) => r.creator_id)
    ),
  ];

  const unitByTenant = new Map<string, string>();
  if (tenantCreatorIds.length > 0) {
    const { data: unitRows } = await supabase
      .from("units")
      .select("unit_code, rentee_id")
      .in("rentee_id", tenantCreatorIds);

    for (const u of unitRows ?? []) {
      if (u.rentee_id) {
        unitByTenant.set(u.rentee_id, u.unit_code);
      }
    }
  }

  const tickets: SupportTicketView[] = (rows ?? []).map((row) => {
    const creatorObj = Array.isArray(row.creator)
      ? row.creator[0]
      : row.creator;
    const ownerObj = Array.isArray(row.owner) ? row.owner[0] : row.owner;

    const sortedMessages = [...(row.support_messages ?? [])]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((msg) => {
        const senderObj = Array.isArray(msg.sender)
          ? msg.sender[0]
          : msg.sender;
        return {
          id: msg.id,
          senderId: msg.sender_id,
          senderName:
            senderObj?.full_name ??
            (msg.sender_role === "admin"
              ? "RentCue Support"
              : msg.sender_role === "owner"
                ? "Property Owner"
                : "Tenant"),
          senderRole: msg.sender_role,
          body: msg.body,
          createdAt: msg.created_at,
        };
      });

    return {
      id: row.id,
      ticketNumber: row.ticket_number,
      creatorId: row.creator_id,
      creatorName: creatorObj?.full_name ?? "User",
      creatorRole: row.creator_role,
      creatorUnitCode:
        row.creator_role === "tenant"
          ? (unitByTenant.get(row.creator_id) ?? null)
          : null,
      targetRole: row.target_role,
      ownerId: row.owner_id,
      ownerName: ownerObj
        ? ownerObj.business_name || ownerObj.full_name
        : null,
      category: row.category,
      subject: row.subject,
      status: row.status,
      priority: row.priority,
      lastMessageAt: row.last_message_at,
      createdAt: row.created_at,
      messages: sortedMessages,
    };
  });

  return { tickets, error: null };
}
