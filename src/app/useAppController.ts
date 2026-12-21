import { useCallback, useEffect, useRef, useState } from "react";
import { House } from "lucide-react";
import { api, ApiError } from "../shared/api";
import { read } from "../shared/storage";
import { initial, lessons } from "./demo-data";
import type { Session } from "../features/accounts/account.model";
import { type State } from "../features/workspace/workspace.model";
import {
  navigation,
  teacherNavigation,
  adminNavigation,
  pendingNavigation,
  studentTools,
  titles,
  validPage,
  readLesson,
} from "./navigation";

import { dashboardMetrics } from "../features/workspace/dashboard.model";

const pagesWithDetail = new Set(["lessons", "trade", "wallet", "my-sales", "payment"]);

export function useAppController() {
  const [state, setState] = useState<State>(() => ({
    ...initial,
    ...read("sb-workspace", initial),
  }));
  const [session, setSession] = useState<Session | null>(() =>
    read("sb-session", null),
  );
  const [requestedRoute, setRoute] = useState(validPage),
    [requestedLesson, setLesson] = useState(readLesson);
  const role = session?.role ?? "student";
  const teacherPending = role === "teacher" && !session?.approved;
  const groups =
    role === "admin"
      ? adminNavigation
      : role === "teacher"
        ? teacherPending
          ? pendingNavigation
          : teacherNavigation
        : navigation;
  const visibleItems = groups.flatMap(
    (group) =>
      [...group.items] as ReadonlyArray<
        readonly [string, string, typeof House]
      >,
  );
  const permitted = new Set(visibleItems.map(([key]) => key));
  if (role === "student") studentTools.forEach((key) => permitted.add(key));
  const route = permitted.has(requestedRoute) ? requestedRoute : "dashboard";
  const lesson = pagesWithDetail.has(route) ? requestedLesson : "";
  const routeTitle =
    visibleItems.find(([key]) => key === route)?.[1] ?? titles[route];
  const token = session?.token;
  const currentToken = useRef(token);
  currentToken.current = token;
  const [sidebar, setSidebar] = useState(false),
    [overlay, setOverlay] = useState(""),
    [query, setQuery] = useState(""),
    [toast, setToast] = useState("");
  const [published, setPublished] = useState<typeof lessons>([]);
  const [loadedAccount, setLoadedAccount] = useState("");
  const change = (update: (data: State) => State) => setState(update);
  const navigate = (page: string, id?: string) => {
    const destination = permitted.has(page) ? page : "dashboard";
    location.hash =
      destination + (pagesWithDetail.has(destination) && id ? "/" + id : "");
    setSidebar(false);
    setOverlay("");
    setQuery("");
  };
  useEffect(() => {
    const sync = () => {
      setRoute(validPage());
      setLesson(readLesson());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    localStorage.setItem("sb-session", JSON.stringify(session));
  }, [session]);

  const refreshProfile = useCallback(async () => {
    if (!token) return;
    try {
      const profile = await api<Omit<Session, "token">>(
        "/session",
        undefined,
        token,
      );
      setSession((current) => {
        if (current?.token !== token) return current;
        if (
          current.name === profile.name &&
          current.role === profile.role &&
          current.approved === profile.approved
        )
          return current;
        return { ...profile, token };
      });
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 401 &&
        currentToken.current === token
      ) {
        setState({ ...initial, ...read("sb-workspace", initial) });
        setSession(null);
        setOverlay("account");
        setToast("Your session expired. Sign in again.");
      }
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    void refreshProfile();
    const onFocus = () => void refreshProfile();
    window.addEventListener("focus", onFocus);
    const timer = teacherPending ? setInterval(onFocus, 7500) : undefined;
    return () => {
      window.removeEventListener("focus", onFocus);
      clearInterval(timer);
    };
  }, [token, teacherPending, refreshProfile]);

  useEffect(() => {
    if (!token || role !== "student") {
      setLoadedAccount("");
      return;
    }
    let active = true;
    api<{ data: State | null }>("/workspace", undefined, token)
      .then(({ data }) => {
        if (active) {
          setState({
            ...initial,
            ...data,
            attempts: data?.attempts ?? [],
            watched: data?.watched ?? [],
          });
          setLoadedAccount(token);
        }
      })
      .catch(() => {
        if (active) setToast("Could not load your synced workspace.");
      });
    return () => {
      active = false;
    };
  }, [token, role]);
  useEffect(() => {
    if (!token) {
      localStorage.setItem("sb-workspace", JSON.stringify(state));
      return;
    }
    if (role !== "student" || loadedAccount !== token) return;
    const write = setTimeout(() => {
      api("/workspace", state, token).catch(() =>
        setToast("Workspace sync failed."),
      );
    }, 450);
    return () => clearTimeout(write);
  }, [state, token, role, loadedAccount]);
  useEffect(() => {
    const url = new URL(location.href);
    const payment = url.searchParams.get("payment");
    if (payment) {
      setToast(
        payment === "paid"
          ? "Payment confirmed. Your notes are unlocked and ready to access."
          : payment === "failed"
            ? "Payment failed. Please try again."
            : payment === "cancelled"
              ? "Payment was cancelled."
              : "The payment is awaiting confirmation.",
      );
      url.searchParams.delete("payment");
      history.replaceState(null, "", url);
    }
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOverlay("search");
      }
      if (e.key === "Escape") setOverlay("");
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  const preparingLessons = published.some((lesson) =>
    lesson.segments.some(
      (segment) =>
        segment.preparation === "queued" ||
        segment.preparation === "processing",
    ),
  );
  useEffect(() => {
    if (role !== "student") return;
    let active = true;
    const refresh = () =>
      api<typeof lessons>("/lessons")
        .then((result) => {
          if (active) setPublished(result);
        })
        .catch(() => {});
    void refresh();
    window.addEventListener("focus", refresh);
    const interval = preparingLessons ? 3500 : lesson ? 15000 : undefined;
    const timer = interval ? setInterval(refresh, interval) : undefined;
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
      clearInterval(timer);
    };
  }, [route, token, role, preparingLessons, lesson]);
  const catalog = [...lessons, ...published, ...state.custom].filter(
    (item) => !state.removed.includes(item.id),
  );
  const metrics = dashboardMetrics(state, catalog, Boolean(session));
  const name = session?.name || "Ayesha Rahman";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const searchItems: Array<readonly [string, string]> = [
    ...visibleItems.map(([key, label]) => [key, label] as const),
    ...(role === "student"
      ? [
          ...studentTools.map((key) => [key, titles[key]] as const),
          ...catalog.map((item) => ["lessons/" + item.id, item.title] as const),
        ]
      : []),
  ];
  const matches = searchItems.filter(
    ([key, label]) =>
      key !== "dashboard" &&
      label.toLowerCase().includes(query.trim().toLowerCase()),
  );

  const changeSession = (value: Session | null) => {
    setState(
      value
        ? { ...initial, attempts: [], watched: [] }
        : { ...initial, ...read("sb-workspace", initial) },
    );
    setSession(value);
    navigate("dashboard");
  };

  return {
    state,
    session,
    changeSession,
    role,
    groups,
    route,
    lesson,
    routeTitle,
    sidebar,
    setSidebar,
    overlay,
    setOverlay,
    query,
    setQuery,
    toast,
    setToast,
    change,
    navigate,
    refreshProfile,
    catalog,
    metrics,
    name,
    initials,
    matches,
  };
}
