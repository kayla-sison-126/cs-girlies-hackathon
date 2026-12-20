const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const lastRequest = new Map<string, number>();

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");

    const publishableKeys = JSON.parse(
      Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}"
    );

    const supabaseKey =
      publishableKeys.default ||
      Deno.env.get("SUPABASE_ANON_KEY");

    const geminiKey = Deno.env.get("GEMINI_API_KEY");
    const model = Deno.env.get("GEMINI_MODEL");

    const authorization = req.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return json({ error: "Please sign in first." }, 401);
    }

    if (!supabaseUrl || !supabaseKey) {
      return json({ error: "Server configuration missing." }, 500);
    }

    // Verify the logged-in user.
    const authResponse = await fetch(
      `${supabaseUrl}/auth/v1/user`,
      {
        headers: {
          Authorization: authorization,
          apikey: supabaseKey,
        },
        signal: AbortSignal.timeout(10000),
      }
    );

    if (!authResponse.ok) {
      return json({ error: "Invalid session." }, 401);
    }

    const user = await authResponse.json();

    let body;

    try {
      body = await req.json();
    } catch {
      return json({ error: "Invalid request body." }, 400);
    }

    const friendshipId = body?.friendshipId;

    if (
      typeof friendshipId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(friendshipId)
    ) {
      return json({ error: "Invalid friendship ID." }, 400);
    }

    // Calculate statistics using the user's own permissions.
    const statsResponse = await fetch(
      `${supabaseUrl}/rest/v1/rpc/get_weekly_progress`,
      {
        method: "POST",
        headers: {
          Authorization: authorization,
          apikey: supabaseKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          p_friendship_id: friendshipId,
        }),
        signal: AbortSignal.timeout(10000),
      }
    );

    if (!statsResponse.ok) {
      if (
        statsResponse.status === 403 ||
        statsResponse.status === 401
      ) {
        return json({ error: "Access denied." }, 403);
      }

      console.error("Statistics RPC failed:", statsResponse.status);

      return json({ error: "Could not load weekly progress." }, 500);
    }

    const stats = await statsResponse.json();

    // Avoid unnecessary AI requests when no activity exists.
    if (
      stats.goals_created === 0 &&
      stats.goals_completed === 0
    ) {
      return json({
        stats,
        insight: null,
        message: "Create or complete a goal to unlock AI insights!",
      });
    }

    if (!geminiKey || !model) {
      return json({
        stats,
        insight: null,
        message: "AI insights are currently unavailable.",
      });
    }

    // Basic local rate limiting.
    const now = Date.now();

    for (const [id, time] of lastRequest) {
      if (now - time > 60000) {
        lastRequest.delete(id);
      }
    }

    const previous = lastRequest.get(user.id) || 0;

    if (now - previous < 15000) {
      return json({
        stats,
        insight: null,
        message: "Please wait a few seconds before trying again.",
      });
    }

    lastRequest.set(user.id, now);

    // Send ONLY aggregate statistics to Gemini.
    const prompt = `
You are a friendly accountability coach for a virtual pet app.

Here are the actual statistics for two friends over
the last seven UTC calendar days:

${JSON.stringify(stats)}

Write a supportive weekly recap in 2 to 3 short sentences.

Rules:
- Address both friends together.
- Acknowledge their actual progress.
- Suggest one small, achievable next step.
- Do not invent achievements or compare with previous weeks.
- Do not repeat numerical statistics; they are displayed separately.
- Never shame users.
- Avoid medical, dieting, or mental health advice.
- Return plain text only.
`;

    try {
      const aiResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": geminiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [{ text: prompt }],
              },
            ],
            generationConfig: {
              temperature: 0.4,
              maxOutputTokens: 2048,
            },
          }),
          signal: AbortSignal.timeout(30000),
        }
      );

      if (!aiResponse.ok) {
        console.error("Gemini request failed:", aiResponse.status);

        return json({
          stats,
          insight: null,
          message:
            aiResponse.status === 429
              ? "AI request limit reached. Try again later."
              : "AI feedback is temporarily unavailable.",
        });
      }

      const aiData = await aiResponse.json();
      const candidate = aiData.candidates?.[0];

      const insight = candidate?.content?.parts
        ?.filter((part: { thought?: boolean }) => !part.thought)
        .map((part: { text?: string }) => part.text || "")
        .join("")
        .trim();

      if (
        candidate?.finishReason !== "STOP" ||
        !insight ||
        insight.length > 1500
      ) {
        return json({
          stats,
          insight: null,
          message: "Could not generate feedback. Please try again.",
        });
      }

      return json({ stats, insight });

    } catch {
      return json({
        stats,
        insight: null,
        message: "AI feedback is temporarily unavailable.",
      });
    }

  } catch {
    return json({ error: "Something went wrong." }, 500);
  }
});
