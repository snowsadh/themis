import { useEffect, useRef, useState } from "react";
import { useGameStore } from "../store/gameStore";
import { voiceRequest } from "../utils/voice";

const recordingLimit = 120000;

export function useDictation(side, fishAudio, suspended) {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [useBrowser, setUseBrowser] = useState(false);
  const [retryClip, setRetryClip] = useState(null);
  const active = useRef(null);
  const Recognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  const mimeType =
    !useBrowser &&
    fishAudio &&
    navigator.mediaDevices?.getUserMedia &&
    ["audio/webm", "audio/mp4", "audio/ogg"].find((type) =>
      window.MediaRecorder?.isTypeSupported(type),
    );
  const write = (text) => useGameStore.getState().setDraft(side, text);
  const read = () => useGameStore.getState().drafts[side];

  useEffect(() => () => active.current?.cancel(), []);

  useEffect(() => {
    if (suspended) active.current?.stop?.();
  }, [suspended]);

  async function transcribe(clip) {
    const controller = new AbortController();
    active.current = { cancel: () => controller.abort() };
    setRetryClip(null);
    setError("");
    setStatus("Transcribing…");
    try {
      const response = await voiceRequest(
        "transcribe",
        clip,
        controller.signal,
        clip.type,
      );
      const { text } = await response.json();
      if (!controller.signal.aborted) write(`${read()} ${text}`.trim());
    } catch (err) {
      if (!controller.signal.aborted) {
        if (Recognition && err.status >= 500) {
          setUseBrowser(true);
          setError(
            "Fish transcription is unavailable. Retry this clip, use browser dictation for a new recording, or type your argument.",
          );
        } else {
          setError(`${err.message} Your draft is still here.`);
        }
        setRetryClip(clip);
      }
    } finally {
      if (!controller.signal.aborted) {
        active.current = null;
        setStatus("");
      }
    }
  }

  async function record() {
    const controller = new AbortController();
    let stream;
    let recorder;
    let timer;
    const end = () => {
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
    active.current = {
      cancel: () => {
        controller.abort();
        if (recorder?.state === "recording") recorder.stop();
        end();
      },
      stop: () => {
        if (recorder?.state === "recording") recorder.stop();
        else if (!recorder) {
          controller.abort();
          active.current = null;
          setStatus("");
        }
      },
    };
    setStatus("Opening microphone…");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (controller.signal.aborted) {
        end();
        return;
      }
      recorder = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: 64000,
      });
      const chunks = [];
      recorder.ondataavailable = (event) => chunks.push(event.data);
      recorder.onerror = () => {
        controller.abort();
        end();
        active.current = null;
        setStatus("");
        setError("Recording stopped. Try again or type your argument.");
      };
      recorder.onstop = () => {
        end();
        if (controller.signal.aborted) return;
        void transcribe(new Blob(chunks, { type: mimeType }));
      };
      recorder.start();
      timer = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, recordingLimit);
      setStatus("Recording");
    } catch (err) {
      end();
      if (controller.signal.aborted) return;
      active.current = null;
      setStatus("");
      setError(
        err.name === "NotAllowedError"
          ? "Allow microphone access in your browser, or type your argument."
          : "The microphone could not start. Try again or type your argument.",
      );
    }
  }

  function dictate() {
    if (active.current) {
      if (status === "Recording" || status === "Listening") {
        setStatus("Finishing…");
        active.current.stop();
      }
      return;
    }
    setError("");
    setRetryClip(null);
    if (mimeType) {
      void record();
      return;
    }
    const recognition = new Recognition();
    const prefix = read();
    const finish = () => {
      active.current = null;
      setStatus("");
    };
    recognition.lang = "en-IN";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      const words = Array.from(
        event.results,
        (result) => result[0].transcript,
      ).join(" ");
      write(`${prefix} ${words}`.trim());
    };
    recognition.onerror = (event) => {
      setError(
        event.error === "not-allowed"
          ? "Allow microphone access in your browser, or type your argument."
          : "Dictation stopped. Your draft is still here.",
      );
    };
    recognition.onend = finish;
    active.current = {
      stop: () => recognition.stop(),
      cancel: () => {
        recognition.onresult = recognition.onerror = recognition.onend = null;
        recognition.abort();
      },
    };
    try {
      recognition.start();
      setStatus("Listening");
    } catch {
      finish();
      setError(
        "The microphone could not start. Try again or type your argument.",
      );
    }
  }

  return {
    supported: !!(mimeType || Recognition),
    provider: mimeType ? "Fish Audio" : "Browser dictation",
    busy: !!status,
    canStop: status === "Recording" || status === "Listening",
    status,
    error,
    dictate,
    retry: retryClip ? () => transcribe(retryClip) : null,
  };
}
