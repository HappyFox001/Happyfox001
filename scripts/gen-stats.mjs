// Generates the dynamic cards of the profile README:
//   image/stats.svg         GitHub grade card
//   image/repo-<name>.svg   project cards with live stars/forks
//
// Grade uses the same scoring model as github-readme-stats (rank.js):
// weighted CDFs of commits, PRs, issues, reviews, stars and followers,
// mapped to S / A+ / A / A- / B+ / B / B- / C+ / C by percentile.
//
// Usage: GITHUB_TOKEN=... node scripts/gen-stats.mjs [login]
import { writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const LOGIN = process.argv[2] || process.env.GH_LOGIN || "HappyFox001";
const TOKEN =
  process.env.GITHUB_TOKEN ||
  (() => {
    try {
      return execSync("gh auth token").toString().trim();
    } catch {
      return "";
    }
  })();
if (!TOKEN) throw new Error("GITHUB_TOKEN is required");

const PROJECTS = [
  { repo: "AI-Chat", title: "AI-Chat", desc: "Open-source platform for AI storytelling, worldbuilding and immersive roleplay." },
  { repo: "Noema", title: "Noema", desc: "Voice-first desktop AI companion with memory, emotion, tools and plugins." },
];

async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

const USER_Q = `query($login:String!){user(login:$login){
  followers{totalCount}
  pullRequests{totalCount}
  issues{totalCount}
  repositoriesContributedTo(contributionTypes:[COMMIT,PULL_REQUEST,ISSUE,REPOSITORY]){totalCount}
  contributionsCollection{totalCommitContributions totalPullRequestReviewContributions contributionCalendar{totalContributions}}
}}`;
const REPO_Q = `query($login:String!,$after:String){user(login:$login){
  repositories(first:100,after:$after,ownerAffiliations:OWNER,isFork:false){
    nodes{name stargazerCount forkCount primaryLanguage{name color}}
    pageInfo{hasNextPage endCursor}
  }}}`;

const u = (await gql(USER_Q, { login: LOGIN })).user;
const repos = [];
for (let after = null; ; ) {
  const r = (await gql(REPO_Q, { login: LOGIN, after })).user.repositories;
  repos.push(...r.nodes);
  if (!r.pageInfo.hasNextPage) break;
  after = r.pageInfo.endCursor;
}

const s = {
  stars: repos.reduce((a, r) => a + r.stargazerCount, 0),
  forks: repos.reduce((a, r) => a + r.forkCount, 0),
  commits: u.contributionsCollection.totalCommitContributions,
  contributions: u.contributionsCollection.contributionCalendar.totalContributions,
  prs: u.pullRequests.totalCount,
  issues: u.issues.totalCount,
  reviews: u.contributionsCollection.totalPullRequestReviewContributions,
  followers: u.followers.totalCount,
  contributedTo: u.repositoriesContributedTo.totalCount,
};

// ---- rank (github-readme-stats model) ----
const expCdf = (x) => 1 - 2 ** -x;
const logNormCdf = (x) => x / (1 + x);
const W = { commits: 2, prs: 3, issues: 1, reviews: 1, stars: 4, followers: 1 };
const MED = { commits: 250, prs: 50, issues: 25, reviews: 2, stars: 50, followers: 10 };
const total = Object.values(W).reduce((a, b) => a + b, 0);
const score =
  W.commits * expCdf(s.commits / MED.commits) +
  W.prs * expCdf(s.prs / MED.prs) +
  W.issues * expCdf(s.issues / MED.issues) +
  W.reviews * expCdf(s.reviews / MED.reviews) +
  W.stars * logNormCdf(s.stars / MED.stars) +
  W.followers * logNormCdf(s.followers / MED.followers);
const percentile = (1 - score / total) * 100; // lower is better
const TH = [1, 12.5, 25, 37.5, 50, 62.5, 75, 87.5, 100];
const LV = ["S", "A+", "A", "A-", "B+", "B", "B-", "C+", "C"];
const grade = LV[TH.findIndex((t) => percentile <= t)];

// ---- shared styling ----
const SANS = `-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Helvetica,Arial,sans-serif`;
const MONO = `ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace`;
const fmt = (n) => (n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(n));
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const ICON = {
  star: "M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.75.75 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z",
  fork: "M5 5.372v.878c0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75v-.878a2.25 2.25 0 1 1 1.5 0v.878a2.25 2.25 0 0 1-2.25 2.25h-1.5v2.128a2.251 2.251 0 1 1-1.5 0V8.5h-1.5A2.25 2.25 0 0 1 3.5 6.25v-.878a2.25 2.25 0 1 1 1.5 0ZM5 3.25a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Zm6.75.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm-3 8.75a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Z",
  pr: "M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z",
  commit: "M11.93 8.5a4.002 4.002 0 0 1-7.86 0H.75a.75.75 0 0 1 0-1.5h3.32a4.002 4.002 0 0 1 7.86 0h3.32a.75.75 0 0 1 0 1.5Zm-1.43-.75a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Z",
  flame: "M9.533.753V.752c.217 2.385 1.463 3.626 2.653 4.81C13.37 6.74 14.498 7.863 14.498 10c0 3.5-3 6-6.5 6S1.5 13.512 1.5 10c0-1.298.536-2.56 1.425-3.286.376-.308.862 0 1.035.454C4.46 8.487 5.18 9 6 9c.343 0 .594-.293.533-.63-.2-1.135-.433-2.316-.433-3.37 0-2.6 1.875-4.124 3.433-4.247Z",
  repo: "M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.25.25 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z",
};
const GRAD = (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#c4b5fd"/><stop offset=".55" stop-color="#22d3ee"/><stop offset="1" stop-color="#f472b6"/>
    </linearGradient>`;
const GLOW = (id, d = 6) => `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="${d}" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>`;
const write = (name, svg) => writeFileSync(new URL(`../image/${name}`, import.meta.url), svg);

// ---- grade card ----
{
  const R = 58, C = 2 * Math.PI * R;
  const target = C * (percentile / 100); // dashoffset when filled
  const top = percentile < 1 ? "&lt;1" : percentile.toFixed(percentile < 10 ? 1 : 0);
  const items = [
    ["star", "Total stars", s.stars, "#fbbf24"],
    ["fork", "Forks", s.forks, "#a78bfa"],
    ["flame", "Contributions · 1y", s.contributions, "#fb7185"],
    ["pr", "Pull requests", s.prs, "#22d3ee"],
    ["commit", "Commits · 1y", s.commits, "#4ade80"],
    ["repo", "Contributed to", s.contributedTo, "#f472b6"],
  ];
  const colX = [262, 450, 638];
  const cells = items
    .map(([ic, label, val, col], i) => {
      const x = colX[i % 3], y = 46 + Math.floor(i / 3) * 84;
      return `<g transform="translate(${x} ${y})">
      <rect width="174" height="70" rx="12" fill="#0b1120" stroke="#1e293b"/>
      <path d="${ICON[ic]}" fill="${col}" transform="translate(14 14) scale(.8)"/>
      <text x="34" y="25" font-family="${MONO}" font-size="10" letter-spacing=".08em" fill="#64748b">${label.toUpperCase()}</text>
      <text x="14" y="56" font-family="${SANS}" font-size="24" font-weight="700" fill="#f1f5f9">${fmt(val)}</text>
    </g>`;
    })
    .join("\n    ");

  write(
    "stats.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="230" viewBox="0 0 840 230" role="img" aria-label="GitHub grade ${grade}, top ${top}%">
  <defs>
    ${GRAD("sg")}
    ${GLOW("sglow", 8)}
    <radialGradient id="shalo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#7c3aed" stop-opacity=".45"/><stop offset="1" stop-color="#7c3aed" stop-opacity="0"/></radialGradient>
    <clipPath id="sframe"><rect width="840" height="230" rx="18"/></clipPath>
  </defs>
  <g clip-path="url(#sframe)">
    <rect width="840" height="230" fill="#070a13"/>
    <circle cx="124" cy="115" r="150" fill="url(#shalo)"/>
    <g transform="translate(124 108)">
      <circle r="${R}" fill="none" stroke="#1e293b" stroke-width="10"/>
      <circle r="${R}" fill="none" stroke="url(#sg)" stroke-width="10" stroke-linecap="round" filter="url(#sglow)"
        stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${target.toFixed(1)}" transform="rotate(-90)">
        <animate attributeName="stroke-dashoffset" from="${C.toFixed(1)}" to="${target.toFixed(1)}" dur="1.6s" fill="freeze" calcMode="spline" keySplines=".2 .7 .2 1" keyTimes="0;1"/>
      </circle>
      <text text-anchor="middle" dominant-baseline="central" y="2" font-family="${SANS}" font-size="52" font-weight="800" fill="url(#sg)" filter="url(#sglow)">${grade}</text>
    </g>
    <text x="124" y="200" text-anchor="middle" font-family="${MONO}" font-size="11" letter-spacing=".12em" fill="#94a3b8">TOP ${top}% · GITHUB GRADE</text>
    <line x1="238" y1="34" x2="238" y2="196" stroke="#1e293b"/>
    <text x="262" y="30" font-family="${MONO}" font-size="11" letter-spacing=".14em" fill="#22d3ee">// STATS</text>
    ${cells}
  </g>
  <rect x=".5" y=".5" width="839" height="229" rx="18" fill="none" stroke="#1e293b"/>
</svg>
`
  );
}

