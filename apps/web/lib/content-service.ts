import "server-only";
import { createHmac } from "node:crypto";
import { prisma, type Prisma } from "@repo/db";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { isOrganizer } from "./roles";
import {
  CONTENT_KINDS,
  DEFAULT_ITEMS,
  DEFAULT_PAGES,
  validateItem,
  validatePage,
  type ContentData,
  type ContentItemJson,
  type ContentKindKey,
  type PageContent,
  type PageSlug,
} from "./site-content";

// Reads and writes for the editable public-site content (F-16). Every write checks that the
// actor is an organizer itself, so API routes and server actions share the same rules.
// Public pages read through a cache tagged CONTENT_TAG; every write clears it (publishContent() in
// lib/content-api.ts, run() in app/admin/content/actions.ts), so a saved change is live immediately.

export const CONTENT_TAG = "site-content";
// A safety net if a write is ever made without clearing the tag (e.g. by hand in the database).
const CACHE_SECONDS = 3600;

type Actor = { id: string; staffRole?: unknown; isAdmin?: unknown; isSuperAdmin?: unknown };

export type ContentResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; message: string; errors?: Record<string, string> };

const fail = (status: number, message: string, errors?: Record<string, string>): ContentResult<never> => ({
  ok: false,
  status,
  message,
  ...(errors ? { errors } : {}),
});

type Row = { id: string; kind: string; position: number; data: Prisma.JsonValue; updatedAt: Date };

