import { test, expect } from "@playwright/test";

test("copying an old invoice keeps every row, merges equivalent headings and handles expired sessions", async ({
  page,
}) => {
  const patient = { _id: "p1", name: "Sample", type: "patient" };
  let saved;
  const invoice = {
    _id: "i1",
    patientId: patient,
    invoiceId: "OLD-1",
    date: "2026-01-12",
    sections: [
      { id: "a", title: "Home care" },
      { id: "b", title: " HOME  CARE " },
      { id: "c", title: "Empty" },
    ],
    services: [
      {
        id: "1",
        sectionId: "b",
        name: "Later",
        quantity: 2,
        price: 10,
        date: "2026-01-11",
      },
      {
        id: "1",
        sectionId: "a",
        name: "Early",
        quantity: 1,
        price: 20,
        date: "2026-01-01",
      },
      {
        id: "2",
        sectionId: "x",
        serviceName: "Orphan",
        quantity: 1,
        price: 0.25,
      },
    ],
    total: 40.25,
    paid: 0.1,
    remaining: 40.15,
  };
  await page.addInitScript(() => {
    sessionStorage.setItem("userToken", "token");
    sessionStorage.setItem("userId", "u1");
    localStorage.setItem("app_language", "en");
  });
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/auth/verify-token")
      return route.fulfill({ json: { valid: true, username: "tester" } });
    if (path === "/api/reports")
      return route.fulfill({ status: 401, json: { error: "expired" } });
    if (path === "/api/invoices" && req.method() === "POST") {
      saved = req.postDataJSON();
      return route.fulfill({ json: saved });
    }
    return route.fulfill({
      json: path === "/api/patients" ? [patient] : [invoice],
    });
  });
  await page.goto("/");
  await page.locator(".patient-card").click();
  await page.getByRole("button", { name: "New copy" }).click();
  await expect(page.locator(".section-preview").first()).toContainText(
    /Early[\s\S]*Later/,
  );
  await page.locator(".section-editor button").first().click();
  await page.getByLabel("Date · Orphan").fill("2026-01-12");
  await page.getByLabel("Service / item name").fill("New service");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("pending item");
  await page.getByLabel("Service / item name").clear();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("dialog")).toHaveCount(0);
  expect(saved.sections.map((s) => s.title)).toEqual(["Home care", "Services"]);
  expect(saved.services.map((s) => s.name)).toEqual([
    "Early",
    "Later",
    "Orphan",
  ]);
  expect(saved.remaining).toBe(40.15);
  await page
    .locator("nav")
    .getByRole("button", { name: "Medical reports" })
    .click();
  await expect(page.getByLabel("Username", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => sessionStorage.getItem("userToken")),
  ).toBeNull();
});

test("legacy print keeps undated rows last and escapes patient and report text", async ({
  page,
}) => {
  await page.goto("/");
  const [html, report] = await page.evaluate(async () => {
    const { invoiceHTML, reportHTML } = await import("/src/web/print.js");
    const invoice = {
      services: [
        { name: "Undated", date: "bad", price: 4 },
        { name: "Visit", date: "2026-03-05", price: 3 },
      ],
    };
    return [
      invoiceHTML(invoice, "<sample>", "entity", "ar"),
      reportHTML({ content: "<script>bad</script>\nline 2" }, "<sample>", "en"),
    ];
  });
  await page.setContent(html);
  await expect(page.locator(".section-label")).toHaveText("الخدمات");
  await expect(page.locator(".date")).toHaveText(["05/03/2026", "—"]);
  await expect(page.locator(".balance strong")).toContainText("7.00");
  await expect(page.locator(".client")).toContainText("<sample>");
  await page.setContent(report);
  await expect(page.locator(".report-content")).toHaveText(
    "<script>bad</script>\nline 2",
  );
  await expect(page.locator("script")).toHaveCount(0);
});
