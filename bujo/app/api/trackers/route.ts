import { NextRequest, NextResponse } from "next/server";
import { createTracker, listTrackers } from "@/lib/db";

export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date") ?? undefined;
  return NextResponse.json(listTrackers(date));
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  if (!body.name?.trim()) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }
  const kind = ["check", "counter", "scale"].includes(body.kind) ? body.kind : "check";
  const tracker = createTracker({
    name: body.name.trim(),
    icon: body.icon || "📌",
    kind,
    target: Number(body.target) > 0 ? Number(body.target) : 1,
    unit: body.unit ?? "",
  });
  return NextResponse.json(tracker, { status: 201 });
}
