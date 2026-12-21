import { expect, test } from "@playwright/test";
test("development shell and live endpoint are accessible", async ({page, request}) => {
  await page.goto("/");
  await expect(page.getByRole("heading",{name:"Development environment"})).toBeVisible();
  await expect(page.getByText("Customer feedback is not enabled yet.", {exact:false})).toBeVisible();
  expect((await request.get("/api/health/live")).status()).toBe(200);
});
