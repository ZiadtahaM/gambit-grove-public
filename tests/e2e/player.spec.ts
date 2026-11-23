import { expect, test, type Page } from "@playwright/test";

const lessonId = "c1-l1";
const mateFen = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1";
const squareAt = (page: Page, square: string) => page.getByTestId(`square-${square}`);
const move = async (page: Page, from: string, to: string) => {
  await squareAt(page, from).click();
  await squareAt(page, to).click();
};

test.beforeEach(async ({ page }) => {
  const profile = {
    display_name: "Browser Test Player",
    completed: [] as string[],
    quiz_stars: [] as string[],
    xp: 0,
  };
  await page.addInitScript(() => {
    localStorage.setItem("gg.settings.v2", JSON.stringify({
      view: "2d", sounds: false, reducedMotion: true, coachMode: "independent",
    }));
  });
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    switch (new URL(request.url()).pathname) {
      case "/api/clerk/config":
        return route.fulfill({ json: { enabled: true, publishable_key: "browser-test", proxy_url: "" } });
      case "/api/me":
        return route.fulfill({ json: profile });
      case "/api/academy/quiz-star": {
        const body = request.postDataJSON();
        expect(body).toEqual({ quiz_id: "c1-l1:q4", move: "a1a8" });
        profile.quiz_stars.push(body.quiz_id);
        return route.fulfill({ json: { profile, correct: true } });
      }
      case "/api/academy/complete":
        profile.completed.push(request.postDataJSON().item_id);
        expect(request.postDataJSON()).toEqual({ item_id: lessonId });
        profile.xp += 15;
        return route.fulfill({ json: profile });
      case "/api/games":
        return route.fulfill({ status: 201, json: {} });
      default:
        return route.fulfill({ status: 503, json: { detail: "Service unavailable in browser tests" } });
    }
  });
});

test("rejects an illegal pawn move and plays a legal engine reply", async ({ page }) => {
  await page.goto("/play");
  await move(page, "e2", "e5");
  await expect(squareAt(page, "e2")).toHaveAttribute("aria-label", /white Pawn/i);
  await expect(squareAt(page, "e5")).toHaveAttribute("aria-label", "e5");
  await move(page, "e2", "e4");
  await expect(squareAt(page, "e4")).toHaveAttribute("aria-label", /white Pawn/i);
  await expect(page.getByTestId("move-announcer")).toContainText("Engine:", { timeout: 15000 });
  await expect(page.getByTestId("engine-thinking")).toBeHidden();
});

