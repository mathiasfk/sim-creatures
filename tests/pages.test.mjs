import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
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
const commentPreviews = fileURLToPath(new URL("../.github/scripts/comment-pages-previews.sh", import.meta.url));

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

test("A prévia publicada ganha um comentário do bot que é atualizado no mesmo lugar", (t) => {
  const work = mkdtempSync(join(tmpdir(), "biota-comments-"));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const api = join(work, "gh");
  const state = join(work, "comments.json");
  const log = join(work, "calls.log");
  writeFileSync(state, JSON.stringify([
    { id: 32, body: "<!-- biota-pages-preview --> texto de outra pessoa", user: { login: "contributor" } },
  ]));
  writeFileSync(api, `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
const endpoint = args.find((arg) => arg.startsWith("repos/"));
const comments = JSON.parse(fs.readFileSync(process.env.TEST_COMMENTS));
const method = args.includes("--method") ? args[args.indexOf("--method") + 1] : "GET";
if (method !== "GET") {
  const body = args.find((arg) => arg.startsWith("body=")).slice(5);
  if (method === "POST") comments.push({ id: 77, body, user: { login: "github-actions[bot]" } });
  else comments.find(({ id }) => id === Number(endpoint.split("/").pop())).body = body;
  fs.writeFileSync(process.env.TEST_COMMENTS, JSON.stringify(comments));
  fs.appendFileSync(process.env.TEST_LOG, method + " " + endpoint + "\\n");
} else if (endpoint.includes("/pulls/")) {
  const number = endpoint.split("/").pop();
  const state = number === "4" ? "closed" : "open";
  const repo = number === "3" ? "fork/project" : process.env.GITHUB_REPOSITORY;
  console.log([state, repo, process.env.TEST_REVISION].join("\\t"));
} else console.log(JSON.stringify([comments]));
`);
  chmodSync(api, 0o755);
  const first = "a".repeat(40);
  const next = "b".repeat(40);
  const run = (revision, current = revision, suffix = "") => execFileSync("bash", [commentPreviews], {
    env: {
      ...process.env, PATH: `${work}:${process.env.PATH}`,
      GITHUB_REPOSITORY: "example/biota", PAGE_URL: "https://example.org/biota/",
      PREVIEWS: `2:${revision} ${suffix}`, TEST_REVISION: current, TEST_COMMENTS: state, TEST_LOG: log,
    },
  });
  run(first, next);
  assert.equal(existsSync(log), false);
  run(first, first, `3:${first} 4:${first}`);
  run(first);
  run(next);
  assert.equal(readFileSync(log, "utf8"),
    "POST repos/example/biota/issues/2/comments\nPATCH repos/example/biota/issues/comments/77\n");
  const [human, bot] = JSON.parse(readFileSync(state, "utf8"));
  assert.match(human.body, /texto de outra pessoa/);
  assert.match(bot.body, /https:\/\/example.org\/biota\/previews\/pr-2\//);
  assert.match(bot.body, /bbbbbbb/);
});
