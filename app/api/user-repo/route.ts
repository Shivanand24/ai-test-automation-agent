import { db } from "@/db";
import { userrepositories } from "@/db/schema";
import { getAuthenticatedDbUser } from "@/lib/auth";
import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
    try {
        const dbUser = await getAuthenticatedDbUser();
        if (!dbUser) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const {
            repoId,
            name,
            full_name,
            private_,
            html_url,
            description,
            language,
            owner,
        } = await req.json();

        const parsedRepoId = Number(repoId);
        if (!repoId || !Number.isFinite(parsedRepoId)) {
            return NextResponse.json({ error: "Valid Repo ID is required" }, { status: 400 });
        }

        const existing = await db
            .select()
            .from(userrepositories)
            .where(
                and(
                    eq(userrepositories.userId, dbUser.id),
                    eq(userrepositories.repoId, parsedRepoId)
                )
            )
            .limit(1);

        if (existing.length > 0) {
            return NextResponse.json(existing[0]);
        }

        const result = await db.insert(userrepositories).values({
            repoId: parsedRepoId,
            userId: dbUser.id,
            name: name || "",
            fullName: full_name || "",
            private: private_ ? 1 : 0,
            htmlUrl: html_url || "",
            description: description || "",
            language: language || "",
            owner: owner || "",
        }).returning();

        return NextResponse.json(result[0]);
    } catch (error: unknown) {
        console.error("Error in POST /api/user-repo:", error);
        const message = error instanceof Error ? error.message : "Failed to save repository";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function GET() {
    try {
        const dbUser = await getAuthenticatedDbUser();
        if (!dbUser) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const result = await db.select().from(userrepositories).where(
            eq(userrepositories.userId, dbUser.id)
        );

        return NextResponse.json(result);
    } catch (error: unknown) {
        console.error("Error in GET /api/user-repo:", error);
        return NextResponse.json([], { status: 200 });
    }
}
