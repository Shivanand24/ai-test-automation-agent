import type { NextRequest } from "next/server";

export type RepoFileContent = {
    path: string;
    content: string;
};

/**
 * Resolves the GitHub OAuth callback URI matching the current request origin.
 */
export function resolveGithubRedirectUri(req: NextRequest): string {
    const requestOrigin = req.nextUrl.origin;
    const envRedirectUri = process.env.GITHUB_REDIRECT_URI?.trim();

    if (!envRedirectUri) {
        return `${requestOrigin}/api/github/callback`;
    }

    const isLocalRequest =
        requestOrigin.includes("localhost") || requestOrigin.includes("127.0.0.1");
    const envIsLocal =
        envRedirectUri.includes("localhost") || envRedirectUri.includes("127.0.0.1");

    return isLocalRequest === envIsLocal
        ? envRedirectUri
        : `${requestOrigin}/api/github/callback`;
}

/**
 * Fetches and decodes a file from GitHub Contents API, truncated to maxChars.
 */
export async function readGithubFile({
    owner,
    repo,
    path,
    branch,
    githubToken,
    maxChars = 1500,
}: {
    owner: string;
    repo: string;
    path: string;
    branch: string;
    githubToken?: string;
    maxChars?: number;
}): Promise<RepoFileContent | null> {
    const encodedPath = path.split("/").map(encodeURIComponent).join("/");
    const headers: Record<string, string> = {
        Accept: "application/vnd.github+json",
    };
    if (githubToken) {
        headers.Authorization = `Bearer ${githubToken}`;
    }
    let res = await fetch(
        `https://api.github.com/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`,
        {
            headers,
        }
    );

    // If stored token is expired/revoked, fall back to unauthenticated fetch for public repos
    if (res.status === 401 && githubToken) {
        res = await fetch(
            `https://api.github.com/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`,
            {
                headers: { Accept: "application/vnd.github+json" },
            }
        );
    }

    if (!res.ok) {
        return null;
    }

    const data = (await res.json()) as { content?: string };

    if (!data.content) {
        return null;
    }

    const decodedContent = Buffer.from(data.content, "base64").toString("utf-8");

    return {
        path,
        content: decodedContent.slice(0, maxChars),
    };
}
