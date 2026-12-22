import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth";
import { buildInventoryTemplateBuffer } from "@/lib/excel";

export async function GET() {
  const auth = await requireApiRole(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const buffer = buildInventoryTemplateBuffer();

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="CarZone-Inventory-Bulk-Template.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}