test("reveals a three-step hint, recognizes checkmate, and disables play", async ({ page }) => {
  await page.goto(`/play?fen=${encodeURIComponent(mateFen)}`);
  for (let level = 1; level <= 3; level++) {
    await page.getByTestId("hint-button").click();
    await expect(page.getByTestId("tutor-messages")).toContainText(`Hint ${level} of 3`);
  }
  await expect(page.getByTestId("arrow-a1-a8")).toHaveAttribute("marker-end", /^url\(/);
  await move(page, "a1", "a8");
  await expect(page.getByTestId("game-result-badge")).toHaveText(/WIN.*checkmate/i);
  await expect(page.getByTestId("review-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("hint-button")).toBeDisabled();
});

test("sends board context, keeps a tutor session, and displays board annotations", async ({ page }) => {
  const messages: Array<{ session_id: string; fen: string; message: string }> = [];
  await page.route("**/api/tutor/chat", async (route) => {
    messages.push(route.request().postDataJSON());
    await route.fulfill({
      contentType: "text/plain; charset=utf-8",
      body: messages.length === 1 ? "Develop your knight. [[arrow g1 f3]]" : "It helps control the center.",
    });
  });
  await page.goto("/play");
  for (const question of ["What should I develop?", "Why?"]) {
    await page.getByTestId("tutor-input").fill(question);
    await page.getByTestId("tutor-send-button").click();
    await expect(page.getByTestId("tutor-msg-student").last()).toHaveText(question);
    await expect(page.getByTestId("tutor-msg-tutor").last()).toContainText(
      question === "Why?" ? "It helps control the center." : "Develop your knight.",
    );
  }
  await expect(page.getByTestId("tutor-messages")).not.toContainText("[[arrow");
  await page.getByTestId("tutor-show-on-board").click();
  await expect(page.getByTestId("arrow-g1-f3")).toBeVisible();
  expect(messages).toHaveLength(2);
  expect(messages[1].session_id).toBe(messages[0].session_id);
  expect(messages[0].fen).toMatch(/ w KQkq /);
});

test("opens the last lesson step, solves the quiz, and saves completion", async ({ page }) => {
  await page.goto(`/academy/${lessonId}`);
  const next = page.getByTestId("walkthrough-next");
  for (let step = 1; step <= 5; step++) {
    await next.click();
    await expect(page.getByTestId("walkthrough-progress")).toHaveText(`Step ${step} of 5`);
  }
  await page.getByTestId("walkthrough-voice-toggle").click();
  await page.getByTestId("walkthrough-play").click();
  await expect(page.getByTestId("walkthrough-quiz")).toContainText("Move the Rook");
  await move(page, "a1", "a8");
  await expect(page.getByTestId("walkthrough-stars-count")).toHaveText("1/1");
  await expect(page.getByTestId("complete-lesson-button")).toBeDisabled();
  await page.reload();
  await expect(page.getByTestId("complete-lesson-button")).toBeDisabled();
  await page.getByTestId("next-item-button").click();
  await expect(page.getByTestId("academy-item-title")).toHaveText("The Back Rank");
});

test("records a message, transcribes it, and requests spoken tutor replies", async ({ page }) => {
  await page.addInitScript(() => {
    // Feed the real MediaRecorder a generated audio track in headless Chromium.
    navigator.mediaDevices.getUserMedia = async () => {
      const audio = new AudioContext();
      const source = audio.createOscillator();
      const destination = audio.createMediaStreamDestination();
      source.connect(destination);
      source.start();
      await audio.resume();
      return destination.stream;
    };
    HTMLMediaElement.prototype.play = async function () {
      document.documentElement.dataset.testAudioPlayed = String(this.src.startsWith("data:audio/"));
    };
  });
  await page.route("**/api/voice/transcribe", async (route) => {
    expect(route.request().headers()["content-type"]).toContain("multipart/form-data");
    expect(route.request().postDataBuffer()?.length ?? 0).toBeGreaterThan(200);
    await route.fulfill({ json: { text: "How do I start?" } });
  });
  await page.route("**/api/tutor/chat", (route) => route.fulfill({
    contentType: "text/plain", body: "Control the center.",
  }));
  await page.route("**/api/voice/speak", async (route) => {
    expect(route.request().postDataJSON().text).toBe("Control the center.");
    await route.fulfill({ json: { audio_b64: "AA==" } });
  });
  await page.goto("/play");
  await page.getByTestId("tutor-voice-toggle").click();
  await page.getByRole("button", { name: "Speak to tutor" }).click();
  await expect(page.getByTestId("tutor-mic-button")).toHaveAttribute("aria-label", "Stop recording");
  await page.waitForTimeout(300); // Allow MediaRecorder to encode several audio frames.
  await page.getByTestId("tutor-mic-button").click();
  await expect(page.getByTestId("tutor-msg-student").last()).toHaveText("How do I start?");
  await expect(page.getByTestId("tutor-msg-tutor").last()).toHaveText("Control the center.");
  await expect(page.locator("html")).toHaveAttribute("data-test-audio-played", "true");
});

test("recognizes a threefold repetition across actual board moves", async ({ page }) => {
  await page.goto("/play");
  await page.getByTestId("mode-free-tab").click();
  for (let cycle = 0; cycle < 2; cycle++) {
    for (const [from, to] of [["g1", "f3"], ["g8", "f6"], ["f3", "g1"], ["f6", "g8"]]) {
      await move(page, from, to);
    }
  }
  await expect(page.getByTestId("game-result-badge")).toHaveText(/DRAW.*threefold repetition/i);
});

test("names the winning color after checkmate in free play", async ({ page }) => {
  await page.goto(`/play?fen=${encodeURIComponent(mateFen)}`);
  await page.getByTestId("mode-free-tab").click();
  await move(page, "a1", "a8");
  await expect(page.getByTestId("game-result-badge")).toHaveText(/WHITE WINS.*checkmate/i);
  await expect(page.getByRole("heading", { name: /White wins.*Post-game review/i })).toBeVisible();
});

test("reports microphone permission denial and leaves chat available", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Permission denied", "NotAllowedError");
    };
  });
  await page.goto("/play");
  await page.getByRole("button", { name: "Speak to tutor" }).click();
  await expect(page.getByText("Microphone unavailable — check browser permissions")).toBeVisible();
  await expect(page.getByTestId("tutor-input")).toBeEditable();
});

test("retries a hint after an engine request fails", async ({ page }) => {
  await page.addInitScript(() => {
    const BrowserWorker = window.Worker;
    let failNext = true;
    window.Worker = class extends BrowserWorker {
      postMessage(message: unknown, options?: StructuredSerializeOptions) {
        if (failNext) {
          failNext = false;
          throw new Error("Simulated engine request failure");
        }
        super.postMessage(message, options);
      }
    };
  });
  await page.goto("/play");
  const hint = page.getByTestId("hint-button");
  await hint.click();
  await expect(page.getByText("Hint unavailable. Please try again.")).toBeVisible();
  await hint.click();
  await expect(page.getByTestId("tutor-messages")).toContainText("Hint 1 of 3");
});
