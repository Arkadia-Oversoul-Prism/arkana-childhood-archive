import { NextResponse } from "next/server";
import { createFamilySession, verifyFamilyPassword } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const password = typeof body.password === "string" ? body.password : "";
    if (!verifyFamilyPassword(password)) {
      return NextResponse.json({ error: "That access phrase wasn't recognised." }, { status: 401 });
    }
    await createFamilySession();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Family access is not configured yet." }, { status: 503 });
  }
}
