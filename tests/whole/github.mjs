// A small GitHub for whole runs of the tools: one repository, whose git side is a bare repository on disk. What isn't
// about it is read from the real GitHub, and nothing is ever written there.
//
//   GITHUB_TOKEN=… node github.mjs FOLDER PORT
//
// FOLDER has `widget.git`, `state.json` (pull requests, issues and every write, in order) and maybe `conclusion`, the
// text with which the checks of every commit end (`success` without it).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

const [folder, port] = process.argv.slice(2);
const REPO = "/repos/acme/widget";
const LOGIN = "acme";
const file = join(folder, "state.json");
const state = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { next: 1, pulls: [], issues: [], comments: [], events: [], writes: [] };

const git = (...args) => execFileSync("git", ["-C", join(folder, "widget.git"), ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const now = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");

function headOf(pull) {
  try {
    // A closed one keeps the head it had, as GitHub's does.
    if (pull.state === "open") pull.sha = git("rev-parse", `refs/heads/${pull.head}`);
  } catch {
    pull.state = "closed";
  }
  return pull.sha;
}

const labelsOf = (item) => item.labels.map((name) => ({ name }));
const shownPull = (pull) => ({
  number: pull.number, node_id: `PR_${pull.number}`, html_url: `https://github.com/acme/widget/pull/${pull.number}`, title: pull.title, body: pull.body,
  user: { login: LOGIN }, labels: labelsOf(pull), base: { ref: pull.base }, draft: pull.draft, merged_at: null,
  head: { sha: headOf(pull), ref: pull.head, repo: { full_name: "acme/widget" } }, state: pull.state,
});
const shownIssue = (issue) => ({
  number: issue.number, html_url: `https://github.com/acme/widget/issues/${issue.number}`, title: issue.title, body: issue.body, state: issue.state,
  state_reason: issue.reason ?? null, user: { login: LOGIN }, labels: labelsOf(issue), created_at: issue.at, updated_at: issue.at,
});
const event = (number, name, more = {}) => state.events.push({ id: state.next * 1000 + state.events.length, number, event: name, actor: { login: LOGIN }, created_at: now(), ...more });

function graphql({ query, variables }) {
  const draft = /(convertPullRequestToDraft|markPullRequestReadyForReview)/.exec(query);
  if (draft) {
    const pull = state.pulls.find((own) => `PR_${own.number}` === variables.id);
    pull.draft = draft[1] === "convertPullRequestToDraft";
    return { data: { [draft[1]]: { pullRequest: { isDraft: pull.draft } } } };
  }
  const closing = { __typename: "ClosedEvent", id: "CE_1", actor: { __typename: "User" }, closer: { __typename: "PullRequest" } };
  return { data: { repository: Object.fromEntries([...query.matchAll(/issue(\d+):/g)].map(([, number]) => [`issue${number}`, { timelineItems: { nodes: [closing] } }])) } };
}

/** The answer's status and JSON, or nothing when it isn't this repository's. */
function answer(method, url, body) {
  if (url.pathname === "/graphql") return [200, graphql(body)];
  if (url.pathname === "/user") return [200, { login: LOGIN }];
  if (url.pathname !== REPO && !url.pathname.startsWith(`${REPO}/`)) return undefined;
  const parts = decodeURIComponent(url.pathname.slice(REPO.length)).split("/").filter(Boolean);
  const [kind, second, third, ...rest] = parts;
  const first = (url.searchParams.get("page") ?? "1") === "1";
  const list = (items) => [200, first ? items : []];
  if (kind === undefined) return [200, { full_name: "acme/widget", default_branch: "main", private: false }];

  if (kind === "pulls" && method === "GET" && !second) {
    const head = url.searchParams.get("head")?.split(":")[1];
    const shown = state.pulls.map(shownPull);
    return list(shown.filter((pull) => (head ? pull.head.ref === head : pull.state === "open")));
  }
  if (kind === "pulls" && method === "POST") {
    const pull = { number: state.next++, title: body.title, body: body.body, head: body.head, base: body.base, draft: body.draft, state: "open", labels: [] };
    state.pulls.push(pull);
    return [201, shownPull(pull)];
  }
  const pull = state.pulls.find((own) => String(own.number) === second);
  if (kind === "pulls" && pull) {
    if (method === "PATCH") Object.assign(pull, body);
    return [200, shownPull(pull)];
  }

  const issue = state.issues.find((own) => String(own.number) === second);
  if (kind === "issues" && !second) {
    if (method === "GET") return list(state.issues.filter((own) => own.labels.includes(url.searchParams.get("labels"))).map(shownIssue));
    const created = { number: state.next++, title: body.title, body: body.body, labels: body.labels ?? [], state: "open", at: now() };
    state.issues.push(created);
    for (const name of created.labels) event(created.number, "labeled", { label: { name } });
    return [201, shownIssue(created)];
  }
  const item = issue ?? pull;
  if (kind === "issues" && item) {
    if (third === "labels") {
      const names = method === "DELETE" ? [rest.join("/")] : body.labels;
      item.labels = method === "DELETE" ? item.labels.filter((name) => !names.includes(name)) : [...new Set([...item.labels, ...names])];
      for (const name of names) event(item.number, method === "DELETE" ? "unlabeled" : "labeled", { label: { name } });
      return [200, labelsOf(item)];
    }
    if (third === "comments") {
      const own = state.comments.filter((comment) => comment.number === item.number);
      if (method === "GET") return list(own);
      const comment = { id: state.next * 1000 + state.comments.length, number: item.number, user: { login: LOGIN }, body: body.body, created_at: now(), updated_at: now() };
      state.comments.push(comment);
      return [201, comment];
    }
    if (third === "events") return list(state.events.filter((own) => own.number === item.number));
    if (method === "PATCH" && issue) {
      if (body.state && body.state !== issue.state) event(issue.number, body.state === "closed" ? "closed" : "reopened");
      Object.assign(issue, { body: body.body ?? issue.body, state: body.state ?? issue.state, reason: body.state_reason ?? issue.reason });
    }
    if (issue) return [200, shownIssue(issue)];
  }

  const conclusion = existsSync(join(folder, "conclusion")) ? readFileSync(join(folder, "conclusion"), "utf8").trim() : "success";
  if (kind === "actions" && second === "runs" && !third) return [200, { total_count: 1, workflow_runs: first ? [{ id: 1, workflow_id: 1, event: "push", name: "ci", status: "completed", conclusion }] : [] }];
  if (kind === "actions" && second === "runs") return [200, { total_count: 1, jobs: [{ id: 1, name: "test", status: "completed", conclusion, steps: [{ name: "Test", status: "completed", conclusion }] }] }];
  if (kind === "commits" && rest[0] === undefined && third === "status") return [200, { total_count: 0, statuses: [] }];
  if (kind === "commits" && third === "check-runs") return [200, { total_count: 1, check_runs: [{ id: 1, name: "test", status: "completed", conclusion }] }];
  if (kind === "rules") return list([]);
  if (kind === "collaborators") return [200, { permission: "admin", role_name: "admin" }];
  if (kind === "security-advisories") return list([]);
  if (kind === "git" && method === "DELETE") {
    git("update-ref", "-d", `refs/heads/${[third, ...rest].slice(1).join("/")}`);
    return [204, undefined];
  }
  return [404, { message: "Not Found" }];
}

createServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const url = new URL(request.url, "https://api.github.com");
  const body = chunks.length > 0 ? JSON.parse(Buffer.concat(chunks).toString()) : undefined;
  try {
    const own = answer(request.method, url, body);
    if (own) {
      const isRead = request.method === "GET" || (body?.query ?? "").startsWith("query");
      if (!isRead) state.writes.push({ method: request.method, path: url.pathname, body });
      writeFileSync(file, JSON.stringify(state, null, 1));
      response.writeHead(own[0], { "content-type": "application/json" });
      response.end(own[1] === undefined ? undefined : JSON.stringify(own[1]));
      return;
    }
    if (request.method !== "GET") throw new Error(`not for the real GitHub: ${request.method} ${url.pathname}`);
    const real = await fetch(url, { headers: { accept: request.headers.accept ?? "*/*", authorization: `Bearer ${process.env.GITHUB_TOKEN}` } });
    const headers = [...real.headers].filter(([name]) => !["content-encoding", "content-length", "transfer-encoding"].includes(name));
    response.writeHead(real.status, headers);
    response.end(Buffer.from(await real.arrayBuffer()));
  } catch (failure) {
    process.stderr.write(`${request.method} ${request.url}: ${failure.stack}\n`);
    response.writeHead(500);
    response.end("{}");
  }
}).listen(Number(port), "127.0.0.1");
