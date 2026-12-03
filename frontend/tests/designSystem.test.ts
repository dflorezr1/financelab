import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { describe, it } from "node:test";
import { build } from "vite";

const styles = "src/shared/styles";

async function readStyle(name: string) {
  return readFile(`${styles}/${name}.css`, "utf8");
}

function contrast(first: string, second: string) {
  const luminance = (hex: string) => {
    const channels = hex.match(/[0-9a-f]{2}/gi);
    assert.equal(channels?.length, 3);
    const linear = channels.map((channel) => {
      const value = Number.parseInt(channel, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
  };
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0]! + 0.05) / (values[1]! + 0.05);
}

describe("design system infrastructure", () => {
  it("keeps authentication styles local, token-based and scrollable", async () => {
    const css = await readFile("src/features/auth/LoginPage.module.css", "utf8");
    const definitions = new Set([...(await readStyle("tokens")).matchAll(/(--fl-[\w-]+):/g)].map((match) => match[1]));
    assert.doesNotMatch(css, /!important|body:has\(|#[0-9a-f]{3,8}\b/i);
    for (const reference of css.matchAll(/var\((--fl-[\w-]+)/g)) {
      assert.ok(definitions.has(reference[1]), `Undefined token ${reference[1]}`);
    }
    assert.match(css, /height:\s*100dvh/);
    assert.match(css, /overflow-y:\s*auto/);
    assert.match(css, /scrollbar-width:\s*none/);
    assert.match(css, /\.page::-webkit-scrollbar\s*\{\s*display:\s*none/);
    assert.equal((css.match(/scrollbar-width:\s*none|::-webkit-scrollbar/g) ?? []).length, 2);
  });

  it("resolves its token references and provides accessible color pairings", async () => {
    const files = await Promise.all(["tokens", "reset", "global"].map(readStyle));
    const moduleDirs = ["src/shared", "src/shared/components"];
    const modules = await Promise.all(moduleDirs.map(async (directory) =>
      Promise.all((await readdir(directory))
        .filter((name) => name.endsWith(".module.css"))
        .map((name) => readFile(`${directory}/${name}`, "utf8"))),
    ));
    const tokens = new Map(
      [...files[0]!.matchAll(/(--fl-[\w-]+):\s*([^;]+);/g)].map((match) => [match[1]!, match[2]!]),
    );
    for (const reference of [...files, ...modules.flat()].join("\n").matchAll(/var\((--fl-[\w-]+)/g)) {
      assert.ok(tokens.has(reference[1]!), `Undefined token ${reference[1]}`);
    }
    for (const [foreground, background] of [
      ["text", "surface"], ["text", "background"], ["text-secondary", "surface"],
      ["text-secondary-strong", "background"], ["brand", "background"],
      ["on-primary", "primary"], ["on-income", "income"], ["on-expense", "expense"],
      ["income", "surface"], ["expense", "surface"],
      ["brand", "surface"], ["wealth", "selection"], ["text", "selection"],
      ["text", "primary-button"], ["text", "primary-button-hover"], ["on-primary", "wealth"],
    ]) {
      const fg = tokens.get(`--fl-color-${foreground}`);
      const bg = tokens.get(`--fl-color-${background}`);
      assert.ok(fg && bg, `Missing colors for ${foreground} on ${background}`);
      assert.ok(contrast(fg, bg) >= 4.5, `Insufficient contrast: ${foreground} on ${background}`);
    }
    const controlBorder = tokens.get("--fl-color-brand");
    const surface = tokens.get("--fl-color-surface");
    assert.ok(controlBorder && surface);
    assert.ok(contrast(controlBorder, surface) >= 3, "Insufficient secondary button border contrast");
  });

  it("builds the active entry point and a CSS Module with Vite", async () => {
    const result = await build({
      configFile: false,
      logLevel: "silent",
      plugins: [{
        name: "design-system-test-entry",
        resolveId(id) { return id === "virtual:design-system-test" ? "\0design-system-test" : undefined; },
        load(id) {
          if (id === "\0design-system-test") {
            return 'import "/src/shared/styles/index.css"; import styles from "/tests/fixtures/design-system.module.css"; console.log(styles.amount);';
          }
        },
      }],
      build: { write: false, rollupOptions: { input: "virtual:design-system-test" } },
    });
    assert.ok(!Array.isArray(result));
    const css = result.output.find((output) => output.type === "asset" && output.fileName.endsWith(".css"));
    assert.ok(css && typeof css.source === "string");
    assert.match(css.source, /--fl-color-primary/);
    assert.match(css.source, /box-sizing:\s*border-box/);
    assert.match(css.source, /\.(_amount|amount_)/);
    assert.doesNotMatch(css.source, /@import/);
  });

  it("preserves migrated responsive and interactive styles", async () => {
    const [nav, language, summary, dialog, header, entry] = await Promise.all([
      "src/app/layout/PersonalFinanceLayout.module.css",
      "src/shared/LanguageSwitcher.module.css",
      "src/shared/components/MoneySummary.module.css",
      "src/features/home/components/GoalDialog.module.css",
      "src/shared/PageHeader.module.css",
      "src/main.tsx",
    ].map((file) => readFile(file, "utf8")));
    assert.match(entry!, /shared\/styles\/index\.css/);
    assert.doesNotMatch(entry!, /app\/styles\.css/);
    assert.match(nav!, /a\[aria-current="page"\]/);
    assert.match(nav!, /@media \(max-width: 820px\)[\s\S]*?margin:\s*0 0 8px/);
    assert.match(nav!, /@media \(prefers-reduced-motion: reduce\)/);
    assert.match(language!, /button\[aria-pressed="true"\]/);
    assert.match(language!, /@media \(max-width: 360px\)[\s\S]*?\.hideIconOnNarrow svg/);
    assert.match(summary!, /@media \(max-width: 820px\)[\s\S]*?display:\s*none/);
    assert.match(dialog!, /max-height:\s*calc\(100dvh - 40px\)/);
    assert.match(dialog!, /\.heading \.close/);
    assert.match(header!, /@media \(max-width: 620px\)[\s\S]*?margin-bottom:\s*22px/);
  });

  it("keeps Home's visual styles local and token-based except for the preserved goal dialog", async () => {
    const directories = ["src/features/home", "src/features/home/components"];
    const modules = (await Promise.all(directories.map(async (directory) =>
      Promise.all((await readdir(directory))
        .filter((name) => name.endsWith(".module.css"))
        .map(async (name) => ({ name, content: await readFile(`${directory}/${name}`, "utf8") }))),
    ))).flat();
    const tokens = await readStyle("tokens");
    const definitions = new Set([...tokens.matchAll(/(--fl-[\w-]+):/g)].map((match) => match[1]));
    assert.ok(modules.length > 0);
    for (const { name, content } of modules) {
      assert.doesNotMatch(content, /!important|body:has\(/i);
      if (name !== "GoalDialog.module.css") {
        assert.doesNotMatch(content, /#[0-9a-f]{3,8}\b/i);
      }
      for (const reference of content.matchAll(/var\((--fl-[\w-]+)/g)) {
        assert.ok(definitions.has(reference[1]), `Undefined token ${reference[1]}`);
      }
    }
  });

  it("keeps transaction styles local, token-based and scrollable", async () => {
    const directories = ["src/features/transactions", "src/features/transactions/components"];
    const modules = (await Promise.all(directories.map(async (directory) =>
      Promise.all((await readdir(directory))
        .filter((name) => name.endsWith(".module.css"))
        .map((name) => readFile(`${directory}/${name}`, "utf8"))),
    ))).flat();
    const tokens = await readStyle("tokens");
    const definitions = new Set([...tokens.matchAll(/(--fl-[\w-]+):/g)].map((match) => match[1]));
    assert.ok(modules.length > 0);
    for (const module of modules) {
      assert.doesNotMatch(module, /!important|body:has\(|#[0-9a-f]{3,8}\b/i);
      for (const reference of module.matchAll(/var\((--fl-[\w-]+)/g)) {
        assert.ok(definitions.has(reference[1]), `Undefined token ${reference[1]}`);
      }
    }
    const page = await readFile(`${directories[0]}/TransactionsPage.module.css`, "utf8");
    assert.match(page, /overflow-y:\s*auto/);
    assert.match(page, /scrollbar-width:\s*none/);
    assert.match(page, /\.page::-webkit-scrollbar\s*\{\s*display:\s*none/);
  });

  it("keeps account styles local and hides only the page scrollbar", async () => {
    const directories = ["src/features/accounts", "src/features/accounts/components"];
    const modules = (await Promise.all(directories.map(async (directory) =>
      Promise.all((await readdir(directory))
        .filter((name) => name.endsWith(".module.css"))
        .map(async (name) => ({ name, content: await readFile(`${directory}/${name}`, "utf8") }))),
    ))).flat();
    const tokens = await readStyle("tokens");
    const definitions = new Set([...tokens.matchAll(/(--fl-[\w-]+):/g)].map((match) => match[1]));
    for (const { name, content } of modules) {
      assert.doesNotMatch(content, /!important|body:has\(|#[0-9a-f]{3,8}\b/i);
      for (const reference of content.matchAll(/var\((--fl-[\w-]+)/g)) {
        assert.ok(definitions.has(reference[1]), `Undefined token ${reference[1]}`);
      }
      if (name !== "AccountsPage.module.css") {
        assert.doesNotMatch(content, /scrollbar-width:\s*none|::-webkit-scrollbar/);
      }
    }
    const page = modules.find((module) => module.name === "AccountsPage.module.css")!.content;
    assert.match(page, /overflow-y:\s*auto/);
    assert.match(page, /scrollbar-width:\s*none/);
    assert.match(page, /\.page::-webkit-scrollbar\s*\{\s*display:\s*none/);
  });

  it("keeps budget styles token-based with a single scroll container", async () => {
    const directories = ["src/features/budget", "src/features/budget/components"];
    const modules = (await Promise.all(directories.map(async (directory) =>
      Promise.all((await readdir(directory))
        .filter((name) => name.endsWith(".module.css"))
        .map(async (name) => ({ name, content: await readFile(`${directory}/${name}`, "utf8") }))),
    ))).flat();
    const definitions = new Set([...(await readStyle("tokens")).matchAll(/(--fl-[\w-]+):/g)].map((match) => match[1]));
    for (const { name, content } of modules) {
      assert.doesNotMatch(content, /!important|body:has\(|#[0-9a-f]{3,8}\b/i);
      for (const reference of content.matchAll(/var\((--fl-[\w-]+)/g)) {
        assert.ok(definitions.has(reference[1]), `Undefined token ${reference[1]}`);
      }
      if (name !== "BudgetPage.module.css") {
        assert.doesNotMatch(content, /scrollbar-width:\s*none|::-webkit-scrollbar/);
      }
    }
    const page = modules.find((module) => module.name === "BudgetPage.module.css")!.content;
    assert.match(page, /overflow-y:\s*auto/);
    assert.match(page, /scrollbar-width:\s*none/);
    assert.match(page, /\.page::-webkit-scrollbar\s*\{\s*display:\s*none/);
  });

  it("keeps category styles token-based and hides only the page scrollbar", async () => {
    const directories = ["src/features/categories", "src/features/categories/components"];
    const modules = (await Promise.all(directories.map(async (directory) =>
      Promise.all((await readdir(directory))
        .filter((name) => name.endsWith(".module.css"))
        .map(async (name) => ({ name, content: await readFile(`${directory}/${name}`, "utf8") }))),
    ))).flat();
    const definitions = new Set([...(await readStyle("tokens")).matchAll(/(--fl-[\w-]+):/g)].map((match) => match[1]));
    for (const { name, content } of modules) {
      assert.doesNotMatch(content, /!important|body:has\(|#[0-9a-f]{3,8}\b/i);
      for (const reference of content.matchAll(/var\((--fl-[\w-]+)/g)) {
        assert.ok(definitions.has(reference[1]), `Undefined token ${reference[1]}`);
      }
      if (name !== "CategoriesPage.module.css") {
        assert.doesNotMatch(content, /scrollbar-width:\s*none|::-webkit-scrollbar/);
      }
    }
    const page = modules.find((module) => module.name === "CategoriesPage.module.css")!.content;
    assert.match(page, /overflow-y:\s*auto/);
    assert.match(page, /scrollbar-width:\s*none/);
    assert.match(page, /\.page::-webkit-scrollbar\s*\{\s*display:\s*none/);
    const list = modules.find((module) => module.name === "CategoryList.module.css")!.content;
    assert.match(list, /font-size:\s*var\(--fl-font-size-base\)/);
    assert.match(list, /font-weight:\s*var\(--fl-font-weight-medium\)/);
  });

  it("keeps evolution styles token-based and scrollable", async () => {
    const directories = ["src/features/evolution", "src/features/evolution/components"];
    const modules = (await Promise.all(directories.map(async (directory) =>
      Promise.all((await readdir(directory))
        .filter((name) => name.endsWith(".module.css"))
        .map(async (name) => ({ name, content: await readFile(`${directory}/${name}`, "utf8") }))),
    ))).flat();
    const tokens = await readStyle("tokens");
    const definitions = new Set([...tokens.matchAll(/(--fl-[\w-]+):/g)].map((match) => match[1]));
    for (const { name, content } of modules) {
      assert.doesNotMatch(content, /!important|body:has\(|#[0-9a-f]{3,8}\b/i);
      for (const reference of content.matchAll(/var\((--fl-[\w-]+)/g)) {
        assert.ok(definitions.has(reference[1]), `Undefined token ${reference[1]}`);
      }
      if (name !== "EvolutionPage.module.css") {
        assert.doesNotMatch(content, /scrollbar-width:\s*none|::-webkit-scrollbar/);
      }
    }
    const page = modules.find((module) => module.name === "EvolutionPage.module.css")!.content;
    assert.match(page, /overflow-y:\s*auto/);
    assert.match(page, /scrollbar-width:\s*none/);
    assert.match(page, /\.page::-webkit-scrollbar\s*\{\s*display:\s*none/);
  });
});
