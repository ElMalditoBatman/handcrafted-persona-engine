import { NextRequest, NextResponse } from "next/server";
import { createQuest, listQuests } from "@/lib/db";

export async function GET(req: NextRequest) {
  const status = req.nextUrl.searchParams.get("status") ?? undefined;
  return NextResponse.json(listQuests(status));
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  if (!body.title?.trim()) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }
  const quest = createQuest({
    title: body.title.trim(),
    description: body.description ?? "",
    steps: Array.isArray(body.steps) ? body.steps : [],
  });
  return NextResponse.json(quest, { status: 201 });
}
