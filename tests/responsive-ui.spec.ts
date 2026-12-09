import { expect, test, type Page } from "./fixtures";
import { DERIVED_CONFIG } from "../src/config/site";

async function enlargeText(page: Page, size: string): Promise<void> {
  await page.addInitScript((fontSize) => {
    document.addEventListener("DOMContentLoaded", () => {
      document.documentElement.style.fontSize = fontSize;
    });
  }, size);
}

test("keeps the resume readable and the footer controls separate at enlarged text sizes", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await enlargeText(page, "24px");
  await page.goto("/");

  const reader = page.getByTestId("resume-viewer");
  const preview = reader.locator("iframe");
  await expect.poll(async () => (await preview.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(240);
  await expect(reader.getByRole("link", { name: "Open resume in Google Drive" })).toContainText("Open PDF");

  const social = page.getByTestId("social-footer");
  const launcher = page.getByTestId("ai-chatbot-button");
  await social.scrollIntoViewIfNeeded();
  const [socialBounds, launcherBounds] = await Promise.all([social.boundingBox(), launcher.boundingBox()]);
  expect(socialBounds!.x + socialBounds!.width).toBeLessThan(launcherBounds!.x);
  await expect(launcher).toBeInViewport({ ratio: 1 });
});

test("shows the complete model download disclosure at 150% text before consent", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await enlargeText(page, "24px");
  await page.goto("/");
  await page.getByTestId("ai-chatbot-button").click();
  const region = page.getByRole("region", { name: "Model download details" });
  const disclosure = region.locator("#chat-model-download-details");
  await expect(disclosure).toBeInViewport({ ratio: 1 });
  await expect(disclosure).toContainText(/fallback.*chats stay in your browser/i);
});

test("puts consent ahead of the composer on a short screen at 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await enlargeText(page, "32px");
  await page.goto("/");
  await page.getByTestId("ai-chatbot-button").click();

  const consent = page.getByTestId("model-download-consent");
  await expect(consent.getByRole("region", { name: "Model download details" })).toBeVisible();
  await expect(page.getByTestId("chat-input")).toHaveCount(0);
  const start = consent.getByRole("button", { name: "Start chat", exact: true });
  await expect(start).toBeInViewport({ ratio: 1 });
  await start.click({ trial: true });
  await expect(page.getByRole("button", { name: "Close chat" })).toBeInViewport({ ratio: 1 });
});

test("keeps unavailable arcade cards visually secondary to the playable game", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${DERIVED_CONFIG.githubPagesBasePath}/arcade/`);
  const [playable, ...upcoming] = await page.getByRole("region", { name: "Arcade games" }).getByRole("article").all();
  const playablePreview = (await playable.getByRole("img").boundingBox())!;
  for (const card of upcoming) {
    const preview = await card.getByRole("img", { name: /pixel blob/i }).locator("xpath=..").boundingBox();
    expect(preview!.height).toBeLessThan(playablePreview.height / 2);
    await expect(card.getByRole("button", { name: "Play, coming soon" })).toBeDisabled();
    const sprite = (await card.getByRole("img", { name: /pixel blob/i }).boundingBox())!;
    expect(sprite.y).toBeGreaterThan(preview!.y);
    expect(sprite.y + sprite.height).toBeLessThan(preview!.y + preview!.height);
  }
});

test("gives the game most of the screen even when the title and controls are enlarged", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await enlargeText(page, "24px");
  await page.goto(`${DERIVED_CONFIG.githubPagesBasePath}/arcade/`);
  await page.getByRole("button", { name: /^Play Pokémon/ }).click();
  const dialog = page.getByTestId("game-player");
  const iframe = dialog.getByTestId("game-iframe");
  await expect.poll(async () => (await iframe.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(350);
  await expect(dialog.getByRole("button", { name: "Back to games" })).toBeInViewport({ ratio: 1 });
  const toggle = dialog.getByRole("button", { name: /^(Hide|Show) controls$/ });
  if (await toggle.getAttribute("aria-expanded") === "false") await toggle.click();
  const controls = dialog.getByRole("region", { name: "Game controls" }).getByRole("button");
  await expect(controls).toHaveCount(13);
  for (const control of await controls.all()) {
    await expect(control).toBeInViewport({ ratio: 1 });
    const bounds = (await control.boundingBox())!;
    expect(Math.min(bounds.width, bounds.height)).toBeGreaterThanOrEqual(44);
  }
});

test("offers a readable way home from the portfolio's 404 page", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await enlargeText(page, "24px");
  await page.goto(`${DERIVED_CONFIG.githubPagesBasePath}/404.html`);
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(page.getByTestId("main-header")).toBeVisible();
});
