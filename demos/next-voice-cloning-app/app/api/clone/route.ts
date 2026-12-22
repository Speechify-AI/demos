import { NextResponse } from "next/server";
import { verifyTurnstile } from "../../lib/turnstile";

export const runtime = "nodejs";

// Leg 2 of cloning: the sample, the consent recording, and the challenge id that
// ties them together. The recording must be the same speaker as the sample.
export async function POST(req: Request) {
  if (!(await verifyTurnstile(req))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const form = await req.formData();
  const sample = form.get("sample");
  const consentRecording = form.get("consentRecording");
  const consentChallengeId = form.get("consentChallengeId");

  if (
    !(sample instanceof File) ||
    !(consentRecording instanceof File) ||
    typeof consentChallengeId !== "string"
  ) {
    return NextResponse.json(
      { error: "sample (file), consentRecording (file) and consentChallengeId are all required" },
      { status: 400 },
    );
  }

  const body = new FormData();
  body.append("name", `clone-${Date.now()}`);
  body.append("gender", "male");
  body.append("sample", sample);
  body.append("consent_challenge_id", consentChallengeId);
  body.append("consent_recording", consentRecording);

  const response = await fetch("https://api.speechify.ai/v1/voices", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.SPEECHIFY_API_KEY}`,
      "Speechify-Version": "2026-09-13",
    },
    body,
    signal: AbortSignal.timeout(60_000),
  });

  if (response.status === 402) {
    return NextResponse.json(
      { error: "Voice cloning isn't included in your current Speechify plan." },
      { status: 402 },
    );
  }
  // Consent failures (bad/expired challenge, recording doesn't match the
  // phrase or the sample's speaker) come back as 4xx with a `consent_*` code.
  if (response.status >= 400 && response.status < 500) {
    const { error } = await response.json();
    return NextResponse.json({ error: error.message }, { status: response.status });
  }
  if (!response.ok) throw new Error(await response.text());

  const voice = await response.json();
  return NextResponse.json({ voiceId: voice.id, displayName: voice.display_name });
}
