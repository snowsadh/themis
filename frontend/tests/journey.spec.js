import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { Buffer } from "node:buffer";

const ARGUMENT = "The measure fails proportionality because less restrictive safeguards can protect the public interest.";

async function selectCase(page) {
  await page.goto("/");
  await page.locator(".game-case-card").first().click();
  await page.getByRole("button", { name: "Take this case" }).click();
}

async function start(page, side = null) {
  await selectCase(page);
  if (side) {
    await page.getByRole("button", { name: /Solo practice/ }).click();
    await page.getByLabel("Your side").selectOption(side);
  } else {
    await page.getByRole("button", { name: /Two players/ }).click();
  }
  await page.getByRole("button", { name: "Enter the courtroom" }).click();
  await page.getByRole("checkbox", { name: "Read turns aloud" }).uncheck();
  await page.getByRole("button", { name: "Begin opening arguments" }).click();
  await expect(page.locator(".hearing-progress")).toContainText("Opening arguments");
}

async function submit(page, side, text = ARGUMENT) {
  await expect(page.locator(`#argument-${side}`)).toBeEnabled();
  await page.locator(`#argument-${side}`).fill(text);
  await page.getByRole("button", { name: "Submit argument" }).click();
}

async function continueRuling(page, label) {
  const button = page.locator(".continue-button");
  await expect(button).toBeVisible();
  if (label) await expect(button).toContainText(label);
  await button.click();
}

async function expectRecordCount(page, count) {
  await page.getByRole("button", { name: /The court record/ }).click();
  await expect(page.getByRole("region", { name: "Court record" }).locator(".transcript-entry")).toHaveCount(count);
  await page.getByRole("button", { name: "Case file", exact: true }).click();
}

async function expectNoOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const dialog = page.getByRole("dialog");
  if (await dialog.count()) {
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
}

test("local hearing waits for each ruling, completes three rounds and downloads its record", async ({ page }) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await start(page);
  for (let round = 1; round <= 3; round++) {
    await submit(page, "petitioner");
    await expect(page.locator(".floor-status")).toContainText("A ruling from the bench");
    await expect(page.locator(".hearing-progress")).toContainText(`ROUND ${round} / 3`);
    await expect(page.locator("#argument-respondent")).toHaveCount(0);
    await continueRuling(page, "Hear the respondent");
    await expect(page.locator(".floor-status")).toContainText("Counsel B has the floor");
    await submit(page, "respondent");
    await continueRuling(page, round === 3 ? "See the scorecard" : "Begin next round");
  }
  await expect(page.getByText("HEARING COMPLETE · THREE ROUNDS")).toBeVisible();
  await expect(page.locator(".result-intro")).toContainText("Counsel A");
  await expect(page.locator(".result-total").first()).toContainText("83");
  await expect(page.locator(".transcript-entry")).toHaveCount(13);
  const opening = page.locator(".round-review").first();
  await opening.locator("summary").click();
  await expect(opening.locator(".review-exchange blockquote")).toHaveText([ARGUMENT, ARGUMENT]);
  await expect(opening.locator(".review-exchange h4")).toHaveText(["The bench", "The bench"]);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download hearing" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("themis-hearing.txt");
  const record = await readFile(await file.path(), "utf8");
  expect(record).toContain("Round 2 · Rebuttals");
  expect(record).toContain("Counsel B · respondent");
  expect(record).toContain("Legal application:");
  expect(record).not.toContain("delta_scores");
  await expect(page.getByRole("heading", {name:"What the court decided"})).toBeVisible();
  await expect(page.getByRole("link", {name:/Read the judgment/})).toHaveAttribute("href", /501198/);
  await expect(page.getByRole("region", {name:"Your last exchange with the bench"})).toContainText(ARGUMENT);
  await page.getByRole("button", { name: "Try another matter" }).click();
  await expect(page.getByRole("heading", { name: /Choose your next case/ })).toBeVisible();
  expect(errors).toEqual([]);
});

