import { NextResponse } from "next/server";
import { clearFamilySession } from "@/lib/auth";

export async function POST() {
  await clearFamilySession();
  return NextResponse.json({ ok: true });
}
