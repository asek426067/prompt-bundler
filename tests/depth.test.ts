import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { BundleError, bundleFile } from "../src/bundle.ts";

async function chain(depth: number): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "pbundle-depth-"));
  const partials = path.join(root, "partials");
  await mkdir(partials, { recursive: true });
  await writeFile(path.join(root, "main.md"), "@include(step1)\n", "utf8");
  for (let index = 1; index <= depth; index += 1) {
    const body = index === depth ? "leaf\n" : "@include(step" + (index + 1) + ")\n";
    await writeFile(path.join(partials, "step" + index + ".md"), body, "utf8");
  }
  return root;
}

test("default depth allows a four level chain", async (t) => {
  const root = await chain(4);
  t.after(() => rm(root, { recursive: true, force: true }));

  const result = await bundleFile(path.join(root, "main.md"), {
    partialsDir: path.join(root, "partials"),
  });

  assert.equal(result.output, "leaf\n");
  assert.deepEqual(result.included, ["step1", "step2", "step3", "step4"]);
});

test("a maxDepth of one rejects the first nested include", async (t) => {
  const root = await chain(2);
  t.after(() => rm(root, { recursive: true, force: true }));

  await assert.rejects(
    bundleFile(path.join(root, "main.md"), {
      partialsDir: path.join(root, "partials"),
      maxDepth: 1,
    }),
    (error: unknown) => error instanceof BundleError && /depth limit 1/.test(error.message),
  );
});
