import { useCaptionImportController } from "./useCaptionImportController";

export function CaptionsField({
  name,
  existing,
  required = false,
}: {
  name: string;
  existing?: string;
  required?: boolean;
}) {
  const { value, setValue, error, reading, importCaptions } =
    useCaptionImportController({ existing });
  return (
    <>
      <label>
        Transcript
        <textarea
          name={name}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          maxLength={24000}
          placeholder="Paste the transcript or import a caption file"
          required={required}
        />
      </label>
      <label>
        Import captions (.vtt, .srt, .txt)
        <input
          type="file"
          accept=".vtt,.srt,.txt"
          disabled={reading}
          onChange={importCaptions}
        />
      </label>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
