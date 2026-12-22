import { NextResponse } from "next/server";
import { verifyTurnstile } from "../../lib/turnstile";

export const runtime = "nodejs";

export async function DELETE(req: Request) {
  if (!(await verifyTurnstile(req))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const voiceId = searchParams.get("id");

  if (!voiceId) {
    return NextResponse.json({ error: "id query param is required" }, { status: 400 });
  }

  const response = await fetch(
    `https://api.speechify.ai/v1/voices/${encodeURIComponent(voiceId)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${process.env.SPEECHIFY_API_KEY}` },
      signal: AbortSignal.timeout(60_000),
    },
  );
  if (!response.ok) throw new Error(await response.text());

  return NextResponse.json({ deleted: voiceId });
}
