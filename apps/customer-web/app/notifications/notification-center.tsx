"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Notification = {
  id: string;
  eventType: string;
  title: string;
  message: string;
  supplierId: string | null;
  branchId: string | null;
  resourceType: string | null;
  resourceId: string | null;
  readAt: string | null;
  createdAt: string;
};

function safeResourcePath(item: Notification): string | null {
  if (item.supplierId && /^[0-9a-f-]{36}$/i.test(item.supplierId)) {
    if (item.branchId && /^[0-9a-f-]{36}$/i.test(item.branchId))
      return `/partner/${item.supplierId}/branches/${item.branchId}/staff`;
    return `/partner/${item.supplierId}`;
  }
  return null;
}

export function NotificationCenter() {
  const router = useRouter();
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [cursor, setCursor] = useState<string | null>(null);

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const supabase = getSupabaseBrowserClient();
    const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
    if (!data.session) return null;
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/api/v1${path}`,
      {
        ...init,
        cache: "no-store",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
          ...(init.body ? { "Content-Type": "application/json" } : {}),
          ...init.headers,
        },
      },
    );
    if (!response.ok) throw new Error("Notifications are temporarily unavailable.");
    return response.status === 204 ? undefined : response.json();
  }, []);

  const refresh = useCallback(
    async (replace = true) => {
      try {
        const [count, page] = await Promise.all([
          request("/notifications/unread-count"),
          request("/notifications?limit=20"),
        ]);
        if (!count || !page) return;
        setUnreadCount((count as { unreadCount: number }).unreadCount);
        const result = page as { items: Notification[]; nextCursor: string | null };
        setItems((current) => (replace ? result.items : [...current, ...result.items]));
        setCursor(result.nextCursor);
        setError("");
      } catch (cause) {
        setError(
          cause instanceof Error ? cause.message : "Notifications are temporarily unavailable.",
        );
      }
    },
    [request],
  );

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function markRead(item: Notification) {
    if (!item.readAt)
      await request(`/notifications/${encodeURIComponent(item.id)}/read`, { method: "PATCH" });
    const path = safeResourcePath(item);
    if (path) {
      setOpen(false);
      router.push(path);
    }
    await refresh();
  }

  async function markAllRead() {
    await request("/notifications/read-all", { method: "PATCH" });
    await refresh();
  }

  return (
    <div className="notification-center">
      <button
        aria-expanded={open}
        aria-haspopup="true"
        className="button button-secondary"
        onClick={() => {
          setOpen((value) => !value);
          if (!open) void refresh();
        }}
        type="button"
      >
        Notifications <span aria-label={`${unreadCount} unread`}>({unreadCount})</span>
      </button>
      {open && (
        <section className="notification-popover" aria-label="Notifications">
          <div className="notification-heading">
            <strong>Notifications</strong>
            <button
              className="button button-quiet"
              disabled={unreadCount === 0}
              onClick={() => void markAllRead()}
              type="button"
            >
              Mark all read
            </button>
          </div>
          {error && (
            <p className="form-message form-error" role="alert">
              {error}
            </p>
          )}
          {items.length === 0 ? (
            <p className="operations-copy">No notifications yet.</p>
          ) : (
            <ul className="operations-list">
              {items.map((item) => (
                <li key={item.id} className={`notification-row${item.readAt ? "" : " is-unread"}`}>
                  <button
                    className="notification-link"
                    onClick={() => void markRead(item)}
                    type="button"
                  >
                    <strong>{item.title}</strong>
                    <span>{item.message}</span>
                    <time dateTime={item.createdAt}>
                      {new Date(item.createdAt).toLocaleString()}
                    </time>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {cursor && (
            <button
              className="button button-secondary"
              onClick={() =>
                void (async () => {
                  try {
                    const page = (await request(
                      `/notifications?limit=20&cursor=${encodeURIComponent(cursor)}`,
                    )) as { items: Notification[]; nextCursor: string | null };
                    setItems((current) => [...current, ...page.items]);
                    setCursor(page.nextCursor);
                  } catch (cause) {
                    setError(
                      cause instanceof Error
                        ? cause.message
                        : "More notifications could not be loaded.",
                    );
                  }
                })()
              }
              type="button"
            >
              Load more
            </button>
          )}
        </section>
      )}
    </div>
  );
}
