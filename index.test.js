import assert from "node:assert/strict";
import { test } from "node:test";
import { options } from "./index.js";

test("reads options", () => {
  const { port, id, isNew } = options(["--port", "80"]);
  assert.deepEqual([port, id.length, isNew], [80, 8, true]);
});
