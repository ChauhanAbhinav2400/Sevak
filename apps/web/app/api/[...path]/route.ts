import { NextRequest } from "next/server";
async function proxy(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  if (path.some((p) => !/^[a-zA-Z0-9_-]+$/.test(p)))
    return Response.json({ message: "invalid_path" }, { status: 400 });
  try {
    const r = await fetch(
      (process.env.API_GATEWAY_URL ||
        (process.env.API_GATEWAY_HOST
          ? `http://${process.env.API_GATEWAY_HOST}:${process.env.API_GATEWAY_PORT || "4000"}`
          : "http://localhost:4000")) +
        "/v1/" +
        path.join("/") +
        req.nextUrl.search,
      {
        method: req.method,
        cache: "no-store",
        redirect: "error",
        headers: {
          "content-type": "application/json",
          authorization: req.headers.get("authorization") || "",
        },
        body: ["GET", "HEAD"].includes(req.method)
          ? undefined
          : await req.text(),
        signal: AbortSignal.timeout(20000),
      },
    );
    return new Response(await r.text(), {
      status: r.status,
      headers: {
        "content-type": "application/json",
        "cache-control": "no-store",
      },
    });
  } catch {
    return Response.json({ message: "service_unavailable" }, { status: 503 });
  }
}
export { proxy as GET, proxy as POST, proxy as PATCH, proxy as DELETE };
