import { clerkClient } from "@clerk/express";

export interface Profile {
  name: string;
  email: string;
}

const PAGE = 100; // most users Clerk returns at once
const MAX_AGE_MS = 10 * 60 * 1000;
const cache = new Map<string, { profile: Profile; at: number }>();

/**
 * Names and emails from Clerk, by Clerk id. If Clerk is unreachable the
 * missing people are left out, so pages still load without their names.
 */
export async function getProfiles(clerkIds: (string | null)[]) {
  const ids = [...new Set(clerkIds.filter((id): id is string => !!id))];
  const stale = ids.filter((id) => Date.now() - (cache.get(id)?.at ?? 0) > MAX_AGE_MS);

  try {
    for (let i = 0; i < stale.length; i += PAGE) {
      const { data } = await clerkClient.users.getUserList({ userId: stale.slice(i, i + PAGE), limit: PAGE });
      for (const u of data) {
        cache.set(u.id, {
          at: Date.now(),
          profile: {
            name: [u.firstName, u.lastName].filter(Boolean).join(" ") || u.username || "",
            email: u.primaryEmailAddress?.emailAddress || "",
          },
        });
      }
    }
  } catch (err) {
    console.error("Could not load profiles from Clerk:", err);
  }

  return new Map(ids.flatMap((id) => (cache.has(id) ? [[id, cache.get(id)!.profile] as const] : [])));
}

/**
 * Replaces author_clerk_id with author_name on each row. Names are only
 * given to signed-in viewers, and never fall back to an email address.
 */
export async function withAuthorNames(rows: any[], viewerId: string | null) {
  const profiles = viewerId ? await getProfiles(rows.map((r) => r.author_clerk_id)) : new Map<string, Profile>();
  return rows.map(({ author_clerk_id, ...row }) => ({
    ...row,
    author_name: profiles.get(author_clerk_id)?.name || null,
  }));
}
