import { NextRequest, NextResponse } from "next/server";
import { deletePost, getPost, updatePost } from "@/lib/db";
import { isValidDateStr } from "@/lib/dates";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const post = getPost(Number(id));
  return post
    ? NextResponse.json(post)
    : NextResponse.json({ error: "not found" }, { status: 404 });
}

export async function PUT(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await req.json();
  if (!body.title?.trim() || !body.content?.trim() || !isValidDateStr(body.date ?? "")) {
    return NextResponse.json(
      { error: "title, content and a valid date are required" },
      { status: 400 }
    );
  }
  const post = updatePost(Number(id), {
    title: body.title.trim(),
    content: body.content,
    date: body.date,
    mood: body.mood ?? "",
    tags: Array.isArray(body.tags) ? body.tags : undefined,
  });
  return post
    ? NextResponse.json(post)
    : NextResponse.json({ error: "not found" }, { status: 404 });
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  return deletePost(Number(id))
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "not found" }, { status: 404 });
}
