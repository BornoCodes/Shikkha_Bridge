import { useTranscriptApiSettingsController } from "./useTranscriptApiSettingsController";

export function TranscriptApiSettings({ token }: { token: string }) {
  const { status, saving, message, error, save } =
    useTranscriptApiSettingsController(token);
  return (
    <section className="panel">
      <h2>TranscriptAPI settings</h2>
      {status && (
        <p>
          {status.configured
            ? "Caption import is enabled."
            : "Waiting for a TranscriptAPI key."}
        </p>
      )}
      {status?.canSave && (
        <form className="form-stack" onSubmit={save}>
          <label>
            TranscriptAPI key
            <input
              type="password"
              name="key"
              autoComplete="new-password"
              spellCheck={false}
              maxLength={256}
              required
              disabled={saving}
              placeholder={status.configured ? "Enter a replacement key" : ""}
            />
          </label>
          <div className="controls">
            <button type="submit" className="button primary" disabled={saving}>
              {saving ? "Verifying key…" : "Verify and save key"}
            </button>
          </div>
        </form>
      )}
      {status && !status.canSave && (
        <p>Encrypted key storage is unavailable on this deployment.</p>
      )}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
