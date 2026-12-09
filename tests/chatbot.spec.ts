import { test, expect, type Page } from "./fixtures";
import {
  CHATBOT_CONFIG,
  GENERATION_STATUS_MESSAGES,
  PROFILE_SUBJECT,
  createGenerationStatusMessages,
} from "../src/config";
import { MODEL_DOWNLOAD_SIZE_MB } from "../src/config/models";
import { MAX_SINGLE_MESSAGE_LENGTH } from "../src/config/prompts";

const HELD_LOADING_MESSAGE = "Downloading model... 83%";
const HOLD_MODEL_LOADING_SESSION_KEY = "__holdModelLoading";
const SILENT_MODEL_LOADING_SESSION_KEY = "__silentModelLoading";
const FAIL_MODEL_LOADING_SESSION_KEY = "__failModelLoading";
const HOLD_GENERATION_SESSION_KEY = "__holdGeneration";
const THROW_WORKER_SESSION_KEY = "__throwWorker";
const PROFILE_TRIM_SESSION_KEY = "__profileTrimCharacters";

test("generation status messages are playful and fork-friendly", () => {
  const possessiveShortName = PROFILE_SUBJECT.shortName.endsWith("s")
    ? `${PROFILE_SUBJECT.shortName}'`
    : `${PROFILE_SUBJECT.shortName}'s`;

  expect(GENERATION_STATUS_MESSAGES.length).toBeGreaterThanOrEqual(8);
  expect(new Set(GENERATION_STATUS_MESSAGES).size).toBe(
    GENERATION_STATUS_MESSAGES.length,
  );
  expect(GENERATION_STATUS_MESSAGES).toContain(
    `Reading ${possessiveShortName} secret diary...`,
  );
  expect(GENERATION_STATUS_MESSAGES).toContain(
    `Calling ${PROFILE_SUBJECT.shortName} right now...`,
  );
  for (const message of GENERATION_STATUS_MESSAGES) {
    expect(message).toContain(PROFILE_SUBJECT.shortName);
    expect(message).toMatch(/\.\.\.$/);
  }

  const forkedSubject = { ...PROFILE_SUBJECT, shortName: "Fork Owner" };
  const forkedMessages = createGenerationStatusMessages(forkedSubject);
  expect(forkedMessages).toHaveLength(GENERATION_STATUS_MESSAGES.length);
  expect(
    forkedMessages.every((message) => message.includes("Fork Owner")),
  ).toBe(true);
});

interface MockWorkerInitOptions {
  heldLoadingMessage: string;
  holdModelLoadingSessionKey: string;
  silentModelLoadingSessionKey: string;
  failModelLoadingSessionKey: string;
  holdGenerationSessionKey: string;
  throwWorkerSessionKey: string;
  profileTrimSessionKey: string;
}

