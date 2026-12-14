import vm from "node:vm";
import { NextRequest, NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { Browserbase } from "@browserbasehq/sdk";
import { chromium, type Browser, type ConsoleMessage, type Page } from "playwright-core";
import { db } from "@/db";
import { TestCasesTable, userrepositories, users } from "@/db/schema";
import { createGroqCompletion } from "@/lib/groq";
import { getAuthenticatedDbUser } from "@/lib/auth";
import { readGithubFile, type RepoFileContent } from "@/lib/github";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const bb = new Browserbase({
    apiKey: process.env.BROWSERBASE_API_KEY,
});

const DISALLOWED_SCRIPT_PATTERNS = [
    /\bprocess\s*\.\s*(?:env|exit|mainModule|binding|dlopen|kill)\b/,
    /\brequire\s*\(/,
    /\bglobalThis\b/,
    /\bchild_process\b/,
    /\bconstructor\s*\.\s*constructor\b/,
    /\b__proto__\b/,
    /\bimport\s*\(/,
];

function formatLogArgs(args: unknown[]) {
    return args
        .map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a)))
        .join(" ");
}

function buildTargetUrl(baseUrl: string, targetRoute?: string | null) {
    const cleanBase = baseUrl.replace(/\/+$/, "");
    if (!targetRoute) return cleanBase;
    const cleanRoute = targetRoute.startsWith("/") ? targetRoute : `/${targetRoute}`;
    return `${cleanBase}${cleanRoute}`;
}

async function runPlaywrightScriptInSandbox(
    scriptText: string,
    page: Page,
    assertHelper: (condition: boolean, message?: string) => void,
    customConsole: {
        log: (...args: unknown[]) => void;
        info: (...args: unknown[]) => void;
        debug: (...args: unknown[]) => void;
        error: (...args: unknown[]) => void;
        warn: (...args: unknown[]) => void;
    }
) {
    for (const pattern of DISALLOWED_SCRIPT_PATTERNS) {
        if (pattern.test(scriptText)) {
            throw new Error(`Script rejected by sandbox security policy (${pattern.source})`);
        }
    }

    const sandbox = Object.assign(Object.create(null), {
        page,
        assert: assertHelper,
        console: customConsole,
        setTimeout,
        clearTimeout,
        URL,
        URLSearchParams,
    });

    const context = vm.createContext(sandbox, {
        codeGeneration: { strings: false, wasm: false },
    });

    const wrapped = `(async () => {\n${scriptText}\n})()`;
    const executionPromise = vm.runInContext(wrapped, context, {
        timeout: 5000,
    }) as Promise<unknown>;

    await executionPromise;
}

