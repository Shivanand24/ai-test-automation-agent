import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAuthenticatedClerkUserId } from "@/lib/auth";

export async function GET() {
    const clerkUserId = await getAuthenticatedClerkUserId();
    if (!clerkUserId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const cookieStore = await cookies();
    const token = cookieStore.get("gh_token")?.value;

    return NextResponse.json({ connected: Boolean(token) });
}
