import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { and, eq, sql } from "drizzle-orm";
import { createGroqCompletion } from "@/lib/groq";
import { db } from "@/db";
import { TestCasesTable, userrepositories, users } from "@/db/schema";
import { getAuthenticatedDbUser } from "@/lib/auth";
import { readGithubFile, type RepoFileContent } from "@/lib/github";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const ALLOWED_EXTENSIONS = [
    ".js",
    ".jsx",
    ".ts",
    ".tsx",
    ".json",
    ".md",
    ".html",
    ".css",
    ".py",
    ".vue",
    ".svelte",
];

const IMPORTANT_FILES = [
    "package.json",
    "next.config",
    "middleware",
    "proxy.ts",
    "app/",
    "pages/",
    "components/",
    "src/",
    "lib/",
    "utils/",
    "actions/",
    "api/",
    "server/",
];

const IGNORED_SEGMENTS = new Set([
    "node_modules",
    ".next",
    "dist",
    "build",
    ".git",
    "coverage",
    "public",
    "package-lock.json",
    "yarn.lock",
    "pnpm-lock.yaml",
]);

const IGNORED_EXTENSIONS = [
    ".png",
    ".jpg",
    ".jpeg",
    ".svg",
    ".webp",
    ".mp4",
    ".mov",
];

type TreeBlob = {
    path: string;
    type?: string;
};

type GeneratedTestCase = {
    title?: string;
    description?: string;
    type?: string;
    priority?: string;
    targetRoute?: string;
    targetFiles?: unknown;
    expectedResult?: string;
    targetDomain?: string;
};

class GithubAuthError extends Error {
    status: number;
    constructor(message: string, status: number) {
        super(message);
        this.status = status;
    }
}

function buildGithubHeaders(githubToken?: string): Record<string, string> {
    const headers: Record<string, string> = {
        Accept: "application/vnd.github+json",
    };
    if (githubToken) {
        headers.Authorization = `Bearer ${githubToken}`;
    }
    return headers;
}

function isIgnoredPath(path: string) {
    const segments = path.split("/");
    if (segments.some((segment) => IGNORED_SEGMENTS.has(segment))) {
        return true;
    }
    const lower = path.toLowerCase();
    return IGNORED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function isUsefulFile(path: string) {
    if (isIgnoredPath(path)) return false;
    return ALLOWED_EXTENSIONS.some((ext) => path.endsWith(ext));
}

function getFilePriority(path: string) {
    const idx = IMPORTANT_FILES.findIndex((prefix) => path.includes(prefix));
    return idx === -1 ? IMPORTANT_FILES.length : idx;
}

async function fetchRepoContentsRecursively(
    owner: string,
    repo: string,
    githubToken?: string,
    dirPath: string = "",
    depth: number = 0
): Promise<TreeBlob[]> {
    if (depth > 3) return [];
    try {
        const url = `https://api.github.com/repos/${owner}/${repo}/contents/${dirPath}`;
        const res = await fetch(url, {
            headers: buildGithubHeaders(githubToken),
            cache: "no-store",
        });
        if (!res.ok) return [];
        const items: unknown = await res.json();
        if (!Array.isArray(items)) return [];

        let results: TreeBlob[] = [];
        for (const item of items as Array<{ type?: string; path?: string }>) {
            if (item.type === "file" && item.path) {
                results.push({ path: item.path });
            } else if (item.type === "dir" && item.path && !isIgnoredPath(item.path)) {
                const subFiles = await fetchRepoContentsRecursively(
                    owner,
                    repo,
                    githubToken,
                    item.path,
                    depth + 1
                );
                results = results.concat(subFiles);
            }
        }
        return results;
    } catch {
        return [];
    }
}

async function getRepoTree({
    owner,
    repo,
    branch,
    githubToken,
}: {
    owner: string;
    repo: string;
    branch: string;
    githubToken?: string;
}): Promise<{ files: TreeBlob[]; resolvedBranch: string }> {
    let targetBranch = branch;
    let activeToken = githubToken;

    // Fetch repository metadata to ensure we have the correct default branch
    let repoInfoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
        headers: buildGithubHeaders(activeToken),
        cache: "no-store",
    });

    // If token is invalid/expired, try unauthenticated for public repos
    if (repoInfoRes.status === 401 && activeToken) {
        activeToken = undefined;
        const publicRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
            headers: buildGithubHeaders(undefined),
            cache: "no-store",
        });
        if (publicRes.status === 401 || publicRes.status === 404) {
            throw new GithubAuthError(
                "GitHub authentication token is missing or expired. Please reconnect GitHub.",
                401
            );
        }
        repoInfoRes = publicRes;
    } else if (repoInfoRes.status === 401) {
        throw new GithubAuthError(
            "GitHub authentication token is missing or expired. Please reconnect GitHub.",
            401
        );
    } else if (repoInfoRes.status === 403) {
        throw new GithubAuthError(
            "GitHub API rate limit exceeded. Please connect your GitHub account to increase limits.",
            403
        );
    } else if (repoInfoRes.status === 404 && !activeToken) {
        throw new GithubAuthError(
            "Repository not found or is private. Please connect your GitHub account first.",
            401
        );
    }

    if (repoInfoRes.ok) {
        const repoInfo = (await repoInfoRes.json()) as { default_branch?: string };
        targetBranch = repoInfo.default_branch || branch;
    }

    let res = await fetch(
        `https://api.github.com/repos/${owner}/${repo}/git/trees/${targetBranch}?recursive=1`,
        {
            headers: buildGithubHeaders(activeToken),
            cache: "no-store",
        }
    );

    if (!res.ok) {
        // Fallback to default branch (HEAD) if specified branch fails
        res = await fetch(
            `https://api.github.com/repos/${owner}/${repo}/git/trees/HEAD?recursive=1`,
            {
                headers: buildGithubHeaders(activeToken),
                cache: "no-store",
            }
        );
    }

    let blobs: TreeBlob[] = [];

    if (res.ok) {
        const data = (await res.json()) as { tree?: TreeBlob[] };
        blobs = (data.tree || []).filter((item) => item.type === "blob");
    }

    // Fallback: If Git Trees API failed or returned empty, try fetching repo contents directly
    if (blobs.length === 0) {
        console.log(`Git Trees API returned empty/failed for ${owner}/${repo}. Trying /contents API fallback...`);
        blobs = await fetchRepoContentsRecursively(owner, repo, activeToken);
    }

    if (blobs.length === 0) {
        throw new Error(
            `This GitHub repository (${owner}/${repo}) appears empty or accessible code files could not be found. Please push code files to GitHub.`
        );
    }

    let usefulFiles = blobs.filter((item) => isUsefulFile(item.path));

    // Fallback to any non-ignored file if extension filter yields no matches
    if (usefulFiles.length === 0) {
        usefulFiles = blobs.filter((item) => !isIgnoredPath(item.path));
    }

    usefulFiles.sort((a, b) => getFilePriority(a.path) - getFilePriority(b.path));

    return {
        files: usefulFiles.slice(0, 10),
        resolvedBranch: targetBranch,
    };
}