for (const side of ["petitioner", "respondent"]) {
  test(`solo ${side} completes a hearing with explicit opponent ruling review`, async ({ page }) => {
    await start(page, side);
    for (let round = 1; round <= 3; round++) {
      if (side === "respondent") {
        await expect(page.locator(".opponent-submission")).toBeVisible();
        await continueRuling(page, "Hear the respondent");
      }
      await submit(page, side);
      await continueRuling(page, side === "petitioner" ? "Hear the respondent" : round === 3 ? "See the scorecard" : "Begin next round");
      if (side === "petitioner") {
        await expect(page.locator(".opponent-submission")).toBeVisible();
        await expect(page.locator(".opponent-submission p")).toBeVisible();
        await expect(page.locator(".opponent-submission p")).toContainText("safeguards");
        await continueRuling(page, round === 3 ? "See the scorecard" : "Begin next round");
      }
    }
    await expect(page.getByText("HEARING COMPLETE · THREE ROUNDS")).toBeVisible();
    await expect(page.locator(".transcript-entry")).toHaveCount(13);
  });
}

test("errors preserve the human draft, do not score, and retry records exactly one turn", async ({ page }) => {
  await start(page);
  await page.route("**/api/argue", route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ detail: "The judge is temporarily unavailable." }) }));
  await submit(page, "petitioner", "Preserve this draft.");
  await expect(page.getByRole("alert")).toContainText("No points were added or lost");
  await expect(page.locator("#argument-petitioner")).toHaveValue("Preserve this draft.");
  await expect(page.locator(".mini-petitioner > strong")).toContainText("—");
  await expectRecordCount(page, 1);
  await page.unroute("**/api/argue");
  await submit(page, "petitioner", "Preserve this draft.");
  await expect(page.locator(".continue-button")).toBeVisible();
  await expectRecordCount(page, 3);
  await continueRuling(page);
  await expect(page.locator("#argument-respondent")).toHaveValue("");
});

test("the judge can retain the speaker three times before handing over", async ({ page }) => {
  await start(page, "petitioner");
  for (let i = 0; i < 3; i++) {
    await submit(page, "petitioner", "FOLLOWUP: Apply proportionality to these facts.");
    await continueRuling(page, "Answer the bench");
  }
  await submit(page, "petitioner");
  await continueRuling(page, "Hear the respondent");
  await expect(page.locator(".opponent-submission")).toBeVisible();
  await expectRecordCount(page, 11);
  await continueRuling(page, "Begin next round");
  await expect(page.locator(".hearing-progress")).toContainText("ROUND 2 / 3");
  await expect(page.locator("#argument-petitioner")).toBeEnabled();
});

test("opposing counsel failure retries without repeating the accepted human turn", async ({ page }) => {
  await start(page, "petitioner");
  await page.route("**/api/counsel", route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ detail: "Opposing counsel unavailable." }) }));
  await submit(page, "petitioner");
  await continueRuling(page);
  await expect(page.getByRole("alert")).toBeVisible();
  await expectRecordCount(page, 3);
  await page.unroute("**/api/counsel");
  await page.getByRole("button", { name: "Retry opposing counsel" }).click();
  await expect(page.locator(".opponent-submission")).toBeVisible();
  await expectRecordCount(page, 5);
  await continueRuling(page, "Begin next round");
  await expect(page.locator(".hearing-progress")).toContainText("ROUND 2 / 3");
});

test("failed opposing assessment reuses the generated argument on retry", async ({ page }) => {
  await start(page, "petitioner");
  let generated = 0;
  const assessed = [];
  page.on("request", request => { if (request.url().endsWith("/api/counsel")) generated++; });
  await page.route("**/api/argue", route => {
    const request = route.request().postDataJSON();
    if (request.role === "Respondent") {
      assessed.push(request.text);
      if (assessed.length === 1) return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ detail: "Judge unavailable." }) });
    }
    return route.continue();
  });
  await submit(page, "petitioner");
  await continueRuling(page);
  await expect(page.getByRole("alert")).toBeVisible();
  expect(generated).toBe(1);
  await page.getByRole("button", { name: "Retry opposing counsel" }).click();
  await expect(page.locator(".opponent-submission")).toBeVisible();
  expect(generated).toBe(1);
  expect(assessed).toHaveLength(2);
  expect(assessed[1]).toBe(assessed[0]);
  await expectRecordCount(page, 5);
});

