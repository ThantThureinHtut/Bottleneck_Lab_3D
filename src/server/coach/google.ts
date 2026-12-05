import "server-only";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { generationTimeoutMs, maxOutputTokens, responseSchema, type Generate } from "./contracts";

export const generateWithGemini: Generate = async ({ apiKey, model, purpose, systemInstruction, contents, signal }) => {
  const client = new GoogleGenAI({
    apiKey,
    vertexai: false,
    // Google requires a transport deadline of at least 10s. The handler's abort
    // signal still bounds the player's wait to generationTimeoutMs (8s).
    httpOptions: { timeout: Math.max(10_000, generationTimeoutMs), retryOptions: { attempts: 1 } },
  });
  const response = await client.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseJsonSchema: responseSchema(purpose),
      maxOutputTokens,
      candidateCount: 1,
      abortSignal: signal,
      automaticFunctionCalling: { disable: true },
      ...(model === "gemini-3.6-flash" ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } } : {}),
    },
  });
  return response.text;
};
