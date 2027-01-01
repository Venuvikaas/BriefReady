import { expect, test } from "@playwright/test";

test("validates input and previews, then copies a source with its original CRLF", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (value: string) => { document.documentElement.dataset.copied = value; } },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Preview source" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Enter a client request to preview.");

  const input = page.getByRole("textbox", { name: "Client request" });
  const raw = "  🎨 Website\r\nAdd a form.  ";
  await input.evaluate((element, text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", text);
    element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
  }, raw);
  await input.press("End");
  await input.press("!");
  await page.getByRole("button", { name: "Preview source" }).click();
  const preview = page.getByLabel("Original request");
  expect(await preview.textContent()).toBe(raw + "!");
  await page.getByRole("button", { name: "Copy source" }).click();
  await expect(page.getByRole("status")).toHaveText("Source copied.");
  expect(await page.locator("html").getAttribute("data-copied")).toBe(raw + "!");
});

test("loads an editable sample and selects preview text if clipboard permission is denied", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("denied")) },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Load synthetic example" }).click();
  const input = page.getByRole("textbox", { name: "Client request" });
  await expect(input).toHaveValue(/community bakery/);
  await input.fill("<script>alert(1)</script>");
  await page.getByRole("button", { name: "Preview source" }).click();
  await page.getByRole("button", { name: "Copy source" }).click();
  await expect(page.getByRole("status")).toContainText("Clipboard unavailable");
  await expect(page.getByLabel("Original request")).toBeFocused();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("<script>alert(1)</script>");
  await expect(page.getByLabel("Original request").locator("script")).toHaveCount(0);
});

for (const width of [360, 768, 1440]) {
  test(`keeps the workspace in view at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const input = page.getByRole("textbox", { name: "Client request" });
    await input.fill("W".repeat(8_001));
    await page.getByRole("button", { name: "Preview source" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Keep the request to 8,000 characters or fewer.");
    await input.fill("W".repeat(8_000));
    await page.getByRole("button", { name: "Preview source" }).click();
    await expect(page.getByRole("button", { name: "Copy source" })).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}
