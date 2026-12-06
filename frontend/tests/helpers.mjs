import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");

export function loadModule(path, dependencies) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  const load = (name) => {
    if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
    return dependencies[name];
  };
  new Function("require", "exports", js)(load, exports);
  return exports;
}

export function stateHarness() {
  const values = [];
  let cursor = 0;
  let effects = [];
  return {
    react: {
      useState(initial) {
        const index = cursor++;
        if (!(index in values)) {
          values[index] = typeof initial === "function" ? initial() : initial;
        }
        return [values[index], (value) => {
          values[index] = typeof value === "function" ? value(values[index]) : value;
        }];
      },
      useMemo(callback) {
        cursor++;
        return callback();
      },
      useRef(initial) {
        const index = cursor++;
        if (!(index in values)) values[index] = { current: initial };
        return values[index];
      },
      useEffect(callback, dependencies) {
        const index = cursor++;
        const previous = values[index];
        if (!previous || dependencies.some((value, i) => value !== previous.dependencies[i])) {
          effects.push(() => {
            previous?.cleanup?.();
            values[index] = { dependencies, cleanup: callback() };
          });
        }
      },
    },
    render(component) {
      cursor = 0;
      effects = [];
      const result = component();
      effects.forEach((effect) => effect());
      return result;
    },
  };
}

const jsx = (type, props) => ({ type, props });
export const jsxRuntime = { jsx, jsxs: jsx, Fragment: "fragment" };

export function findElement(node, predicate) {
  if (!node || typeof node !== "object") return undefined;
  if (predicate(node)) return node;
  const children = node.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const found = findElement(child, predicate);
    if (found) return found;
  }
}