test("withdrawing a pending request preserves the draft and allows resubmission", async ({ page }) => {
  await start(page);
  let heldRoute;
  await page.route("**/api/argue", route => { heldRoute = route; });
  await submit(page, "petitioner", "This submission is safe to withdraw.");
  await page.getByRole("button", { name: "Withdraw request" }).click();
  await expect(page.getByRole("alert")).toContainText("Request withdrawn");
  await expect(page.locator("#argument-petitioner")).toHaveValue("This submission is safe to withdraw.");
  await expect(page.locator("#argument-petitioner")).toBeEnabled();
  await heldRoute?.abort();
  await page.unroute("**/api/argue");
  await expectRecordCount(page, 1);
  await submit(page, "petitioner", "This submission is safe to withdraw.");
  await expect(page.locator(".continue-button")).toBeVisible();
  await expectRecordCount(page, 3);
});

test("equal scores produce a draw even with identical counsel names", async ({ page }) => {
  await selectCase(page);
  await page.getByLabel("Petitioner’s name").fill("Counsel");
  await page.getByLabel("Respondent’s name").fill("Counsel");
  await page.getByRole("button", { name: "Enter the courtroom" }).click();
  await page.getByRole("button", { name: "Begin opening arguments" }).click();
  for (let round = 0; round < 3; round++) {
    await submit(page, "petitioner", "TIE: Apply proportionality.");
    await continueRuling(page);
    await submit(page, "respondent", "TIE: Apply proportionality.");
    await continueRuling(page);
  }
  await expect(page.locator(".result-intro")).toContainText("Neither side is declared the winner");
  await expect(page.locator(".result-lead")).toHaveCount(0);
});

