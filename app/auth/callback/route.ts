import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const code = new URL(req.url).searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(new URL("/auth?error=missing_code", req.url));
  }

  try {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("OAuth callback error:", error.message);
      return NextResponse.redirect(
        new URL(`/auth?error=${encodeURIComponent(error.message)}`, req.url)
      );
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "OAuth sign-in failed";
    console.error("OAuth callback exception:", message);
    return NextResponse.redirect(
      new URL(`/auth?error=${encodeURIComponent(message)}`, req.url)
    );
  }

  return NextResponse.redirect(new URL("/", req.url));
}
