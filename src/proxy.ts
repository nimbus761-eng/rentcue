import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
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

function getHomePathForProfile(profile: {
  role: string;
  status: string;
  is_active: boolean;
}): string {
  if (profile.role === "admin") {
    return "/admin";
  }
  if (profile.role === "owner") {
    return profile.status === "active" && profile.is_active
      ? "/owner"
      : "/owner/pending";
  }
  return "/portal";
}

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  const isMaintenanceRoute = pathname === "/maintenance";
  const isPwaPublicRoute =
    pathname === "/offline" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname.startsWith("/icons/");

  if (isMaintenanceRoute || isPwaPublicRoute) {
    return NextResponse.next({ request });
  }

  const isRootRoute = pathname === "/";
  const isLegacyLoginRoute = pathname === "/login";

  const isPortalLoginRoute = pathname === "/portal/login";
  const isAnyPortalRoute =
    pathname === "/portal" || pathname.startsWith("/portal/");
  const isProtectedPortalRoute = isAnyPortalRoute && !isPortalLoginRoute;

  const isOwnerLoginRoute = pathname === "/owner/login";
  const isOwnerRegisterRoute = pathname === "/owner/register";
  const isOwnerPendingRoute = pathname === "/owner/pending";
  const isAnyOwnerRoute =
    pathname === "/owner" || pathname.startsWith("/owner/");
  const isProtectedOwnerWorkspace =
    isAnyOwnerRoute &&
    !isOwnerLoginRoute &&
    !isOwnerRegisterRoute &&
    !isOwnerPendingRoute;

  const isAdminLoginRoute = pathname === "/admin/login";
  const isAnyAdminRoute =
    pathname === "/admin" || pathname.startsWith("/admin/");
  const isProtectedAdminRoute = isAnyAdminRoute && !isAdminLoginRoute;

  const config = getSupabaseConfig();
  if (!config) {
    if (isProtectedAdminRoute) {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }
    if (isProtectedOwnerWorkspace || isOwnerPendingRoute) {
      return NextResponse.redirect(new URL("/owner/login", request.url));
    }
    if (isProtectedPortalRoute) {
      return NextResponse.redirect(new URL("/portal/login", request.url));
    }
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  try {
    const supabase = createServerClient<Database>(config.url, config.anonKey, {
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

    const {
      data: { user },
    } = await supabase.auth.getUser();

    // Unauthenticated visitors
    if (!user) {
      if (isProtectedAdminRoute) {
        return createRedirectWithCookies(
          new URL("/admin/login", request.url),
          supabaseResponse
        );
      }
      if (isProtectedOwnerWorkspace || isOwnerPendingRoute) {
        return createRedirectWithCookies(
          new URL("/owner/login", request.url),
          supabaseResponse
        );
      }
      if (isProtectedPortalRoute) {
        return createRedirectWithCookies(
          new URL("/portal/login", request.url),
          supabaseResponse
        );
      }
      // Public routes: "/", "/login", "/portal/login", "/owner/login", "/owner/register", "/admin/login"
      return supabaseResponse;
    }

    const shouldEvaluateRole =
      isAnyAdminRoute ||
      isAnyOwnerRoute ||
      isAnyPortalRoute ||
      isRootRoute ||
      isLegacyLoginRoute;

    if (!shouldEvaluateRole) {
      return supabaseResponse;
    }

    const [{ data: profile }, { data: settings }] = await Promise.all([
      supabase
        .from("profiles")
        .select("role, status, is_active")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("system_settings")
        .select("maintenance_mode")
        .eq("id", 1)
        .maybeSingle(),
    ]);

    const maintenanceMode = Boolean(settings?.maintenance_mode);

    if (!profile) {
      await supabase.auth.signOut();
      const targetPath = isAnyAdminRoute
        ? "/admin/login"
        : isAnyOwnerRoute
          ? "/owner/login"
          : "/portal/login";
      const alreadyShowingError =
        pathname === targetPath &&
        searchParams.get("error") === "account_disabled";

      if (!alreadyShowingError) {
        const disabledUrl = new URL(targetPath, request.url);
        disabledUrl.searchParams.set("error", "account_disabled");
        return createRedirectWithCookies(disabledUrl, supabaseResponse);
      }
      return supabaseResponse;
    }

    // 1. Super Admin role
    if (profile.role === "admin") {
      if (profile.status !== "active" || !profile.is_active) {
        await supabase.auth.signOut();
        const url = new URL("/admin/login", request.url);
        url.searchParams.set("error", "account_disabled");
        return createRedirectWithCookies(url, supabaseResponse);
      }

      if (
        isAdminLoginRoute ||
        isRootRoute ||
        isLegacyLoginRoute ||
        isAnyOwnerRoute ||
        isAnyPortalRoute
      ) {
        return createRedirectWithCookies(
          new URL("/admin", request.url),
          supabaseResponse
        );
      }

      return supabaseResponse;
    }

    // 2. Owner role
    if (profile.role === "owner") {
      const isActiveOwner =
        profile.status === "active" && Boolean(profile.is_active);

      if (!isActiveOwner) {
        if (!isOwnerPendingRoute) {
          return createRedirectWithCookies(
            new URL("/owner/pending", request.url),
            supabaseResponse
          );
        }
        return supabaseResponse;
      }

      if (maintenanceMode && (isProtectedOwnerWorkspace || isRootRoute)) {
        return createRedirectWithCookies(
          new URL("/maintenance", request.url),
          supabaseResponse
        );
      }

      if (
        isOwnerLoginRoute ||
        isOwnerRegisterRoute ||
        isOwnerPendingRoute ||
        isRootRoute ||
        isLegacyLoginRoute ||
        isAnyAdminRoute ||
        isAnyPortalRoute
      ) {
        return createRedirectWithCookies(
          new URL(maintenanceMode ? "/maintenance" : "/owner", request.url),
          supabaseResponse
        );
      }

      return supabaseResponse;
    }

    // 3. Tenant role
    const isActiveTenant =
      profile.status === "active" && Boolean(profile.is_active);

    if (!isActiveTenant) {
      await supabase.auth.signOut();
      const alreadyShowingSuspended =
        pathname === "/portal/login" &&
        searchParams.get("error") === "account_suspended";

      if (!alreadyShowingSuspended) {
        const suspendedUrl = new URL("/portal/login", request.url);
        suspendedUrl.searchParams.set("error", "account_suspended");
        return createRedirectWithCookies(suspendedUrl, supabaseResponse);
      }
      return supabaseResponse;
    }

    if (maintenanceMode && isProtectedPortalRoute) {
      return createRedirectWithCookies(
        new URL("/maintenance", request.url),
        supabaseResponse
      );
    }

    if (
      isAnyAdminRoute ||
      isAnyOwnerRoute ||
      isPortalLoginRoute ||
      isRootRoute ||
      isLegacyLoginRoute
    ) {
      return createRedirectWithCookies(
        new URL(
          maintenanceMode ? "/maintenance" : getHomePathForProfile(profile),
          request.url
        ),
        supabaseResponse
      );
    }

    return supabaseResponse;
  } catch (err) {
    console.error("[proxy] Unexpected middleware error:", err);
    return NextResponse.next({ request });
  }
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
