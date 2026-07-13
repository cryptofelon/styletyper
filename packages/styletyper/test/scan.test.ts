import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
	cleanOrphanDts,
	findWorkspaceRoot,
	hasSkippedSegment,
	nearestPackageDir,
} from "../src/scan";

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

describe("cleanOrphanDts / removeGeneratedOutputs", () => {
	const GENERATED =
		"declare const styles: {\n\treadonly x: string;\n};\nexport default styles;\n//# sourceMappingURL=X.module.scss.d.ts.map\n";

	it("removes generated typings whose stylesheet is gone (and their maps)", async () => {
		tmp = mkdtempSync(path.join(tmpdir(), "styletyper-orphan-"));
		writeFileSync(path.join(tmp, "Gone.module.scss.d.ts"), GENERATED);
		writeFileSync(path.join(tmp, "Gone.module.scss.d.ts.map"), "{}");
		// a live pair that must survive
		writeFileSync(path.join(tmp, "Live.module.scss"), ".x { color: red; }");
		writeFileSync(path.join(tmp, "Live.module.scss.d.ts"), GENERATED);
		const removed = await cleanOrphanDts(tmp);
		expect(removed).toEqual([path.join(tmp, "Gone.module.scss")]);
		expect(existsSync(path.join(tmp, "Gone.module.scss.d.ts"))).toBe(false);
		expect(existsSync(path.join(tmp, "Gone.module.scss.d.ts.map"))).toBe(false);
		expect(existsSync(path.join(tmp, "Live.module.scss.d.ts"))).toBe(true);
	});

	it("leaves a hand-written .d.ts alone (signature check)", async () => {
		tmp = mkdtempSync(path.join(tmpdir(), "styletyper-orphan-"));
		const handWritten = path.join(tmp, "Manual.module.scss.d.ts");
		writeFileSync(handWritten, "export const anything: string;\n");
		const removed = await cleanOrphanDts(tmp);
		expect(removed).toEqual([]);
		expect(existsSync(handWritten)).toBe(true);
	});
});

describe("hasSkippedSegment", () => {
	it("matches scanner exclusions on any path segment", () => {
		tmp = mkdtempSync(path.join(tmpdir(), "styletyper-skip-")); // for afterEach
		expect(hasSkippedSegment(path.join("a", "node_modules", "b.scss"))).toBe(
			true,
		);
		expect(hasSkippedSegment(path.join("dist", "b.module.scss"))).toBe(true);
		expect(hasSkippedSegment(path.join("src", "distX", "b.module.scss"))).toBe(
			false,
		);
		expect(hasSkippedSegment("Card.module.scss")).toBe(false);
	});
});
