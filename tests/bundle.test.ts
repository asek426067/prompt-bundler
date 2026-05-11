import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { BundleError, bundleFile, substituteVariables } from "../src/bundle.ts";

async function fixture(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "pbundle-"));
  for (const [name, body] of Object.entries(files)) {
    const target = path.join(root, name);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, body, "utf8");
  }
  return root;
}

test("inlines nested partials in order", async (t) => {
  const root = await fixture({
    "main.md": "start\n@include(intro)\nend\n",
    "partials/intro.md": "intro\n@include(detail)\n",
    "partials/detail.md": "detail\n",
  });
  t.after(() => rm(root, { recursive: true, force: true }));

  const result = await bundleFile(path.join(root, "main.md"), {
    partialsDir: path.join(root, "partials"),
  });

  assert.equal(result.output, "start\nintro\ndetail\nend\n");
  assert.deepEqual(result.included, ["intro", "detail"]);
});

test("fills variables and reports the ones it could not fill", async (t) => {
  const root = await fixture({
    "main.md": "@include(greeting)\nstyle: ${tone}\nmissing: ${audience}\n",
    "partials/greeting.md": "hello ${name}\n",
  });
  t.after(() => rm(root, { recursive: true, force: true }));

  const result = await bundleFile(path.join(root, "main.md"), {
    partialsDir: path.join(root, "partials"),
    variables: { name: "sam", tone: "calm" },
  });

  assert.equal(result.output, "hello sam\nstyle: calm\nmissing: ${audience}\n");
  assert.deepEqual(result.unresolved, ["audience"]);
});

test("rejects include cycles", async (t) => {
  const root = await fixture({
    "main.md": "@include(a)\n",
    "partials/a.md": "@include(b)\n",
    "partials/b.md": "@include(a)\n",
  });
  t.after(() => rm(root, { recursive: true, force: true }));

  await assert.rejects(
    bundleFile(path.join(root, "main.md"), { partialsDir: path.join(root, "partials") }),
    (error: unknown) => error instanceof BundleError && /cycle/.test(error.message),
  );
});

test("reports missing partials", async (t) => {
  const root = await fixture({ "main.md": "@include(absent)\n" });
  t.after(() => rm(root, { recursive: true, force: true }));

  await assert.rejects(
    bundleFile(path.join(root, "main.md"), { partialsDir: path.join(root, "partials") }),
    (error: unknown) => error instanceof BundleError && /missing partial/.test(error.message),
  );
});

test("stops at the depth limit", async (t) => {
  const root = await fixture({
    "main.md": "@include(one)\n",
    "partials/one.md": "@include(two)\n",
    "partials/two.md": "@include(three)\n",
    "partials/three.md": "deep\n",
  });
  t.after(() => rm(root, { recursive: true, force: true }));

  await assert.rejects(
    bundleFile(path.join(root, "main.md"), {
      partialsDir: path.join(root, "partials"),
      maxDepth: 2,
    }),
    (error: unknown) => error instanceof BundleError && /depth/.test(error.message),
  );
});

test("strict mode refuses unresolved placeholders", () => {
  assert.throws(() => substituteVariables("hi ${name}", {}, true), BundleError);
  assert.equal(substituteVariables("hi ${name}", { name: "sam" }, true).output, "hi sam");
});