test("archive searches substantive issues, filters subjects, appends cases and opens the full brief", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".game-case-card")).toHaveCount(12);
  const initialTitle = await page.locator(".game-case-card h3").first().textContent();
  await page.getByRole("button", { name: "Show more cases" }).click();
  await expect(page.locator(".library-pagination")).toContainText("Showing 24 of 56");
  await expect(page.locator(".game-case-card")).toHaveCount(24);
  await expect(page.locator(".game-case-card h3").first()).toHaveText(initialTitle);
  await page.getByLabel("Search cases").fill("Puttaswamy privacy");
  await expect(page.locator(".game-case-card")).toHaveCount(1);
  await page.locator(".game-case-card").click();
  await expect(page.getByRole("dialog")).toContainText("Story overview");
  await page.getByRole("button", { name: "Take this case" }).click();
  await expect(page.getByRole("heading", { name: "Petitioner’s position" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Read the judgment on Indian Kanoon/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Case library", exact: true }).click();
  await page.getByRole("button", { name: "Clear search" }).click();
  await page.getByLabel("Filter by category").selectOption("Education");
  await expect(page.locator(".game-case-card")).toHaveCount(8);
  await page.getByLabel("Search cases").fill("no-such-case-987xyz");
  await expect(page.getByRole("heading", { name: "No matching files." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Search Indian Kanoon" })).toHaveAttribute("href", /no-such-case-987xyz/);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.locator(".game-case-card")).toHaveCount(12);
});

test("uploaded moot document is reviewed, edited and sent to the real hearing endpoint", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Bring your own case/ }).click();
  await page.getByLabel("Upload case documents").setInputFiles({ name: "School_moot.txt", mimeType: "text/plain", buffer: Buffer.from("The university cancels a students' debate without a hearing. The students challenge the cancellation.") });
  await expect(page.getByLabel("Case title")).toHaveValue("School moot");
  await expect(page.getByLabel("Facts & proposition")).toHaveValue(/The university cancels/);
  const facts = "The university cancels the debate without notice. A written safety assessment is contested by both sides.";
  await page.getByLabel("Facts & proposition").fill(facts);
  await page.getByLabel("Questions for the bench").fill("Does cancellation without notice satisfy natural justice?");
  await page.getByLabel("Authorities / applicable law").fill("Article 19(1)(a), Constitution of India");
  await page.getByRole("button", { name: "Add case" }).click();
  await expect(page.locator(".brief-content")).toContainText(facts);
  await page.getByRole("button", { name: "Case library", exact: true }).click();
  await page.reload();
  await page.locator(".game-case-card").filter({ hasText: "School moot" }).click();
  await page.getByRole("button", {name:"Edit case file"}).click();
  await page.getByLabel("Case title").fill("Revised school moot");
  await page.getByRole("button", {name:"Save changes"}).click();
  await expect(page.getByRole("dialog")).toContainText("Revised school moot");
  await page.reload();
  await page.getByLabel("Filter by category").selectOption("Your moot");
  await expect(page.locator(".game-case-card")).toHaveCount(1);
  await page.locator(".game-case-card").filter({hasText:"Revised school moot"}).click();
  await page.getByRole("button", { name: "Take this case" }).click();
  await page.getByRole("button", { name: "Enter the courtroom" }).click();
  await page.getByRole("button", { name: "Begin opening arguments" }).click();
  const request = page.waitForRequest(request => request.url().endsWith("/api/argue"));
  await submit(page, "petitioner");
  expect((await request).postDataJSON().selectedCase.facts).toBe(facts);
  await expect(page.locator(".continue-button")).toBeVisible();
  await expectRecordCount(page, 3);
});

test("long imports remain complete and unreadable uploads can be recovered by pasting", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Bring your own case/ }).click();
  await page.getByLabel("Upload case documents").setInputFiles({ name: "scanned.pdf", mimeType: "application/pdf", buffer: Buffer.from("invalid PDF content") });
  await expect(page.getByRole("alert")).toContainText("could not be read");
  await page.getByLabel("Case text", { exact: true }).fill("The petitioner's liberty is challenged.");
  await page.getByRole("button", { name: "Review case file" }).click();
  await expect(page.getByLabel("Facts & proposition")).toHaveValue("The petitioner's liberty is challenged.");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "Back to documents" }).click();
  const fullText = "All facts must survive import. ".repeat(1100);
  await page.getByLabel("Upload case documents").setInputFiles({ name: "long_moot.txt", mimeType: "text/plain", buffer: Buffer.from(fullText) });
  await expect(page.getByLabel("Facts & proposition")).toHaveValue(fullText.trim());
  await expect(page.getByText("The complete extraction is shown.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add case" })).toBeDisabled();
  await page.getByLabel("Facts & proposition").fill("The edited proposition retains the material facts.");
  await page.getByLabel("Questions for the bench").fill("Was the hearing fair?");
  await expect(page.getByRole("button", { name: "Add case" })).toBeEnabled();
});

test("multiple uploaded documents retain their content and filenames for review", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Bring your own case/ }).click();
  await page.getByLabel("Upload case documents").setInputFiles([
    { name: "Proposition.txt", mimeType: "text/plain", buffer: Buffer.from("The university restricts student speech.") },
    { name: "Clarifications.txt", mimeType: "text/plain", buffer: Buffer.from("Clarification: no hearing was offered before the restriction.") },
  ]);
  await expect(page.locator(".file-chips span")).toHaveCount(2);
  await expect(page.getByLabel("Facts & proposition")).toHaveValue("DOCUMENT: Proposition.txt\n\nThe university restricts student speech.\n\nDOCUMENT: Clarifications.txt\n\nClarification: no hearing was offered before the restriction.");
  await page.getByRole("button", { name: "Close dialog" }).click({ trial: true });
  page.once("dialog", dialog => dialog.dismiss());
  await page.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByRole("dialog", { name: "Bring your own case" })).toBeVisible();
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a custom case cannot enter court above the combined context budget", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Bring your own case/ }).click();
  await page.getByLabel("Case text", { exact: true }).fill("Fact. ".repeat(5000));
  await page.getByRole("button", { name: "Review case file" }).click();
  await page.getByLabel("Case title").fill("Context budget moot");
  await page.getByLabel("Questions for the bench").fill("Was the hearing fair?");
  await page.getByLabel("Authorities / applicable law").fill(Array(31).fill("a".repeat(1000)).join("\n"));
  await page.getByRole("button", { name: "Add case" }).click();
  await expect(page.getByRole("alert")).toContainText("together must fit within 60,000 characters");
  await expect(page.getByRole("button", { name: "Enter the courtroom" })).toHaveCount(0);
  await page.getByLabel("Authorities / applicable law").fill("Article 21, Constitution of India");
  await page.getByRole("button", { name: "Add case" }).click();
  await expect(page.getByRole("button", { name: "Enter the courtroom" })).toBeVisible();
});

