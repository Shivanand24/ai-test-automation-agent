import { auth, currentUser } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, type User } from "@/db/schema";

/**
 * Returns the authenticated Clerk user ID, or null if not signed in.
 */
export async function getAuthenticatedClerkUserId(): Promise<string | null> {
    const { userId } = await auth();
    return userId ?? null;
}

/**
 * Resolves the signed-in Clerk user to their corresponding Postgres user row,
 * creating the row on first access if it does not yet exist.
 */
export async function getAuthenticatedDbUser(): Promise<User | null> {
    const clerkUser = await currentUser();
    if (!clerkUser) {
        return null;
    }

    const email =
        clerkUser.primaryEmailAddress?.emailAddress ||
        clerkUser.emailAddresses?.[0]?.emailAddress;

    if (!email) {
        return null;
    }

    const existing = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

    if (existing.length > 0) {
        return existing[0];
    }

    const [created] = await db
        .insert(users)
        .values({
            name: clerkUser.fullName ?? null,
            email,
        })
        .returning();

    return created ?? null;
}
