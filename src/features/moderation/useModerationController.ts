import { useEffect, useState } from "react";
import { api } from "../../shared/api";
import type { Props } from "../../app/page-props";
import type { AdminData } from "./moderation.model";

export function useModerationController({
  session,
  notice,
}: Pick<Props, "session" | "notice">) {
  const [info, setInfo] = useState<AdminData>();
  const load = () =>
    api<AdminData>("/admin", undefined, session?.token)
      .then(setInfo)
      .catch(() => notice("Moderation service unavailable."));
  useEffect(() => {
    if (session?.role === "admin") void load();
  }, [session]);
  const action = async (path: string, itemId: string) => {
    if (session?.role !== "admin") return;
    try {
      await api("/admin/" + path, { id: itemId }, session.token);
      await load();
    } catch (error) {
      notice(
        error instanceof Error ? error.message : "Moderation action failed.",
      );
    }
  };
  const reviewPayout = (item: AdminData["payouts"][number]) => {
    if (
      window.confirm(
        "Send or reconcile this bKash payout for ৳" + item.amount + "?",
      )
    )
      void action("disburse", item.id);
  };

  return { info, action, reviewPayout };
}
