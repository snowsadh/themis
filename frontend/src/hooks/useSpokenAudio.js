import { useCallback, useEffect, useRef, useState } from "react";
import { voiceRequest } from "../utils/voice";

export function useSpokenAudio(fishAudio, character) {
  const active = useRef(null);
  const fishUnavailable = useRef(false);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");

  const stop = useCallback(() => {
    active.current?.abort();
    active.current = null;
    setStatus(null);
  }, []);
  useEffect(() => () => active.current?.abort(), []);

  const play = useCallback(
    (speaker, text, delivery, onFinish) => {
      stop();
      setError("");
      const controller = new AbortController();
      const { signal } = controller;
      active.current = controller;
      const finish = (message = "") => {
        if (signal.aborted) return;
        stop();
        setError(message);
        onFinish?.();
      };
      const speaking = () => {
        if (!signal.aborted) setStatus({ speaker, loading: false });
      };
      const browserVoice = () => {
        if (signal.aborted) return;
        const synth = window.speechSynthesis;
        const failed = () =>
          finish("Audio unavailable. Continue using the text below.");
        if (!synth) return failed();
        const line = new SpeechSynthesisUtterance(text);
        const voices = synth.getVoices().filter((v) => v.lang.startsWith("en"));
        const lowerVoice =
          speaker === "judge"
            ? character !== "phoenix"
            : character === "phoenix";
        line.voice = voices[lowerVoice ? 0 : 1] || voices[0] || null;
        line.lang = line.voice?.lang || "en-IN";
        line.pitch = lowerVoice ? 0.85 : 1.05;
        line.rate = speaker === "judge" ? 0.94 : 1;
        const timer = setTimeout(failed, 5000);
        signal.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            synth.cancel();
          },
          { once: true },
        );
        line.onstart = () => {
          clearTimeout(timer);
          speaking();
        };
        line.onend = () => finish();
        line.onerror = failed;
        try {
          synth.speak(line);
        } catch {
          failed();
        }
      };

      setStatus({ speaker, loading: true });
      if (!fishAudio || fishUnavailable.current) {
        browserVoice();
        return;
      }
      async function fishVoice() {
        try {
          const response = await voiceRequest(
            "speak",
            JSON.stringify({ speaker, text, delivery, character }),
            signal,
            "application/json",
          );
          const clip = await response.blob();
          if (signal.aborted) return;
          const url = URL.createObjectURL(clip);
          const player = new Audio(url);
          signal.addEventListener(
            "abort",
            () => {
              player.onended = player.onerror = null;
              player.pause();
              URL.revokeObjectURL(url);
            },
            { once: true },
          );
          let fallbackStarted = false;
          const fallback = () => {
            if (fallbackStarted || signal.aborted) return;
            fallbackStarted = true;
            player.onended = player.onerror = null;
            player.pause();
            browserVoice();
          };
          player.onended = () => finish();
          player.onerror = fallback;
          try {
            await player.play();
            if (!fallbackStarted) speaking();
          } catch {
            fallback();
          }
        } catch {
          if (signal.aborted) return;
          fishUnavailable.current = true;
          browserVoice();
        }
      }
      void fishVoice();
    },
    [fishAudio, character, stop],
  );
  return {
    play,
    stop,
    status,
    error,
    supported: fishAudio || !!window.speechSynthesis,
  };
}
