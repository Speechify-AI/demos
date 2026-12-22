import { NextResponse } from "next/server";
import { verifyTurnstile } from "../../lib/turnstile";

export const runtime = "nodejs";

// Leg 1 of cloning: mint a consent challenge. Returns a `phrase` the speaker
// must read aloud and an `id` that ties their recording to this consent on the
// create. The id is opaque and single-use, so it's safe to hand back to the
// client and post again with the recording.
export async function POST(req: Request) {
  if (!(await verifyTurnstile(req))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { fullName } = await req.json();
  if (typeof fullName !== "string" || !fullName.trim()) {
    return NextResponse.json({ error: "fullName is required" }, { status: 400 });
  }

  const response = await fetch("https://api.speechify.ai/v1/voices/consent-challenges", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.SPEECHIFY_API_KEY}`,
      "Content-Type": "application/json",
      "Speechify-Version": "2026-09-13",
    },
    body: JSON.stringify({ full_name: fullName }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(await response.text());

  const challenge = await response.json();
  return NextResponse.json({
    challengeId: challenge.id,
    phrase: challenge.phrase,
    expiresAt: challenge.expires_at,
  });
}