test("an unavailable archive offers clearly labelled quick drills and recovers on retry", async ({ page }) => {
  await page.route("**/api/cases?*", route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ detail: "Archive unavailable" }) }));
  await page.goto("/");
  await expect(page.getByRole("status")).toContainText("The record room is offline");
  await expect(page.locator(".game-case-card")).toHaveCount(5);
  await expect(page.locator(".game-case-card").first()).toContainText("Fictional quick drill");
  await page.unroute("**/api/cases?*");
  await page.getByRole("button", { name: "Retry library" }).click();
  await expect(page.locator(".game-case-card")).toHaveCount(12);
  await expect(page.locator(".library-notice")).toHaveCount(0);
});

test("mobile keyboard navigation, dialogs and courtroom fit without overflow; secrets remain in memory", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const card = page.locator(".game-case-card").first();
  await expect(card).toBeVisible();
  await expectNoOverflow(page);
  await card.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Case file" })).toBeVisible();
  await expectNoOverflow(page);
  await page.keyboard.press("Escape");
  await expect(card).toBeFocused();
  await page.getByRole("button", { name: "Open settings" }).click();
  await page.getByLabel("Your API key").fill("secret-sentinel");
  expect(await page.evaluate(() => JSON.stringify({ local: localStorage, session: sessionStorage }))).not.toContain("secret-sentinel");
  await page.getByRole("button", { name: "Clear override" }).click();
  await expect(page.getByLabel("Your API key")).toHaveValue("");
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "Close dialog" }).click();
  await card.click();
  await page.getByRole("button", { name: "Take this case" }).click();
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "Enter the courtroom" }).click();
  await page.getByRole("button", { name: "Begin opening arguments" }).click();
  await expect(page.locator("#argument-petitioner")).toBeEnabled();
  await expectNoOverflow(page);
  await submit(page, "petitioner");
  await expect(page.locator(".continue-button")).toBeVisible();
  await expectNoOverflow(page);
});

test("timed turns pause in recess and preserve separate notes across handoffs", async ({ page }) => {
  await selectCase(page);
  await page.getByLabel("Time per speaking turn").selectOption("60");
  await page.clock.install();
  await page.getByRole("button", { name: "Enter the courtroom" }).click();
  await page.getByRole("button", { name: "Begin opening arguments" }).click();
  const clock = page.getByRole("timer");
  await expect(clock).toBeVisible();
  await page.clock.runFor(2000);
  await expect(clock).toContainText("0:58");
  await page.getByRole("button", { name: "Pause hearing" }).click();
  await page.clock.runFor(3000);
  await expect(clock).toContainText("0:58 paused");
  await page.getByRole("button", { name: "Resume hearing" }).click();
  await page.locator(".personal-notes summary").click();
  await page.getByLabel("Personal notes for the petitioner").fill("Private petitioner note");
  await page.clock.fastForward(60000);
  await expect(clock).toContainText("Time is up");
  const request = page.waitForRequest("**/api/argue");
  await submit(page, "petitioner");
  expect((await request).postData()).not.toContain("Private petitioner note");
  await continueRuling(page);
  await expect(clock).toContainText("1:00");
  await page.locator(".personal-notes summary").click();
  await expect(page.getByLabel("Personal notes for the respondent")).toHaveValue("");
  await submit(page, "respondent");
  await expect(page.locator(".lead-meter")).toContainText("Counsel A leads by 16 points");
  await continueRuling(page);
  await page.locator(".personal-notes summary").click();
  await expect(page.getByLabel("Personal notes for the petitioner")).toHaveValue("Private petitioner note");
});