// ---- project cards ----
function wrap(text, max) {
  const lines = [""];
  for (const w of text.split(" ")) {
    const cur = lines[lines.length - 1];
    if ((cur + " " + w).trim().length > max) lines.push(w);
    else lines[lines.length - 1] = (cur + " " + w).trim();
  }
  return lines;
}
function projectCard({ id, title, desc, lang, langColor, meta }) {
  const lines = wrap(desc, 46).slice(0, 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="413" height="170" viewBox="0 0 413 170" role="img" aria-label="${esc(title)}">
  <defs>
    ${GRAD(`${id}g`)}
    ${GLOW(`${id}f`, 5)}
    <radialGradient id="${id}h" cx="1" cy="0" r="1"><stop offset="0" stop-color="#7c3aed" stop-opacity=".35"/><stop offset=".6" stop-color="#7c3aed" stop-opacity="0"/></radialGradient>
    <linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".07"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <clipPath id="${id}c"><rect width="413" height="170" rx="16"/></clipPath>
  </defs>
  <g clip-path="url(#${id}c)">
    <rect width="413" height="170" fill="#070a13"/>
    <rect width="413" height="170" fill="url(#${id}h)"/>
    <rect x="-160" y="0" width="120" height="170" fill="url(#${id}s)" transform="skewX(-20)">
      <animate attributeName="x" values="-200;560;560" keyTimes="0;.35;1" dur="6s" repeatCount="indefinite"/>
    </rect>
    <path d="${ICON.repo}" fill="#64748b" transform="translate(24 27)"/>
    <text x="48" y="40" font-family="${SANS}" font-size="20" font-weight="700" fill="url(#${id}g)" filter="url(#${id}f)">${esc(title)}</text>
    ${lines.map((l, i) => `<text x="24" y="${76 + i * 21}" font-family="${SANS}" font-size="13.5" fill="#94a3b8">${esc(l)}</text>`).join("\n    ")}
    <line x1="24" y1="126" x2="389" y2="126" stroke="#1e293b"/>
    <circle cx="30" cy="146" r="6" fill="${langColor}"/>
    <text x="44" y="150" font-family="${MONO}" font-size="12" fill="#cbd5e1">${esc(lang)}</text>
    ${meta}
  </g>
  <rect x=".5" y=".5" width="412" height="169" rx="16" fill="none" stroke="#1e293b"/>
</svg>
`;
}
const metaStat = (stars, forks) => `<g font-family="${MONO}" font-size="12" fill="#e2e8f0">
      <path d="${ICON.star}" fill="#fbbf24" transform="translate(270 139) scale(.9)"/>
      <text x="290" y="150">${fmt(stars)}</text>
      <path d="${ICON.fork}" fill="#a78bfa" transform="translate(334 139) scale(.9)"/>
      <text x="354" y="150">${fmt(forks)}</text>
    </g>`;

for (const p of PROJECTS) {
  const r = repos.find((x) => x.name === p.repo);
  if (!r) continue;
  write(
    `repo-${p.repo}.svg`,
    projectCard({
      id: p.repo.replace(/\W/g, ""),
      title: p.title,
      desc: p.desc,
      lang: r.primaryLanguage?.name ?? "—",
      langColor: r.primaryLanguage?.color ?? "#64748b",
      meta: metaStat(r.stargazerCount, r.forkCount),
    })
  );
}

console.log({ ...s, percentile: +percentile.toFixed(2), grade });