function itemJson<K extends ContentKindKey>(kind: K, row: Row): ContentItemJson<K> {
  return {
    id: row.id,
    kind,
    position: row.position,
    data: row.data as ContentData[K],
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Every stored item of a kind, in display order. */
export async function listItems<K extends ContentKindKey>(kind: K): Promise<ContentItemJson<K>[]> {
  const rows = await prisma.contentItem.findMany({
    where: { kind: CONTENT_KINDS[kind].db },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });
  return rows.map((row) => itemJson(kind, row));
}

// Only stored rows are cached, not the built-in copy, which can change with a deploy.
const cachedItems = unstable_cache((kind: ContentKindKey) => listItems(kind), ["site-content-items"], {
  tags: [CONTENT_TAG],
  revalidate: CACHE_SECONDS,
});

/**
 * What the public site shows for a kind: the stored items, or the built-in copy when there are
 * none yet. Cached until the next edit, and deduplicated within one request.
 */
export const getPublicItems = cache(async <K extends ContentKindKey>(kind: K): Promise<ContentData[K][]> => {
  const items = await cachedItems(kind);
  return items.length ? items.map((item) => item.data as ContentData[K]) : DEFAULT_ITEMS[kind];
});

export async function getItem(kind: ContentKindKey, id: string): Promise<ContentResult<ContentItemJson>> {
  const row = await prisma.contentItem.findFirst({ where: { id, kind: CONTENT_KINDS[kind].db } });
  return row ? { ok: true, data: itemJson(kind, row) } : fail(404, "No item with that ID.");
}

export async function createItem(
  actor: Actor,
  kind: ContentKindKey,
  input: Record<string, unknown>,
): Promise<ContentResult<ContentItemJson>> {
  if (!isOrganizer(actor)) return fail(403, "Only organizers can edit site content.");
  const result = validateItem(kind, input);
  if (!result.ok) return fail(400, "Fix the highlighted fields.", result.errors);
  const last = await prisma.contentItem.findFirst({
    where: { kind: CONTENT_KINDS[kind].db },
    orderBy: { position: "desc" },
    select: { position: true },
  });
  const row = await prisma.contentItem.create({
    data: {
      kind: CONTENT_KINDS[kind].db,
      position: (last?.position ?? -1) + 1,
      data: result.data as Prisma.InputJsonObject,
      updatedById: actor.id,
    },
  });
  return { ok: true, data: itemJson(kind, row) };
}

/** Replaces an item's data. Fields left out of `input` keep their current value. */
export async function updateItem(
  actor: Actor,
  kind: ContentKindKey,
  id: string,
  input: Record<string, unknown>,
): Promise<ContentResult<ContentItemJson>> {
  if (!isOrganizer(actor)) return fail(403, "Only organizers can edit site content.");
  const current = await getItem(kind, id);
  if (!current.ok) return current;
  const merged = { ...(current.data.data as Record<string, unknown>), ...input };
  const result = validateItem(kind, merged);
  if (!result.ok) return fail(400, "Fix the highlighted fields.", result.errors);
  const row = await prisma.contentItem.update({
    where: { id },
    data: { data: result.data as Prisma.InputJsonObject, updatedById: actor.id },
  });
  return { ok: true, data: itemJson(kind, row) };
}

export async function deleteItem(
  actor: Actor,
  kind: ContentKindKey,
  id: string,
): Promise<ContentResult<{ deleted: true }>> {
  if (!isOrganizer(actor)) return fail(403, "Only organizers can edit site content.");
  const { count } = await prisma.contentItem.deleteMany({ where: { id, kind: CONTENT_KINDS[kind].db } });
  return count ? { ok: true, data: { deleted: true } } : fail(404, "No item with that ID.");
}

/** Sets the display order. `ids` must list every item of the kind exactly once. */
export async function reorderItems(
  actor: Actor,
  kind: ContentKindKey,
  ids: unknown,
): Promise<ContentResult<ContentItemJson[]>> {
  if (!isOrganizer(actor)) return fail(403, "Only organizers can edit site content.");
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string")) {
    return fail(400, "ids must be an array of item IDs.");
  }
  const existing = await listItems(kind);
  const known = new Set(existing.map((item) => item.id));
  if (ids.length !== known.size || new Set(ids).size !== ids.length || !ids.every((id) => known.has(id))) {
    return fail(400, "ids must list every item of this kind exactly once.");
  }
  await prisma.$transaction(
    (ids as string[]).map((id, position) => prisma.contentItem.update({ where: { id }, data: { position } })),
  );
  return { ok: true, data: await listItems(kind) };
}

/** Copies the built-in copy into the database so organizers can edit it. Only when the kind is empty. */
export async function importDefaults(
  actor: Actor,
  kind: ContentKindKey,
): Promise<ContentResult<ContentItemJson[]>> {
  if (!isOrganizer(actor)) return fail(403, "Only organizers can edit site content.");
  const defaults = DEFAULT_ITEMS[kind];
  if (!defaults.length) return fail(400, "There is no built-in copy for this section.");
  const count = await prisma.contentItem.count({ where: { kind: CONTENT_KINDS[kind].db } });
  if (count) return fail(409, "This section already has items.");
  await prisma.contentItem.createMany({
    data: defaults.map((data, position) => ({
      kind: CONTENT_KINDS[kind].db,
      position,
      data: data as Prisma.InputJsonObject,
      updatedById: actor.id,
    })),
  });
  return { ok: true, data: await listItems(kind) };
}

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

async function storedPage(slug: PageSlug): Promise<PageContent | null> {
  const row = await prisma.contentPage.findUnique({ where: { slug } });
  if (!row) return null;
  return {
    slug,
    title: row.title,
    description: row.description,
    body: row.body,
    updatedAt: row.updatedAt.toISOString(),
  };
}

const builtInPage = (slug: PageSlug): PageContent => ({ slug, ...DEFAULT_PAGES[slug], updatedAt: null });

/** A page as stored, or its built-in copy (updatedAt null) if it was never saved. For the console and API. */
export const getPage = async (slug: PageSlug) => (await storedPage(slug)) ?? builtInPage(slug);

const cachedPage = unstable_cache(storedPage, ["site-content-page"], {
  tags: [CONTENT_TAG],
  revalidate: CACHE_SECONDS,
});

/** The same for the public site: cached until the next edit. */
export const getPublicPage = cache(async (slug: PageSlug) => (await cachedPage(slug)) ?? builtInPage(slug));

export async function savePage(
  actor: Actor,
  slug: PageSlug,
  input: Record<string, unknown>,
): Promise<ContentResult<PageContent>> {
  if (!isOrganizer(actor)) return fail(403, "Only organizers can edit site content.");
  const current = await getPage(slug);
  const result = validatePage({ title: current.title, description: current.description, body: current.body, ...input });
  if (!result.ok) return fail(400, "Fix the highlighted fields.", result.errors);
  const row = await prisma.contentPage.upsert({
    where: { slug },
    create: { slug, ...result.data, updatedById: actor.id },
    update: { ...result.data, updatedById: actor.id },
  });
  return { ok: true, data: { slug, ...result.data, updatedAt: row.updatedAt.toISOString() } };
}

/** Deletes the stored page so the built-in copy shows again. */
export async function resetPage(actor: Actor, slug: PageSlug): Promise<ContentResult<PageContent>> {
  if (!isOrganizer(actor)) return fail(403, "Only organizers can edit site content.");
  await prisma.contentPage.deleteMany({ where: { slug } });
  return { ok: true, data: builtInPage(slug) };
}

// ---------------------------------------------------------------------------
// Sponsor inquiries ("Become a sponsor" on /sponsors)
// ---------------------------------------------------------------------------

const INQUIRY_LIMITS = { name: 100, email: 254, organization: 120, message: 2000 };

const INQUIRY_WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_EMAIL = 3;
// Higher than per email: a whole campus can share one address.
const MAX_PER_IP = 10;

/** The sender's address as the proxy in front of the app reports it (Vercel overwrites these headers). */
function clientIp(headers: Headers) {
  return headers.get("x-real-ip")?.trim() || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}

/** Keyed, so stored hashes can't be turned back into addresses by trying them all. */
const hashIp = (ip: string) =>
  createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "").update(`sponsor-inquiry:${ip}`).digest("hex");