export async function POST(req: NextRequest) {
    try {
        const dbUser = await getAuthenticatedDbUser();
        if (!dbUser) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        if (dbUser.credits <= 0) {
            return NextResponse.json(
                { error: "Insufficient credits. Please upgrade your plan to run test cases." },
                { status: 402 }
            );
        }

        const body = await req.json();
        const { testCaseId, baseUrl, mode = "generate", customPrompt = "" } = body;

        const parsedTestCaseId = Number(testCaseId);
        if (!testCaseId || !Number.isFinite(parsedTestCaseId) || !baseUrl) {
            return NextResponse.json(
                { error: "Valid testCaseId and baseUrl are required" },
                { status: 400 }
            );
        }

        let parsedBaseUrl: URL;
        try {
            parsedBaseUrl = new URL(String(baseUrl));
            if (parsedBaseUrl.protocol !== "http:" && parsedBaseUrl.protocol !== "https:") {
                return NextResponse.json(
                    { error: "baseUrl must use http:// or https://" },
                    { status: 400 }
                );
            }
        } catch {
            return NextResponse.json(
                { error: "Invalid baseUrl format" },
                { status: 400 }
            );
        }

        // 1. Fetch test case owned by authenticated user
        const [testCase] = await db
            .select()
            .from(TestCasesTable)
            .where(
                and(
                    eq(TestCasesTable.id, parsedTestCaseId),
                    eq(TestCasesTable.userId, String(dbUser.id))
                )
            );

        if (!testCase) {
            return NextResponse.json({ error: "Test case not found" }, { status: 404 });
        }

        // Fetch repository settings for global instructions (scoped by authenticated user)
        let repoRecord = null;
        const parsedRepoId = testCase.repoId ? Number(testCase.repoId) : NaN;

        if (Number.isFinite(parsedRepoId)) {
            const [r] = await db
                .select()
                .from(userrepositories)
                .where(
                    and(
                        eq(userrepositories.repoId, parsedRepoId),
                        eq(userrepositories.userId, dbUser.id)
                    )
                )
                .limit(1);
            repoRecord = r ?? null;
        }

        if (!repoRecord) {
            const fullName = `${testCase.repoOwner}/${testCase.repoName}`;
            const [r] = await db
                .select()
                .from(userrepositories)
                .where(
                    and(
                        eq(userrepositories.fullName, fullName),
                        eq(userrepositories.userId, dbUser.id)
                    )
                )
                .limit(1);
            repoRecord = r ?? null;
        }

        const logs: string[] = [];
        let scriptText = testCase.browserbaseScript;
        const forceRegenerate =
            mode === "generate" ||
            !scriptText ||
            (mode === "auto" && testCase.status !== "passed");

        // 2. Generate script using Groq if forced, or if no script is cached
        if (forceRegenerate) {
            const cookiesStore = await cookies();
            const githubToken = cookiesStore.get("gh_token")?.value;

            if (!githubToken && repoRecord?.private === 1) {
                return NextResponse.json(
                    { error: "GitHub authentication token is missing or expired for this private repository. Please reconnect GitHub." },
                    { status: 401 }
                );
            }

            if (!githubToken) {
                logs.push(
                    "[WARN] GitHub token not found in session; fetching public repository files without auth."
                );
            }

            // Fetch target files context
            const targetFiles = testCase.targetFiles || [];
            let repoContext = "";

            if (targetFiles.length > 0) {
                const fileContents = await Promise.all(
                    targetFiles.map((path) =>
                        readGithubFile({
                            owner: testCase.repoOwner,
                            repo: testCase.repoName,
                            branch: testCase.branch || "main",
                            path,
                            githubToken,
                            maxChars: 5000,
                        })
                    )
                );

                const validFiles = fileContents.filter(
                    (f): f is RepoFileContent => f !== null
                );
                repoContext = validFiles
                    .map(
                        (file) => `
File Path: ${file.path}
File Content:
${file.content}
`
                    )
                    .join("\n--------------------\n");
            }

            // Build global instructions and runtime prompts
            const globalIns = repoRecord?.globalInstruction
                ? `\n[GLOBAL PROJECT INSTRUCTIONS] (Follow strictly):\n${repoRecord.globalInstruction}\n`
                : "";

            const tempIns = customPrompt
                ? `\n[ADDITIONAL RUNTIME INSTRUCTIONS] (Follow strictly):\n${customPrompt}\n`
                : "";

            const targetUrl = buildTargetUrl(baseUrl, testCase.targetRoute);

            // Prompt Groq for Playwright code string
            const prompt = `
You are an expert QA automation engineer.
Your task is to write a Playwright Node.js script body that executes a test case on an application running at URL: "${baseUrl}".
Test Case Details:
Title: ${testCase.title}
Description: ${testCase.description}
Target Route: ${testCase.targetRoute || "/"}
Expected Result: ${testCase.expectedResult}
${globalIns}
${tempIns}
Source File Context for Reference (Read this to extract exact tags, component text, input fields, and class names):
${repoContext || "No source file context available for this test case."}
Write only the JavaScript code that executes within an async function context.
The following variables are pre-injected into your runtime environment:
'page': The Playwright Page object.
'console': The custom console object to output log messages.
IMPORTANT:
Do NOT assume Node.js 'assert' is available.
Do NOT import assert or any other module.
At the top of the generated script, always define this custom assert helper:
function assert(condition, message) {
  if (!condition) {
    throw new Error(message || 'Assertion failed');
  }
}
Rules for your code:
DO NOT import playwright, browserbase, assert, or any other modules.
ALWAYS \`await\` every async Playwright call (never leave un-awaited \`page.goto\` or \`page.click\` calls).
Navigate to the target route using:
\`await page.goto('${targetUrl}', { waitUntil: 'domcontentloaded', timeout: 20000 })\`
followed by a settle wait for client hydration: \`await page.waitForTimeout(1500)\`.
NEVER call \`JSON.parse(await page.innerText('body'))\` — a browser page returns rendered HTML text, not raw JSON. If you need to test an API endpoint directly, use \`const apiRes = await page.request.get('${targetUrl}'); assert(apiRes.ok(), 'API request failed');\`.
Carefully analyze the Source File Context provided to find the EXACT forms, inputs, placeholders, buttons, and elements. Look for:
Input names, placeholder texts, or labels (e.g. \`page.getByPlaceholder('Enter your name')\` or \`page.locator('input[name="email"]')\`).
Button texts (e.g. \`page.getByRole('button', { name: /submit/i })\` or \`page.locator('button:has-text("Submit")')\`).
Apply extreme selector resilience:
If a specific selector or locator might fail, use flexible text-matching locators or check multiple variations.
ALWAYS wait for an element to be visible before interacting with it: \`await page.waitForSelector('selector-or-text', { state: 'visible', timeout: 4000 }).catch(() => {})\`.
Scroll elements into view before interaction to prevent out-of-bounds clicks: \`await locator.scrollIntoViewIfNeeded().catch(() => {})\`.
If standard click fails or throws a time-out, try forcing it or using DOM-based dispatch click as a safe backup:
\`await locator.click({ force: true, timeout: 2000 }).catch(async () => { await locator.evaluate(node => node.click()).catch(() => {}) })\`
Introduce generous settling times:
Add \`await page.waitForTimeout(1000)\` after major actions (clicks, inputs, typing, form submissions) to allow React, Next.js, or server state updates to propagate and elements to render.
Use lenient, substring-based assertions:
Do NOT use strict case-sensitive equality matches on text contents, and NEVER assert against the literal expectedResult sentence word-for-word when the UI renders dynamic content — verify meaningful visible UI elements, page title, non-empty rendered content, or key keywords instead.
Print descriptive logs at each step using \`console.log()\` to make debugging a breeze for the user.
Return ONLY the raw JavaScript executable code.
DO NOT wrap the code in markdown code blocks like \`\`\`javascript or \`\`\`.
DO NOT include any explanation.
Just return the executable code.
`;

            const response = await createGroqCompletion({
                max_tokens: 4500,
                messages: [
                    {
                        role: "system",
                        content:
                            "You are an expert QA automation engineer. Return ONLY executable JavaScript code. Do not add explanations or extra text.",
                    },
                    {
                        role: "user",
                        content: prompt,
                    },
                ],
                temperature: 0,
            });

            let generatedCode = response.choices[0]?.message?.content || "";
            generatedCode = generatedCode.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
            generatedCode = generatedCode.replace(/^```(?:javascript|js|typescript|ts)?\s*/i, "");
            generatedCode = generatedCode.replace(/```$/, "");
            generatedCode = generatedCode.trim();

            if (!generatedCode) {
                return NextResponse.json(
                    { error: "Groq failed to generate an automation script" },
                    { status: 500 }
                );
            }

            scriptText = generatedCode;

            // Save the generated script immediately to database
            await db
                .update(TestCasesTable)
                .set({
                    browserbaseScript: scriptText,
                    status: "running",
                })
                .where(eq(TestCasesTable.id, testCase.id));
        } else {
            // 3. Mark database status as running
            await db
                .update(TestCasesTable)
                .set({ status: "running" })
                .where(eq(TestCasesTable.id, testCase.id));
        }

        if (!scriptText) {
            return NextResponse.json(
                { error: "No automation script available for execution" },
                { status: 500 }
            );
        }

        if (
            parsedBaseUrl.hostname === "localhost" ||
            parsedBaseUrl.hostname === "127.0.0.1" ||
            parsedBaseUrl.hostname === "::1"
        ) {
            logs.push(
                "[WARN] Target URL points to localhost, which Browserbase cloud browsers cannot reach directly. Use a public URL or tunnel."
            );
        }

        const customConsole = {
            log: (...args: unknown[]) => logs.push(formatLogArgs(args)),
            info: (...args: unknown[]) => logs.push(formatLogArgs(args)),
            debug: (...args: unknown[]) => logs.push(formatLogArgs(args)),
            error: (...args: unknown[]) => logs.push(`[ERROR] ${formatLogArgs(args)}`),
            warn: (...args: unknown[]) => logs.push(`[WARN] ${formatLogArgs(args)}`),
        };

        let session: { id: string; connectUrl: string } | null = null;
        let browser: Browser | null = null;

        try {
            // 4. Create Browserbase Session
            session = await bb.sessions.create({
                projectId: process.env.BROWSERBASE_PROJECT_ID!,
            });

            logs.push(
                `[SYSTEM] Browserbase session created successfully with ID: ${session.id}`
            );

            // 5. Connect Playwright to Session
            browser = await chromium.connectOverCDP(session.connectUrl);
            const context = browser.contexts()[0];
            if (!context) {
                throw new Error("No browser context available in Browserbase session");
            }
            const page = context.pages()[0] || (await context.newPage());

            // 6. Listen to Browser Console Events
            page.on("console", (msg: ConsoleMessage) => {
                logs.push(`[BROWSER] [${msg.type().toUpperCase()}] ${msg.text()}`);
            });

            logs.push(`[SYSTEM] Connected to Browserbase cloud browser, executing script...`);

            // 7. Run script in isolated VM sandbox
            const assertHelper = (condition: boolean, message?: string) => {
                if (!condition) {
                    throw new Error(message || "Assertion failed");
                }
            };

            await runPlaywrightScriptInSandbox(scriptText, page, assertHelper, customConsole);

            logs.push(`[SYSTEM] Script execution completed successfully without errors.`);

            // 8. Clean up session and browser
            await page.close().catch(() => {});
            await browser.close().catch(() => {});

            const sessionUrl = `https://www.browserbase.com/sessions/${session.id}`;

            // 9. Update DB Status to passed and deduct 1 credit
            await db
                .update(TestCasesTable)
                .set({
                    status: "passed",
                    browserbaseScript: scriptText,
                    logs: logs.join("\n"),
                    sessionId: session.id,
                    sessionUrl,
                })
                .where(eq(TestCasesTable.id, testCase.id));

            const [updatedUser] = await db
                .update(users)
                .set({ credits: sql`GREATEST(${users.credits} - 1, 0)` })
                .where(eq(users.id, dbUser.id))
                .returning({ credits: users.credits });

            return NextResponse.json({
                success: true,
                status: "passed",
                sessionId: session.id,
                sessionUrl,
                logs,
                browserbaseScript: scriptText,
                remainingCredits: updatedUser?.credits,
            });
        } catch (execError: unknown) {
            console.error("Script execution error:", execError);
            const errorMessage =
                execError instanceof Error ? execError.message : String(execError);
            logs.push(`[SYSTEM ERROR] Script execution failed: ${errorMessage}`);

            // Clean up browser if still active
            if (browser) {
                await browser.close().catch(() => {});
            }

            const sessionUrl = session
                ? `https://www.browserbase.com/sessions/${session.id}`
                : null;

            // 10. Update DB Status to failed and deduct 1 credit only if Browserbase session started
            await db
                .update(TestCasesTable)
                .set({
                    status: "failed",
                    browserbaseScript: scriptText,
                    logs: logs.join("\n"),
                    sessionId: session?.id ?? "",
                    sessionUrl: sessionUrl ?? "",
                })
                .where(eq(TestCasesTable.id, testCase.id));

            let remainingCredits = dbUser.credits;
            if (session) {
                const [updatedUser] = await db
                    .update(users)
                    .set({ credits: sql`GREATEST(${users.credits} - 1, 0)` })
                    .where(eq(users.id, dbUser.id))
                    .returning({ credits: users.credits });
                if (typeof updatedUser?.credits === "number") {
                    remainingCredits = updatedUser.credits;
                }
            }

            return NextResponse.json({
                success: false,
                status: "failed",
                error: errorMessage,
                sessionId: session?.id,
                sessionUrl,
                logs,
                browserbaseScript: scriptText,
                remainingCredits,
            });
        }
    } catch (error: unknown) {
        console.error("API endpoint error:", error);
        const message =
            error instanceof Error ? error.message : "An unexpected error occurred";
        return NextResponse.json(
            {
                success: false,
                error: message,
            },
            { status: 500 }
        );
    }
}
