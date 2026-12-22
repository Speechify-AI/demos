import { NextResponse } from "next/server";
import { verifyTurnstile } from "../../lib/turnstile";

export const runtime = "nodejs";

// simba-3.2 is the latest streaming-native model; geffen_32 is one of its
// registered voices. Both plain text and SSML go in on the same `input` field.
const MODEL = "simba-3.2";
const VOICE_ID = "geffen_32";

export async function POST(req: Request) {
  if (!(await verifyTurnstile(req))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const input = (body as { input?: unknown }).input;
  if (typeof input !== "string" || input.trim().length === 0) {
    return NextResponse.json(
      { error: "`input` is required (plain text or SSML)." },
      { status: 400 },
    );
  }

  const response = await fetch("https://api.speechify.ai/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.SPEECHIFY_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input,
      voice_id: VOICE_ID,
      audio_format: "mp3",
      model: MODEL,
    }),
    signal: AbortSignal.timeout(60_000),
  });

  // Malformed SSML comes back as a 4xx from the API. Surface it so the user can
  // fix their markup instead of getting a generic 500.
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    return NextResponse.json(
      { error: failure?.error?.message ?? "Speechify request failed." },
      { status: response.status },
    );
  }

  const speech = await response.json();
  return NextResponse.json({
    audio: speech.audio_data,
    billableCharactersCount: speech.billable_characters_count ?? null,
  });
}
