import Groq from "groq-sdk";

export const client = new Groq({
    apiKey: process.env.GROQ_API_KEY,
});

const DEFAULT_GROQ_MODELS = [
    "openai/gpt-oss-120b",
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-20b",
    "llama-3.3-70b-versatile",
];

type CompletionParams = Omit<
    Parameters<Groq["chat"]["completions"]["create"]>[0],
    "model" | "stream"
> & {
    model?: string;
};

/**
 * Calls Groq chat completions with automatic fallback across available models
 * when a model is deprecated/unavailable or hits strict json_validate_failed.
 */
export async function createGroqCompletion(params: CompletionParams) {
    const candidates = Array.from(
        new Set(
            [
                process.env.GROQ_MODEL?.trim(),
                params.model?.trim(),
                ...DEFAULT_GROQ_MODELS,
            ].filter((m): m is string => Boolean(m))
        )
    );

    let lastError: unknown;

    for (const model of candidates) {
        try {
            return await client.chat.completions.create({
                ...params,
                model,
                stream: false,
            });
        } catch (err: unknown) {
            lastError = err;
            const status = (err as { status?: number })?.status;
            const message = err instanceof Error ? err.message : String(err);
            const isModelIssue =
                status === 404 ||
                message.includes("model_not_found") ||
                message.includes("does not exist") ||
                message.includes("json_validate_failed");

            if (!isModelIssue) {
                throw err;
            }
            console.warn(`Groq model "${model}" failed (${message}), trying next fallback...`);
        }
    }

    throw lastError;
}
