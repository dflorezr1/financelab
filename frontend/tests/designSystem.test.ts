import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
  it("resolves its token references and provides accessible color pairings", async () => {
    const files = await Promise.all(["tokens", "reset", "global"].map(readStyle));
    const tokens = new Map(
      [...files[0]!.matchAll(/(--fl-[\w-]+):\s*([^;]+);/g)].map((match) => [match[1]!, match[2]!]),
    );
    for (const reference of files.join("\n").matchAll(/var\((--fl-[\w-]+)/g)) {
      assert.ok(tokens.has(reference[1]!), `Undefined token ${reference[1]}`);
    }
    for (const [foreground, background] of [
      ["text", "surface"], ["text", "background"], ["text-secondary", "surface"],
      ["on-primary", "primary"], ["on-income", "income"], ["on-expense", "expense"],
      ["income", "surface"], ["expense", "surface"],
      ["brand", "surface"], ["wealth", "selection"], ["text", "selection"],
      ["text", "primary-button"], ["on-primary", "wealth"],
    ]) {
      const fg = tokens.get(`--fl-color-${foreground}`);
      const bg = tokens.get(`--fl-color-${background}`);
      assert.ok(fg && bg, `Missing colors for ${foreground} on ${background}`);
      assert.ok(contrast(fg, bg) >= 4.5, `Insufficient contrast: ${foreground} on ${background}`);
    }
  });

  it("builds the dormant entry point and a CSS Module with Vite", async () => {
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
    assert.match(css.source, /fl-design-system/);
    assert.match(css.source, /\.(_amount|amount_)/);
    assert.doesNotMatch(css.source, /@import/);
  });
});
