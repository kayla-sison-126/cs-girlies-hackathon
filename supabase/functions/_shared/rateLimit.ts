export type AIEndpoint =
  | "generate-goals"
  | "weekly-insights";

type RateLimitResult = {
  allowed: boolean;
  error?: string;
};

export async function consumeAIRequest(
  supabaseUrl: string,
  userId: string,
  endpoint: AIEndpoint
): Promise<RateLimitResult> {
  const secretKeys = JSON.parse(
    Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}"
  );

  const serverKey =
    secretKeys.default ??
    Deno.env.get("SUPABASE_SECRET_KEY") ??
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!serverKey) {
    throw new Error(
      "Server-side rate limiter configuration missing."
    );
  }

  const headers: Record<string, string> = {
    apikey: serverKey,
    "Content-Type": "application/json",
  };

  // Legacy service-role JWTs also require
  // an Authorization header.
  if (!serverKey.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${serverKey}`;
  }

  const response = await fetch(
    `${supabaseUrl}/rest/v1/rpc/consume_ai_request`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        user_id_input: userId,
        endpoint_input: endpoint,
      }),
      signal: AbortSignal.timeout(10000),
    }
  );

  if (!response.ok) {
    console.error(
      "AI rate limiter failed:",
      response.status
    );

    throw new Error(
      "AI usage could not be verified."
    );
  }

  const result = await response.json();

  if (typeof result?.allowed !== "boolean") {
    throw new Error(
      "Invalid rate limiter response."
    );
  }

  return result as RateLimitResult;
}
