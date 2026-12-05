import { beforeEach, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ sdk: vi.fn(), generate: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    constructor(options: unknown) { calls.sdk(options); }
    models = { generateContent: calls.generate };
  },
  ThinkingLevel: { MINIMAL: "MINIMAL" },
}));

import { POST } from "../src/app/api/coach/route";
import { generateWithGemini } from "../src/server/coach/google";

beforeEach(() => { vi.clearAllMocks(); });

it("uses the SDK's structured output, one request attempt, and explicit token and timeout caps", async () => {
  calls.generate.mockResolvedValueOnce({ text: '{"reply":"A short answer."}' });
  const signal = new AbortController().signal;
  await expect(generateWithGemini({
    apiKey: "fake-sdk-key", model: "gemini-3.6-flash", purpose: "customer",
    systemInstruction: "Fictional customer instructions", contents: '{"question":"What is the budget?"}', signal,
  })).resolves.toBe('{"reply":"A short answer."}');
  expect(calls.sdk).toHaveBeenCalledExactlyOnceWith({
    apiKey: "fake-sdk-key", vertexai: false, httpOptions: { timeout: 10_000, retryOptions: { attempts: 1 } },
  });
  expect(calls.generate).toHaveBeenCalledExactlyOnceWith({
    model: "gemini-3.6-flash", contents: '{"question":"What is the budget?"}',
    config: {
      systemInstruction: "Fictional customer instructions", responseMimeType: "application/json",
      responseJsonSchema: { type: "object", properties: { reply: { type: "string" } }, required: ["reply"], additionalProperties: false },
      candidateCount: 1, maxOutputTokens: 300, abortSignal: signal, automaticFunctionCalling: { disable: true },
      thinkingConfig: { thinkingLevel: "MINIMAL" },
    },
  });
});

it("serves the actual production POST export from the local fallback without instantiating the SDK", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("AI_ENABLED", "true");
  vi.stubEnv("GEMINI_API_KEY", "fake-production-key");
  vi.stubEnv("DEMO_AI_TOKEN", "fake-production-demo-token-long-enough");
  try {
    const response = await POST(new Request("https://project.test/api/coach", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        purpose: "customer", question: "What is your budget?",
        templateId: "mission-build-esports", jobInstanceId: "job-1", revision: 0, requestId: "req-1",
      }),
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ source: "local", reason: "offline", reply: "My budget is RM 3600.00." });
    expect(calls.sdk).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
  }
});
