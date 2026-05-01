export async function voiceRequest(path, body, signal, contentType) {
  const response = await fetch(
    `${import.meta.env.VITE_API_BASE || "/api"}/voice/${path}`,
    {
      method: "POST",
      headers: { "Content-Type": contentType },
      body,
      signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
    },
  );
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const failure = new Error(
      error?.detail || "Voice service unavailable. Try again.",
    );
    failure.status = response.status;
    throw failure;
  }
  return response;
}