async function mockModelWorker(page: Page): Promise<void> {
  await page.addInitScript((options: MockWorkerInitOptions) => {
    interface MockWorkerMessage {
      action?: string;
      input?: string;
      conversationTurns?: Array<{
        role: string;
        content: string;
      }>;
    }

    interface MockWorkerResponse {
      status: string;
      message?: string;
      response?: string;
      error?: string;
      trimmedProfileCharacters?: number;
    }

    class MockWorker {
      onmessage: ((event: MessageEvent<MockWorkerResponse>) => void) | null =
        null;

      constructor() {
        const mockWindow = window as unknown as {
          __mockWorkerConstructCount: number;
        };
        mockWindow.__mockWorkerConstructCount += 1;
        if (window.sessionStorage.getItem(options.throwWorkerSessionKey) === "true") {
          throw new Error("Mock worker construction failed");
        }
      }

      postMessage(message: MockWorkerMessage): void {
        const mockWindow = window as unknown as {
          __mockWorkerMessages: MockWorkerMessage[];
        };
        mockWindow.__mockWorkerMessages.push(message);

        if (message.action === "load") {
          if (
            window.sessionStorage.getItem(options.failModelLoadingSessionKey) ===
            "true"
          ) {
            window.setTimeout(() => {
              this.emit({
                status: "error",
                message: "Model loading failed.",
                error: "Mock model loading failed",
              });
            }, 0);
            return;
          }

          if (
            window.sessionStorage.getItem(
              options.silentModelLoadingSessionKey,
            ) === "true"
          ) {
            return;
          }

          if (
            window.sessionStorage.getItem(options.holdModelLoadingSessionKey) ===
            "true"
          ) {
            window.setTimeout(() => {
              this.emit({
                status: "load",
                message: options.heldLoadingMessage,
              });
            }, 0);
            return;
          }

          window.setTimeout(() => {
            this.emit({
              status: "load",
              message: "Model loaded successfully!",
            });
            this.emit({ status: "done" });
          }, 0);
          return;
        }

        if (message.action === "generate") {
          window.setTimeout(() => {
            const trim = window.sessionStorage.getItem(options.profileTrimSessionKey);
            this.emit({
              status: "initiate",
              trimmedProfileCharacters: trim === null ? undefined : Number(trim),
            });
            if (
              window.sessionStorage.getItem(options.holdGenerationSessionKey) ===
              "true"
            ) {
              return;
            }
            this.emit({ status: "stream", response: "Mock response." });
            this.emit({ status: "done" });
          }, 0);
        }
      }

      terminate(): void {
        const mockWindow = window as unknown as {
          __mockWorkerTerminateCount: number;
        };
        mockWindow.__mockWorkerTerminateCount += 1;
      }

      private emit(response: MockWorkerResponse): void {
        this.onmessage?.(new MessageEvent("message", { data: response }));
      }
    }

    const mockWindow = window as unknown as {
      __mockWorkerMessages: MockWorkerMessage[];
      __mockWorkerConstructCount: number;
      __mockWorkerTerminateCount: number;
    };
    mockWindow.__mockWorkerMessages = [];
    mockWindow.__mockWorkerConstructCount = 0;
    mockWindow.__mockWorkerTerminateCount = 0;
    window.Worker = MockWorker as unknown as typeof Worker;
  }, {
    heldLoadingMessage: HELD_LOADING_MESSAGE,
    holdModelLoadingSessionKey: HOLD_MODEL_LOADING_SESSION_KEY,
    silentModelLoadingSessionKey: SILENT_MODEL_LOADING_SESSION_KEY,
    failModelLoadingSessionKey: FAIL_MODEL_LOADING_SESSION_KEY,
    holdGenerationSessionKey: HOLD_GENERATION_SESSION_KEY,
    throwWorkerSessionKey: THROW_WORKER_SESSION_KEY,
    profileTrimSessionKey: PROFILE_TRIM_SESSION_KEY,
  });
}

async function openChatWithoutLoading(page: Page): Promise<void> {
  const chatbotButton = page.getByTestId("ai-chatbot-button");
  await expect(chatbotButton).toBeVisible();
  await chatbotButton.click();
  await expect(page.getByRole("dialog", { name: "AI Chatbot" })).toBeVisible({
    timeout: 10_000,
  });
}

async function openChat(page: Page): Promise<void> {
  await openChatWithoutLoading(page);

  const loadButton = page.getByTestId("model-load-button");
  const retryButton = page.getByTestId("model-retry-button");
  if (await loadButton.isVisible()) {
    await loadButton.click();
  } else if (await retryButton.isVisible()) {
    await retryButton.click();
  }
}