test("Fish Audio dictation fills the editable draft and playback reads the bench", async ({ page }) => {
  await page.addInitScript(() => {
    window.speechSynthesis.speak = (line) => { window.spokenRuling = line.text; };
    navigator.mediaDevices.getUserMedia = async () => new MediaStream();
    window.MediaRecorder = class {
      static isTypeSupported() { return true; }
      start() { this.state = "recording"; }
      stop() {
        this.state = "inactive";
        this.ondataavailable({ data: new Blob(["audio data"]) });
        this.onstop();
      }
    };
    window.Audio = class {
      async play() {}
      pause() {}
    };
  });
  await page.route("**/api/health", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), fish_audio_configured: true } });
  });
  await page.route("**/api/voice/transcribe", (route) => {
    expect(route.request().headers()["content-type"]).toBe("audio/webm");
    return route.fulfill({ json: { text: "A narrower safeguard was available." } });
  });
  await page.route("**/api/voice/speak", (route) => {
    expect(route.request().postDataJSON().speaker).toBe("judge");
    return route.fulfill({ contentType: "audio/mpeg", body: "audio data" });
  });
  const health = page.waitForResponse("**/api/health");
  await selectCase(page);
  await health;
  await page.getByRole("button", { name: "Enter the courtroom" }).click();
  await page.getByRole("button", { name: "Begin opening arguments" }).click();
  await page.getByRole("button", { name: "Read turns aloud" }).click();
  await page.getByRole("button", { name: "Use microphone" }).click();
  await page.getByRole("button", { name: "Stop dictation" }).click();
  await expect(page.getByRole("textbox", { name: "Your argument" })).toHaveValue("A narrower safeguard was available.");
  const longDraft = "a".repeat(5995);
  await page.getByLabel("Your argument").fill(longDraft);
  await page.getByRole("button", {name:"Use microphone"}).click();
  await page.getByRole("button", {name:"Stop dictation"}).click();
  await expect(page.getByLabel("Your argument")).toHaveValue(longDraft + " A narrower safeguard was available.");
  await expect(page.getByRole("button",{name:"Submit argument"})).toBeDisabled();
  await page.getByLabel("Your argument").fill("A narrower safeguard was available.");
  await page.route("**/api/voice/speak", route => route.fulfill({status:502,json:{detail:"Voice unavailable"}}));
  await submit(page, "petitioner");
  await expect(page.getByRole("button", { name: "Listen to ruling" })).toBeVisible();
  expect(await page.evaluate(() => window.spokenRuling)).toBeUndefined();
  await page.getByRole("button", { name: "Listen to ruling" }).click();
  await expect.poll(() => page.evaluate(() => window.spokenRuling)).toContain("The submission applies");
  await expect(page.locator(".continue-button")).toBeDisabled();
  await page.getByRole("button",{name:"Stop audio",exact:true}).click();
  await continueRuling(page);
  await page.evaluate(() => { window.spokenRuling = ""; });
  await submit(page,"respondent");
  await expect(page.locator(".continue-button")).toBeVisible();
  expect(await page.evaluate(() => window.spokenRuling)).toBe("");
});

