import { useEffect, useState } from "react";
import { useGameStore } from "../store/gameStore";
import OpponentSelect from "./OpponentSelect";
import { api } from "../utils/api";

export default function ConnectionSettings({ expanded = false }) {
  const { options, setOptions, matchMode, counselProvider, character, customCounselName, setCounsel, phase } =
    useGameStore();
  const [status, setStatus] = useState(null);
  const [checks, setChecks] = useState(0);
  const hasFallback =
    options.allow_fallback && (options.openai_key || status?.openai_configured);
  useEffect(() => {
    const controller = new AbortController();
    api("/health", undefined, controller.signal)
      .then(setStatus)
      .catch(() => {
        if (!controller.signal.aborted) setStatus({ offline: true });
      });
    return () => controller.abort();
  }, [checks]);

  return (
    <details className="connection-settings" open={expanded}>
      <summary>Model & voice connections</summary>
      <div className="settings-body">
        <p role="status">
          {!status
            ? "Checking court connection…"
            : status.offline
              ? "Start the backend to hear arguments."
              : status.fine_tuned_configured
                ? "Fine-tuned judge endpoint configured. Run a hearing to verify the connection."
                : status.primary_judge_configured || hasFallback
                  ? "A judge provider is configured."
                  : "Set the judge Space or model server in the backend .env."}
        </p>
        <label>
          Your API key
          <input
            type="password"
            aria-label="Your API key"
            autoComplete="off"
            maxLength={512}
            value={options.openai_key}
            placeholder={
              status?.openai_configured
                ? "Server key configured · optional override"
                : "sk-…"
            }
            onChange={(event) =>
              setOptions({ openai_key: event.target.value.trim() })
            }
          />
        </label>
        {phase === "COURTROOM" && matchMode === "1VBOT" && (
          <OpponentSelect
            locked
            character={character}
            connection={status}
            provider={counselProvider}
            customName={customCounselName}
            onNameChange={(name) => setCounsel(counselProvider, character, name)}
            onChange={(choice, voice) => setCounsel(choice, voice, customCounselName)}
          />
        )}
        <label>
          OpenAI model
          <input
            value={options.openai_model}
            placeholder={status?.openai_model || "gpt-4o-mini"}
            maxLength={120}
            onChange={(event) =>
              setOptions({ openai_model: event.target.value.trim() })
            }
          />
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            checked={options.allow_fallback}
            onChange={(event) =>
              setOptions({ allow_fallback: event.target.checked })
            }
          />
          Allow OpenAI to judge if the configured judge fails
        </label>
        <p className="field-help">
          OpenAI can play opposing counsel. Calls use your API balance. A key
          entered here stays in memory until this tab reloads.
        </p>
        <p className="form-note">
          {status?.fish_audio_configured
            ? "Fish Audio receives microphone recordings for transcription and the text you choose to play."
            : "Set FISH_API_KEY on the backend for Fish Audio. Browser dictation and playback are available where supported."}
        </p>
        <div className="button-row">
          <button
            className="quiet-button"
            onClick={() => setOptions({ openai_key: "" })}
          >
            Clear override
          </button>
          <button
            className="quiet-button"
            onClick={() => {
              setStatus(null);
              setChecks((value) => value + 1);
            }}
          >
            Check backend
          </button>
        </div>
      </div>
    </details>
  );
}
