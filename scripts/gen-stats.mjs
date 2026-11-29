// Generates image/stats.svg: a GitHub "grade" card.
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
    nodes{stargazerCount forkCount}
    pageInfo{hasNextPage endCursor}
  }}}`;

const u = (await gql(USER_Q, { login: LOGIN })).user;
let stars = 0, forks = 0, after = null;
for (;;) {
  const r = (await gql(REPO_Q, { login: LOGIN, after })).user.repositories;
  for (const n of r.nodes) { stars += n.stargazerCount; forks += n.forkCount; }
  if (!r.pageInfo.hasNextPage) break;
  after = r.pageInfo.endCursor;
}

const s = {
  stars,
  forks,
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

// ---- render ----
const fmt = (n) => (n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k" : String(n));
const items = [
  ["Total stars", s.stars],
  ["Forks", s.forks],
  ["Contributions · 12 mo", s.contributions],
  ["Pull requests", s.prs],
  ["Commits · 12 mo", s.commits],
  ["Contributed to", s.contributedTo],
];
const R = 46, C = 2 * Math.PI * R;
const filled = C * (1 - percentile / 100);
const top = percentile < 1 ? "<1" : percentile.toFixed(percentile < 10 ? 1 : 0);

const colX = [236, 436, 636];
const cells = items
  .map(([label, val], i) => {
    const x = colX[i % 3], y = 70 + Math.floor(i / 3) * 66;
    return `<text x="${x}" y="${y}" class="lbl">${label.toUpperCase()}</text>
    <text x="${x}" y="${y + 26}" class="num">${fmt(val)}</text>`;
  })
  .join("\n    ");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="200" viewBox="0 0 840 200" role="img" aria-label="GitHub grade ${grade}">
  <style>
    .bg{fill:#ffffff;stroke:#d0d7de}
    .ink{fill:#1f2328}.mute{fill:#59636e}.rule{stroke:#d0d7de}
    .track{stroke:#eaeef2}.ring{stroke:#1f2328}
    .lbl{font:600 10.5px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.08em;fill:#59636e}
    .num{font:600 24px -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;fill:#1f2328}
    .grade{font:700 34px -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;fill:#1f2328}
    .cap{font:500 11px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;fill:#59636e}
    @media (prefers-color-scheme: dark){
      .bg{fill:#0d1117;stroke:#30363d}
      .ink,.num,.grade{fill:#f0f6fc}.mute,.lbl,.cap{fill:#9198a1}.rule{stroke:#30363d}
      .track{stroke:#21262d}.ring{stroke:#f0f6fc}
    }
  </style>
  <rect class="bg" x="0.5" y="0.5" width="839" height="199" rx="12"/>
  <g transform="translate(100 92)">
    <circle r="${R}" fill="none" class="track" stroke-width="7"/>
    <circle r="${R}" fill="none" class="ring" stroke-width="7" stroke-linecap="round"
      stroke-dasharray="${filled.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90)"/>
    <text class="grade" text-anchor="middle" dominant-baseline="central" y="1">${grade}</text>
    <text class="cap" text-anchor="middle" y="${R + 30}">top ${top}% · github grade</text>
  </g>
  <line class="rule" x1="200" y1="28" x2="200" y2="172"/>
  <g>
    ${cells}
  </g>
</svg>
`;

writeFileSync(new URL("../image/stats.svg", import.meta.url), svg);
console.log({ ...s, percentile: +percentile.toFixed(2), grade });
