import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAuthenticatedClerkUserId } from "@/lib/auth";

type GitHubRepoResponse = {
    id: number;
    name: string;
    full_name: string;
    html_url: string;
    fork: boolean;
    language: string | null;
    private: boolean;
    created_at: string;
    updated_at: string;
    owner: {
        login: string;
        id: number;
    };
    description: string | null;
    default_branch: string;
    license: { name: string } | null;
};

export async function GET() {
    const clerkUserId = await getAuthenticatedClerkUserId();
    if (!clerkUserId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const cookieStore = await cookies();
    const token = cookieStore.get("gh_token")?.value;

    if (!token) {
        return NextResponse.json(
            { error: "Github token not found" },
            { status: 401 }
        );
    }

    const allRepos: GitHubRepoResponse[] = [];
    let page = 1;

    while (true) {
        const res = await fetch(
            `https://api.github.com/user/repos?per_page=100&page=${page}`,
            {
                headers: {
                    Authorization: `Bearer ${token}`,
                    Accept: "application/vnd.github+json",
                },
            }
        );

        if (!res.ok) {
            const errorBody = await res.json().catch(() => ({}));
            const errorRes = NextResponse.json(
                { error: errorBody?.message || "Failed to fetch GitHub repositories" },
                { status: res.status }
            );
            if (res.status === 401) {
                errorRes.cookies.delete("gh_token");
            }
            return errorRes;
        }

        const repos: unknown = await res.json();

        if (!Array.isArray(repos) || repos.length === 0) {
            break;
        }

        allRepos.push(...(repos as GitHubRepoResponse[]));

        if (repos.length < 100) {
            break;
        }
        page++;
    }

    return NextResponse.json(allRepos.map((r) => ({
        id: r.id,
        name: r.name,
        full_name: r.full_name,
        url: r.html_url,
        fork: r.fork,
        language: r.language,
        private: r.private,
        created_at: r.created_at,
        updated_at: r.updated_at,
        owner: r.owner.login,
        owner_id: r.owner.id,
        description: r.description,
        default_branch: r.default_branch,
        license: r.license?.name || "No license",
    })));
}
