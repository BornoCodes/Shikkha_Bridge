import { useCallback, useEffect, useRef, useState } from "react";
import { academicApi, type Notifications } from "./academic.model";

const changeEvent = "shikkhabridge:academic-reminders";
const empty: Notifications = { unread: 0, reminders: [] };

export function remindersChanged() {
  window.dispatchEvent(new Event(changeEvent));
}

export function useAcademicReminders(token: string | undefined, open: boolean) {
  const [loaded, setLoaded] = useState<{
    token: string;
    data: Notifications;
  }>();
  const current = useRef(token);
  current.current = token;
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    if (!token) return;
    const request = ++sequence.current;
    try {
      const data = await academicApi<Notifications>(token, "/reminders");
      if (current.current === token && request === sequence.current)
        setLoaded({ token, data });
    } catch {
      // Keep the last update and retry on the next refresh.
    }
  }, [token]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener(changeEvent, refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(changeEvent, refresh);
    };
  }, [refresh]);
  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  async function markRead(id?: string) {
    if (!token) return;
    try {
      await academicApi(
        token,
        id ? "/reminders/" + id + "/read" : "/reminders/read",
        {},
      );
      await refresh();
    } catch {
      // Leave the reminder unread when the write fails.
    }
  }

  return {
    ...(loaded && loaded.token === token ? loaded.data : empty),
    markRead,
  };
}
