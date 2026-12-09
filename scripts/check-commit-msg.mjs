import { readFileSync } from "node:fs";

const commitMsgPath = process.argv[2];
if (!commitMsgPath) {
  console.error("Usage: node scripts/check-commit-msg.mjs <commit-msg-file>");
  process.exit(1);
}

const raw = readFileSync(commitMsgPath, "utf8").trim();
const firstLine = raw.split(/\r?\n/)[0] ?? "";

// Allow git merge and revert commits
if (firstLine.startsWith("Merge ") || firstLine.startsWith("Revert ")) {
  process.exit(0);
}

const pattern = /^(feat|fix|test|refactor|docs|style|perf|chore|ci)(\([a-z0-9-]+\))?!?: .{1,100}$/;

if (!pattern.test(firstLine)) {
  console.error(
    [
      "Invalid commit message format.",
      "Expected Conventional Commits: <type>(<scope>): <subject>",
      "Allowed types: feat, fix, test, refactor, docs, style, perf, chore, ci",
      `Received: "${firstLine}"`,
    ].join("\n"),
  );
  process.exit(1);
}