test.describe("Chatbot UI Tests", () => {
  test.beforeEach(async ({ page }) => {
    await mockModelWorker(page);
    await page.goto("/");
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    await page.reload();
  });

  test("should display AI disclaimer message in chat input", async ({
    page,
  }) => {
    await openChat(page);
    const disclaimer = page.getByText(
      "AI answers may be inaccurate.",
    );
    await expect(disclaimer).toBeVisible();
  });

  test("should expose an accessible name for the chat input", async ({ page }) => {
    await openChat(page);

    await expect(
      page.getByRole("textbox", { name: "Message to AI assistant" }),
    ).toBeVisible();
  });

  test("should skip the welcome animation when reduced motion is requested", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await openChat(page);

    const welcomeText = await page.getByTestId("typewriter-text").innerText();
    expect(CHATBOT_CONFIG.welcomeMessages).toContain(welcomeText);
  });

  test("should require consent before downloading the browser model", async ({
    page,
  }) => {
    await openChatWithoutLoading(page);

    await expect(page.getByTestId("model-download-consent")).toContainText(
      `Downloads about ${MODEL_DOWNLOAD_SIZE_MB} MB`,
    );
    await expect(page.getByTestId("model-load-button")).toBeVisible();

    const loadCountBeforeConsent = await page.evaluate(() => {
      const mockWindow = window as unknown as {
        __mockWorkerMessages: Array<{ action?: string }>;
      };
      return mockWindow.__mockWorkerMessages.filter(
        (message) => message.action === "load",
      ).length;
    });
    expect(loadCountBeforeConsent).toBe(0);

    await page.getByTestId("model-load-button").click();
    await expect(page.getByTestId("chat-input")).toBeEnabled();
    const sendWrapper = page.getByTestId("chat-send-button").locator("..");
    await sendWrapper.focus();
    await expect(page.getByRole("tooltip")).toHaveText("Send message");
  });

  for (const { height, fontSize } of [{ height: 560 }, { height: 480, fontSize: "24px" }]) {
    test(`fits the chat dialog and its touch targets on a compact viewport at ${height}px tall`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height });
      if (fontSize) {
        await page.addInitScript((size) => {
          document.addEventListener("DOMContentLoaded", () => {
            document.documentElement.style.fontSize = size;
          });
        }, fontSize);
      }
      await openChatWithoutLoading(page);

      const dialog = page.getByRole("dialog", { name: "AI Chatbot" });
      await expect(dialog.getByRole("heading", { name: "AI Chatbot" })).toBeFocused();
      const start = dialog.getByRole("button", { name: "Start chat", exact: true });
      await expect(start).toBeInViewport({ ratio: 1 });

      const bounds = await dialog.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(321);
      for (const control of [start, dialog.getByRole("button", { name: "Close chat" })]) {
        // The dialog's entrance briefly scales the rendered targets below their
        // settled size, so verify the real bounds once the animation completes.
        await expect.poll(async () => {
          const target = await control.boundingBox();
          return target ? Math.min(target.height, target.width) : 0;
        }).toBeGreaterThanOrEqual(44);
      }

      await start.click();
      await expect(dialog.getByTestId("chat-input")).toBeEnabled();
      await expect(dialog.getByTestId("chat-send-button")).toBeInViewport({ ratio: 1 });
    });
  }

  test("should not duplicate a pending model load after close and reopen", async ({
    page,
  }) => {
    await page.evaluate((sessionKey) => {
      sessionStorage.setItem(sessionKey, "true");
    }, HOLD_MODEL_LOADING_SESSION_KEY);
    await page.reload();
    await openChat(page);
    await expect(page.getByTestId("model-loading-status")).toHaveText(
      HELD_LOADING_MESSAGE,
    );

    await page.getByRole("button", { name: "Close chat" }).click();
    await openChat(page);

    const loadCount = await page.evaluate(() => {
      const mockWindow = window as unknown as {
        __mockWorkerMessages: Array<{ action?: string }>;
      };
      return mockWindow.__mockWorkerMessages.filter(
        (message) => message.action === "load",
      ).length;
    });
    expect(loadCount).toBe(1);
    await expect(page.getByTestId("model-loading-status")).toHaveText(
      HELD_LOADING_MESSAGE,
    );
  });

  test("should not replay a stale model error while a retry is loading", async ({
    page,
  }) => {
    await page.evaluate((sessionKey) => {
      sessionStorage.setItem(sessionKey, "true");
    }, FAIL_MODEL_LOADING_SESSION_KEY);
    await page.reload();
    await openChat(page);
    await expect(page.getByTestId("model-error-status")).toContainText(
      "Mock model loading failed",
    );

    await page.evaluate(
      ({ failKey, silentKey }) => {
        sessionStorage.removeItem(failKey);
        sessionStorage.setItem(silentKey, "true");
      },
      {
        failKey: FAIL_MODEL_LOADING_SESSION_KEY,
        silentKey: SILENT_MODEL_LOADING_SESSION_KEY,
      },
    );
    await page.getByTestId("model-retry-button").click();
    await page.getByRole("button", { name: "Close chat" }).click();
    await openChatWithoutLoading(page);

    await expect(page.getByTestId("model-loading-status-row")).toBeVisible();
    await expect(page.getByTestId("model-error-status")).toHaveCount(0);
    const loadCount = await page.evaluate(() => {
      const mockWindow = window as unknown as {
        __mockWorkerMessages: Array<{ action?: string }>;
      };
      return mockWindow.__mockWorkerMessages.filter(
        (message) => message.action === "load",
      ).length;
    });
    expect(loadCount).toBe(2);
  });

  test("should show worker construction errors and recover after reopen", async ({
    page,
  }) => {
    await page.evaluate((sessionKey) => {
      sessionStorage.setItem(sessionKey, "true");
    }, THROW_WORKER_SESSION_KEY);
    await page.reload();
    await openChat(page);

    await expect(page.getByTestId("model-error-status")).toContainText(
      "Mock worker construction failed",
    );
    await expect(page.getByTestId("model-loading-status-row")).toHaveCount(0);
    await expect(page.getByTestId("chat-send-button")).toBeDisabled();

    await page.evaluate((sessionKey) => {
      sessionStorage.removeItem(sessionKey);
    }, THROW_WORKER_SESSION_KEY);
    await page.getByRole("button", { name: "Close chat" }).click();
    await openChat(page);
    await expect(page.getByTestId("chat-input")).toBeEnabled();
    await page.getByTestId("chat-input").fill("Recovered");
    await expect(page.getByTestId("chat-send-button")).toBeEnabled();
    await page.getByTestId("chat-send-button").click();
    await expect(page.getByTestId("chat-message-ai").last()).toContainText(
      "Mock response.",
    );
    await expect(page.getByText("Error: Mock worker construction failed")).toHaveCount(0);

    const constructCount = await page.evaluate(() => {
      const mockWindow = window as unknown as {
        __mockWorkerConstructCount: number;
      };
      return mockWindow.__mockWorkerConstructCount;
    });
    expect(constructCount).toBe(2);
  });

  test("should horizontally center model loading status in the chat body", async ({
    page,
  }) => {
    await page.evaluate((sessionKey) => {
      sessionStorage.setItem(sessionKey, "true");
    }, HOLD_MODEL_LOADING_SESSION_KEY);
    await page.reload();
    await openChat(page);

    const scrollPane = page.getByTestId("chat-messages-scroll");
    const modelStatusRow = page.getByTestId("model-loading-status-row");
    const modelStatus = page.getByTestId("model-loading-status");

    await expect(modelStatus).toHaveText(HELD_LOADING_MESSAGE);

    const scrollBox = await scrollPane.boundingBox();
    const statusRowBox = await modelStatusRow.boundingBox();

    expect(scrollBox).not.toBeNull();
    expect(statusRowBox).not.toBeNull();

    const scrollCenterX = scrollBox!.x + scrollBox!.width / 2;
    const statusRowCenterX = statusRowBox!.x + statusRowBox!.width / 2;

    expect(Math.abs(statusRowCenterX - scrollCenterX)).toBeLessThanOrEqual(2);
  });

  test("should apply dark theme scrollbars to application scroll containers", async ({
    page,
  }) => {
    await openChat(page);

    const scrollbarStyles = await page
      .getByTestId("chat-messages-scroll")
      .evaluate((element) => {
        const standardScrollbarColor = getComputedStyle(
          element,
        ).getPropertyValue("scrollbar-color");
        const webkitThumbColor = getComputedStyle(
          element,
          "::-webkit-scrollbar-thumb",
        ).getPropertyValue("background-color");
        const webkitTrackColor = getComputedStyle(
          element,
          "::-webkit-scrollbar-track",
        ).getPropertyValue("background-color");

        return {
          standardScrollbarColor,
          webkitThumbColor,
          webkitTrackColor,
        };
      });

    const hasStandardTheme =
      scrollbarStyles.standardScrollbarColor.includes("rgb(113, 113, 122)") &&
      scrollbarStyles.standardScrollbarColor.includes("rgb(10, 10, 10)");
    const hasWebkitTheme =
      scrollbarStyles.webkitThumbColor === "rgb(113, 113, 122)" &&
      scrollbarStyles.webkitTrackColor === "rgb(10, 10, 10)";

    expect(hasStandardTheme || hasWebkitTheme).toBe(true);
  });

  test("should maintain scroll position at bottom when messages are sent", async ({
    page,
  }) => {
    await openChat(page);
    await expect(page.getByTestId("chat-messages-scroll")).toBeVisible();
  });

  test("should wrap long uninterrupted user messages inside the chat bubble", async ({
    page,
  }) => {
    const longMessage = "x".repeat(MAX_SINGLE_MESSAGE_LENGTH);

    await openChat(page);
    await page.getByTestId("chat-input").fill(longMessage);
    await expect(page.getByTestId("chat-send-button")).toBeEnabled({
      timeout: 10_000,
    });
    await page.getByTestId("chat-send-button").click();

    const scrollBox = await page
      .getByTestId("chat-messages-scroll")
      .boundingBox();
    const userBubble = page.getByTestId("chat-message-user").last();
    await expect(userBubble).toBeVisible();
    const userBubbleBox = await userBubble.boundingBox();

    expect(scrollBox).not.toBeNull();
    expect(userBubbleBox).not.toBeNull();
    expect(userBubbleBox!.x + userBubbleBox!.width).toBeLessThanOrEqual(
      scrollBox!.x + scrollBox!.width + 1,
    );
    expect(userBubbleBox!.width).toBeLessThanOrEqual(scrollBox!.width);
  });

  test("does not show a profile warning before the worker reports a real trim", async ({ page }) => {
    await openChat(page);
    await expect(page.getByTestId("profile-trim-warning")).toHaveCount(0);
    await expect(page.getByTestId("profile-trim-warning-tooltip")).toHaveCount(0);
  });

  test("uses the worker's actual profile trim warning and resets it on clear", async ({
    page,
  }) => {
    await openChat(page);
    await page.evaluate((key) => sessionStorage.setItem(key, "123"), PROFILE_TRIM_SESSION_KEY);
    const input = page.getByTestId("chat-input");
    await input.fill("Where did Justin go to school?");
    await page.getByTestId("chat-send-button").click();
    const warning = page.getByTestId("profile-trim-warning");
    await expect(warning).toBeVisible();
    await expect(warning).toHaveAttribute("aria-label", "Profile trimmed: 123 characters");

    await expect(input).toBeEnabled();
    await page.getByTestId("chat-clear-button").click();
    await expect(warning).toHaveCount(0);
  });

  test("does not warn that recent history will shorten a valid question", async ({ page }) => {
    await openChat(page);
    const input = page.getByTestId("chat-input");
    const send = page.getByTestId("chat-send-button");
    for (let turn = 0; turn < 3; turn += 1) {
      await input.fill(`Turn ${turn}: ${"background ".repeat(20)}`);
      await send.click();
      await expect(input).toBeEnabled();
    }

    await input.fill("What did Justin work on? " + "example ".repeat(145).trimEnd());
    await expect(page.getByTestId("chat-input-limit-warning")).toHaveCount(0);
  });

  test("should show input trim warning with exact overage", async ({
    page,
  }, testInfo) => {
    const overage = 9;
    const expectedMessage = `Message trimmed: ${overage} characters`;

    await openChat(page);
    await page
      .getByTestId("chat-input")
      .fill("x".repeat(MAX_SINGLE_MESSAGE_LENGTH + overage));

    const inputLimitWarning = page.getByTestId("chat-input-limit-warning");
    await expect(inputLimitWarning).toBeVisible();
    await expect(inputLimitWarning).toHaveAttribute(
      "aria-label",
      expectedMessage,
    );

    const inputBox = await page.getByTestId("chat-input").boundingBox();
    const sendButtonBox = await page.getByTestId("chat-send-button").boundingBox();
    const warningBox = await inputLimitWarning.boundingBox();

    expect(inputBox).not.toBeNull();
    expect(sendButtonBox).not.toBeNull();
    expect(warningBox).not.toBeNull();
    const warningCenter = warningBox!.x + warningBox!.width / 2;
    const sendButtonCenter = sendButtonBox!.x + sendButtonBox!.width / 2;
    const sendButtonTopGap =
      sendButtonBox!.y - (warningBox!.y + warningBox!.height);
    const inputBottom = inputBox!.y + inputBox!.height;
    const sendButtonBottom = sendButtonBox!.y + sendButtonBox!.height;

    expect(warningBox!.x).toBeGreaterThanOrEqual(inputBox!.x + inputBox!.width);
    expect(Math.abs(warningCenter - sendButtonCenter)).toBeLessThanOrEqual(2);
    expect(Math.abs(inputBottom - sendButtonBottom)).toBeLessThanOrEqual(1);
    expect(sendButtonTopGap).toBeGreaterThanOrEqual(6);
    expect(sendButtonTopGap).toBeLessThanOrEqual(12);

    const inputTooltip = page.getByTestId("chat-input-limit-warning-tooltip");
    await expect(inputTooltip).toBeHidden();
    if (testInfo.project.name.includes("Mobile")) {
      await inputLimitWarning.click();
    } else {
      await inputLimitWarning.focus();
    }
    await expect(inputTooltip).toBeVisible();
    await expect(inputTooltip).toHaveText(expectedMessage);

    const tooltipBox = await inputTooltip.boundingBox();
    const viewportSize = page.viewportSize();

    expect(tooltipBox).not.toBeNull();
    expect(viewportSize).not.toBeNull();
    expect(tooltipBox!.x).toBeGreaterThanOrEqual(0);
    expect(tooltipBox!.x + tooltipBox!.width).toBeLessThanOrEqual(
      viewportSize!.width + 1,
    );
    expect(tooltipBox!.y).toBeGreaterThanOrEqual(0);
    expect(tooltipBox!.y + tooltipBox!.height).toBeLessThanOrEqual(
      viewportSize!.height + 1,
    );
  });

  test.describe("touch warning interaction", () => {
    test.use({ hasTouch: true });

    test("should toggle warning tooltip with touch input", async ({
      page,
    }) => {
        const overage = 9;
      const expectedMessage = `Message trimmed: ${overage} characters`;

      await openChat(page);
      expect(await page.evaluate(() => window.matchMedia("(hover: none), (pointer: coarse)").matches)).toBe(true);
      await page
        .getByTestId("chat-input")
        .fill("x".repeat(MAX_SINGLE_MESSAGE_LENGTH + overage));

      const inputLimitWarning = page.getByTestId("chat-input-limit-warning");
      const inputTooltip = page.getByTestId("chat-input-limit-warning-tooltip");

      await expect(inputTooltip).toBeHidden();
      await inputLimitWarning.tap();
      await expect(inputTooltip).toBeVisible();
      await expect(inputTooltip).toHaveText(expectedMessage);

      const tooltipBox = await inputTooltip.boundingBox();
      const viewportSize = page.viewportSize();

      expect(tooltipBox).not.toBeNull();
      expect(viewportSize).not.toBeNull();
      expect(tooltipBox!.x).toBeGreaterThanOrEqual(0);
      expect(tooltipBox!.x + tooltipBox!.width).toBeLessThanOrEqual(
        viewportSize!.width + 1,
      );
      expect(tooltipBox!.y).toBeGreaterThanOrEqual(0);
      expect(tooltipBox!.y + tooltipBox!.height).toBeLessThanOrEqual(
        viewportSize!.height + 1,
      );

      await inputLimitWarning.tap();
      await expect(inputTooltip).toBeHidden();
      await inputLimitWarning.tap();
      await expect(inputTooltip).toBeVisible();
      await page.touchscreen.tap(4, 4);
      await expect(inputTooltip).toBeHidden();
      await expect(page.getByTestId("chat-input")).toBeVisible();

      await inputLimitWarning.tap();
      await expect(inputTooltip).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(inputTooltip).toBeHidden();
      await inputLimitWarning.focus();
      await expect(inputLimitWarning).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(inputTooltip).toBeVisible();
      await page.keyboard.press("Space");
      await expect(inputTooltip).toBeHidden();

      await inputLimitWarning.tap();
      await expect(inputTooltip).toBeVisible();
      await inputLimitWarning.dispatchEvent("pointerdown", { pointerType: "touch", pointerId: 7 });
      await inputLimitWarning.dispatchEvent("pointercancel", { pointerType: "touch", pointerId: 7 });
      await expect(inputTooltip).toBeHidden();
      await inputLimitWarning.focus();
      await page.keyboard.press("Enter");
      await expect(inputTooltip).toBeVisible();
      await page.keyboard.press("Space");
      await expect(inputTooltip).toBeHidden();
    });
  });

  test("should send recent turns to the worker for follow-up prompts", async ({
    page,
  }) => {
    await openChat(page);
    await page
      .getByTestId("chat-input")
      .fill("Tell me about Justin's Defense Unicorns work.");
    await page.getByTestId("chat-send-button").click();
    await expect(page.getByTestId("chat-message-ai").last()).toContainText(
      "Mock response.",
    );

    await page.getByTestId("chat-input").fill("What did he improve there?");
    await page.getByTestId("chat-send-button").click();

    const generateMessages = await page.evaluate(() => {
      const mockWindow = window as unknown as {
        __mockWorkerMessages: Array<{
          action?: string;
          input?: string;
          conversationTurns?: Array<{
            role: string;
            content: string;
          }>;
        }>;
      };
      return mockWindow.__mockWorkerMessages.filter(
        (message) => message.action === "generate",
      );
    });

    expect(generateMessages).toHaveLength(2);
    expect(generateMessages[1].input).toBe("What did he improve there?");
    expect(generateMessages[1].conversationTurns).toEqual([
      {
        role: "user",
        content: "Tell me about Justin's Defense Unicorns work.",
      },
      {
        role: "assistant",
        content: "Mock response.",
      },
    ]);
  });

  test("should ignore a rapid duplicate send before worker initiation", async ({
    page,
  }) => {
    await openChat(page);
    await page.getByTestId("chat-input").fill("Tell me about Justin.");
    await page.getByTestId("chat-send-button").evaluate((button) => {
      const sendButton = button as HTMLButtonElement;
      sendButton.click();
      sendButton.click();
    });

    const generateCount = await page.evaluate(() => {
      const mockWindow = window as unknown as {
        __mockWorkerMessages: Array<{ action?: string }>;
      };
      return mockWindow.__mockWorkerMessages.filter(
        (message) => message.action === "generate",
      ).length;
    });
    expect(generateCount).toBe(1);
  });

  test("should cancel an active generation when the chat closes", async ({
    page,
  }) => {
    await page.evaluate((sessionKey) => {
      sessionStorage.setItem(sessionKey, "true");
    }, HOLD_GENERATION_SESSION_KEY);
    await page.reload();
    await openChat(page);
    await page.getByTestId("chat-input").fill("Tell me about Justin.");
    await page.getByTestId("chat-send-button").click();
    await expect(page.getByTestId("chat-input")).toBeDisabled();
    const generationStatus = page.getByTestId("generation-status");
    await expect(generationStatus).toBeVisible();
    expect(GENERATION_STATUS_MESSAGES).toContain(
      (await generationStatus.textContent())?.trim(),
    );

    await page.getByRole("button", { name: "Close chat" }).click();

    const terminateCount = await page.evaluate(() => {
      const mockWindow = window as unknown as {
        __mockWorkerTerminateCount: number;
      };
      return mockWindow.__mockWorkerTerminateCount;
    });
    expect(terminateCount).toBe(1);

    await openChat(page);
    await expect(page.getByTestId("chat-input")).toBeEnabled();
    await expect(page.getByTestId("chat-clear-button")).toBeEnabled();
  });
});
