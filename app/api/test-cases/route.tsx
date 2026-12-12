import { db } from "@/db";
import { TestCasesTable } from "@/db/schema";
import { getAuthenticatedDbUser } from "@/lib/auth";
import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
    try {
        const dbUser = await getAuthenticatedDbUser();
        if (!dbUser) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const searchParams = new URL(req.url).searchParams;
        const repoId = searchParams.get("repoId");

        if (!repoId) {
            return NextResponse.json(
                { error: "repoId is required" },
                { status: 400 }
            );
        }

        const result = await db
            .select()
            .from(TestCasesTable)
            .where(
                and(
                    eq(TestCasesTable.repoId, String(repoId)),
                    eq(TestCasesTable.userId, String(dbUser.id))
                )
            );

        return NextResponse.json(result);
    } catch (error: unknown) {
        console.error("Error fetching test cases:", error);
        return NextResponse.json([], { status: 200 });
    }
}
