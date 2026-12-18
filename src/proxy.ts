import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

export async function proxy(request: NextRequest) {
  const response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    console.error("Missing Supabase environment variables in proxy");
    return response;
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      get(name) {
        return request.cookies.get(name)?.value;
      },
      set(name, value, options) {
        request.cookies.set({ name, value, ...options });
        response.cookies.set({ name, value, ...options });
      },
      remove(name, options) {
        request.cookies.set({ name, value: "", ...options });
        response.cookies.set({ name, value: "", ...options });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isAuthRoute = path === "/login" || path === "/auth/callback";

  if (!user && !isAuthRoute) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (!user) {
    return response;
  }

  // Access is gated on the profile created/approved via the waitlist. The
  // own-profile RLS policy lets this read succeed with the user's session.
  const { data: profile } = await supabase
    .from("profiles")
    .select("approved, role")
    .eq("id", user.id)
    .maybeSingle();

  const approved = profile?.approved === true;
  const isAdmin = approved && profile?.role === "admin";
  const fallback = approved ? "/dashboard" : "/pending";

  if (path === "/login" && approved) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  if (path.startsWith("/admin") && !isAdmin) {
    return NextResponse.redirect(new URL(fallback, request.url));
  }

  if (path.startsWith("/dashboard") && !approved) {
    return NextResponse.redirect(new URL("/pending", request.url));
  }

  if (path === "/pending" && approved) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*", "/pending", "/login"],
};
