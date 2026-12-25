import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../shared/api";
import { paisa } from "../trading/trading-ui";
import type { Order } from "../trading/trading.model";
import type { Slot, Directory } from "./tutoring.model";

export function useTutorWorkspaceController({
  session,
  navigate,
}: {
  session: { token: string; role: string };
  navigate: (page: string, id?: string) => void;
}) {
  const [directory, setDirectory] = useState<Directory>({
    tutors: [],
    chats: [],
  });
  const [slots, setSlots] = useState<Slot[]>([]);
  const [room, setRoom] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const load = async () => {
    const [people, appointments] = await Promise.all([
      api<Directory>("/tutor-chats", undefined, session.token),
      api<Slot[]>("/consultations", undefined, session.token),
    ]);
    setDirectory(people);
    setSlots(appointments);
  };
  useEffect(() => {
    if (room) return;
    const refresh = () =>
      void load().catch((error) => setNotice(error.message));
    refresh();
    const timer = setInterval(refresh, 5000);
    return () => clearInterval(timer);
  }, [session.token, room]);
  const act = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setNotice("");
    try {
      await work();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The request failed.");
    } finally {
      setBusy(false);
    }
  };
  const open = (payload: { tutor: string } | { slot: string }) =>
    act(async () => {
      const chat = await api<{ id: string }>(
        "/tutor-chats",
        payload,
        session.token,
      );
      setRoom(chat.id);
    });
  const offerConsultation = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void act(async () => {
      await api(
        "/consultations",
        {
          topic: data.get("topic"),
          starts: new Date(String(data.get("starts"))).toISOString(),
          minutes: Number(data.get("minutes")),
          price: paisa(data.get("price")) ?? 0,
        },
        session.token,
      );
      form.reset();
      await load();
    });
  };

  const bookConsultation = (slot: Slot) =>
    act(async () => {
      await api(
        (slot.price ? "/trading" : "") + "/consultations/" + slot.id + "/book",
        {},
        session.token,
      );
      await load();
    });

  const directCheckout = (slot: Slot) =>
    act(async () => {
      const order = await api<Order>(
        "/trading/wallet/orders",
        { consultation: slot.id, nonce: crypto.randomUUID() },
        session.token,
      );
      if (order.checkoutUrl) location.assign(order.checkoutUrl);
      else navigate("wallet", order.id);
    });

  return {
    directory,
    slots,
    room,
    setRoom,
    notice,
    busy,
    open,
    offerConsultation,
    bookConsultation,
    directCheckout,
  };
}
