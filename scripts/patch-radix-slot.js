const fs = require("fs");
const path = require("path");

const fixed = `function getElementRef(element) {
  if (!element) return undefined;
  const props = element.props || {};
  const propsDesc = Object.getOwnPropertyDescriptor(props, "ref");
  const elementDesc = Object.getOwnPropertyDescriptor(element, "ref");
  const propsWarns = !!(propsDesc && propsDesc.get && propsDesc.get.isReactWarning);
  if (!propsWarns && propsDesc && !propsDesc.get) return propsDesc.value;
  if (elementDesc && !elementDesc.get) return elementDesc.value;
  return undefined;
}`;

function walk(dir, out) {
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === ".cache" || entry.name === ".next") continue;
      walk(full, out);
      continue;
    }
    if (
      (entry.name === "index.js" || entry.name === "index.mjs") &&
      (full.includes(`${path.sep}react-slot${path.sep}dist${path.sep}`) ||
        full.includes(`${path.sep}react-presence${path.sep}dist${path.sep}`))
    ) {
      out.push(full);
    }
  }
}

const files = [];
walk(path.join(process.cwd(), "node_modules"), files);

const helper = `function readElementRef(element) {
  if (!element) return undefined;
  const props = element.props || {};
  const propsDesc = Object.getOwnPropertyDescriptor(props, "ref");
  const elementDesc = Object.getOwnPropertyDescriptor(element, "ref");
  const propsWarns = !!(propsDesc && propsDesc.get && propsDesc.get.isReactWarning);
  if (!propsWarns && propsDesc && !propsDesc.get) return propsDesc.value;
  if (elementDesc && !elementDesc.get) return elementDesc.value;
  return undefined;
}
`;

let patched = 0;
for (const file of files) {
  let source = fs.readFileSync(file, "utf8");
  let next = source;
  if (source.includes("function getElementRef(element)")) {
    next = next.replace(/function getElementRef\(element\) \{[\s\S]*?\n\}/, fixed);
  }
  if (next.includes("children.ref") && !next.includes("function readElementRef(")) {
    next = helper + next.replaceAll("children.ref", "readElementRef(children)");
  }
  if (next === source) {
    if (source.includes("function getElementRef(element)") && source.includes("element.ref")) {
      console.warn("skip (pattern miss):", path.relative(process.cwd(), file));
    }
    continue;
  }
  fs.writeFileSync(file, next);
  patched += 1;
}

console.log(`patched ${patched} file(s)`);
