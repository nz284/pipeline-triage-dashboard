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

test("keeps the log search and draft across mobile pane switches", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("link", { name: "Integration tests time out" }).click();
  const panel = page.getByRole("group", { name: "Workspace panel" });
  const search = page.getByRole("textbox", { name: "Search step logs" });
  await search.fill("ERROR");
  await search.press("Enter");
  await expect(page.getByText("Match 1 of 2 on page")).toBeVisible();
  const output = page.getByRole("region", { name: "Log output" });
  await output.press("n");
  await expect(page.locator("#line-44")).toHaveClass("selected-line");
  await output.press("p");
  await expect(page.locator("#line-43")).toHaveClass("selected-line");
  await page.getByRole("button", { name: "Wrap lines" }).click();
  await expect(output).toHaveClass(/wrap-logs/);
  await page.getByLabel("Log level on this page").selectOption("warn");
  await expect(page.getByText("No lines at this level on the current page.")).toBeVisible();

  await panel.getByRole("button", { name: "Notes", exact: true }).click();
  await page.getByLabel("Add a note").fill("This is a draft.");
  await panel.getByRole("button", { name: "AI", exact: true }).click();
  const analysis = page.getByRole("region", { name: "AI analysis" });
  await expect(analysis.getByText("Sample analysis · No model call")).toBeVisible();
  const show = analysis.getByRole("button", { name: "Show sample analysis" });
  if (await show.isVisible()) await show.click();
  await analysis.getByRole("link", { name: "Open log line 43" }).click();
  await expect(panel.getByRole("button", { name: "Logs", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(search).toHaveValue("ERROR");
  await expect(page.locator("#line-43")).toHaveClass("selected-line");
  await expect(page.locator("#line-42")).toBeVisible();

  await panel.getByRole("button", { name: "Notes", exact: true }).click();
  await expect(page.getByLabel("Add a note")).toHaveValue("This is a draft.");
  await panel.getByRole("button", { name: "Logs", exact: true }).click();
  await expect(page.locator("#line-43")).toHaveClass("selected-line");
  await page.getByRole("link", { name: "My workspace" }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  const recent = page.getByRole("region", { name: "Recently viewed builds" });
  const savedBuild = recent.getByRole("link", { name: "Integration tests time out" });
  await expect(savedBuild).toHaveAttribute("href", /line=43/);
  await page.reload();
  await savedBuild.click();
  await expect(search).toHaveValue("ERROR");
  await expect(page.getByRole("button", { name: "Wrap lines" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#line-43")).toHaveClass("selected-line");
});

test("compares archived reports and keeps favorites and filters after reload", async ({ page }) => {
  const titles = ["Integration tests time out", "Rebuild authentication client"];
  for (const [index, title] of titles.entries()) {
    await page.goto("/");
    await page.getByRole("link", { name: title }).click();
    const analysis = page.getByRole("region", { name: "AI analysis" });
    await expect(analysis.getByText("Sample analysis · No model call")).toBeVisible();
    const show = analysis.getByRole("button", { name: "Show sample analysis" });
    if (await show.isVisible()) await show.click();
    await analysis.getByRole("link", { name: "Open archived report and feedback" }).click();
    await expect(page.getByRole("heading", { name: "Archived diagnosis" })).toBeVisible();
    await page.getByLabel("Verdict").selectOption(index ? "needs_review" : "helpful");
    await page.getByLabel("Feedback note").fill(index ? "Verify the original service logs." : "Confirmed in the build log.");
    await page.getByRole("button", { name: "Save feedback" }).click();
    await expect(page.getByText("Feedback saved.")).toBeVisible();
    if (index === 0) await page.getByRole("button", { name: "Favorite report" }).click();
  }

  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Analysis history" }).click();
  await page.getByLabel("Report source").selectOption("demo");
  await expect(page).toHaveURL(/mode=demo/);
  await page.getByRole("button", { name: "Save current filters" }).click();
  for (const [index, title] of titles.entries()) {
    await page.getByRole("checkbox", { name: "Select " + title + " for comparison" }).click();
    await expect(page.getByText((index + 1) + " of 2 reports selected")).toBeVisible();
  }
  await page.getByRole("link", { name: "Compare reports" }).click();
  await expect(page.getByRole("heading", { name: "Cited evidence" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Only show differences" }).click();
  await expect(page.getByRole("heading", { name: "Diagnosis", exact: true })).toHaveCount(0);
  await expect(page.getByText("Verify the original service logs.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Only show differences" })).toBeChecked();

  await page.getByRole("link", { name: "My workspace" }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  const favorites = page.getByRole("region", { name: "Favorite reports" });
  const favorite = favorites.getByRole("link", { name: titles[0] });
  await expect(favorite).toBeVisible();
  await page.reload();
  await expect(favorite).toBeVisible();
  const filters = page.getByRole("region", { name: "Saved filters" });
  await filters.getByRole("link", { name: /Analysis history/ }).click();
  await expect(page.getByLabel("Report source")).toHaveValue("demo");
});
