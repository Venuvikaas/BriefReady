import { test, expect } from "@playwright/test";

test("the real production route accepts a same-origin browser request and returns Basic Review without a key", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Client request").fill("A website for the pottery studio. Can it launch ASAP?");
  const result = page.waitForResponse((response) => response.url().endsWith("/api/review") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Review request" }).click();
  const response = await result;
  expect(response.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Basic Review" })).toBeVisible();
  await expect(page.getByText("Automated review is unavailable in this environment.", { exact: true })).toBeVisible();
});

test("shows a source-backed draft and copies the visible text", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (value: string) => { document.documentElement.dataset.copied = value; } },
    });
  });
  const source = "Add a contact form.";
  await page.route("**/api/review", async (route) => {
    expect(route.request().postDataJSON()).toEqual({ request: source, profile: "website" });
    await route.fulfill({ json: {
      ok: true, meta: { ruleVersion: "test" },
      review: {
        id: "123e4567-e89b-42d3-a456-426614174000", source, mode: "full", profile: "website",
        findings: [{
          id: "source-1", key: "scope.features", category: "feature", context: { milestone: "unspecified" },
          value: source, status: "Confirmed", modality: "required", owner: "builder", reviewState: "needs_review",
          reason: "The source explicitly requests the form.",
          provenance: { kind: "machine_source", spans: [{ source: "original", start: 0, end: source.length, quote: source }] },
        }],
        decisions: [{ id: "acceptance", key: "acceptance", label: "Acceptance criteria",
          context: { milestone: "unspecified" }, applicability: "applicable", status: "Missing",
          weight: 3, findingIds: [], reason: "Not established by the validated analysis." }],
        questions: [], witnesses: [], witnessSeeds: [], warnings: [], meta: { analysisStatus: "complete", ruleVersion: "test" },
      },
    } });
  });

  await page.goto("/");
  await page.getByLabel("Client request").fill(source);
  await page.getByLabel("Project type").selectOption("website");
  await page.getByRole("button", { name: "Review request" }).click();
  await expect(page.getByRole("heading", { name: "Review findings" })).toBeVisible();
  expect(await page.getByLabel("Original request").textContent()).toBe(source);
  const draft = page.getByLabel("Draft brief");
  await expect(draft).toContainText("Acceptance criteria — To be confirmed");
  await page.getByRole("button", { name: "Copy draft" }).click();
  await expect(page.getByText("Draft copied.")).toBeVisible();
  expect(await page.locator("html").getAttribute("data-copied")).toBe(await draft.textContent());
});

test("falls back locally and preserves the exact current source on a network failure", async ({ page }) => {
  await page.route("**/api/review", (route) => route.abort("failed"));
  await page.goto("/");
  const source = "🎨 A portfolio website.\nCould it go live ASAP?";
  await page.getByLabel("Client request").fill(source);
  await page.getByRole("button", { name: "Review request" }).click();
  await expect(page.getByRole("heading", { name: "Basic Review" })).toBeVisible();
  await expect(page.getByText("The live review did not finish. You can retry when ready.", { exact: true })).toBeVisible();
  expect(await page.getByLabel("Original request").textContent()).toBe(source);
  await expect(page.getByLabel("Draft brief")).toContainText("No confirmed findings");
});

test("keeps Basic Review in the browser and cancels an in-flight request when source changes", async ({ page }) => {
  let providerRequests = 0;
  await page.route("**/api/review", async (route) => {
    providerRequests++;
    await new Promise((resolve) => setTimeout(resolve, 200));
    await route.abort("failed");
  });
  await page.goto("/");
  const input = page.getByLabel("Client request");
  await input.fill("Old request.");
  await page.getByRole("button", { name: "Review request" }).click();
  await expect(page.getByText("Reviewing your original request…")).toBeVisible();
  await expect.poll(() => providerRequests).toBe(1);
  await input.fill("New request. Need it soon.");
  await page.getByRole("button", { name: "Basic Review" }).click();
  await expect(page.getByRole("heading", { name: "Basic Review" })).toBeVisible();
  await expect(page.getByText("You selected Basic Review. This request stayed in your browser.", { exact: true })).toBeVisible();
  expect(await page.getByLabel("Original request").textContent()).toBe("New request. Need it soon.");
  expect(providerRequests).toBe(1);
});