/** `headers`: the request's, for the per-IP limit. */
export async function createSponsorInquiry(
  input: Record<string, unknown>,
  headers: Headers,
): Promise<ContentResult<{ id: string }>> {
  const errors: Record<string, string> = {};
  const text = (name: keyof typeof INQUIRY_LIMITS, label: string) => {
    const raw = input[name];
    const value = typeof raw === "string" ? raw.trim() : "";
    if (!value) errors[name] = `${label} is required.`;
    else if (value.length > INQUIRY_LIMITS[name]) errors[name] = `${label} is too long.`;
    return value;
  };
  const data = {
    name: text("name", "Your name"),
    email: text("email", "Email"),
    organization: text("organization", "Organization"),
    message: text("message", "Message"),
  };
  if (data.email && !errors.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    errors.email = "Enter a valid email address.";
  }
  if (Object.keys(errors).length) return fail(400, "Fix the highlighted fields.", errors);
  // A burst from one address is almost certainly a double submit or a bot.
  const ip = clientIp(headers);
  const ipHash = ip ? hashIp(ip) : null;
  const createdAt = { gt: new Date(Date.now() - INQUIRY_WINDOW_MS) };
  const [fromEmail, fromIp] = await Promise.all([
    prisma.sponsorInquiry.count({
      where: { email: { equals: data.email, mode: "insensitive" }, createdAt },
    }),
    ipHash ? prisma.sponsorInquiry.count({ where: { ipHash, createdAt } }) : 0,
  ]);
  if (fromIp >= MAX_PER_IP) return fail(429, "Too many messages from your network. Try again in a few minutes.");
  if (fromEmail >= MAX_PER_EMAIL) return fail(429, "We already have your message. We'll be in touch soon.");
  const row = await prisma.sponsorInquiry.create({ data: { ...data, ipHash }, select: { id: true } });
  return { ok: true, data: row };
}

export async function listSponsorInquiries(actor: Actor) {
  if (!isOrganizer(actor)) return fail(403, "Only organizers can see sponsor inquiries.");
  const rows = await prisma.sponsorInquiry.findMany({
    select: { id: true, name: true, email: true, organization: true, message: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return { ok: true as const, data: rows };
}
