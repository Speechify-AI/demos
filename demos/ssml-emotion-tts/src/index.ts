import "dotenv/config";
import fs from "node:fs";
import path from "node:path";

const token = process.env.SPEECHIFY_API_KEY;
if (!token) {
  throw new Error("Set SPEECHIFY_API_KEY (copy .env.example to .env).");
}

const ssml = `<speak>
  Welcome to the production incident update.
  <break time="500ms" />
  <prosody rate="slow">The queue is draining, but keep monitoring error rates for the next ten minutes.</prosody>
  <break time="300ms" />
  Do not restart the workers unless the backlog climbs again.
  <break time="300ms" />
  Status page says <sub alias="all systems operational">ASO</sub> once the final region clears.
</speak>`;

const response = await fetch("https://api.speechify.ai/v1/audio/speech", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    input: ssml,
    voice_id: "geffen_32",
    audio_format: "mp3",
    model: "simba-3.2",
  }),
  signal: AbortSignal.timeout(60_000),
});
if (!response.ok) throw new Error(await response.text());

const { audio_data, billable_characters_count } = await response.json();

const outDir = path.resolve("output");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "ssml-emotion.mp3"), Buffer.from(audio_data, "base64"));

console.log(`Wrote output/ssml-emotion.mp3 (${billable_characters_count} billable characters).`);