test("a same-device hearing resumes its draft, notes, speaker and accepted ruling", async ({page}) => {
  await start(page);
  await page.getByRole("button", {name:"Read turns aloud", exact:true}).click();
  await page.locator(".personal-notes summary").click();
  await page.getByLabel("Personal notes for the petitioner").fill("Private outline");
  await page.locator("#argument-petitioner").fill("An unfinished submission");
  await page.reload();
  await page.getByRole("button", {name: /Begin opening arguments|Continue hearing/}).click();
  await expect(page.locator("#argument-petitioner")).toHaveValue("An unfinished submission");
  await page.locator(".personal-notes summary").click();
  await expect(page.getByLabel("Personal notes for the petitioner")).toHaveValue("Private outline");
  await submit(page, "petitioner");
  await expect(page.locator(".continue-button")).toBeVisible();
  await page.reload();
  await page.getByRole("button", {name:"Continue hearing"}).click();
  await expect(page.getByRole("button",{name:"Read turns aloud"})).toHaveAttribute("aria-pressed", "true");
  await expectRecordCount(page, 3);
  await continueRuling(page, "Hear the respondent");
  await expect(page.locator("#argument-respondent")).toBeEnabled();
});

for (const [character, name] of [["phoenix", "Phoenix Wright (AI)"], ["maya", "Maya Fey (AI)"]]) {
test(`solo opening waits for ${name} and the judge, notes stay editable`, async ({ page }) => {
  const speakers = [];
  let judged = 0;
  await page.addInitScript(() => {
    window.Audio = class {
      async play() { window.finishLine = () => this.onended?.(); }
      pause() {}
    };
  });
  await page.route("**/api/health", async route => {
    const response = await route.fetch();
    await route.fulfill({response, json: {...await response.json(), fish_audio_configured: true, openai_configured: true}});
  });
  await page.route("**/api/voice/speak", route => {
    const speech = route.request().postDataJSON();
    expect(speech.character).toBe(character);
    speakers.push(speech.speaker);
    return route.fulfill({contentType: "audio/mpeg", body: "test"});
  });
  page.on("request", r => { if (r.url().endsWith("/api/argue")) judged++; });
  await page.route("**/api/counsel/check", route => {
    expect(route.request().postDataJSON().provider).toBe("openai");
    return route.fulfill({json: {provider: "OpenAI"}});
  });
  await page.route("**/api/counsel", route => {
    expect(route.request().postDataJSON().provider).toBe("openai");
    return route.fulfill({json: {provider: "OpenAI", text: "The safeguards address the alleged harm."}});
  });
  await selectCase(page);
  await page.getByRole("button", {name: /Solo practice/}).click();
  await page.getByLabel("Opposing counsel").selectOption(character);
  await page.getByLabel("Your side").selectOption("respondent");
  await page.getByRole("button", {name:"Enter the courtroom"}).click();
  await expect(page.getByText("You represent the respondent.")).toBeVisible();
  expect(speakers).toEqual([]);
  const sound = page.getByRole("checkbox", {name:"Read turns aloud"});
  await expect(sound).toBeChecked();
  await page.getByRole("button", {name:"Begin opening arguments"}).click();
  await expect(page.locator(".floor-status")).toHaveText(`${name.split(" ")[0]} speaking`);
  expect(speakers).toEqual(["counsel"]);
  expect(judged).toBe(0);
  await page.getByLabel("Personal notes for the respondent").fill("Reply to the safeguards point");
  await page.evaluate(() => window.finishLine());
  await expect(page.locator(".floor-status")).toHaveText("Judge speaking");
  expect(speakers).toEqual(["counsel", "judge"]);
  await expect(page.locator(".continue-button")).toBeDisabled();
  await expect(page.getByRole("button", {name:"Use microphone"})).toHaveCount(0);
  await page.evaluate(() => window.finishLine());
  await continueRuling(page, "Hear the respondent");
  await expect(page.locator("#argument-respondent")).toBeEnabled();
  await expect(page.getByLabel("Personal notes for the respondent")).toHaveValue("Reply to the safeguards point");
});
}

