import { spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const scenarios = [
  {
    name: "booking", source: "Build a restaurant website with online booking.", profile: "website",
    choice: "Booking request or instant reservation", quote: "Build a restaurant website with online booking.",
    answer: "Only a reservation request form that staff approve by email.", replace: true,
    speculative: "instantly confirmed reservation", removedQuestion: "receive an instantly confirmed reservation",
  },
  {
    name: "sign-in", source: "Build a web app for a community bike repair workshop. Add staff sign-in.", profile: "simple_app",
    choice: "Shared access or role-based access", quote: "Add staff sign-in.",
    answer: "All signed-in staff can review and update bookings with the same permissions.", replace: false,
    speculative: "Access differs by role", removedQuestion: "different roles need different permissions",
  },
  {
    name: "pages", source: "Build a website for the garden club. Add a contact form.", profile: "website",
    choice: "One view or several views", quote: "Add a contact form.",
    answer: "Exactly 2 pages: Events and Contact.", replace: false,
    speculative: "Split the stated work across several", removedQuestion: "move between separate views",
  },
] as const;

for (const scenario of scenarios) {
  test(`shows and resolves a source-backed ${scenario.name} choice in the signed-out reviewer`, async ({ page, context }) => {
    const requests: string[] = [];
    page.on("request", (request) => { if (request.url().includes("/api/review")) requests.push(request.url()); });
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    expect((await context.cookies()).some(({ name }) => /vercel|sso/i.test(name))).toBe(false);
    await expect(page.getByText("Local Basic Review", { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 360, height: 760 });
    await page.getByRole("textbox", { name: "Client request" }).fill(scenario.source);
    await page.getByLabel("Project type", { exact: true }).selectOption(scenario.profile);
    await context.setOffline(true);
    await page.getByRole("button", { name: "Basic Review", exact: true }).click();
    const graph = page.getByRole("region", { name: "Scope dependency graph" });
    const graphTitle = scenario.name === "booking" ? "Booking mechanism" : scenario.name === "sign-in" ? "Access roles" : undefined;
    const graphCard = graphTitle ? graph.locator("article").filter({ has: page.getByRole("heading", { name: graphTitle, exact: true }) }) : undefined;
    if (graphCard) await expect(graphCard).toContainText("4 planning concerns await an answer");
    const card = page.getByLabel("Ambiguity witnesses").locator("details").filter({ hasText: scenario.choice });
    await expect(card).toContainText(scenario.quote);
    await expect(card).toContainText(scenario.speculative);
    await expect(card).toContainText("Higher relative complexity");
    const checklist = page.getByLabel("Builder checklist");
    await expect(checklist).not.toContainText(scenario.speculative);
    await card.getByRole("button", { name: "Highlight context" }).click();
    await expect(page.getByLabel("Original request").locator("mark")).toHaveText(scenario.quote);
    await page.getByRole("button", { name: "Back to finding" }).press("Enter");
    await expect(card.getByRole("button", { name: "Highlight context" })).toBeFocused();
    await card.getByRole("button", { name: "Resolve this decision" }).click();
    const answer = page.getByRole("form", { name: "Attest client answer" });
    await answer.getByLabel("Client answer", { exact: true }).fill(scenario.answer);
    await answer.getByLabel("I received this answer from the client.").check();
    await answer.getByLabel("This answer settles the decision.").check();
    if (scenario.replace) await answer.getByLabel("Use the answer in place", { exact: false }).check();
    await answer.getByRole("button", { name: "Save client answer" }).click();
    await expect(card).toHaveCount(0);
    await expect(page.getByLabel("Resolved after client answer")).toBeVisible();
    if (graphCard) await expect(graphCard).toContainText("planning concerns ready to review");
    await expect(page.getByLabel("Questions to send")).not.toContainText(scenario.removedQuestion);
    await expect(checklist).toContainText(scenario.answer);
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  });
}

test("requires approval for scope changes and exports only the reviewed state", async ({ page }, testInfo) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Client request" }).fill("No payments. Add a gallery. Add a contact form. Launch soon.");
  await page.getByRole("button", { name: "Basic Review", exact: true }).click();
  const checklist = page.getByLabel("Builder checklist");
  const delta = page.getByRole("region", { name: "Scope Delta" });
  await delta.getByLabel("Client follow-up").fill("Actually add payments, remove the gallery, and keep the contact form. Launch on 10 May.");
  await delta.getByRole("button", { name: "Compare scope" }).click();
  await expect(delta.getByText("Unchanged", { exact: true })).toBeVisible();
  await expect(checklist).toContainText("Add a gallery");
  await expect(checklist).not.toContainText("add payments");
  await expect(delta.getByRole("button", { name: "Approve this change" }).first()).toBeDisabled();
  await delta.getByLabel("I attest that this is wording from the client.", { exact: false }).check();
  for (const name of ["Added", "Removed", "Clarified"]) {
    const row = delta.getByRole("listitem").filter({ hasText: name + " · Pending approval" });
    await row.getByRole("button", { name: "Approve this change" }).click();
    await expect(delta.getByText(name + " · Approved", { exact: true })).toBeVisible();
  }
  await expect(checklist).toContainText("Actually add payments");
  await expect(checklist).toContainText("Add a contact form");
  await expect(checklist).not.toContainText("gallery");
  await expect(page.getByText("Previous findings (3)")).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download Markdown" }).click(),
  ]);
  const contents = await readFile((await download.path())!, "utf8");
  expect(download.suggestedFilename()).toBe("briefready-scope-review.md");
  expect(contents).toContain((await checklist.textContent())!);
  expect(contents).toContain((await page.getByLabel("Draft brief").textContent())!);
  expect(contents).toContain("Launch on 10 May. (Client follow-up, attested by user)");
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("heading", { name: "BriefReady scope review" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Review a client request" })).toBeHidden();
  const pdf = await page.pdf({ path: testInfo.outputPath("briefready-scope-review.pdf"), format: "A4" });
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
});

test("compiles the restaurant scope offline and revalidates the task plan after a client reply", async ({ page, context }, testInfo) => {
  const network: string[] = [];
  page.on("request", (request) => { if (request.url().includes("/api/review")) network.push(request.url()); });
  await page.goto("/");
  await expect(page.getByText("Local Basic Review", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 375, height: 780 });
  await page.getByText("More synthetic examples", { exact: true }).click();
  await page.getByRole("button", { name: "Restaurant scope", exact: true }).click();
  await context.setOffline(true);
  const start = Date.now();
  await page.getByRole("button", { name: "Basic Review", exact: true }).click();
  const compiler = page.getByRole("region", { name: "Scope Compiler and Firewall" });
  await expect(compiler.getByRole("button", { name: "Download scope manifest" })).toBeEnabled();
  for (const subject of ["Contact form", "Gallery", "Online payments", "Client images"]) {
    await compiler.getByLabel("Approve " + subject + " for scope", { exact: true }).check();
  }
  await compiler.getByText("Acceptance criteria (0 approved)", { exact: true }).click();
  for (const name of ["Form availability", "Gallery contents", "Payments exclusion"]) {
    await compiler.getByRole("form", { name, exact: true }).getByRole("button", { name: "Approve test", exact: true }).click();
  }
  await compiler.getByRole("form", { name: "Client-provided images", exact: true }).getByRole("button", { name: "Reject test" }).click();
  const [manifestFile] = await Promise.all([
    page.waitForEvent("download"),
    compiler.getByRole("button", { name: "Download scope manifest" }).click(),
  ]);
  const manifestPath = (await manifestFile.path())!;
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  expect(manifestFile.suggestedFilename()).toBe("scope-manifest.json");
  expect(manifest.acceptanceCriteria).toHaveLength(3);
  expect(manifest.requirements.some((row: { subjects: string[]; approval: string }) => row.subjects.includes("gallery") && row.approval === "reviewed")).toBe(true);
  const [checklistFile] = await Promise.all([
    page.waitForEvent("download"),
    compiler.getByRole("button", { name: "Download acceptance checklist" }).click(),
  ]);
  const checklist = await readFile((await checklistFile.path())!, "utf8");
  expect(checklist).toContain("cannot initiate or complete an online payment");
  expect(checklist).not.toContain("supplied assets");
  await compiler.getByRole("button", { name: "Load restaurant task plan" }).click();
  await compiler.getByRole("button", { name: "Validate task plan" }).click();
  const results = compiler.getByLabel("Task validation results");
  for (const [title, status] of [["Build contact form", "Authorized"], ["Create gallery", "Authorized"], ["Integrate Stripe payments", "Blocked"],
    ["Implement user login", "Blocked"], ["Build admin dashboard", "Needs approval"]]) {
    await expect(results.locator(":scope > li").filter({ has: page.getByRole("heading", { name: title, exact: true }) })).toContainText(status);
  }
  const taskReviewMs = Date.now() - start;
  const initialPlan = await compiler.getByLabel("Proposed task plan JSON").inputValue();
  const delta = page.getByRole("region", { name: "Scope Delta" });
  await delta.getByLabel("Client follow-up").fill("Remove the gallery.");
  await delta.getByRole("button", { name: "Compare scope" }).click();
  await delta.getByLabel("I attest that this is wording from the client.", { exact: false }).check();
  await delta.getByRole("button", { name: "Approve this change" }).click();
  await expect(compiler.getByText("Scope changed. Use the current revision and validate the plan again.")).toBeVisible();
  await expect(compiler.getByText("stale", { exact: true })).toBeVisible();
  await compiler.getByRole("button", { name: "Validate task plan" }).click();
  await expect(compiler.getByRole("alert")).toHaveText("The proposed plan refers to a different scope revision.");
  await compiler.getByRole("button", { name: "Use current revision" }).click();
  await compiler.getByRole("button", { name: "Validate task plan" }).click();
  await expect(results.locator(":scope > li").filter({ has: page.getByRole("heading", { name: "Create gallery", exact: true }) })).toContainText("Blocked");
  await expect(results.locator(":scope > li").filter({ has: page.getByRole("heading", { name: "Build contact form", exact: true }) })).toContainText("Authorized");
  expect(network).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);

  const planPath = testInfo.outputPath("restaurant-plan.json");
  await writeFile(planPath, initialPlan);
  const command = fileURLToPath(new URL("../../scripts/scope-firewall.ts", import.meta.url));
  const cli = spawnSync(process.execPath, [command, "--json", manifestPath, planPath], { encoding: "utf8", timeout: 10_000 });
  expect(cli.status, cli.stderr || cli.error?.message).toBe(1);
  expect(JSON.parse(cli.stdout).results.map(({ status }: { status: string }) => status)).toEqual([
    "Authorized", "Authorized", "Blocked", "Blocked", "Needs approval",
  ]);
  console.log("Scripted restaurant review, approvals, exports and initial validation: " + taskReviewMs + " ms, zero model requests.");
});

