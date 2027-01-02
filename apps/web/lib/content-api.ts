import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";
import { CONTENT_TAG, type ContentResult } from "./content-service";
import { json } from "./rbac";

// Shared bits of the /api/v1/admin/content route handlers.

/** A content service result as a response; validation failures carry `fields`. */
export function contentJson<T>(result: ContentResult<T>, status = 200) {
  if (result.ok) return json(result.data, status);
  return json(
    { error: { message: result.message, ...(result.errors ? { fields: result.errors } : {}) } },
    result.status,
  );
}

/** After a successful write: drop the cached content and any cached render, so the change shows at once. */
export function publishContent<T>(result: ContentResult<T>) {
  if (result.ok) {
    // expire: 0 never serves the old copy, not even once (updateTag only works in server actions).
    revalidateTag(CONTENT_TAG, { expire: 0 });
    revalidatePath("/", "layout");
  }
  return result;
}
