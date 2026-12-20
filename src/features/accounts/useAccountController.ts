import { useState, type FormEvent } from "react";
import { api, ApiError } from "../../shared/api";
import type { Session } from "./account.model";

export function useAccountController({
  done,
}: {
  done: (s: Session | null) => void;
}) {
  const [register, setRegister] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const submitAccount = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      done(await api<Session>(register ? "/register" : "/login", data));
    } catch (problem) {
      setError(
        problem instanceof ApiError
          ? problem.message
          : "The account service is unavailable.",
      );
    } finally {
      setBusy(false);
    }
  };

  return {
    register,
    setRegister,
    error,
    busy,
    submitAccount,
  };
}
