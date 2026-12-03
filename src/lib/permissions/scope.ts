import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { HttpError } from "@/lib/auth/require";
import type { CurrentUser } from "@/lib/auth/require";
import { can } from "@/lib/permissions/capabilities";
import { subtreeIds } from "@/lib/permissions/hierarchy";

export type Offer = typeof schema.offers.$inferSelect;
export type ShortLink = typeof schema.shortLinks.$inferSelect;
export type Ticket = typeof schema.supportTickets.$inferSelect;

export async function scopedUserIds(me: CurrentUser): Promise<string[]> {
  return subtreeIds(me.id);
}

export async function getOffer(offerId: string): Promise<Offer | null> {
  const [offer] = await db.select().from(schema.offers).where(eq(schema.offers.id, offerId)).limit(1);
  return offer ?? null;
}

export async function canAccessOffer(me: CurrentUser, offer: Offer): Promise<boolean> {
  if (me.role === "owner") return true;
  const ids = await subtreeIds(me.id);
  if (ids.includes(offer.createdById) || ids.includes(offer.ownerScopeId)) return true;

  const [assignment] = await db
    .select({ id: schema.offerAssignments.id })
    .from(schema.offerAssignments)
    .where(
      and(
        eq(schema.offerAssignments.offerId, offer.id),
        inArray(schema.offerAssignments.userId, ids)
      )
    )
    .limit(1);
  return Boolean(assignment);
}

export async function assertOfferAccess(me: CurrentUser, offerId: string): Promise<Offer> {
  const offer = await getOffer(offerId);
  if (!offer) throw new HttpError(404, "Offer not found");
  if (!(await canAccessOffer(me, offer))) throw new HttpError(403, "Offer is outside your authorized scope");
  return offer;
}

export async function canManageOffer(me: CurrentUser, offer: Offer): Promise<boolean> {
  if (!can(me.role, "offers.edit")) return false;
  if (me.role === "owner") return true;
  const ids = await subtreeIds(me.id);
  return ids.includes(offer.createdById) || ids.includes(offer.ownerScopeId);
}

export async function assertOfferManageable(me: CurrentUser, offerId: string): Promise<Offer> {
  const offer = await assertOfferAccess(me, offerId);
  if (!(await canManageOffer(me, offer))) {
    throw new HttpError(403, "You cannot modify this offer");
  }
  return offer;
}

export async function getActiveAssignment(offerId: string, userId: string) {
  const [assignment] = await db
    .select()
    .from(schema.offerAssignments)
    .where(
      and(
        eq(schema.offerAssignments.offerId, offerId),
        eq(schema.offerAssignments.userId, userId),
        eq(schema.offerAssignments.active, true)
      )
    )
    .limit(1);
  return assignment ?? null;
}

/**
 * A link can only be created against an offer the caller can actually use:
 * owner/admin can use any visible offer; other roles need an active assignment.
 */
export async function assertOfferUsable(me: CurrentUser, offerId: string): Promise<Offer> {
  const offer = await assertOfferAccess(me, offerId);
  if (offer.status !== "active") throw new HttpError(400, "Offer is not active");
  if (me.role === "owner" || me.role === "admin") return offer;
  const assignment = await getActiveAssignment(offer.id, me.id);
  if (!assignment) throw new HttpError(403, "You are not assigned to this offer");
  return offer;
}

export async function assertCanAssignOffer(
  me: CurrentUser,
  offer: Offer,
  targetUserId: string
): Promise<void> {
  if (!can(me.role, "offers.assign")) throw new HttpError(403, "You cannot assign offers");
  if (!(await canAccessOffer(me, offer))) throw new HttpError(403, "Offer outside your scope");
  const ids = await subtreeIds(me.id);
  if (!ids.includes(targetUserId) || targetUserId === me.id) {
    throw new HttpError(403, "You can only assign offers to accounts below you");
  }
}

export async function canManageLink(me: CurrentUser, link: ShortLink): Promise<boolean> {
  if (me.role === "owner") return true;
  if (link.userId === me.id) return true;
  if (!can(me.role, "links.edit")) return false;
  const ids = await subtreeIds(me.id);
  return ids.includes(link.userId);
}

export async function assertLinkManageable(me: CurrentUser, linkId: string): Promise<ShortLink> {
  const [link] = await db.select().from(schema.shortLinks).where(eq(schema.shortLinks.id, linkId)).limit(1);
  if (!link) throw new HttpError(404, "Short link not found");
  if (!(await canManageLink(me, link))) throw new HttpError(403, "You cannot modify this link");
  return link;
}

export async function canAccessTicket(me: CurrentUser, ticket: Ticket): Promise<boolean> {
  if (me.role === "owner") return true;
  if (ticket.userId === me.id || ticket.assignedToId === me.id) return true;
  if (!can(me.role, "support.viewAll")) return false;
  const ids = await subtreeIds(me.id);
  return ids.includes(ticket.userId);
}

export async function assertTicketAccess(me: CurrentUser, ticketId: string): Promise<Ticket> {
  const [ticket] = await db
    .select()
    .from(schema.supportTickets)
    .where(eq(schema.supportTickets.id, ticketId))
    .limit(1);
  if (!ticket) throw new HttpError(404, "Ticket not found");
  if (!(await canAccessTicket(me, ticket))) throw new HttpError(403, "You cannot access this ticket");
  return ticket;
}
