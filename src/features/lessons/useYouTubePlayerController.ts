import { useEffect, useRef, useState } from "react";

type Player = {
  getCurrentTime?: () => number;
  pauseVideo?: () => void;
  seekTo?: (seconds: number, allowSeekAhead: boolean) => void;
  destroy: () => void;
};
type YoutubeApi = {
  Player: new (
    node: HTMLIFrameElement,
    options: {
      events: {
        onStateChange: (event: { data: number; target?: Player }) => void;
      };
    },
  ) => Player;
};
type YoutubeWindow = Window & {
  YT?: YoutubeApi;
  onYouTubeIframeAPIReady?: () => void;
};
let sdk: Promise<YoutubeApi> | undefined;

function loadPlayer() {
  const host = window as YoutubeWindow;
  if (host.YT?.Player) return Promise.resolve(host.YT);
  if (sdk) return sdk;
  sdk = new Promise<YoutubeApi>((resolve, reject) => {
    const previous = host.onYouTubeIframeAPIReady;
    host.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (host.YT?.Player) resolve(host.YT);
      else reject(new Error("YouTube player is unavailable."));
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      script.remove();
      reject(new Error("YouTube player is unavailable."));
    };
    document.head.append(script);
  }).catch((error) => {
    sdk = undefined;
    throw error;
  });
  return sdk;
}

export function useYouTubePlayerController({
  id,
  title,
  start = 0,
  end,
  onEnded,
  onPosition,
}: {
  id: string;
  title: string;
  start?: number;
  end?: number;
  onEnded: () => void;
  onPosition?: (seconds: number) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [trackingUnavailable, setTrackingUnavailable] = useState(false);
  const completed = useRef(onEnded);
  completed.current = onEnded;
  const position = useRef(onPosition);
  position.current = onPosition;
  useEffect(() => {
    const root = container.current;
    if (!root) return;
    setTrackingUnavailable(false);
    const src = new URL("https://www.youtube-nocookie.com/embed/" + id);
    src.searchParams.set("enablejsapi", "1");
    src.searchParams.set("origin", window.location.origin);
    if (start) src.searchParams.set("start", String(start));
    if (end && end > start) src.searchParams.set("end", String(end));
    const frame = document.createElement("iframe");
    frame.className = "youtube-player";
    frame.title = title;
    frame.src = src.href;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.allow = "encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen = true;
    root.append(frame);
    let active = true;
    let finished = false;
    let correctedStart = false;
    let player: Player | undefined;
    let clock: number | undefined;
    const clearClock = () => {
      if (clock !== undefined) {
        window.clearInterval(clock);
        clock = undefined;
      }
    };
    const finish = () => {
      clearClock();
      if (!active || finished) return;
      finished = true;
      completed.current();
    };
    const observe = (target?: Player) => {
      const time = target?.getCurrentTime?.();
      if (!active || time === undefined || !Number.isFinite(time)) return;
      if (end !== undefined && time >= end) {
        target?.pauseVideo?.();
        finish();
      } else if (time >= start) {
        position.current?.(time);
        correctedStart = false;
      } else if (!correctedStart) {
        correctedStart = true;
        target?.seekTo?.(start, true);
      }
    };
    void loadPlayer()
      .then((api) => {
        if (active)
          player = new api.Player(frame, {
            events: {
              onStateChange: (event) => {
                if (!active) return;
                clearClock();
                if (event.data === 0) finish();
                if (event.data === 1) {
                  if (finished) {
                    finished = false;
                    (event.target ?? player)?.seekTo?.(start, true);
                  }
                  const target = event.target ?? player;
                  clock = window.setInterval(() => observe(target), 250);
                  observe(target);
                }
              },
            },
          });
      })
      .catch(() => {
        if (active) setTrackingUnavailable(true);
      });
    return () => {
      active = false;
      clearClock();
      player?.destroy();
      frame.remove();
    };
  }, [id, title, start, end]);

  return { container, trackingUnavailable };
}
