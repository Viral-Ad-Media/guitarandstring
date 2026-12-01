import { auth } from "@/lib/auth";
import { can, toRole } from "@/lib/roles";
import { buildExport } from "@/lib/transfer";

/** Tools → Export: downloads a JSON file that Tools → Import can read back. Administrators only. */
export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session || !can(toRole(session.user.role), "manage_options")) return new Response("Forbidden", { status: 403 });
  const what = new URL(request.url).searchParams.get("content");
  const scope = what === "post" || what === "page" ? what : "all";
  const data = await buildExport(scope);
  const day = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="guitarandstring.${scope}.${day}.json"`,
      "cache-control": "no-store",
    },
  });
}
