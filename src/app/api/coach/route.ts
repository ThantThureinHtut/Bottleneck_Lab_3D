import { demoBundle } from "../../../data";
import { generateWithGemini } from "../../../server/coach/google";
import { createCoachHandler } from "../../../server/coach/handler";

export const runtime = "nodejs";
export const POST = createCoachHandler({ bundle: demoBundle, generate: generateWithGemini, env: process.env });
