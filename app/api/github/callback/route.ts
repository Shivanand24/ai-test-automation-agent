import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedClerkUserId } from "@/lib/auth";
import { resolveGithubRedirectUri } from "@/lib/github";

export async function GET(req: NextRequest) {
    const clerkUserId = await getAuthenticatedClerkUserId();
    if (!clerkUserId) {
        return NextResponse.redirect(new URL("/sign-in", req.url));
    }

    const code = req.nextUrl.searchParams.get("code");
    const state = req.nextUrl.searchParams.get("state");
    const cookieStore = await cookies();
    const expectedState = cookieStore.get("gh_oauth_state")?.value;

    if (!state || !expectedState || state !== expectedState) {
        return NextResponse.redirect(
            new URL("/workspace?error=invalid_state", req.url)
        );
    }

    if (!code) {
        return NextResponse.redirect(
            new URL("/workspace?error=missing_code", req.url)
        );
    }

    const redirectUri = resolveGithubRedirectUri(req);

    const res = await fetch(
        "https://github.com/login/oauth/access_token",
        {
            method: "POST",
            headers: {
                "content-type": "application/json",
                Accept: "application/json",
            },
            body: JSON.stringify({
                client_id: process.env.GITHUB_CLIENT_ID!.trim(),
                client_secret: process.env.GITHUB_CLIENT_SECRET!.trim(),
                code,
                redirect_uri: redirectUri,
            }),
        }
    );

    if (!res.ok) {
        return NextResponse.redirect(
            new URL("/workspace?error=token_exchange_failed", req.url)
        );
    }

    const data = (await res.json()) as {
        access_token?: string;
        error?: string;
        error_description?: string;
    };
    const token = data.access_token;

    if (!token) {
        console.error("GitHub OAuth token exchange failed:", data);
        const reason = data.error_description || data.error || "GitHub did not return an access token";
        const errUrl = new URL("/workspace", req.url);
        errUrl.searchParams.set("error", "token_exchange_failed");
        errUrl.searchParams.set("reason", reason);
        return NextResponse.redirect(errUrl);
    }

    const response = NextResponse.redirect(
        new URL("/workspace?addRepo=1", req.url)
    );

    response.cookies.delete("gh_oauth_state");

    // Store token in HTTP-only cookie
    response.cookies.set("gh_token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 30, // 30 days
        path: "/",
        sameSite: "lax",
    });

    return response;
}
