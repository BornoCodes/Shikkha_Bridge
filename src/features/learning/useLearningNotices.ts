import { useCallback, useEffect, useRef, useState } from "react";
import { learn } from "./learning.model";

type Notices = {
  unread: number;
  items: Array<{ id: string; message: string; route: string; read: boolean }>;
};
const empty: Notices = { unread: 0, items: [] };

export function useLearningNotices(
  token: string | undefined,
  open: boolean,
  onToast: (value: string) => void,
) {
  const [result, setResult] = useState<{ token: string; notices: Notices }>();
  const active = useRef(token);
  const delivered = useRef(new Set<string>());
  const ready = useRef(false);
  const toast = useRef(onToast);
  active.current = token;
  toast.current = onToast;

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const notices = await learn<Notices>(token, "/notices");
      if (active.current !== token) return;
      const fresh = notices.items.find(
        (item) =>
          !item.read &&
          (item.message.startsWith("+") ||
            item.message.startsWith("Level up")) &&
          !delivered.current.has(item.id),
      );
      if (ready.current && fresh) toast.current(fresh.message);
      for (const item of notices.items) delivered.current.add(item.id);
      ready.current = true;
      setResult({ token, notices });
    } catch {
      /* Retry on the next refresh. */
    }
  }, [token]);

  useEffect(() => {
    ready.current = false;
    delivered.current.clear();
    void refresh();
    const timer = window.setInterval(refresh, 20000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  async function read(id?: string) {
    if (!token) return;
    try {
      await learn(token, id ? "/notices/" + id + "/read" : "/notices/read", {});
      await refresh();
    } catch {
      /* Keep unread if the save failed. */
    }
  }

  return {
    ...(result?.token === token ? (result?.notices ?? empty) : empty),
    read,
  };
}
