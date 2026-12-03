import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

import { navigationItems } from "../src/shared/navigation.ts";

const server = await createServer({
  configFile: false,
  appType: "custom",
  esbuild: { jsx: "automatic" },
  optimizeDeps: { noDiscovery: true },
  server: { hmr: false, ws: false, middlewareMode: true, watch: { ignored: ["**"] } },
  ssr: {
    noExternal: ["react-router-dom", "react-router"],
    resolve: { conditions: ["module-sync", "node"] },
  },
});

after(async () => {
  await server.close();
});

describe("mobile navigation", () => {
  let BottomNavigation: Awaited<ReturnType<typeof server.ssrLoadModule>>["BottomNavigation"];
  let I18nContext: Awaited<ReturnType<typeof server.ssrLoadModule>>["I18nContext"];
  let MemoryRouter: Awaited<ReturnType<typeof server.ssrLoadModule>>["MemoryRouter"];
  let navigationStyles: Record<string, string>;

  before(async () => {
    ({ BottomNavigation } = await server.ssrLoadModule("/src/app/layout/BottomNavigation.tsx"));
    ({ I18nContext } = await server.ssrLoadModule("/src/shared/i18nContext.ts"));
    ({ MemoryRouter } = await server.ssrLoadModule("react-router-dom"));
    navigationStyles = (await server.ssrLoadModule("/src/app/layout/BottomNavigation.module.css")).default;
  });

  it("exposes the four primary finance routes", () => {
    assert.deepEqual(
      navigationItems.map(({ id, path }) => [id, path]),
      [
        ["home", "/personal-finance"],
        ["movements", "/personal-finance/transactions"],
        ["budget", "/budget"],
        ["evolution", "/personal-finance/evolution"],
      ],
    );
  });

  it("renders four labelled links and marks only the current route active", () => {
    const labels: Record<string, string> = {
      mainNavigation: "Navegación principal",
      home: "Inicio",
      movements: "Movimientos",
      budget: "Presupuesto",
      evolution: "Evolución",
    };
    for (const { path } of navigationItems) {
      const markup = renderToStaticMarkup(createElement(
        I18nContext.Provider,
        { value: { locale: "es", setLocale: () => {}, t: (key: string) => labels[key] ?? key } },
        createElement(MemoryRouter, { initialEntries: [path] }, createElement(BottomNavigation)),
      ));
      assert.match(markup, /aria-label="Navegación principal"/);
      assert.equal((markup.match(/<a /g) ?? []).length, 4);
      assert.equal((markup.match(/<svg /g) ?? []).length, 4);
      assert.equal((markup.match(/aria-current="page"/g) ?? []).length, 1);
      assert.match(markup, new RegExp(`<a(?=[^>]*aria-current="page")(?=[^>]*href="${path}")[^>]*>`));
      const links = [...markup.matchAll(/<a\b[^>]*>/g)].map((match) => match[0]);
      for (const link of links) {
        assert.equal(link.includes(navigationStyles.active!), link.includes('aria-current="page"'));
      }
      for (const label of ["Inicio", "Movimientos", "Presupuesto", "Evolución"]) {
        assert.match(markup, new RegExp(`>${label}</span>`));
      }
    }
  });
});
