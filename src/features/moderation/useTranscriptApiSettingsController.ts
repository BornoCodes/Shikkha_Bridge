import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../shared/api";
import { field } from "../../shared/forms";

type TranscriptApiStatus = { configured: boolean; canSave: boolean };
const endpoint = "/admin/settings/transcript-api";

export function useTranscriptApiSettingsController(token: string) {
  const [status, setStatus] = useState<TranscriptApiStatus>();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api<TranscriptApiStatus>(endpoint, undefined, token)
      .then((value) => {
        if (active) setStatus(value);
      })
      .catch(() => {
        if (active) setError("TranscriptAPI settings could not be loaded.");
      });
    return () => {
      active = false;
    };
  }, [token]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || !status?.canSave) return;
    const form = event.currentTarget;
    const key = field(new FormData(form), "key");
    if (!key) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      setStatus(await api<TranscriptApiStatus>(endpoint, { key }, token));
      form.reset();
      setMessage("TranscriptAPI key verified and saved.");
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "TranscriptAPI settings could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  };

  return { status, saving, message, error, save };
}
