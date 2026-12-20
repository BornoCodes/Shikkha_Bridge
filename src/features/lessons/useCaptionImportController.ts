import { useState, type ChangeEvent } from "react";

export function useCaptionImportController({
  existing,
}: {
  existing?: string;
}) {
  const [value, setValue] = useState(existing ?? "");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const importCaptions = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    setReading(true);
    setError("");
    try {
      if (file.size > 150000 || !/\.(vtt|srt|txt)$/i.test(file.name))
        throw Error("Choose a VTT, SRT, or TXT file under 150 KB.");
      const content = (await file.text())
        .replace(/\r\n?/g, "\n")
        .replace(/^\uFEFF/, "");
      const text = /\.txt$/i.test(file.name)
        ? content.trim()
        : content
            .split(/\n\s*\n/)
            .flatMap((block) => {
              const lines = block.split("\n");
              const index = lines.findIndex((line) => line.includes("-->"));
              if (index < 0) return [];
              const parts = lines[index]
                .split("-->")[0]
                .trim()
                .replace(",", ".")
                .split(":")
                .map(Number);
              const time = Math.floor(
                parts.reduce((seconds, part) => seconds * 60 + part, 0),
              );
              const cue = lines
                .slice(index + 1)
                .join(" ")
                .replace(/<[^>]*>/g, "")
                .trim();
              return cue
                ? [(Number.isFinite(time) ? "[" + time + "s] " : "") + cue]
                : [];
            })
            .join("\n");
      if (!text || text.length > 24000)
        throw Error(
          "Use captions with between 1 and 24,000 characters after importing.",
        );
      setValue(text);
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "The captions could not be imported.",
      );
    } finally {
      setReading(false);
    }
  };

  return {
    value,
    setValue,
    error,
    reading,
    importCaptions,
  };
}
