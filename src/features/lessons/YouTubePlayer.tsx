import { useYouTubePlayerController } from "./useYouTubePlayerController";

export function YouTubePlayer({
  id,
  title,
  start = 0,
  end,
  onEnded,
}: {
  id: string;
  title: string;
  start?: number;
  end?: number;
  onEnded: () => void;
}) {
  const { container, trackingUnavailable } = useYouTubePlayerController({
    id,
    title,
    start,
    end,
    onEnded,
  });
  return (
    <div>
      <div ref={container} />
      {trackingUnavailable && (
        <p role="status">
          Playback tracking could not start. Reload the lesson and try again.
        </p>
      )}
    </div>
  );
}
