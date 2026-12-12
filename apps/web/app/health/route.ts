export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const gateway = process.env.API_GATEWAY_URL || "http://127.0.0.1:4000";
    const response = await fetch(new URL("/health", gateway), {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });

    if (!response.ok) {
      return Response.json({ status: "unhealthy" }, { status: 503 });
    }

    return Response.json({ status: "ok" });
  } catch {
    return Response.json({ status: "unhealthy" }, { status: 503 });
  }
}
