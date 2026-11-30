import { expect, test } from "@playwright/test";

test("filters failed runs, opens a log line, and saves triage details", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Pipeline runs" })).toBeVisible();
  await page.getByRole("button", { name: "Failed", exact: true }).click();
  await expect(page).toHaveURL(/status=failed/);
  await page.getByLabel("Branch", { exact: true }).selectOption("main");
  await expect(page).toHaveURL(/branch=main/);
  await expect(page.getByRole("link", { name: "Verify idle connection cleanup" })).toHaveCount(0);
  await page.getByRole("link", { name: "Integration tests time out" }).click();
  await page.getByRole("button", { name: /^Test/ }).click();
  await expect(page.getByRole("heading", { name: "Test logs" })).toBeVisible();

  const search = page.getByRole("textbox", { name: "Search step logs" });
  await search.fill("timeout");
  await search.press("Enter");
  await expect(page.locator("mark")).toHaveText("timeout");
  await page.getByRole("button", { name: "Copy link to line 43" }).click();
  const lineLink = await page.getByRole("textbox", { name: "Log line link" }).inputValue();
  await page.goto(lineLink);
  await expect(page.locator("#line-43")).toHaveClass("selected-line");

  const note = "Investigate integration database startup " + Date.now();
  await page.getByLabel("Add a note").fill(note);
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText(note, { exact: true })).toBeVisible();
  await page.getByLabel("Triage state").selectOption("investigating");
  await expect(page.getByLabel("Triage state")).toHaveValue("investigating");
  await page.reload();
  await expect(page.getByText(note, { exact: true })).toBeVisible();
  await expect(page.getByLabel("Triage state")).toHaveValue("investigating");
});

test("shows a labeled sample diagnosis and jumps to its evidence line", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Integration tests time out" }).click();
  const analysis = page.getByRole("region", { name: "AI analysis" });
  await expect(analysis.getByText("Sample analysis · No model call")).toBeVisible();
  const showSample = analysis.getByRole("button", { name: "Show sample analysis" });
  if (await showSample.isVisible()) await showSample.click();
  await expect(analysis.getByRole("heading", { name: "Diagnosis" })).toBeVisible();
  await expect(analysis.getByText("POSSIBLE", { exact: false })).toBeVisible();
  await analysis.getByRole("link", { name: "Open log line 43" }).click();
  await expect(page).toHaveURL(/line=43#log-title$/);
  await expect(page.locator("#line-43")).toHaveClass("selected-line");
});

test("finds a saved diagnosis and persists reviewer feedback", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Rebuild authentication client" }).click();
  const analysis = page.getByRole("region", { name: "AI analysis" });
  await expect(analysis.getByText("Sample analysis · No model call")).toBeVisible();
  const showSample = analysis.getByRole("button", { name: "Show sample analysis" });
  if (await showSample.isVisible()) await showSample.click();
  await expect(analysis.getByRole("link", { name: "Open archived report and feedback" })).toBeVisible();
  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Analysis history" }).click();
  await page.getByRole("textbox", { name: "Search reports" }).fill("authentication");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/q=authentication/);
  await page.getByLabel("Report source").selectOption("demo");
  await expect(page).toHaveURL(/q=authentication.*mode=demo/);
  await page.getByRole("link", { name: "Rebuild authentication client" }).click();
  await expect(page.getByRole("heading", { name: "Archived diagnosis" })).toBeVisible();

  const note = "Confirm whether the database was healthy before testing.";
  await page.getByLabel("Verdict").selectOption("needs_review");
  await page.getByLabel("Feedback note").fill(note);
  await page.getByRole("button", { name: "Save feedback" }).click();
  await expect(page.getByText("Feedback saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Verdict")).toHaveValue("needs_review");
  await expect(page.getByLabel("Feedback note")).toHaveValue(note);
});
