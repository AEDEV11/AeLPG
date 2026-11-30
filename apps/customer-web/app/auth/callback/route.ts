import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";

function safeNextPath(value: string | null): string {
  const hasControlCharacter = value
    ? [...value].some((character) => {
        const code = character.charCodeAt(0);
        return code < 32 || code === 127;
      })
    : false;
  if (
    !value?.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    hasControlCharacter
  ) {
    return "/account";
  }
  return value;
}

export async function GET(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const code = request.nextUrl.searchParams.get("code");
  const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL;
  let trustedOrigin: URL;
  try {
    if (!configuredOrigin)
      throw new Error("NEXT_PUBLIC_SITE_URL is required for authentication callbacks.");
    trustedOrigin = new URL(configuredOrigin);
    if (
      !/^https?:$/.test(trustedOrigin.protocol) ||
      trustedOrigin.pathname !== "/" ||
      trustedOrigin.search ||
      trustedOrigin.hash ||
      trustedOrigin.username ||
      trustedOrigin.password
    ) {
      throw new Error("NEXT_PUBLIC_SITE_URL must be a trusted origin.");
    }
  } catch {
    return new NextResponse("Authentication callback is not configured.", { status: 503 });
  }
  const cookieStore = await cookies();
  if (!url || !key || !code)
    return NextResponse.redirect(new URL("/sign-in?verification=failed", trustedOrigin));

  const supabase = createServerClient(url, key, {
    cookieOptions: { sameSite: "lax", secure: process.env.NODE_ENV === "production" },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (values) =>
        values.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
    },
  });
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/sign-in?verification=failed", trustedOrigin));
  return NextResponse.redirect(
    new URL(safeNextPath(request.nextUrl.searchParams.get("next")), trustedOrigin),
  );
}
