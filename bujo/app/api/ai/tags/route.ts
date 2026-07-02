import { NextRequest, NextResponse } from "next/server";
import { aiConfigured, fallbackTags, generateTags } from "@/lib/ai";

export async function POST(req: NextRequest) {
  const { title = "", content = "" } = await req.json();
  if (!content.trim()) {
    return NextResponse.json({ error: "content is required" }, { status: 400 });
  }
  if (!aiConfigured()) {
    return NextResponse.json({ tags: fallbackTags(title, content), source: "keywords" });
  }
  try {
    const tags = await generateTags(title, content);
    if (tags.length === 0) throw new Error("empty tag response");
    return NextResponse.json({ tags, source: "ai" });
  } catch (err) {
    console.error("AI tag generation failed, using fallback:", err);
    return NextResponse.json({ tags: fallbackTags(title, content), source: "keywords" });
  }
}
