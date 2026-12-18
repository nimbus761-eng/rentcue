"use client";

import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { LoadingOverlay } from "@/components/ui/LoadingOverlay";

export interface ShowLoadingOptions {
  delayMs?: number;
}

export interface LoadingOverlayContextValue {
  showLoading: (
    message?: string,
    submessage?: string,
    options?: ShowLoadingOptions
  ) => void;
  hideLoading: () => void;
  isLoading: boolean;
}

const LoadingOverlayContext = createContext<LoadingOverlayContextValue | null>(
  null
);

const NOOP_CONTEXT: LoadingOverlayContextValue = {
  showLoading: () => {},
  hideLoading: () => {},
  isLoading: false,
};

export function useLoadingOverlay(): LoadingOverlayContextValue {
  const ctx = useContext(LoadingOverlayContext);
  return ctx ?? NOOP_CONTEXT;
}

function RouteTransitionListener({
  onStart,
  onComplete,
}: {
  onStart: () => void;
  onComplete: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    onComplete();
  }, [pathname, searchParams, onComplete]);

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;

      const targetAttr = anchor.getAttribute("target");
      if (targetAttr && targetAttr !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const href = anchor.getAttribute("href");
      if (
        !href ||
        href.startsWith("#") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:")
      ) {
        return;
      }

      try {
        const nextUrl = new URL(anchor.href, window.location.href);
        if (nextUrl.origin !== window.location.origin) return;
        if (
          nextUrl.pathname === window.location.pathname &&
          nextUrl.search === window.location.search
        ) {
          return;
        }
      } catch {
        return;
      }

      onStart();
    }

    document.addEventListener("click", handleClick, true);
    return () => {
      document.removeEventListener("click", handleClick, true);
    };
  }, [onStart]);

  return null;
}

interface OverlayState {
  open: boolean;
  message: string;
  submessage?: string;
}

export function LoadingOverlayProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<OverlayState>({
    open: false,
    message: "Loading…",
    submessage: undefined,
  });
  const delayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearPendingTimer = useCallback(() => {
    if (delayTimerRef.current) {
      clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
  }, []);

  const showLoading = useCallback(
    (
      message = "Loading…",
      submessage?: string,
      options?: ShowLoadingOptions
    ) => {
      clearPendingTimer();
      const delayMs = options?.delayMs ?? 0;

      if (delayMs > 0) {
        delayTimerRef.current = setTimeout(() => {
          delayTimerRef.current = null;
          setState({ open: true, message, submessage });
        }, delayMs);
      } else {
        setState({ open: true, message, submessage });
      }
    },
    [clearPendingTimer]
  );

  const hideLoading = useCallback(() => {
    clearPendingTimer();
    setState((prev) => (prev.open ? { ...prev, open: false } : prev));
  }, [clearPendingTimer]);

  const handleRouteStart = useCallback(() => {
    showLoading("Loading…", undefined, { delayMs: 120 });
  }, [showLoading]);

  useEffect(() => {
    return () => clearPendingTimer();
  }, [clearPendingTimer]);

  const contextValue = useMemo<LoadingOverlayContextValue>(
    () => ({
      showLoading,
      hideLoading,
      isLoading: state.open,
    }),
    [showLoading, hideLoading, state.open]
  );

  return (
    <LoadingOverlayContext.Provider value={contextValue}>
      <Suspense fallback={null}>
        <RouteTransitionListener
          onStart={handleRouteStart}
          onComplete={hideLoading}
        />
      </Suspense>
      {children}
      <LoadingOverlay
        open={state.open}
        message={state.message}
        submessage={state.submessage}
      />
    </LoadingOverlayContext.Provider>
  );
}
