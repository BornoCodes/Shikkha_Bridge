import { useCallback, useEffect, useState } from "react";
import { api } from "../../shared/api";
import type { MarketNotification } from "./marketplace.model";

export function useMarketNotifications(
  token: string | undefined,
  enabled: boolean,
  open: boolean,
) {
  const [items, setItems] = useState<MarketNotification[]>([]);

  const load = useCallback(async () => {
    if (!token || !enabled) {
      setItems([]);
      return;
    }
    try {
      setItems(
        await api<MarketNotification[]>(
          "/market/notifications",
          undefined,
          token,
        ),
      );
    } catch {
      /* Ignore transient notification polling errors */
    }
  }, [token, enabled]);

  useEffect(() => {
    void load();
    if (!token || !enabled) return;
    const timer = setInterval(() => void load(), 20000);
    return () => clearInterval(timer);
  }, [load, token, enabled]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  return items;
}
