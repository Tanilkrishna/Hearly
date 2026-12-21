import { expect,test } from "@playwright/test";
test("account form exposes register and recovery navigation without claiming feedback is live",async({page})=>{
  await page.goto("/");await page.getByRole("link",{name:"Business owner sign in"}).click();
  await expect(page.getByRole("heading",{name:"Sign in"})).toBeVisible();
  await page.getByRole("button",{name:"Create your owner account"}).click();
  await expect(page.getByRole("heading",{name:"Create your owner account"})).toBeVisible();
  await expect(page.getByLabel("Name",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Reset your password"}).click();
  await expect(page.getByRole("heading",{name:"Reset your password"})).toBeVisible();
  await expect(page.getByLabel("Email",{exact:true})).toBeVisible();
});
