import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedClerkUserId } from "@/lib/auth";
import { resolveGithubRedirectUri } from "@/lib/github";

export async function GET(req: NextRequest) {
    const clerkUserId = await getAuthenticatedClerkUserId();
    if (!clerkUserId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const clientId = process.env.GITHUB_CLIENT_ID?.trim();

    if (!clientId) {
        return NextResponse.json(
            { error: "GitHub OAuth Environment variable (GITHUB_CLIENT_ID) is missing." },
            { status: 500 }
        );
    }

    const redirectUri = resolveGithubRedirectUri(req);

    const state = crypto.randomUUID();
    const cookieStore = await cookies();
    cookieStore.set("gh_oauth_state", state, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 10,
        path: "/",
        sameSite: "lax",
    });

    const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        scope: "repo read:user",
        state,
    });

    return NextResponse.redirect(`https://github.com/login/oauth/authorize?${params}`);
}
