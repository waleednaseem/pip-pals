// End-to-end check for Kanban teams + real-email sign up.
// Usage: node scripts/e2e-kanban-team.mjs <path-to-dev-server-log> [baseUrl]
// With no mail provider the confirmation links are printed in the dev server log, so the script reads them from there.
import { readFileSync } from "node:fs";

const logPath = process.argv[2];
const base = process.argv[3] || "http://localhost:8080";
const run = Date.now().toString(36);
let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  — " + extra : ""}`);
  if (!ok) failures++;
};

async function api(path, { method = "GET", token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function linkFor(email) {
  for (let i = 0; i < 30; i++) {
    const log = readFileSync(logPath, "utf8");
    const at = log.lastIndexOf(`To: ${email}`);
    if (at >= 0) {
      const m = /verify-email\?token=([a-f0-9]+)/.exec(log.slice(at));
      if (m) return m[1];
    }
    await sleep(300);
  }
  throw new Error(`no verification mail logged for ${email}`);
}

async function signupAndVerify(username, email) {
  const s = await api("/api/auth/signup", { method: "POST", body: { email, username, password: "Passw0rd!x" } });
  if (s.status !== 200 || !s.json.needsVerification) throw new Error(`signup ${email}: ${JSON.stringify(s.json)}`);
  const early = await api("/api/auth/login", { method: "POST", body: { login: email, password: "Passw0rd!x" } });
  if (early.status !== 403) throw new Error(`login before verify should be blocked for ${email}`);
  const token = await linkFor(email);
  const v = await api("/api/auth/verify", { method: "POST", body: { token } });
  if (!v.json.ok) throw new Error(`verify ${email}: ${JSON.stringify(v.json)}`);
  return v.json.token;
}

const mkBoard = (name, kind, idx) => {
  const id = `board-${run}-${idx}`;
  const cols = ["Backlog", "To Do", "In Progress", "In Review", "Done"].map((n, i) => ({
    id: `${id}-c${i}`, boardId: id, name: n, order: i, isDoneColumn: i === 4,
  }));
  return { id, name, icon: kind === "product" ? "📦" : "🚀", color: "#3b82f6", createdAt: new Date().toISOString(), columns: cols, labels: [], kind, memberIds: [] };
};

const mkTask = (board, title, assignee) => ({
  id: `task-${run}-${Math.random().toString(36).slice(2)}`,
  boardId: board.id, columnId: board.columns[1].id, title, type: "task", priority: "medium",
  assigneeIds: assignee ? [assignee] : [], labelIds: [], subtasks: [], order: 0, comments: [], activity: [],
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
});

(async () => {
  // 1. Fake / temporary emails are refused
  for (const fake of ["x@yopmail.com", "x@mailinator.com", "x@sub.guerrillamail.com"]) {
    const r = await api("/api/auth/signup", { method: "POST", body: { email: fake, username: "fake_" + run, password: "Passw0rd!x" } });
    check(`fake email refused: ${fake}`, r.status === 400, r.json.error);
  }

  // 2. Boss signs up with a real-looking email and must confirm it
  const bossEmail = `boss.${run}@acme-test.com`;
  const bossToken = await signupAndVerify(`boss_${run}`, bossEmail);
  check("boss confirmed email and got a session", !!bossToken);

  // 3. Team + 8 boards (6 projects, 2 products)
  const created = await api("/api/team", { method: "POST", token: bossToken, body: { name: `Acme ${run}` } });
  check("boss creates the team", created.json.ok && !!created.json.id);
  const teamId = created.json.id;
  const boards = [
    ...Array.from({ length: 6 }, (_, i) => mkBoard(`Project ${i + 1}`, "project", i)),
    mkBoard("Product Alpha", "product", 6),
    mkBoard("Product Beta", "product", 7),
  ];
  const putBoards = await api(`/api/team/${teamId}/kanban`, { method: "PUT", token: bossToken, body: { boards, tasks: [], deletedTaskIds: [] } });
  check("boss saves 6 projects + 2 products", putBoards.json.ok && putBoards.json.kanban.boards.length === 8);

  // 4. Invite 17 people before they have accounts
  const people = [
    ...Array.from({ length: 11 }, (_, i) => ({ role: "developer", n: `dev${i + 1}` })),
    ...Array.from({ length: 4 }, (_, i) => ({ role: "tester", n: `tester${i + 1}` })),
    ...Array.from({ length: 2 }, (_, i) => ({ role: "devops", n: `devops${i + 1}` })),
  ].map((p) => ({ ...p, email: `${p.n}.${run}@acme-test.com`, username: `${p.n}_${run}`.slice(0, 24) }));

  const dis = await api(`/api/team/${teamId}/members`, { method: "POST", token: bossToken, body: { email: "kid@yopmail.com", role: "developer" } });
  check("boss cannot invite a fake email", dis.status === 400);

  let invited = 0;
  for (const p of people) {
    const r = await api(`/api/team/${teamId}/members`, { method: "POST", token: bossToken, body: { email: p.email, role: p.role } });
    if (r.json.status === "invited") invited++;
  }
  check("17 invites waiting", invited === 17, `invited=${invited}`);

  // 5. Each person signs up with their real email, confirms, and lands in the team with the right role
  for (const p of people) p.token = await signupAndVerify(p.username, p.email);
  let joined = 0;
  for (const p of people) {
    const list = await api("/api/team", { token: p.token });
    const mine = list.json.teams?.find((t) => t.id === teamId);
    if (mine && mine.myRole === p.role) joined++;
  }
  check("all 17 joined with the role the boss picked", joined === 17, `joined=${joined}`);

  const detail = await api(`/api/team/${teamId}`, { token: bossToken });
  const roles = detail.json.team.members.reduce((acc, m) => ((acc[m.role] = (acc[m.role] || 0) + 1), acc), {});
  check("team has 1 boss, 11 developers, 4 testers, 2 devops", roles.boss === 1 && roles.developer === 11 && roles.tester === 4 && roles.devops === 2, JSON.stringify(roles));
  check("no invites left over", detail.json.team.invites.length === 0);

  // 6. Boss puts people on boards
  const memberIds = detail.json.team.members.map((m) => m.id);
  const boardsWithPeople = boards.map((b, i) => ({ ...b, memberIds: memberIds.filter((_, j) => (i + j) % 3 === 0) }));
  const setPeople = await api(`/api/team/${teamId}/kanban`, { method: "PUT", token: bossToken, body: { boards: boardsWithPeople, tasks: [], deletedTaskIds: [] } });
  check("boss assigns people to boards", setPeople.json.ok && setPeople.json.kanban.boards.every((b) => b.memberIds.length > 0));

  // 7. Everyone works at the same time
  const idByEmail = Object.fromEntries(detail.json.team.members.map((m) => [m.email, m.id]));
  let expected = 0;
  await Promise.all(
    people.map(async (p, pi) => {
      const mine = boardsWithPeople.filter((b) => b.memberIds.includes(idByEmail[p.email]));
      const tasks = (mine.length ? mine : [boardsWithPeople[pi % 8]]).slice(0, 3).map((b, k) =>
        mkTask(b, `${p.n} task ${k}`, idByEmail[p.email])
      );
      expected += tasks.length;
      const r = await api(`/api/team/${teamId}/kanban`, { method: "PUT", token: p.token, body: { tasks } });
      if (!r.json.ok) console.log("save error", p.n, r.status, r.json);
    })
  );
  const afterWork = await api(`/api/team/${teamId}`, { token: bossToken });
  check("no task lost when 17 people save together", afterWork.json.kanban.tasks.length === expected, `${afterWork.json.kanban.tasks.length}/${expected}`);

  // 8. Permissions
  const dev = people[0];
  const hack = await api(`/api/team/${teamId}/kanban`, {
    method: "PUT", token: dev.token,
    body: { boards: [{ ...boardsWithPeople[0], name: "HACKED" }], tasks: [], deletedTaskIds: [] },
  });
  check("developer cannot rename a board", hack.json.kanban.boards.find((b) => b.id === boards[0].id).name === "Project 1");

  const victim = afterWork.json.kanban.tasks[0];
  const del = await api(`/api/team/${teamId}/kanban`, { method: "PUT", token: dev.token, body: { tasks: [], deletedTaskIds: [victim.id] } });
  check("developer cannot delete a task", del.json.kanban.tasks.some((t) => t.id === victim.id));

  const inv = await api(`/api/team/${teamId}/members`, { method: "POST", token: dev.token, body: { email: `x.${run}@acme-test.com`, role: "tester" } });
  check("developer cannot add people", inv.status === 403);

  const promote = await api(`/api/team/${teamId}/members`, { method: "PATCH", token: dev.token, body: { userId: idByEmail[dev.email], role: "boss" } });
  check("developer cannot make themself boss", promote.status === 403);

  const outsiderEmail = `outsider.${run}@acme-test.com`;
  const outsiderToken = await signupAndVerify(`outsider_${run}`, outsiderEmail);
  const peek = await api(`/api/team/${teamId}`, { token: outsiderToken });
  check("a stranger cannot open the team", peek.status === 404);
  const peekSave = await api(`/api/team/${teamId}/kanban`, { method: "PUT", token: outsiderToken, body: { tasks: [mkTask(boards[0], "sneaky")] } });
  check("a stranger cannot write to the team", peekSave.status === 404);

  const anon = await api(`/api/team/${teamId}`);
  check("signed-out request is refused", anon.status === 401);

  // 9. Boss can delete, and it stays deleted
  const bossDel = await api(`/api/team/${teamId}/kanban`, { method: "PUT", token: bossToken, body: { tasks: [], deletedTaskIds: [victim.id] } });
  check("boss can delete a task", !bossDel.json.kanban.tasks.some((t) => t.id === victim.id));
  const resurrect = await api(`/api/team/${teamId}/kanban`, { method: "PUT", token: dev.token, body: { tasks: [victim] } });
  check("deleted task does not come back", !resurrect.json.kanban.tasks.some((t) => t.id === victim.id));

  // 10. Roles and removal
  const testerP = people.find((p) => p.role === "tester");
  const chg = await api(`/api/team/${teamId}/members`, { method: "PATCH", token: bossToken, body: { userId: idByEmail[testerP.email], role: "devops" } });
  check("boss changes a role", chg.json.ok);
  const lastBoss = await api(`/api/team/${teamId}/members`, { method: "PATCH", token: bossToken, body: { userId: detail.json.team.myUserId, role: "developer" } });
  check("cannot demote the only boss", lastBoss.status === 400);
  const rem = await api(`/api/team/${teamId}/members`, { method: "DELETE", token: bossToken, body: { userId: idByEmail[people[1].email] } });
  check("boss removes a person", rem.json.ok);
  const gone = await api(`/api/team/${teamId}`, { token: people[1].token });
  check("removed person loses access", gone.status === 404);

  // 11. Expired / reused links
  const reuse = await api("/api/auth/verify", { method: "POST", body: { token: "deadbeef" } });
  check("bad verification link is refused", reuse.status === 400);

  console.log(failures ? `\n${failures} CHECK(S) FAILED` : "\nALL CHECKS PASSED");
  console.log(`team id ${teamId}, run ${run}`);
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error("SCRIPT ERROR", e);
  process.exit(2);
});
