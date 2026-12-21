import {test,expect} from "@playwright/test";
test("customer submits synthetic feedback and receives committed receipt",async({page})=>{
  const token=process.env.TEST_FEEDBACK_LINK_TOKEN;
  test.skip(!token,"Requires isolated database seed and local test collection.");
  await page.goto("/f/"+token);
  await expect(page.getByRole("heading",{name:"How was your service?"})).toBeVisible();
  await page.getByRole("button",{name:"5 out of 5"}).click();
  await page.getByRole("textbox",{name:"Feedback (optional)"}).fill("Synthetic browser feedback");
  await page.getByRole("checkbox",{name:"I agree to save this synthetic feedback."}).check();
  const response=page.waitForResponse(r=>r.url().endsWith("/api/v1/public/feedback")&&r.request().method()==="POST");
  await page.getByRole("button",{name:"Send feedback"}).click();
  expect((await response).status()).toBe(201);
  await expect(page.getByRole("heading",{name:"Thank you!"})).toBeVisible();
  await expect(page.getByText("Your test feedback was saved.")).toBeVisible();
});
