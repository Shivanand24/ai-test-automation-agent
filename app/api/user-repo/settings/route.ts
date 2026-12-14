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

        const { repoId, id, targetDomain, globalInstruction } = await req.json();

        const targetId = id || repoId;
        if (!targetId) {
            return NextResponse.json({ error: "repoId or id is required" }, { status: 400 });
        }

        const parsedTargetId = Number(targetId);
        if (!Number.isFinite(parsedTargetId)) {
            return NextResponse.json({ error: "Valid numeric repoId or id is required" }, { status: 400 });
        }

        const idFilter = id
            ? eq(userrepositories.id, parsedTargetId)
            : eq(userrepositories.repoId, parsedTargetId);

        const result = await db
            .update(userrepositories)
            .set({
                targetDomain: targetDomain,
                globalInstruction: globalInstruction,
            })
            .where(and(idFilter, eq(userrepositories.userId, dbUser.id)))
            .returning();

        if (result.length === 0) {
            return NextResponse.json({ error: "Repository not found" }, { status: 404 });
        }

        return NextResponse.json(result);
    } catch (error: unknown) {
        console.error("Error in POST /api/user-repo/settings:", error);
        const message = error instanceof Error ? error.message : "Failed to update settings";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
