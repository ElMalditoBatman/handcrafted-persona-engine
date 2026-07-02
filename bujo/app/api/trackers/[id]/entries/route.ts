import { NextRequest, NextResponse } from "next/server";
import { setTrackerEntry } from "@/lib/db";
import { isValidDateStr } from "@/lib/dates";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await req.json();
  if (!isValidDateStr(body.date ?? "") || typeof body.value !== "number") {
    return NextResponse.json(
      { error: "date (YYYY-MM-DD) and numeric value are required" },
      { status: 400 }
    );
  }
  setTrackerEntry(Number(id), body.date, Math.max(0, body.value));
  return NextResponse.json({ ok: true });
}