test("recomputes content dependencies and runs the real mutation lab offline", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Client request" }).fill("Build a florist website. We will supply the logo.");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Basic Review", exact: true }).click();
  const graph = page.getByRole("region", { name: "Scope dependency graph" });
  const card = graph.locator("article").filter({ hasText: "Content ownership" });
  await expect(card).toContainText("4 planning concerns await an answer");
  const decision = page.getByLabel("Open decisions").getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Client content", exact: true }) });
  await decision.getByRole("button", { name: "Record client answer" }).click();
  const answer = page.getByRole("form", { name: "Attest client answer" });
  await answer.getByLabel("Client answer", { exact: true }).fill("We will provide all copy and images by 3 March.");
  await answer.getByLabel("I received this answer from the client.").check();
  await answer.getByLabel("This answer settles the decision.").check();
  await answer.getByLabel("Use the answer in place", { exact: false }).check();
  await answer.getByRole("button", { name: "Save client answer" }).click();
  await expect(card).toContainText("planning concerns ready to review");
  await expect(page.getByLabel("Builder checklist")).not.toContainText("Asset handover");
  await page.getByText("Adversarial verification lab", { exact: true }).click();
  await page.getByRole("button", { name: "Run local verification" }).click();
  await expect(page.getByText("8 of 8 passed", { exact: true })).toBeVisible();
});

test("the public deployment rejects model calls before reviewing input", async ({ request }) => {
  const response = await request.post("/api/review", { data: { request: "This should stay local.", profile: "auto" } });
  expect(response.status()).toBe(404);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(await response.json()).toMatchObject({ ok: false, error: { code: "DEMO_LOCAL_ONLY" } });
});
