import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const assemble = fileURLToPath(new URL("../.github/scripts/assemble-pages.sh", import.meta.url));

test("A publicação após o merge remove apenas a prévia do PR integrado", (t) => {
  const work = mkdtempSync(join(tmpdir(), "biota-pages-"));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const origin = join(work, "origin");
  const pulls = join(work, "pulls.tsv");
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const commit = (html) => {
    writeFileSync(join(origin, "index.html"), html);
    git("-C", origin, "add", ".");
    git("-C", origin, "commit", "-q", "-m", html);
    return git("-C", origin, "rev-parse", "HEAD");
  };

  git("init", "-q", "-b", "main", origin);
  git("-C", origin, "config", "user.name", "Biota Tests");
  git("-C", origin, "config", "user.email", "tests@example.invalid");
  git("-C", origin, "config", "commit.gpgsign", "false");
  mkdirSync(join(origin, "src"));
  mkdirSync(join(origin, "data"));
  writeFileSync(join(origin, "src/app.mjs"), "");
  writeFileSync(join(origin, "data/world.json"), "{}");
  writeFileSync(join(origin, "style.css"), "");
  commit("Versão principal");
  git("-C", origin, "switch", "-q", "-c", "pr-one");
  const first = commit("Versão do PR 1");
  git("-C", origin, "switch", "-q", "-c", "pr-two", "main");
  const second = commit("Versão do PR 2");
  const publish = (folder, openPulls) => {
    const runner = join(work, `${folder}-runner`);
    const output = join(work, folder);
    git("clone", "-q", "--no-local", "--depth=1", "--branch", "main", origin, runner);
    writeFileSync(pulls, openPulls);
    execFileSync("bash", [assemble, output, pulls], { cwd: runner, stdio: "pipe" });
    return output;
  };

  const before = publish("before-merge", `1\t${first}\n2\t${second}\n`);
  assert.equal(readFileSync(join(before, "index.html"), "utf8"), "Versão principal");
  assert.equal(readFileSync(join(before, "previews/pr-1/index.html"), "utf8"), "Versão do PR 1");
  assert.match(readFileSync(join(before, "previews/index.html"), "utf8"), /href="pr-1\/"/);

  git("-C", origin, "switch", "-q", "main");
  git("-C", origin, "merge", "-q", "--ff-only", "pr-one");
  const after = publish("after-merge", `2\t${second}\n`);
  assert.equal(readFileSync(join(after, "index.html"), "utf8"), "Versão do PR 1");
  assert.equal(existsSync(join(after, "previews/pr-1")), false);
  assert.equal(readFileSync(join(after, "previews/pr-2/index.html"), "utf8"), "Versão do PR 2");
  const index = readFileSync(join(after, "previews/index.html"), "utf8");
  assert.doesNotMatch(index, /href="pr-1\/"/);
  assert.match(index, /href="pr-2\/"/);
});
