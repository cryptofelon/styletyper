import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { findWorkspaceRoot, nearestPackageDir } from "../src/scan";

let tmp: string;
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

function makeTree(): { root: string; nested: string } {
	tmp = mkdtempSync(path.join(tmpdir(), "styletyper-scan-"));
	const root = path.join(tmp, "repo");
	const nested = path.join(root, "packages", "ui", "src");
	mkdirSync(nested, { recursive: true });
	return { root, nested };
}

describe("findWorkspaceRoot", () => {
	it.each([
		"pnpm-workspace.yaml",
		"package-lock.json",
		"yarn.lock",
		"bun.lock",
		"bun.lockb",
	])("recognizes a %s marker file", async (marker) => {
		const { root, nested } = makeTree();
		writeFileSync(path.join(root, marker), "");
		expect(await findWorkspaceRoot(nested)).toBe(root);
	});

	it("recognizes a .git directory", async () => {
		const { root, nested } = makeTree();
		mkdirSync(path.join(root, ".git"));
		expect(await findWorkspaceRoot(nested)).toBe(root);
	});

	it("recognizes a .git file (worktree/submodule checkout)", async () => {
		const { root, nested } = makeTree();
		writeFileSync(path.join(root, ".git"), "gitdir: /elsewhere\n");
		expect(await findWorkspaceRoot(nested)).toBe(root);
	});

	it("recognizes a package.json with a `workspaces` field", async () => {
		const { root, nested } = makeTree();
		writeFileSync(
			path.join(root, "package.json"),
			JSON.stringify({ private: true, workspaces: ["packages/*"] }),
		);
		expect(await findWorkspaceRoot(nested)).toBe(root);
	});

	it("does NOT treat a plain package.json (no workspaces) as the root", async () => {
		const { root, nested } = makeTree();
		writeFileSync(path.join(root, "package.json"), JSON.stringify({}));
		// A lockfile two levels up marks the real root.
		writeFileSync(path.join(tmp, "yarn.lock"), "");
		expect(await findWorkspaceRoot(nested)).toBe(tmp);
	});

	it("prefers the NEAREST marker when several exist up the path", async () => {
		const { root, nested } = makeTree();
		writeFileSync(path.join(tmp, "package-lock.json"), "");
		writeFileSync(path.join(root, "pnpm-workspace.yaml"), "packages: []\n");
		expect(await findWorkspaceRoot(nested)).toBe(root);
	});
});

describe("nearestPackageDir", () => {
	it("finds the closest package.json, bounded by stopAt", async () => {
		const { root, nested } = makeTree();
		const pkgDir = path.join(root, "packages", "ui");
		writeFileSync(path.join(pkgDir, "package.json"), "{}");
		const file = path.join(nested, "X.module.scss");
		writeFileSync(file, "");
		expect(await nearestPackageDir(file, root)).toBe(pkgDir);
		// With a boundary BELOW the only package.json, the walk gives up.
		expect(await nearestPackageDir(file, nested)).toBeUndefined();
	});
});
