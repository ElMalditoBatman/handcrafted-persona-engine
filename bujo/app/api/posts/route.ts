import { NextRequest, NextResponse } from "next/server";
import { createPost, listPosts } from "@/lib/db";
import { isValidDateStr, todayStr } from "@/lib/dates";

export async function GET(req: NextRequest) {
  const limit = Math.min(Number(req.nextUrl.searchParams.get("limit") ?? 20), 100);
  const offset = Number(req.nextUrl.searchParams.get("offset") ?? 0);
  return NextResponse.json(listPosts(limit, offset));
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  if (!body.title?.trim() || !body.content?.trim()) {
    return NextResponse.json({ error: "title and content are required" }, { status: 400 });
  }
  const date = isValidDateStr(body.date ?? "") ? body.date : todayStr();
  const post = createPost({
    title: body.title.trim(),
    content: body.content,
    date,
    mood: body.mood ?? "",
    tags: Array.isArray(body.tags) ? body.tags : [],
  });
  return NextResponse.json(post, { status: 201 });
}
