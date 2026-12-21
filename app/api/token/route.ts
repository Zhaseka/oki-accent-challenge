// Выдаёт короткоживущий (10 минут) токен Azure Speech. Ключ остаётся на сервере.
// Без AZURE_SPEECH_KEY клиент переключается на браузерный режим (см. /api/token?check).

const key = () => process.env.AZURE_SPEECH_KEY;
const region = () => process.env.AZURE_SPEECH_REGION ?? "westeurope";

export async function GET(req: Request) {
  if (new URL(req.url).searchParams.has("check")) return Response.json({ available: Boolean(key()) });
  if (!key()) return Response.json({ error: "azure-not-configured" }, { status: 404 });
  const r = await fetch(`https://${region()}.api.cognitive.microsoft.com/sts/v1.0/issueToken`, {
    method: "POST",
    headers: { "Ocp-Apim-Subscription-Key": key()! },
    cache: "no-store",
  });
  if (!r.ok) return Response.json({ error: "azure-token-failed" }, { status: 502 });
  return Response.json({ token: await r.text(), region: region() }, { headers: { "Cache-Control": "no-store" } });
}
