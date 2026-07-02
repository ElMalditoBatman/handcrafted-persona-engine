import { NextRequest, NextResponse } from "next/server";
import { createGoal, listGoals } from "@/lib/db";
import { isValidDateStr } from "@/lib/dates";

export async function GET() {
  return NextResponse.json(listGoals());
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  if (!body.title?.trim()) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }
  const goal = createGoal({
    title: body.title.trim(),
    description: body.description ?? "",
    target: Number(body.target) > 0 ? Number(body.target) : 100,
    unit: body.unit || "%",
    deadline: isValidDateStr(body.deadline ?? "") ? body.deadline : null,
  });
  return NextResponse.json(goal, { status: 201 });
}
