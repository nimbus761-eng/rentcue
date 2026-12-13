import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";

function createRedirectWithCookies(
  url: URL,
  sourceResponse: NextResponse
): NextResponse {
  const redirectResponse = NextResponse.redirect(url);
  for (const cookie of sourceResponse.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }
  return redirectResponse;
}

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const isAdminLoginRoute = pathname === "/admin/login";
  const isAnyAdminRoute =
    pathname === "/admin" || pathname.startsWith("/admin/");
  const isProtectedAdminRoute = isAnyAdminRoute && !isAdminLoginRoute;
  const isPortalRoute =
    pathname === "/portal" || pathname.startsWith("/portal/");
  const isRootRoute = pathname === "/";
  const isLegacyLoginRoute = pathname === "/login";

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    if (isProtectedAdminRoute) {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }
    if (isPortalRoute) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  // Always validate the session against Supabase Auth via getUser().
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    if (isProtectedAdminRoute) {
      return createRedirectWithCookies(
        new URL("/admin/login", request.url),
        supabaseResponse
      );
    }
    if (isPortalRoute) {
      return createRedirectWithCookies(
        new URL("/", request.url),
        supabaseResponse
      );
    }
    // Public routes: "/", "/admin/login", "/login"
    return supabaseResponse;
  }

  const shouldEvaluateRole =
    isAnyAdminRoute || isPortalRoute || isRootRoute || isLegacyLoginRoute;

  if (shouldEvaluateRole) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile || !profile.is_active) {
      await supabase.auth.signOut();

      const targetPath = isAnyAdminRoute ? "/admin/login" : "/";
      const alreadyShowingDisabledError =
        pathname === targetPath &&
        searchParams.get("error") === "account_disabled";

      if (!alreadyShowingDisabledError) {
        const disabledUrl = new URL(targetPath, request.url);
        disabledUrl.searchParams.set("error", "account_disabled");
        return createRedirectWithCookies(disabledUrl, supabaseResponse);
      }

      return supabaseResponse;
    }

    if (profile.role === "admin") {
      if (isAdminLoginRoute || isRootRoute || isLegacyLoginRoute) {
        return createRedirectWithCookies(
          new URL("/admin", request.url),
          supabaseResponse
        );
      }
    } else {
      // Authenticated rentee: block all /admin/* (including /admin/login), /, and /login
      if (isAnyAdminRoute || isRootRoute || isLegacyLoginRoute) {
        return createRedirectWithCookies(
          new URL("/portal", request.url),
          supabaseResponse
        );
      }
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
