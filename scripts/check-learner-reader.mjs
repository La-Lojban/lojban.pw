// Run against a local Next server with node scripts/check-learner-reader.mjs [origin].
import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = process.argv[2] ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || undefined,
});

try {
  for (const script of [
    "standard",
    "accented-latin",
    "tibetan",
    "zbalermorna",
  ]) {
    const touch = script !== "standard";
    const viewport = touch
      ? { width: 375, height: 740 }
      : { width: 1200, height: 800 };
    const page = await browser.newPage({
      viewport,
      hasTouch: touch,
      isMobile: touch,
    });
    const activate = (locator) => (touch ? locator.tap() : locator.click());
    await page.addInitScript(
      (value) => localStorage.setItem("korpora.orthography", value),
      script,
    );
    await page.goto(new URL("/en/texts/forest-nymph/", origin).href, {
      waitUntil: "domcontentloaded",
    });
    const cells = page.locator(
      `[role=gridcell]:visible:has([data-orthography="${script}"])`,
    );
    const pane = page.getByRole("complementary", { name: "Word meanings" });
    await cells.first().waitFor();
    assert.equal(await cells.first().evaluate((cell) => cell.cellIndex), 1);
    await activate(cells.nth(1));
    await pane.waitFor();
    const meanings = await pane.locator("li > span").allTextContents();
    assert.equal(meanings.length, 4);
    assert.equal(
      (await pane.locator("li small").first().innerText()).trim(),
      "×2",
    );
    assert.match(meanings[0], /stay in effect/);
    assert.match(meanings[2], /forest/);
    const box = await pane.boundingBox();
    assert.ok(box.y > 0 && box.y + box.height <= viewport.height);
    await activate(cells.nth(2));
    await pane.getByText("name", { exact: true }).first().waitFor();
    assert.equal(await page.locator(".korpora__selected").count(), 1);
    await activate(pane.getByRole("button", { name: "Close word meanings" }));
    await pane.waitFor({ state: "hidden" });
    if (touch) {
      await activate(cells.nth(1));
      await pane.getByRole("button", { name: "Select range" }).tap();
      await activate(cells.nth(2));
    } else {
      await page.keyboard.press("Enter");
      await pane.waitFor();
      await page.keyboard.press("Shift+ArrowDown");
    }
    await pane.waitFor({ state: "hidden" });
    assert.equal(await page.locator(".korpora__selected").count(), 2);
    await page.keyboard.press("Escape");
    await activate(cells.nth(4));
    const scroll = pane.getByRole("region", { name: "Glossary" });
    await scroll.waitFor();
    assert.equal(
      await scroll.locator("ol").first().getAttribute("aria-label"),
      "Combinations",
    );
    const main = page.locator("main");
    const before = await main.evaluate((el) => el.scrollTop);
    assert.ok(
      await scroll.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return (
          el.scrollTop > 0 &&
          el.scrollTop + el.clientHeight >= el.scrollHeight - 1
        );
      }),
    );
    assert.equal(await main.evaluate((el) => el.scrollTop), before);
    await page.keyboard.press("Escape");
    await activate(cells.last());
    await pane.waitFor();
    await page.waitForFunction(() => {
      const row = document
        .querySelector(".korpora__selected")
        ?.getBoundingClientRect();
      const panel = document
        .querySelector(".korpora-gloss")
        ?.getBoundingClientRect();
      return row && panel && row.bottom <= panel.top + 1;
    });
    await page.keyboard.press("Escape");
    await pane.waitFor({ state: "hidden" });
    await activate(
      page
        .locator("[role=gridcell]:visible:not(:has([data-orthography]))")
        .last(),
    );
    assert.equal(await pane.count(), 0);
    await page.goto(new URL("/en/texts/kalevala/", origin).href, {
      waitUntil: "domcontentloaded",
    });
    for (const [verse, expected] of [
      [6, "is a song"],
      [66, "brings a song"],
      [146, "horizon"],
      [269, "touches land"],
    ]) {
      const line = page.locator(`#verse-${verse}`);
      const text = line.locator(
        `[role=gridcell]:has([data-orthography="${script}"])`,
      );
      await text.evaluate((cell) => cell.scrollIntoView({ block: "center" }));
      await activate(text);
      await pane.getByText(expected, { exact: false }).first().waitFor();
      assert.doesNotMatch(await pane.innerText(), /No entry yet/);
      if (verse === 146)
        assert.match(await line.innerText(), /every edge of the sky/);
      await activate(pane.getByRole("button", { name: "Close word meanings" }));
    }
    if (script === "standard") {
      for (const title of ["emerald-tablet", "to-kill-a-child"]) {
        await page.goto(new URL(`/en/texts/${title}/`, origin).href, {
          waitUntil: "domcontentloaded",
        });
        const cell = page
          .locator('[role=gridcell]:has([data-orthography="standard"])')
          .filter({ hasText: "badytci" });
        await activate(cell);
        await pane
          .getByText("a tool or device used for protection", { exact: false })
          .first()
          .waitFor();
        if (title === "to-kill-a-child")
          assert.match(await pane.innerText(), /bandage/);
      }
    }
    console.log(script, "passed");
    await page.close();
  }
} finally {
  await browser.close();
}