export async function POST(req: NextRequest) {
    try {
        const dbUser = await getAuthenticatedDbUser();
        if (!dbUser) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        if (dbUser.credits <= 0) {
            return NextResponse.json(
                { error: "Insufficient credits. Please upgrade your plan to generate more test cases." },
                { status: 402 }
            );
        }

        const body = await req.json();

        const {
            repoId,
            owner,
            repo,
            branch = "main",
            githubToken: bodyToken,
        } = body;

        const cookieStore = await cookies();
        const githubToken = bodyToken || cookieStore.get("gh_token")?.value;

        if (!owner || !repo) {
            return NextResponse.json(
                {
                    error: "owner and repo are required",
                },
                { status: 400 }
            );
        }

        // Look up configured targetDomain & privacy for this user's repository if available
        let configuredTargetDomain = "http://localhost:3000/";
        let isPrivateRepo = false;
        const parsedRepoId = Number(repoId);
        if (Number.isFinite(parsedRepoId)) {
            const [repoSettings] = await db
                .select()
                .from(userrepositories)
                .where(
                    and(
                        eq(userrepositories.userId, dbUser.id),
                        eq(userrepositories.repoId, parsedRepoId)
                    )
                )
                .limit(1);
            if (repoSettings?.targetDomain) {
                configuredTargetDomain = repoSettings.targetDomain;
            }
            if (repoSettings?.private === 1) {
                isPrivateRepo = true;
            }
        }

        if (isPrivateRepo && !githubToken) {
            return NextResponse.json(
                {
                    error: "GitHub authentication token is missing or expired for this private repository. Please reconnect GitHub.",
                },
                { status: 401 }
            );
        }

        // 1. Get repo tree (works unauthenticated for public repos)
        const { files: repoFiles, resolvedBranch } = await getRepoTree({
            owner,
            repo,
            branch,
            githubToken,
        });

        // 2. Read useful files
        const fileContents = await Promise.all(
            repoFiles.map((file) =>
                readGithubFile({
                    owner,
                    repo,
                    branch: resolvedBranch,
                    path: file.path,
                    githubToken,
                    maxChars: 1500,
                })
            )
        );

        const validFiles = fileContents.filter((f): f is RepoFileContent => f !== null);

        if (validFiles.length === 0) {
            return NextResponse.json(
                {
                    error: "No useful source files found in this repository",
                },
                { status: 400 }
            );
        }

        // 3. Prepare repo context
        const repoContext = validFiles
            .map(
                (file) => `
File Path: ${file.path}

File Content:
${file.content}
`
            )
            .join("\n\n---------------------\n\n");

        // 4. Ask Groq
        const prompt = `
You are an expert QA automation engineer.

Analyze the GitHub repository source code and generate useful small test cases.

Your goal:
Generate test cases that can later be converted into Playwright / Browserbase automation scripts.

Repository:
Owner: ${owner}
Repo: ${repo}
Branch: ${resolvedBranch}

Repository File Context:

${repoContext}

Generate 8 test cases.

Each test case must include:
- title
- description
- type
- priority
- targetRoute
- targetFiles
- expectedResult

Important rules:
- Only use file paths that exist in the repository context.
- Do not invent files.
- Focus on browser-testable UI pages, user interactions, navigation, and visible UI flows (avoid backend-only unit tests or raw /api/* JSON parsing tests unless no UI routes exist).
- Keep descriptions short.
- Return valid JSON only, with a single root key "testCases" containing the array.
`;

        const response = await createGroqCompletion({
            response_format: {
                type: "json_object",
            },
            max_tokens: 4500,
            messages: [
                {
                    role: "system",
                    content:
                        "You are an expert QA automation engineer. Return ONLY valid JSON. Do not add explanations, markdown, or extra text.",
                },
                {
                    role: "user",
                    content: prompt,
                },
            ],
            temperature: 0.1,
        });

        const content = response.choices[0]?.message?.content || "";

        const start = content.indexOf("{");
        const end = content.lastIndexOf("}");

        if (start === -1 || end === -1) {
            return NextResponse.json(
                {
                    error: "Groq did not return JSON",
                    raw: content,
                },
                { status: 500 }
            );
        }

        const jsonString = content.slice(start, end + 1);

        let aiResult: { testCases?: unknown };

        try {
            aiResult = JSON.parse(jsonString) as { testCases?: unknown };
        } catch {
            return NextResponse.json(
                {
                    error: "Failed to parse Groq JSON",
                    raw: content,
                },
                { status: 500 }
            );
        }

        const testCases = Array.isArray(aiResult.testCases)
            ? (aiResult.testCases as GeneratedTestCase[])
            : [];

        if (!testCases.length) {
            return NextResponse.json(
                {
                    error: "Groq did not generate any test cases",
                },
                { status: 400 }
            );
        }

        // 5. Save test cases scoped to authenticated user
        const insertedTestCases = await db
            .insert(TestCasesTable)
            .values(
                testCases.map((testCase) => {
                    let parsedFiles: string[] = [];
                    if (Array.isArray(testCase.targetFiles)) {
                        parsedFiles = testCase.targetFiles.map(String);
                    } else if (typeof testCase.targetFiles === "string") {
                        try {
                            const parsed = JSON.parse(testCase.targetFiles);
                            if (Array.isArray(parsed)) {
                                parsedFiles = parsed.map(String);
                            }
                        } catch {
                            parsedFiles = [];
                        }
                    }

                    return {
                        userId: String(dbUser.id),
                        repoId: repoId ? String(repoId) : null,
                        repoName: repo,
                        repoOwner: owner,
                        branch: resolvedBranch,

                        title: testCase.title || "Untitled Test Case",
                        description: testCase.description || "Automated test scenario",
                        type: testCase.type || "functional",
                        priority: testCase.priority || "medium",

                        targetRoute: testCase.targetRoute || "/",
                        targetFiles: parsedFiles,
                        expectedResult: testCase.expectedResult || "",
                        targetDomain: testCase.targetDomain || configuredTargetDomain,

                        status: "generated",
                    };
                })
            )
            .returning();

        // Deduct 1 credit for generation
        const [updatedUser] = await db
            .update(users)
            .set({ credits: sql`GREATEST(${users.credits} - 1, 0)` })
            .where(eq(users.id, dbUser.id))
            .returning({ credits: users.credits });

        return NextResponse.json({
            success: true,
            message: "Test cases generated successfully",
            count: insertedTestCases.length,
            testCases: insertedTestCases,
            remainingCredits: updatedUser?.credits,
        });
    } catch (error: unknown) {
        if (error instanceof GithubAuthError) {
            const res = NextResponse.json(
                { success: false, error: error.message },
                { status: error.status }
            );
            if (error.status === 401) {
                res.cookies.delete("gh_token");
            }
            return res;
        }

        console.error("Generate test cases error:", error);

        let userErrorMessage = error instanceof Error ? error.message : "Failed to generate test cases";

        try {
            const parsed = JSON.parse(userErrorMessage) as { error?: { message?: string } };
            if (parsed?.error?.message) {
                userErrorMessage = parsed.error.message;
            }
        } catch {
            // Keep original error message if not JSON
        }

        if (userErrorMessage.includes("RESOURCE_EXHAUSTED") || userErrorMessage.includes("429")) {
            userErrorMessage = "Groq API rate limit reached. Please wait 30 seconds before trying again.";
        }

        return NextResponse.json(
            {
                success: false,
                error: userErrorMessage,
            },
            { status: 500 }
        );
    }
}
