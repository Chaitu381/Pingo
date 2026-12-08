import { API_ENDPOINTS } from "../config";
import { apiRequest } from "./apiClient";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export interface AiUsage {
  tokensUsed: number;
  costPerToken: number;
  estimatedCost: number;
  daysRemaining: number;
  enabled?: boolean;
}

export async function askGemini(bollardId: string, question: string): Promise<string> {
  const payload = await apiRequest<unknown>(API_ENDPOINTS.aiAsk, {
    method: "POST",
    body: JSON.stringify({ bollard_id: bollardId, question }),
  });

  if (typeof payload === "string" && payload.trim()) return payload.trim();

  if (isRecord(payload)) {
    for (const key of ["answer", "response", "message", "result"]) {
      if (typeof payload[key] === "string" && (payload[key] as string).trim()) {
        return (payload[key] as string).trim();
      }
    }
  }

  throw new Error("The AI endpoint returned no readable answer.");
}

function firstNumber(record: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const raw = record[key];
    if (raw === null || raw === undefined || raw === "") continue;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

export async function getAiUsage(): Promise<AiUsage> {
  const payload = await apiRequest<unknown>(API_ENDPOINTS.aiUsage);
  const record = isRecord(payload) && isRecord(payload.data) ? payload.data : payload;

  if (!isRecord(record)) {
    throw new Error("The AI usage endpoint returned an invalid response.");
  }

  const tokensUsed = firstNumber(record, ["tokens_used", "total_tokens", "usage"]);
  const costPerToken = firstNumber(record, ["cost_per_token", "token_cost"]);
  const daysRemaining = firstNumber(record, ["days_remaining", "subscription_days_remaining"]);
  const estimatedCost = firstNumber(record, ["estimated_cost", "total_cost"]);

  if (tokensUsed === undefined || costPerToken === undefined || daysRemaining === undefined) {
    throw new Error("The AI usage endpoint did not return authoritative token/subscription fields.");
  }

  return {
    tokensUsed,
    costPerToken,
    estimatedCost: estimatedCost ?? tokensUsed * costPerToken,
    daysRemaining,
    enabled: typeof record.enabled === "boolean" ? record.enabled : undefined,
  };
}
