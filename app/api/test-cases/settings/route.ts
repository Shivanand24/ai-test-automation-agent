import { db } from "@/db";
import { TestCasesTable } from "@/db/schema";
import { getAuthenticatedDbUser } from "@/lib/auth";
import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
    try {
        const dbUser = await getAuthenticatedDbUser();
        if (!dbUser) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const body = await req.json();

        // Support both nested testCase object or top-level properties
        const testCaseData = body.testCase || body;
        const testCaseId = body.testCaseId || body.id || testCaseData.id;

        if (!testCaseId || !Number.isFinite(Number(testCaseId))) {
            return NextResponse.json({ error: "Valid testCaseId is required" }, { status: 400 });
        }

        const updateData: Partial<typeof TestCasesTable.$inferInsert> = {};
        if (testCaseData.title !== undefined) updateData.title = testCaseData.title;
        if (testCaseData.description !== undefined) updateData.description = testCaseData.description;
        if (testCaseData.targetRoute !== undefined) updateData.targetRoute = testCaseData.targetRoute;
        if (testCaseData.expectedResult !== undefined) updateData.expectedResult = testCaseData.expectedResult;
        if (testCaseData.repoId !== undefined) updateData.repoId = String(testCaseData.repoId);
        if (testCaseData.targetDomain !== undefined) updateData.targetDomain = testCaseData.targetDomain;

        // Clear cached script when test specification changes so next run stays synchronized
        if (
            testCaseData.title !== undefined ||
            testCaseData.description !== undefined ||
            testCaseData.targetRoute !== undefined ||
            testCaseData.expectedResult !== undefined
        ) {
            updateData.browserbaseScript = null;
            updateData.status = "generated";
        }

        const result = await db
            .update(TestCasesTable)
            .set(updateData)
            .where(
                and(
                    eq(TestCasesTable.id, Number(testCaseId)),
                    eq(TestCasesTable.userId, String(dbUser.id))
                )
            )
            .returning();

        if (result.length === 0) {
            return NextResponse.json({ error: "Test case not found" }, { status: 404 });
        }

        return NextResponse.json(result);
    } catch (error: unknown) {
        console.error("Error updating test case settings:", error);
        const message = error instanceof Error ? error.message : "Failed to update test case settings";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