test("unavailable shared opponent offers a personal key or same-device play", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/health", async route => {
    const response = await route.fetch();
    await route.fulfill({response, json: {...await response.json(), openai_configured: true}});
  });
  await page.route("**/api/counsel/check", route => {
    attempts++;
    const req = route.request().postDataJSON();
    if (attempts === 1) expect(req.provider).toBe("openai");
    else { expect(req.provider).toBe("personal"); expect(req.options.openai_key).toBe("test-personal"); }
    return route.fulfill({status:503, json:{detail:"The selected opponent is unavailable."}});
  });
  await selectCase(page);
  await page.getByRole("button", {name:/Solo practice/}).click();
  await expect(page.getByLabel("Opposing counsel").locator("option")).toHaveText(["Phoenix Wright (AI)", "Maya Fey (AI)", "BYOK setup"]);
  await page.getByLabel("Opposing counsel").selectOption("maya");
  await page.getByRole("button", {name:"Enter the courtroom"}).click();
  await page.getByRole("button", {name:"BYOK setup"}).click();
  await page.getByLabel("Your API key").fill("test-personal");
  await page.getByRole("button", {name:"Enter the courtroom"}).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByRole("button", {name:"Play with a friend"}).click();
  await page.getByRole("button", {name:"Enter the courtroom"}).click();
  await expect(page.getByText("Two players, one device.")).toBeVisible();
  expect(attempts).toBe(2);
  expect(await page.evaluate(() => JSON.stringify([localStorage,sessionStorage]))).not.toContain("test-personal");
});

test("drawing a file previews the displayed case and returns focus to its cover", async ({ page }) => {
  await page.goto("/");
  const cover = page.locator(".docket-cover");
  const firstTitle = await cover.locator("strong").innerText();
  await page.getByRole("button", { name: "Draw another case" }).click();
  await expect(cover.locator("strong")).not.toHaveText(firstTitle);
  const nextTitle = await cover.locator("strong").innerText();
  await cover.click();
  await expect(page.getByRole("dialog", { name: "Case file" }).locator("h2")).toHaveText(nextTitle);
  await page.keyboard.press("Escape");
  await expect(cover).toBeFocused();
});

test("personal counsel keeps the chosen name, voice and mute setting across reloads", async ({ page }) => {
  await page.route("**/api/counsel/check", (route) => route.fulfill({json:{provider:"personal"}}));
  await page.route("**/api/counsel", (route) => {
    const request = route.request().postDataJSON();
    expect(request.speaker_name).toBe("River Vale");
    expect(request.selectedCase.facts).not.toContain("formulated guidelines");
    return route.fulfill({json:{text:"The opposing submission addresses the safeguard."}});
  });
  await selectCase(page);
  await page.getByRole("button", {name:/Solo practice/}).click();
  await page.getByLabel("Opposing counsel", {exact:true}).selectOption("personal");
  await page.getByLabel("Speaker’s name").fill("River Vale");
  await page.getByLabel("Counsel voice").selectOption("maya");
  await page.getByLabel("Your side").selectOption("respondent");
  await page.getByLabel("Your API key").fill("test-personal");
  await page.reload();
  await expect(page.getByLabel("Speaker’s name")).toHaveValue("River Vale");
  await expect(page.getByLabel("Counsel voice")).toHaveValue("maya");
  await expect(page.getByLabel("Your API key")).toBeEmpty();
  await page.getByLabel("Your API key").fill("test-personal");
  await page.getByRole("button", {name:"Enter the courtroom"}).click();
  await expect(page.locator(".briefing-copy")).toContainText("River Vale goes next");
  await page.getByRole("checkbox", {name:"Read turns aloud"}).uncheck();
  await page.getByRole("button", {name:"Begin opening arguments"}).click();
  await expect(page.locator(".opponent-submission h2")).toHaveText("River Vale’s argument");
  await page.reload();
  await expect(page.getByRole("checkbox", {name:"Read turns aloud"})).not.toBeChecked();
  await page.getByRole("button", {name:"Continue hearing"}).click();
  await expect(page.locator(".mini-petitioner h3")).toHaveText("River Vale");
  await expect(page.locator(".opponent-submission p")).toBeVisible();
  await expect(page.locator(".continue-button")).toBeEnabled();
});
