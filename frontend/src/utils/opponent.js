export const OPPONENT_NAMES = {
  phoenix: "Phoenix Wright (AI)",
  maya: "Maya Fey (AI)",
};

export function counselName(provider, character, customName = "") {
  if (provider === "personal") return customName.trim() || "Opposing counsel";
  return OPPONENT_NAMES[character].split(" ")[0];
}

export function sharedCounselProvider(connection) {
  return connection?.primary_counsel_configured && !connection.openai_configured
    ? "configured"
    : "openai";
}
