import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type UIEvent,
} from "react";
import { api } from "../../shared/api";
import type { Conversation, Message } from "./tutoring.model";

export function useTutorChatController({
  id,
  token,
}: {
  id: string;
  token: string;
}) {
  const [details, setDetails] = useState<Conversation>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [meetDraft, setMeetDraft] = useState<string>();
  const [more, setMore] = useState(false);
  const [notice, setNotice] = useState("");
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [paging, setPaging] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const restore = useRef<number | undefined>(undefined);
  const endpoint = "/tutor-chats/" + id;
  const merge = (incoming: Message[]) =>
    setMessages((previous) => {
      const items = new Map(previous.map((message) => [message.id, message]));
      for (const item of incoming) items.set(item.id, item);
      return Array.from(items.values()).sort((a, b) => a.id - b.id);
    });
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let first = true;
    const poll = async () => {
      try {
        const next = await api<Conversation>(endpoint, undefined, token);
        if (!active) return;
        setDetails(next);
        merge(next.messages);
        if (first) setMore(next.more);
        first = false;
      } catch (error) {
        if (active)
          setNotice(
            error instanceof Error ? error.message : "Chat is unavailable.",
          );
      } finally {
        if (active) timer = setTimeout(poll, 1800);
      }
    };
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [endpoint, token]);
  useLayoutEffect(() => {
    if (!scroll.current) return;
    if (restore.current !== undefined) {
      scroll.current.scrollTop += scroll.current.scrollHeight - restore.current;
      restore.current = undefined;
    } else if (follow.current)
      scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [messages]);
  const older = async () => {
    if (!messages.length) return;
    setPaging(true);
    try {
      const page = await api<Conversation>(
        endpoint + "?before=" + messages[0].id,
        undefined,
        token,
      );
      restore.current = scroll.current?.scrollHeight;
      merge(page.messages);
      setMore(page.more);
    } catch (error) {
      setNotice(String(error));
    } finally {
      setPaging(false);
    }
  };
  const saveMeeting = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setNotice("");
    try {
      const result = await api<{ meetUrl: string | null }>(
        endpoint + "/meeting",
        { url: meetDraft ?? details?.meetUrl ?? "" },
        token,
      );
      setDetails(
        (previous) => previous && { ...previous, meetUrl: result.meetUrl },
      );
      setMeetDraft(undefined);
    } catch (error) {
      setNotice(String(error));
    } finally {
      setSaving(false);
    }
  };

  const trackScroll = (event: UIEvent<HTMLDivElement>) => {
    const pane = event.currentTarget;
    follow.current =
      pane.scrollHeight - pane.clientHeight - pane.scrollTop < 70;
  };

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setNotice("");
    try {
      const message = await api<Message>(
        endpoint + "/messages",
        { body },
        token,
      );
      follow.current = true;
      merge([message]);
      setDraft((previous) => (previous === draft ? "" : previous));
    } catch (error) {
      setNotice(String(error));
    } finally {
      setSending(false);
    }
  };

  return {
    details,
    messages,
    draft,
    setDraft,
    meetDraft,
    setMeetDraft,
    more,
    notice,
    sending,
    saving,
    paging,
    scroll,
    older,
    saveMeeting,
    trackScroll,
    sendMessage,
  };
}
