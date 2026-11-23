import { expect, test } from "@playwright/test";

test("plays an engine move and solves the sample lesson from a project URL", async ({ page }) => {
  const apiRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/")) apiRequests.push(request.url());
  });
  await page.goto("./");
  const square = (name: string) => page.getByTestId(`square-${name}`);
  await expect(page.getByRole("heading", { name: "Play the engine" })).toBeVisible();
  await expect(page.getByTestId("piece-e2")).toHaveJSProperty("complete", true);
  expect(await page.getByTestId("piece-e2").evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await square("e2").click();
  await square("e5").click();
  await expect(square("e2")).toHaveAttribute("aria-label", /white pawn/i);
  await square("e2").click();
  await square("e4").click();
  await expect(page.getByRole("status")).toContainText(/Engine played/);
  await page.getByRole("button", { name: "Sample lesson" }).click();
  await square("a1").click();
  await square("a2").click();
  await expect(page.getByRole("status")).toContainText("That move is legal");
  await page.getByRole("button", { name: "Show hint" }).click();
  await expect(page.getByRole("status")).toContainText("a1 to a8");
  await square("a1").click();
  await square("a8").click();
  await expect(page.getByRole("status")).toHaveText("Solved! Checkmate.");
  await page.getByRole("button", { name: "Reset lesson" }).click();
  await expect(square("a1")).toHaveAttribute("aria-label", /white rook/i);
  expect(apiRequests).toEqual([]);
});
