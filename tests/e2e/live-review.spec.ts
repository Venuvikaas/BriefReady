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
  await expect(page.getByLabel("Ambiguity witnesses")).toContainText("Possibility A");
  await expect(page.getByLabel("Builder checklist")).not.toContainText("Possibility A");
  const citation = page.getByRole("button", { name: "Highlight source", exact: true });
  await citation.click();
  await expect(page.getByLabel("Original request").locator("mark")).toHaveText(source);
  expect(await page.getByLabel("Original request").textContent()).toBe(source);
  await page.getByRole("button", { name: "Back to finding" }).press("Enter");
  await expect(citation).toBeFocused();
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
  await expect(page.getByText("Basic Review runs in your browser.", { exact: true })).toBeVisible();
  expect(await page.getByLabel("Original request").textContent()).toBe("New request. Need it soon.");
  expect(providerRequests).toBe(1);
});

test("edits a Basic Review, attests an answer and copies all three derived outputs independently", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async (value: string) => {
      document.documentElement.dataset.copied = value;
    } } });
  });
  let liveCalls = 0;
  await page.route("**/api/review", async (route) => { liveCalls++; await route.abort("failed"); });
  await page.goto("/");
  const input = page.getByLabel("Client request");
  await input.fill("A website for our florist. Add a contact form. No online payments. Can we launch ASAP?");
  await page.getByRole("button", { name: "Basic Review", exact: true }).click();
  await page.getByRole("button", { name: "Add finding" }).click();
  const editor = page.getByRole("form", { name: "New finding" });
  await editor.getByLabel("Original source segment").selectOption({ label: "2. Add a contact form." });
  await editor.getByLabel("I verified that this exact quote supports my finding.").check();
  await editor.getByRole("button", { name: "Save finding" }).click();
  const checklist = page.getByLabel("Builder checklist");
  await expect(checklist).toContainText("Add a contact form. (Original request, user-selected quote)");
  await expect(checklist).not.toContainText("online payments");
  const timing = page.getByLabel("Open decisions").getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Timing for launch" }) });
  await timing.getByRole("button", { name: "Record client answer" }).click();
  const answer = page.getByRole("form", { name: "Attest client answer" });
  await answer.getByLabel("Client answer", { exact: true }).fill("Launch on 10 February");
  await answer.getByLabel("I received this answer from the client.").check();
  await answer.getByLabel("This answer settles the decision.").check();
  await answer.getByLabel("Use the answer in place", { exact: false }).check();
  await answer.getByRole("button", { name: "Save client answer" }).click();
  await expect(timing).toHaveCount(0);
  await expect(page.getByLabel("Draft brief")).toContainText("Launch on 10 February (Client answer, attested by user)");
  await page.getByRole("button", { name: "Retry live review" }).click();
  await expect(page.getByText("The live review did not finish. You can retry when ready. Your previous edits are still here.", { exact: true })).toBeVisible();
  await expect(checklist).toContainText("Add a contact form.");
  expect(liveCalls).toBe(1);
  for (const [button, label] of [["Copy draft", "Draft brief"], ["Copy checklist", "Builder checklist"], ["Copy questions", "Questions to send"]]) {
    await page.getByRole("button", { name: button }).click();
    await expect(page.locator("html")).toHaveAttribute("data-copied", (await page.getByLabel(label).textContent()) ?? "");
  }
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "Clear workspace" }).click();
  await expect(checklist).toContainText("Add a contact form.");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Clear workspace" }).click();
  await expect(input).toBeEmpty();
  await expect(checklist).toHaveCount(0);
});

test("walks through mobile keyboard review and clipboard denial", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => { throw new Error("Permission denied"); } } });
  });
  const networkRequests: string[] = [];
  page.on("request", (request) => { if (request.url().endsWith("/api/review")) networkRequests.push(request.method()); });
  await page.goto("/");
  const input = page.getByLabel("Client request");
  await input.fill("Make a website so runners can find a track. Add a route map. No signup. Publish ASAP.");
  const reviewStart = Date.now();
  await page.getByRole("button", { name: "Basic Review", exact: true }).press("Enter");
  await expect(page.getByRole("heading", { name: "Basic Review" })).toBeVisible();
  const reviewMs = Date.now() - reviewStart;
  await page.getByRole("button", { name: "Add finding" }).press("Enter");
  const editor = page.getByRole("form", { name: "New finding" });
  await editor.getByLabel("Original source segment").selectOption({ label: "2. Add a route map." });
  await editor.getByLabel("I verified that this exact quote supports my finding.").check();
  const editStart = Date.now();
  await editor.getByRole("button", { name: "Save finding" }).press("Enter");
  const checklist = page.getByLabel("Builder checklist");
  await expect(checklist).toContainText("Add a route map.");
  const editMs = Date.now() - editStart;
  await page.getByRole("button", { name: "Copy checklist" }).press("Enter");
  await expect(page.getByText("Clipboard unavailable. Copy the selected checklist manually.", { exact: true })).toBeVisible();
  await expect(checklist).toBeFocused();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(await checklist.textContent());
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  expect(networkRequests).toEqual([]);
  console.log(`Structured local self-test, 360px: Basic Review DOM ${reviewMs} ms, finding update DOM ${editMs} ms, 0 model endpoint requests.`);
});
