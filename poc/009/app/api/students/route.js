import { auth } from "../../../lib/auth.js";
import { asUser } from "../../../lib/db.js";

export const dynamic = "force-dynamic";

// The user comes from the session. Anything the browser sends only narrows the result.
export async function GET(request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "notLoggedIn" }, { status: 401 });
  const search = new URL(request.url).searchParams.get("search") ?? "";
  const like = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const rows = await asUser(session.user.id, (db) =>
    db.selectFrom("all_students_by_last_payments_view").selectAll()
      .where((eb) => eb.or([eb("full_name", "ilike", like), eb("phone", "ilike", like)]))
      .orderBy("full_name").limit(50).execute());
  return Response.json(rows);
}
