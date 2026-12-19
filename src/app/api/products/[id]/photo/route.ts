import { and, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { productPhotos } from "@/db/schema/products";
import { tenantContextOrResponse } from "@/lib/http/csv-response";
import { can } from "@/lib/permissions/can";
import { uuidSchema } from "@/lib/validation/common";

/** Photo of a product, for signed-in members of its tenant only. Any other id is a plain 404. */
export async function GET(_req: Request, { params }: RouteContext<"/api/products/[id]/photo">) {
  const result = await tenantContextOrResponse();
  if ("response" in result) return result.response;
  const { ctx } = result;
  const id = uuidSchema.safeParse((await params).id);
  if (!id.success || !can(ctx, "products:view")) return new Response(null, { status: 404 });

  const [photo] = await db
    .select({ data: productPhotos.data })
    .from(productPhotos)
    .where(and(eq(productPhotos.productId, id.data), eq(productPhotos.tenantId, ctx.tenantId)))
    .limit(1);
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      // The URL carries the version, so a new photo is a new URL.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
