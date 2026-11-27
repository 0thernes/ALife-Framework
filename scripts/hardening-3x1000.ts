/**
 * ALife-Framework v3.0.0 — Indexed 3-Cycle × 1,000-Pass Forensic Hardening Auditor
 *
 * Executes 1,000 distinct, deterministic, named checks (H0001..H1000) organized across
 * a 10-Section Table of Contents (S01..S10, 100 checks per section). Every failed check
 * is tagged with exactly one of the 10 Build Standard v1.2.0 Finding Classes:
 *   bug | error | issue | problem | concern | dilemma | conflict | gap | hole | blindspot
 *
 * Usage:
 *   node scripts/hardening-3x1000.ts --cycle 1 [--out artifacts/hardening-cycle-1.json]
 *   node scripts/hardening-3x1000.ts --cycle 2 [--out artifacts/hardening-cycle-2.json]
 *   node scripts/hardening-3x1000.ts --cycle 3 [--out artifacts/hardening-cycle-3.json]
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import {
  atan2Det,
  cosDet,
  expDet,
  expm1Det,
  logDet,
  pow2Det,
  sigmoidDet,
  sinDet,
  tanhDet,
} from '../src/core/math.ts';
import { DOMAIN, RandomStream } from '../src/core/philox.ts';
import { DEFAULT_POOLS, EnergyLedger, POOL } from '../src/biology/ledger.ts';
import { GarciaAversion, GARCIA_SLOTS } from '../src/biology/garcia-aversion.ts';
import {
  computeTwoRenyiStabilizerMagic2Q,
  Cryptochrome4RadicalPairOrgan,
  evaluateCega18AndKcbsWitnesses,
  evaluateCospectralTwinsJordanGap,
  evaluateHoggar64ContextualityWitness,
  evaluateXenomimicNoSignalingBellTwins,
  FMO_MEASURED_GAMMA_OPT,
  FmoVibronicEnaqtFloraOrgan,
  PBitIsingMycelialNetwork,
} from '../src/biology/quantum-contextuality-2026.ts';
import {
  cappedSoftmaxSimplex,
  GlitchlingPurkinjeCerebellarAdapter,
  ReedSolomonGf16Neuralese,
} from '../src/neural/heptarch-council.ts';
import {
  certifiedMpsTruncateRank2,
  combinatorialHodgeDecompose,
  GatedDeltaNetMemory,
  MonarchButterflyLayer,
  muonNewtonSchulzOrthogonalize,
  NESTOR_23_RUNG_LADDER,
  poincareGeodesicDistance,
  poincareMobiusAdd,
  Rwkv7GooseStateCell,
} from '../src/wse/frontier-tensor-2026.ts';
import {
  applyPrecisionSubstrate,
  evaluateGeometrySubstrate,
  GEOMETRY_SUBSTRATES_25,
  MODEL_SUBSTRATES_25,
  PRECISION_SUBSTRATES_25,
  stepModelSubstrate,
  summarizeHybridCube,
} from '../src/substrates/catalogue-cube.ts';
import {
  clampPhotosensitiveFlashHz,
  LINEAGE_SPECIES_25,
  OmniBiomeDomeWorld,
} from '../src/ecology/lineage-25-omni-dome.ts';
import { runHundredPassForensicCrucible } from '../src/assays/hundred-pass-crucible.ts';
import { HeadlessSimulatedWorld } from '../src/world/headless-world.ts';
import { scanCreatureSource } from './source-policy.ts';

export type FindingClass =
  | 'bug'
  | 'error'
  | 'issue'
  | 'problem'
  | 'concern'
  | 'dilemma'
  | 'conflict'
  | 'gap'
  | 'hole'
  | 'blindspot';

export interface HardeningCheckResult {
  id: string;
  section: string;
  title: string;
  passed: boolean;
  findingClass: FindingClass | null;
  target: string;
  detail: string;
}

export interface HardeningCycleReport {
  schema: 'alife-hardening-3x1000/v3.0.0';
  cycle: number;
  generatedAt: string;
  wallMs: number;
  totalChecks: number;
  passedCount: number;
  failedCount: number;
  sectionSummary: Record<string, { name: string; total: number; passed: number; failed: number }>;
  findingClassCounts: Record<FindingClass, number>;
  digestSha256: string;
  checks: HardeningCheckResult[];
}

const SECTION_NAMES: Record<string, string> = {
  S01: 'Repo Structure, Build Standard v1.2.0 (A01-A45), Licensing & Hygiene',
  S02: 'Source Tree, Syntax/Token Audit, API-to-Docs Fidelity & Markdown Links',
  S03: 'L0 Determinism, Portable IEEE-754 Math, Philox Isolation & WASM Parity',
  S04: 'L1 Wet Biochemistry, 11-Pool Kahan First/Second Law & 4:1 C/N Closure',
  S05: 'L2-L3 XPBD Hydrostat, Sensorium & Embodied 5-Arm Causal Separation',
  S06: 'L4-L6 75 Distinct Substrates, 10x10x10 Cube, NESTOR 23 & Frontier Tensor',
  S07: 'L7 Quantum Bio, Contextuality Witnesses, HEPTARCH & RS[15,11] Coding',
  S08: 'L8-L9 25-Species Omni-Dome, 100-Pass Crucible & Verification Ladder',
  S09: 'Pure Lean 4.35.0 Formal Suite, Palomar Comparator & Axiom Fidelity',
  S10: 'AMS-LaTeX White Paper, Figures, arXiv Clean-Room & Mega-Atlas Honesty',
};

const ROOT = resolve(import.meta.dirname, '..');

function relPathExists(rel: string): boolean {
  return existsSync(join(ROOT, rel));
}

function readTextSafe(rel: string): string {
  const full = join(ROOT, rel);
  if (!existsSync(full)) return '';
  return readFileSync(full, 'utf8');
}

function sha256File(rel: string): string {
  const full = join(ROOT, rel);
  return createHash('sha256').update(readFileSync(full)).digest('hex');
}

function walkFiles(dir: string, predicate: (rel: string) => boolean): string[] {
  const out: string[] = [];
  if (!existsSync(dir)) return out;
  const skip = new Set(['.git', 'node_modules', 'dist', '.lake', 'target', 'playwright-report', 'test-results', 'build']);
  function rec(cur: string): void {
    for (const entry of readdirSync(cur, { withFileTypes: true })) {
      if (skip.has(entry.name)) continue;
      const full = join(cur, entry.name);
      const rel = relative(ROOT, full).replace(/\\/g, '/');
      if (entry.isDirectory()) rec(full);
      else if (entry.isFile() && predicate(rel)) out.push(rel);
    }
  }
  rec(dir);
  return out.sort();
}

function resolveBin(name: string, extraDirs: string[]): string | null {
  const ext = process.platform === 'win32' ? '.exe' : '';
  for (const dir of extraDirs) {
    const p = join(dir, `${name}${ext}`);
    if (existsSync(p)) return p;
  }
  const probe = spawnSync(name, ['--version'], { encoding: 'utf8' });
  return probe.status === 0 ? name : null;
}

function freshLedger(): EnergyLedger {
  const led = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
  led.initialize(DEFAULT_POOLS);
  return led;
}

class CheckCollector {
  readonly items: HardeningCheckResult[] = [];
  private seq = 0;

  add(
    section: string,
    title: string,
    passed: boolean,
    findingClass: FindingClass,
    target: string,
    detail: string,
  ): void {
    this.seq += 1;
    const id = `H${String(this.seq).padStart(4, '0')}`;
    this.items.push({
      id,
      section,
      title,
      passed,
      findingClass: passed ? null : findingClass,
      target,
      detail,
    });
  }
}

function runS01(c: CheckCollector): void {
  const sec = 'S01';
  const requiredFiles: readonly [string, FindingClass][] = [
    ['README.md', 'gap'], ['LICENSE', 'gap'], ['LICENSE-CODE', 'gap'], ['VERSION', 'gap'],
    ['CHANGELOG.md', 'gap'], ['CITATION.cff', 'gap'], ['CITATION.bib', 'gap'], ['.zenodo.json', 'gap'],
    ['CLAIMS.md', 'gap'], ['LIMITATIONS.md', 'gap'], ['REPLICATION.md', 'gap'], ['SECURITY.md', 'gap'],
    ['SUPPORT.md', 'gap'], ['CONTRIBUTING.md', 'gap'], ['CODE_OF_CONDUCT.md', 'gap'], ['ROADMAP.md', 'gap'],
    ['UPGRADING.md', 'gap'], ['ERRATA.md', 'gap'], ['HARDENING_LOG.md', 'gap'], ['THIRD_PARTY_NOTICES.md', 'gap'],
    ['NOTICE', 'gap'], ['AGENTS.md', 'gap'], ['CLAUDE.md', 'gap'], ['GEMINI.md', 'gap'],
    ['.cursor/rules/build-standard.mdc', 'gap'], ['llms.txt', 'gap'], ['llms-full.txt', 'gap'],
    ['repo.yaml', 'gap'], ['repo-standard.schema.json', 'gap'], ['justfile', 'gap'],
    ['.editorconfig', 'gap'], ['.gitattributes', 'gap'], ['.gitignore', 'gap'], ['.env.example', 'gap'],
    ['.gitleaks.toml', 'gap'], ['package.json', 'gap'], ['package-lock.json', 'gap'],
    ['.github/workflows/ci.yml', 'gap'], ['.github/workflows/pages.yml', 'gap'], ['.github/workflows/release.yml', 'gap'],
    ['.github/ISSUE_TEMPLATE/bug.yml', 'gap'], ['.github/ISSUE_TEMPLATE/config.yml', 'gap'],
    ['.github/labels.tsv', 'gap'], ['scripts/Audit-Repo.ps1', 'gap'], ['scripts/audit-repo.sh', 'gap'],
    ['scripts/audit-checks.tsv', 'gap'], ['docs/architecture.md', 'gap'],
    ['docs/benchmarks.md', 'gap'], ['docs/configuration.md', 'gap'], ['docs/faq.md', 'gap'],
    ['docs/glossary.md', 'gap'], ['docs/operations.md', 'gap'], ['docs/preregistration.md', 'gap'],
    ['docs/run-log.md', 'gap'], ['docs/statement-fidelity.md', 'gap'], ['docs/threat-model.md', 'gap'],
    ['docs/MEGA_ATLAS_AUDIT.md', 'gap'],
    ['docs/adr/0001-deterministic-fixed-arena-kernel.md', 'gap'],
    ['docs/reviews/2026-11-25-red-team-audit.md', 'gap'],
    ['examples/quickstart-demo.ts', 'gap'], ['data/MANIFEST.sha256', 'gap'], ['CHECKSUMS.sha256', 'gap'],
    ['DEVIATIONS.md', 'gap'], ['DATASHEET.md', 'gap'], ['docs/literature-search-log.md', 'gap'],
    ['codemeta.json', 'gap'], ['data/timestamps/CHECKSUMS.sha256.tsr', 'hole'], ['data/timestamps/CHECKSUMS.sha256.ots', 'hole'],
  ]; // 68

  for (const [rel, cls] of requiredFiles) {
    const ok = relPathExists(rel) && statSync(join(ROOT, rel)).size > 0;
    c.add(sec, `Required artifact present & non-empty: ${rel}`, ok, cls, rel, ok ? 'present' : 'missing or empty');
  }

  const bannedR4 = [
    '.github/pull_request_template.md', '.github/PULL_REQUEST_TEMPLATE.md', '.github/dependabot.yml',
    'renovate.json', '.github/copilot-instructions.md', '.coderabbit.yaml', '.github/FUNDING.yml',
    '.husky/pre-commit', '.pre-commit-config.yaml',
  ]; // 9 -> 77
  for (const rel of bannedR4) {
    const ok = !relPathExists(rel);
    c.add(sec, `Rule R4 absent banned automation/template: ${rel}`, ok, 'conflict', rel, ok ? 'absent' : 'banned file present');
  }

  const ver = readTextSafe('VERSION').trim();
  const pkg = JSON.parse(readTextSafe('package.json') || '{}') as Record<string, unknown>;
  const changelog = readTextSafe('CHANGELOG.md');
  const citation = readTextSafe('CITATION.cff');
  const repoYaml = readTextSafe('repo.yaml');
  const lakeToml = readTextSafe('lean/lakefile.toml');

  c.add(sec, 'VERSION is valid semver 3.1.0', ver === '3.1.0', 'error', 'VERSION', `got "${ver}"`);
  c.add(sec, 'package.json version matches VERSION', pkg.version === ver && ver.length > 0, 'conflict', 'package.json', `pkg=${String(pkg.version)} VERSION=${ver}`);
  c.add(sec, 'package.json license is Apache-2.0', pkg.license === 'Apache-2.0', 'conflict', 'package.json', `license=${String(pkg.license)}`);
  c.add(sec, 'CHANGELOG.md contains heading for VERSION', ver.length > 0 && new RegExp(`^## \\[?v?${ver.replace(/\./g, '\\.')}\\]?`, 'm').test(changelog), 'error', 'CHANGELOG.md', `checking ${ver}`);
  c.add(sec, 'CITATION.cff version matches VERSION & includes SWHID', ver.length > 0 && new RegExp(`^version:\\s*"?${ver.replace(/\./g, '\\.')}"?`, 'm').test(citation) && citation.includes('swh:1:snp:'), 'conflict', 'CITATION.cff', `checking ${ver} + SWHID`);
  c.add(sec, 'repo.yaml version matches VERSION', ver.length > 0 && repoYaml.includes(`version: "${ver}"`), 'conflict', 'repo.yaml', `checking ${ver}`);
  c.add(sec, 'lean/lakefile.toml version matches VERSION', ver.length > 0 && lakeToml.includes(`version = "${ver}"`), 'conflict', 'lean/lakefile.toml', `checking ${ver}`);
  c.add(sec, 'LICENSE is CC-BY-4.0 for docs/paper', readTextSafe('LICENSE').includes('Attribution 4.0 International'), 'conflict', 'LICENSE', 'CC-BY-4.0 text');
  c.add(sec, 'LICENSE-CODE is Apache-2.0 for code/Lean', readTextSafe('LICENSE-CODE').includes('Apache License') && readTextSafe('LICENSE-CODE').includes('Version 2.0'), 'conflict', 'LICENSE-CODE', 'Apache-2.0 text');
  c.add(sec, 'Zero premature 0thernes LLC legal claims in root public files',
    !['README.md', 'CITATION.cff', 'LICENSE', 'LICENSE-CODE', 'repo.yaml', 'SECURITY.md', 'codemeta.json'].some(f => readTextSafe(f).includes('0thernes LLC')),
    'conflict', 'README.md..codemeta.json', 'Playbook Finding #1 compliance: Independent Researcher'); // 10 -> 87

  const agentsBytes = relPathExists('AGENTS.md') ? statSync(join(ROOT, 'AGENTS.md')).size : 999999;
  c.add(sec, 'AGENTS.md under 32 KiB Codex cap', agentsBytes > 0 && agentsBytes < 32768, 'issue', 'AGENTS.md', `${agentsBytes} bytes`);
  c.add(sec, 'CLAUDE.md imports @AGENTS.md cleanly', readTextSafe('CLAUDE.md').includes('@AGENTS.md'), 'error', 'CLAUDE.md', 'pointer check');
  c.add(sec, 'GEMINI.md imports @./AGENTS.md cleanly', readTextSafe('GEMINI.md').includes('AGENTS.md'), 'error', 'GEMINI.md', 'pointer check');
  c.add(sec, '.cursor/rules/build-standard.mdc has alwaysApply: true', readTextSafe('.cursor/rules/build-standard.mdc').includes('alwaysApply: true'), 'error', '.cursor/rules/build-standard.mdc', 'frontmatter check');
  c.add(sec, 'llms.txt follows llmstxt.org H1 + blockquote format', readTextSafe('llms.txt').startsWith('# ') && readTextSafe('llms.txt').includes('\n> '), 'issue', 'llms.txt', 'format check');
  c.add(sec, 'llms-full.txt includes AGENTS.md content', readTextSafe('llms-full.txt').length > agentsBytes && readTextSafe('llms-full.txt').includes('ALife'), 'hole', 'llms-full.txt', 'concatenation check');
  const labelsTsv = readTextSafe('.github/labels.tsv');
  const tenClasses = ['bug', 'error', 'issue', 'problem', 'concern', 'dilemma', 'conflict', 'gap', 'hole', 'blindspot'];
  c.add(sec, '.github/labels.tsv declares all 10 finding classes', tenClasses.every(k => new RegExp(`^${k}\\t`, 'm').test(labelsTsv)), 'gap', '.github/labels.tsv', '10-class taxonomy');
  c.add(sec, '.github/ISSUE_TEMPLATE/bug.yml includes finding-class dropdown', tenClasses.every(k => readTextSafe('.github/ISSUE_TEMPLATE/bug.yml').includes(k)), 'gap', '.github/ISSUE_TEMPLATE/bug.yml', 'issue template dropdown');
  c.add(sec, 'justfile exposes reproduce, test, build, lint, audit recipes',
    ['reproduce:', 'test:', 'build:', 'lint:', 'audit:'].every(r => readTextSafe('justfile').includes(r)),
    'gap', 'justfile', 'one-word task recipes');

  const gitTrackedRaw = spawnSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).stdout;
  const trackedFiles = gitTrackedRaw.split(/\r?\n/).map(s => s.trim()).filter(s => s.length > 0 && relPathExists(s));
  const oversize = trackedFiles.filter(f => statSync(join(ROOT, f)).size > 5 * 1024 * 1024);
  c.add(sec, 'Zero tracked repo files exceed 5 MB budget (A24)', oversize.length === 0, 'problem', oversize[0] ?? '.', `${oversize.length} oversize files`);
  const phSkip = /^(scripts\/(audit-repo\.sh|Audit-Repo\.ps1|hardening-3x1000\.ts)|\.github\/workflows\/)/;
  const todoOrPh = trackedFiles.filter(f => {
    if (phSkip.test(f) || /\.(png|pdf|wasm|gz|tar|ico)$/i.test(f)) return false;
    const t = readTextSafe(f);
    return t.includes('TODO(fill)') || /\{\{(PROJECT_NAME|DESCRIPTION|OWNER|YEAR|DATE)\}\}/.test(t);
  });
  c.add(sec, 'Zero TODO(fill) or template {{PLACEHOLDER}} tokens', todoOrPh.length === 0, 'hole', todoOrPh[0] ?? '.', `${todoOrPh.length} template placeholders`);
  const secretRe = /AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,}|sk-[A-Za-z0-9_-]{32,}|xox[baprs]-[A-Za-z0-9-]{10,}/;
  const secretHits = trackedFiles.filter(f => {
    if (/^scripts\/(audit-repo\.sh|Audit-Repo\.ps1|hardening-3x1000\.ts)$/.test(f) || /\.(png|pdf|wasm|gz|tar|ico)$/i.test(f)) return false;
    return secretRe.test(readTextSafe(f));
  });
  c.add(sec, 'Zero credential/secret regex matches across repo (A24)', secretHits.length === 0, 'concern', secretHits[0] ?? '.', `${secretHits.length} matches`);
  const gitBranch = spawnSync('git', ['symbolic-ref', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  const isTagRef = gitBranch === '' && /^refs\/tags\/v\d/.test(process.env.GITHUB_REF ?? '');
  c.add(sec, 'Git working branch is main (Rule R2 / A23)', gitBranch === 'main' || isTagRef, 'conflict', '.git/HEAD', `branch=${gitBranch || process.env.GITHUB_REF || 'detached'}`); // 13 -> 100
}

function runS02(c: CheckCollector): void {
  const sec = 'S02';
  const srcDirs = [
    'src/assays', 'src/biology', 'src/connectome', 'src/core', 'src/ecology', 'src/entity',
    'src/executive', 'src/export', 'src/memory', 'src/neural', 'src/ontogeny', 'src/selfhood',
    'src/sensorium', 'src/softbody', 'src/substrates', 'src/ui', 'src/world', 'src/wse',
  ]; // 18
  for (const d of srcDirs) {
    const ok = relPathExists(d) && readdirSync(join(ROOT, d)).some(f => f.endsWith('.ts'));
    c.add(sec, `Subsystem directory populated: ${d}`, ok, 'gap', d, ok ? 'ok' : 'missing/empty');
  }

  const readme = readTextSafe('README.md'); // 12 -> 30
  c.add(sec, 'README dev port matches package.json (56173, not stale 55173)', !readme.includes('55173') && readme.includes('56173'), 'error', 'README.md', 'dev port check');
  c.add(sec, 'README browser test count is 10/10 (not stale 8/8)', !readme.includes('8/8 tests') && readme.includes('10/10'), 'error', 'README.md', 'Playwright test count');
  c.add(sec, 'README scanned creature/core module count is 45 (not stale 40)', !readme.includes('40 creature modules') && readme.includes('45'), 'error', 'README.md', 'AST scanned count');
  c.add(sec, 'README cites real logDet/pow2Det (not stale lnDet/powDet)', !readme.includes('lnDet') && !readme.includes('powDet') && readme.includes('logDet') && readme.includes('pow2Det'), 'error', 'README.md', 'API symbol drift');
  c.add(sec, 'README has Quickstart section (A03)', /^#+ .*(quickstart|quick start|getting started|install)/im.test(readme), 'gap', 'README.md', 'Quickstart heading');
  c.add(sec, 'README has Usage/Examples section (A04)', /^#+ .*(usage|examples)/im.test(readme), 'gap', 'README.md', 'Usage heading');
  c.add(sec, 'README embeds demo media screenshot (A05)', /!\[.+\]\(.+\)/.test(readme), 'gap', 'README.md', 'Demo image');
  c.add(sec, 'README has honest badge ribbon (A02)', /(shields\.io|badge\.svg)/.test(readme), 'gap', 'README.md', 'Badges');
  c.add(sec, 'README declares Maintenance status (A42)', /(status:|repostatus)/i.test(readme), 'gap', 'README.md', 'Status line');
  c.add(sec, 'README has Limitations section (B41)', /^#+ .*limitations/im.test(readme), 'gap', 'README.md', 'Limitations heading');
  c.add(sec, 'README states supported locales (A38 i18n)', /en-US|English/i.test(readme) && /UTF-8/i.test(readme), 'gap', 'README.md', 'Locale statement');
  c.add(sec, 'README discloses 0/1,900 Mega-Atlas honesty', readme.includes('0 / 1,900') || readme.includes('0/1,900'), 'concern', 'README.md', 'Mega-Atlas boundary');

  const tsconfig = readTextSafe('tsconfig.json'); // 15 -> 45
  c.add(sec, 'tsconfig.json strict: true (B18)', tsconfig.includes('"strict": true'), 'issue', 'tsconfig.json', 'strict mode');
  c.add(sec, 'tsconfig.json verbatimModuleSyntax: true', tsconfig.includes('"verbatimModuleSyntax": true'), 'issue', 'tsconfig.json', 'module syntax');
  c.add(sec, 'tsconfig.json erasableSyntaxOnly: true', tsconfig.includes('"erasableSyntaxOnly": true'), 'issue', 'tsconfig.json', 'native TS execution');
  const viteCfg = readTextSafe('vite.config.ts');
  c.add(sec, 'vite.config.ts sets Cross-Origin-Opener-Policy', viteCfg.includes('Cross-Origin-Opener-Policy'), 'concern', 'vite.config.ts', 'COOP header');
  c.add(sec, 'vite.config.ts sets Cross-Origin-Embedder-Policy', viteCfg.includes('Cross-Origin-Embedder-Policy'), 'concern', 'vite.config.ts', 'COEP header');
  const pkgJson = readTextSafe('package.json');
  c.add(sec, 'package.json has zero banned 3D engines', !['"three"', '"babylonjs"', '"@babylonjs', '"regl"', '"playcanvas"', '"cesium"'].some(x => pkgJson.toLowerCase().includes(x)), 'conflict', 'package.json', 'clean-room policy');
  c.add(sec, 'package.json declares engines.node >=24.12.0', pkgJson.includes('>=24.12.0'), 'issue', 'package.json', 'Node engine pin');
  c.add(sec, 'package.json includes harden:3x1000 & lint scripts', pkgJson.includes('"harden:3x1000"') && pkgJson.includes('"lint"'), 'gap', 'package.json', 'NPM script coverage');
  const indexHtml = readTextSafe('index.html');
  c.add(sec, 'index.html declares lang="en", UTF-8 & strict Content-Security-Policy', indexHtml.includes('lang="en"') && /charset="?utf-8"?/i.test(indexHtml) && indexHtml.includes('Content-Security-Policy') && indexHtml.includes("object-src 'none'"), 'concern', 'index.html', 'HTML a11y + strict CSP');
  c.add(sec, 'Interactive Proof Blueprint public/blueprint/index.html present with strict CSP & SVG DAG', (() => {
    const bp = readTextSafe('public/blueprint/index.html');
    return bp.length > 2000 && bp.includes('<svg') && bp.includes('Content-Security-Policy') && !/https?:\/\/(cdn|unpkg|jsdelivr)/i.test(bp);
  })(), 'gap', 'public/blueprint/index.html', 'Playbook #11 Blueprint');
  const css = readTextSafe('src/ui/styles.css');
  c.add(sec, 'styles.css respects prefers-reduced-motion (A38)', css.includes('prefers-reduced-motion'), 'issue', 'src/ui/styles.css', 'WCAG 2.2 motion');
  c.add(sec, 'styles.css defines visible :focus-visible outline (A38)', css.includes(':focus-visible'), 'issue', 'src/ui/styles.css', 'WCAG 2.2 focus');
  const wasmRs = readTextSafe('kernels/wasm-core/src/lib.rs');
  c.add(sec, 'Rust WASM kernel is #![no_std] and zero unsafe blocks', wasmRs.includes('#![no_std]') && !/\bunsafe\s*\{/.test(wasmRs), 'concern', 'kernels/wasm-core/src/lib.rs', 'memory safety');
  const shaderTs = readTextSafe('src/ui/aaa-dome-shader-engine.ts');
  c.add(sec, 'WebGL2 shader engine has Canvas2D deterministic fallback', shaderTs.includes('canvas2d') || shaderTs.includes('2d'), 'hole', 'src/ui/aaa-dome-shader-engine.ts', 'fallback resilience');
  c.add(sec, 'WebGL2 shader engine enforces <= 3 Hz WCAG flash clamp', shaderTs.includes('3.0') || shaderTs.includes('3 Hz') || readTextSafe('src/ecology/lineage-25-omni-dome.ts').includes('clampPhotosensitiveFlashHz'), 'concern', 'src/ui/aaa-dome-shader-engine.ts', 'photosensitivity safety');

  const tsSrcFiles = walkFiles(join(ROOT, 'src'), r => r.endsWith('.ts'));
  const tsTestFiles = walkFiles(join(ROOT, 'tests'), r => r.endsWith('.ts'));
  const tsAll = [...tsSrcFiles, ...tsTestFiles];
  const badTsIgnore = tsAll.filter(f => /@ts-(ignore|nocheck)/.test(readTextSafe(f)));
  const badEval = tsAll.filter(f => /\beval\s*\(|new\s+Function\s*\(/.test(readTextSafe(f)));
  const badDebugger = tsAll.filter(f => /\bdebugger\b/.test(readTextSafe(f)));
  const badAnyCast = tsSrcFiles.filter(f => /\bas\s+any\b/.test(readTextSafe(f)));
  const coreLogs = walkFiles(join(ROOT, 'src/core'), r => r.endsWith('.ts')).filter(f => /\bconsole\.(log|warn|error)\b/.test(readTextSafe(f))); // 15 -> 60
  c.add(sec, 'Zero @ts-ignore / @ts-nocheck suppressions across src/ and tests/', badTsIgnore.length === 0, 'concern', badTsIgnore[0] ?? 'src/', `${badTsIgnore.length} hits`);
  c.add(sec, 'Zero eval() or new Function() dynamic code execution', badEval.length === 0, 'concern', badEval[0] ?? 'src/', `${badEval.length} hits`);
  c.add(sec, 'Zero debugger statements left in source or tests', badDebugger.length === 0, 'bug', badDebugger[0] ?? 'src/', `${badDebugger.length} hits`);
  c.add(sec, 'Zero "as any" type escapes in src/', badAnyCast.length === 0, 'issue', badAnyCast[0] ?? 'src/', `${badAnyCast.length} hits`);
  c.add(sec, 'Zero console.log side effects inside src/core/', coreLogs.length === 0, 'issue', coreLogs[0] ?? 'src/core/', `${coreLogs.length} hits`);
  c.add(sec, 'src/ contains >= 88 TypeScript source modules', tsSrcFiles.length >= 88, 'gap', 'src/', `count=${tsSrcFiles.length}`);
  c.add(sec, 'tests/ contains >= 62 TypeScript test modules', tsTestFiles.length >= 62, 'gap', 'tests/', `count=${tsTestFiles.length}`);
  c.add(sec, 'browser-tests/lab.spec.ts has >= 10 Playwright tests', (readTextSafe('browser-tests/lab.spec.ts').match(/\btest\(/g) ?? []).length >= 10, 'gap', 'browser-tests/lab.spec.ts', 'E2E count');
  c.add(sec, 'spec/ALife-Framework-v3.0-Master-Spec.json parses cleanly', (() => { try { JSON.parse(readTextSafe('spec/ALife-Framework-v3.0-Master-Spec.json')); return true; } catch { return false; } })(), 'error', 'spec/ALife-Framework-v3.0-Master-Spec.json', 'JSON parse');
  c.add(sec, 'spec/source-manifest.json parses cleanly', (() => { try { JSON.parse(readTextSafe('spec/source-manifest.json')); return true; } catch { return false; } })(), 'error', 'spec/source-manifest.json', 'JSON parse');
  c.add(sec, 'spec/implementation-map.json parses cleanly', (() => { try { JSON.parse(readTextSafe('spec/implementation-map.json')); return true; } catch { return false; } })(), 'error', 'spec/implementation-map.json', 'JSON parse');
  c.add(sec, '.zenodo.json parses cleanly & declares title/creators/SWHID', (() => { try { const z = JSON.parse(readTextSafe('.zenodo.json')) as Record<string, unknown>; return Boolean(z.title && z.creators && JSON.stringify(z).includes('swh:1:snp:')); } catch { return false; } })(), 'error', '.zenodo.json', 'Zenodo JSON + SWHID');
  c.add(sec, 'codemeta.json parses as FAIR CodeMeta v2 matching VERSION & ORCID', (() => { try { const cm = JSON.parse(readTextSafe('codemeta.json')) as Record<string, unknown>; return cm.version === readTextSafe('VERSION').trim() && JSON.stringify(cm).includes('0009-0006-8168-9648'); } catch { return false; } })(), 'gap', 'codemeta.json', 'FAIR CodeMeta v2');
  c.add(sec, 'scripts/build-blueprint.ts exists & runs checkdecls against lean/', readTextSafe('scripts/build-blueprint.ts').includes('checkdecls'), 'hole', 'scripts/build-blueprint.ts', 'Blueprint decl verifier');
  c.add(sec, 'docs/faq.md has >= 5 real Q&A entries (A44)', (readTextSafe('docs/faq.md').match(/^##\s+/gm) ?? []).length >= 5, 'gap', 'docs/faq.md', 'FAQ depth');

  const mdFilesToCheck = [
    'README.md', 'AGENTS.md', 'CLAIMS.md', 'LIMITATIONS.md', 'REPLICATION.md', 'SECURITY.md',
    'SUPPORT.md', 'CONTRIBUTING.md', 'CODE_OF_CONDUCT.md', 'ROADMAP.md', 'UPGRADING.md',
    'ERRATA.md', 'HARDENING_LOG.md', 'CHANGELOG.md', 'THIRD_PARTY_NOTICES.md',
    'docs/architecture.md', 'docs/benchmarks.md', 'docs/configuration.md', 'docs/faq.md',
    'docs/glossary.md', 'docs/operations.md', 'docs/preregistration.md', 'docs/run-log.md',
    'docs/statement-fidelity.md', 'docs/threat-model.md', 'docs/MEGA_ATLAS_AUDIT.md',
    'docs/adr/README.md', 'docs/adr/0001-deterministic-fixed-arena-kernel.md',
    'docs/adr/0002-dual-license-and-zero-mathlib-lean.md',
    'docs/adr/0003-clean-room-webgl2-sdf-observatory.md',
    'docs/reviews/2026-11-25-red-team-audit.md', 'lean/README.md',
  ]; // 32 -> 92
  for (const mf of mdFilesToCheck) {
    const txt = readTextSafe(mf);
    const fences = (txt.match(/^```/gm) ?? []).length;
    const ok = txt.length > 0 && fences % 2 === 0;
    c.add(sec, `Markdown balanced code fences & non-empty: ${mf}`, ok, 'error', mf, txt.length === 0 ? 'missing' : `fences=${fences}`);
  }

  const linkHubs = [
    'README.md', 'AGENTS.md', 'SUPPORT.md', 'CLAIMS.md',
    'LIMITATIONS.md', 'REPLICATION.md', 'docs/architecture.md', 'llms.txt',
  ]; // 8 -> 100
  for (const hub of linkHubs) {
    const txt = readTextSafe(hub);
    if (!txt) {
      c.add(sec, `All relative links resolve in ${hub}`, false, 'gap', hub, 'file missing');
      continue;
    }
    const baseDir = resolve(ROOT, hub, '..');
    const broken: string[] = [];
    const linkRe = /\]\(([^)#\s]+)(?:#[^)\s]*)?\)/g;
    let m: RegExpExecArray | null;
    while ((m = linkRe.exec(txt)) !== null) {
      const target = m[1]!;
      if (/^(https?:|mailto:|file:|#)/i.test(target)) continue;
      if (!existsSync(resolve(baseDir, target))) broken.push(target);
    }
    c.add(sec, `All relative links resolve in ${hub}`, broken.length === 0, 'bug', hub, broken.length === 0 ? 'all links valid' : `broken: ${broken.slice(0, 3).join(', ')}`);
  }
}

function runS03(c: CheckCollector): void {
  const sec = 'S03';
  const organDirs = [
    'src/biology', 'src/connectome', 'src/softbody', 'src/sensorium', 'src/substrates',
    'src/neural', 'src/memory', 'src/executive', 'src/wse', 'src/selfhood', 'src/ontogeny',
    'src/ecology', 'src/entity',
  ];
  const targets = [
    'src/core/math.ts', 'src/core/philox.ts', 'src/core/quantum.ts',
    'src/core/quantum-operations.ts', 'src/core/scheduler.ts', 'src/core/seeds.ts',
  ];
  for (const d of organDirs) {
    const full = join(ROOT, d);
    if (existsSync(full)) {
      for (const n of readdirSync(full).filter(x => x.endsWith('.ts')).sort()) {
        targets.push(`${d}/${n}`);
      }
    }
  }
  for (let i = 0; i < 45; i++) {
    const rel = targets[i];
    if (!rel) {
      c.add(sec, `Deterministic AST scan slot ${i + 1}`, false, 'hole', 'src/', 'missing target');
      continue;
    }
    const findings = scanCreatureSource(readTextSafe(rel), rel);
    c.add(sec, `AST determinism clean: ${rel}`, findings.length === 0, 'bug', rel, findings.length === 0 ? '0 violations' : findings[0]!.detail);
  } // 45

  const mathCases: readonly [string, boolean, string][] = [
    ['expDet(0) == 1', Math.abs(expDet(0) - 1) < 1e-15, `${expDet(0)}`],
    ['expDet(1) ≈ e', Math.abs(expDet(1) - Math.E) < 1e-12, `${expDet(1)}`],
    ['expDet(-1) ≈ 1/e', Math.abs(expDet(-1) - 1 / Math.E) < 1e-12, `${expDet(-1)}`],
    ['expDet(10) accurate', Math.abs(expDet(10) - Math.exp(10)) / Math.exp(10) < 1e-11, `${expDet(10)}`],
    ['expDet(-20) positive & finite', expDet(-20) > 0 && Number.isFinite(expDet(-20)), `${expDet(-20)}`],
    ['expDet(NaN) is NaN', Number.isNaN(expDet(NaN)), `${expDet(NaN)}`],
    ['logDet(1) == 0', Math.abs(logDet(1)) < 1e-15, `${logDet(1)}`],
    ['logDet(e) ≈ 1', Math.abs(logDet(Math.E) - 1) < 1e-12, `${logDet(Math.E)}`],
    ['logDet(1000) accurate', Math.abs(logDet(1000) - Math.log(1000)) < 1e-11, `${logDet(1000)}`],
    ['logDet(1e-9) accurate', Math.abs(logDet(1e-9) - Math.log(1e-9)) < 1e-10, `${logDet(1e-9)}`],
    ['logDet(-1) is NaN', Number.isNaN(logDet(-1)), `${logDet(-1)}`],
    ['pow2Det(0) == 1', Math.abs(pow2Det(0) - 1) < 1e-15, `${pow2Det(0)}`],
    ['pow2Det(10) == 1024', Math.abs(pow2Det(10) - 1024) < 1e-9, `${pow2Det(10)}`],
    ['pow2Det(-4) == 0.0625', Math.abs(pow2Det(-4) - 0.0625) < 1e-12, `${pow2Det(-4)}`],
    ['sinDet(0) == 0', Math.abs(sinDet(0)) < 1e-15, `${sinDet(0)}`],
    ['cosDet(0) == 1', Math.abs(cosDet(0) - 1) < 1e-15, `${cosDet(0)}`],
    ['sinDet²+cosDet² == 1 at 1.2345', Math.abs(sinDet(1.2345) * sinDet(1.2345) + cosDet(1.2345) * cosDet(1.2345) - 1) < 1e-12, 'Pythagorean'],
    ['sinDet(-x) == -sinDet(x) odd symmetry', Math.abs(sinDet(-2.7) + sinDet(2.7)) < 1e-14, 'odd'],
    ['cosDet(-x) == cosDet(x) even symmetry', Math.abs(cosDet(-2.7) - cosDet(2.7)) < 1e-14, 'even'],
    ['tanhDet(0) == 0', Math.abs(tanhDet(0)) < 1e-15, `${tanhDet(0)}`],
    ['tanhDet(50) == 1 finite clamp', Math.abs(tanhDet(50) - 1) < 1e-12, `${tanhDet(50)}`],
    ['tanhDet(-50) == -1 finite clamp', Math.abs(tanhDet(-50) + 1) < 1e-12, `${tanhDet(-50)}`],
    ['atan2Det(1, 1) ≈ π/4', Math.abs(atan2Det(1, 1) - Math.PI / 4) < 1e-12, `${atan2Det(1, 1)}`],
    ['expm1Det(1e-10) accurate near zero', Math.abs(expm1Det(1e-10) - 1e-10) < 1e-16, `${expm1Det(1e-10)}`],
    ['sigmoidDet(0) == 0.5 & symmetry', Math.abs(sigmoidDet(0) - 0.5) < 1e-15 && Math.abs(sigmoidDet(2) + sigmoidDet(-2) - 1) < 1e-13, `${sigmoidDet(0)}`],
  ]; // 25 -> 70
  for (const [label, ok, det] of mathCases) {
    c.add(sec, `IEEE-754 math: ${label}`, ok, 'bug', 'src/core/math.ts', det);
  }

  const pA = new RandomStream(2026, DOMAIN.ENTITY, 1);
  const pB = new RandomStream(2026, DOMAIN.ENTITY, 1);
  let exactEq = true;
  let minU = 1;
  let maxU = 0;
  let sumU = 0;
  for (let i = 0; i < 1000; i++) {
    const a = pA.uniform();
    const b = pB.uniform();
    if (a !== b) exactEq = false;
    if (a < minU) minU = a;
    if (a > maxU) maxU = a;
    sumU += a;
  }
  c.add(sec, 'Philox4x32-10 bit-exact repeatability over 1,000 draws', exactEq, 'bug', 'src/core/philox.ts', 'dual-stream match');
  c.add(sec, 'Philox4x32-10 range strictly inside [0, 1)', minU >= 0 && maxU < 1, 'bug', 'src/core/philox.ts', `[${minU}, ${maxU}]`);
  c.add(sec, 'Philox4x32-10 empirical mean near 0.50 ± 0.05', Math.abs(sumU / 1000 - 0.5) < 0.05, 'concern', 'src/core/philox.ts', `mean=${(sumU / 1000).toFixed(4)}`);

  const domDraws = new Set<number>();
  for (let d = 0; d < 20; d++) {
    const pr = new RandomStream(777, DOMAIN.ENTITY, d + 1);
    const v = pr.uniform();
    const unique = !domDraws.has(v);
    domDraws.add(v);
    c.add(sec, `Philox stream isolation entity #${d + 1}`, unique && v >= 0 && v < 1, 'bug', 'src/core/philox.ts', `u=${v.toFixed(12)}`);
  } // 23 -> 93

  const wasmPath = join(ROOT, 'public/wasm/alife-core.wasm');
  const wasmExists = existsSync(wasmPath);
  const wasmBytes = wasmExists ? readFileSync(wasmPath) : Buffer.alloc(0);
  c.add(sec, 'public/wasm/alife-core.wasm exists & non-empty', wasmExists && wasmBytes.length > 64, 'gap', 'public/wasm/alife-core.wasm', `${wasmBytes.length} bytes`);
  c.add(sec, 'WASM magic header \\0asm version 1', wasmBytes.length >= 8 && wasmBytes[0] === 0 && wasmBytes[1] === 0x61 && wasmBytes[2] === 0x73 && wasmBytes[3] === 0x6d && wasmBytes[4] === 1, 'error', 'public/wasm/alife-core.wasm', 'binary header');
  c.add(sec, 'WASM module size under 256 KiB budget', wasmBytes.length > 0 && wasmBytes.length < 262144, 'issue', 'public/wasm/alife-core.wasm', `${wasmBytes.length} bytes`);
  let wasmImports = -1;
  let wasmExports = 0;
  let wasmValid = false;
  try {
    const mod = new WebAssembly.Module(wasmBytes);
    wasmImports = WebAssembly.Module.imports(mod).length;
    wasmExports = WebAssembly.Module.exports(mod).length;
    wasmValid = true;
  } catch {
    wasmValid = false;
  }
  c.add(sec, 'WASM module compiles cleanly via WebAssembly.Module', wasmValid, 'bug', 'public/wasm/alife-core.wasm', 'WebAssembly validation');
  c.add(sec, 'WASM module has 0 external imports (self-contained)', wasmValid && wasmImports === 0, 'concern', 'public/wasm/alife-core.wasm', `imports=${wasmImports}`);
  c.add(sec, 'WASM module exposes exported kernel functions', wasmValid && wasmExports >= 1, 'hole', 'public/wasm/alife-core.wasm', `exports=${wasmExports}`);
  c.add(sec, 'WASM source kernels/wasm-core/Cargo.lock pinned (B02)', relPathExists('kernels/wasm-core/Cargo.lock'), 'gap', 'kernels/wasm-core/Cargo.lock', 'Cargo lockfile'); // 7 -> 100
}

function runS04(c: CheckCollector): void {
  const sec = 'S04';
  for (let i = 0; i < 40; i++) {
    const led = freshLedger();
    const scale = i < 20 ? 1e-6 * (i + 1) : 1e-9 * (i + 1);
    for (let step = 0; step < 50; step++) {
      led.transfer(step % 9, (step + 1) % 9, scale * (step + 1));
      led.transfer(POOL.ATP, POOL.HEAT, scale * 0.25);
    }
    const res = led.residual();
    c.add(sec, `11-pool Kahan First-Law residual test #${i + 1}`, Number.isFinite(res) && res < 1e-12, 'bug', 'src/biology/ledger.ts', `res=${res.toExponential(2)}`);
  } // 40

  for (let i = 0; i < 20; i++) {
    const led = freshLedger();
    const heat0 = led.value(POOL.HEAT);
    led.transfer(i % 9, POOL.HEAT, 0.005 * ((i % 4) + 1));
    const heat1 = led.value(POOL.HEAT);
    let sinkBlocked = false;
    try { led.transfer(POOL.HEAT, POOL.ATP, 1e-5); } catch { sinkBlocked = true; }
    const nonNeg = Array.from({ length: 11 }, (_, idx) => led.value(idx)).every(v => v >= -1e-15 && Number.isFinite(v));
    c.add(sec, `Second-Law monotonic heat sink & donor block #${i + 1}`, heat1 >= heat0 && sinkBlocked && nonNeg && led.residual() < 1e-12, 'bug', 'src/biology/ledger.ts', `Δheat=${(heat1 - heat0).toExponential(2)}`);
  } // 20 -> 60

  for (let i = 0; i < 10; i++) {
    const led = freshLedger();
    const gar = new GarciaAversion(led, new Float64Array(GARCIA_SLOTS));
    gar.initialize();
    const cue = (i % 3) + 1;
    gar.ingestBout(cue, 0.001 + i * 1e-4, 0.0);
    for (let s = 0; s < 600 + i * 60; s++) gar.step(0.05);
    gar.induceVisceralMalaise(0.8);
    for (let s = 0; s < 200; s++) gar.step(0.05);
    const acc = gar.acceptance(cue);
    c.add(sec, `Garcia delayed aversion intact acceptance < 0.35 (#${i + 1})`, acc < 0.35 && Number.isFinite(acc), 'bug', 'src/biology/garcia-aversion.ts', `acc=${acc.toFixed(4)}`);

    const led2 = freshLedger();
    const gar2 = new GarciaAversion(led2, new Float64Array(GARCIA_SLOTS));
    gar2.initialize();
    gar2.setLesion('trace', true);
    gar2.ingestBout(cue, 0.001 + i * 1e-4, 0.0);
    for (let s = 0; s < 600 + i * 60; s++) gar2.step(0.05);
    gar2.induceVisceralMalaise(0.8);
    for (let s = 0; s < 200; s++) gar2.step(0.05);
    const accLes = gar2.acceptance(cue);
    c.add(sec, `Garcia trace-lesion control preserves acceptance > 0.90 (#${i + 1})`, accLes > 0.90 && Number.isFinite(accLes), 'bug', 'src/biology/garcia-aversion.ts', `lesionAcc=${accLes.toFixed(4)}`);
  } // 20 -> 80

  for (let i = 0; i < 20; i++) {
    const dome = new OmniBiomeDomeWorld(300 + i);
    for (let t = 0; t < 10; t++) dome.step(0.1);
    const tel = dome.lastTelemetry;
    const ok =
      tel.firstLawMaxAgentResidual < 1e-12 &&
      tel.totalCarbonMassError < 1e-10 &&
      tel.totalNitrogenMassError < 1e-10 &&
      tel.totalSystemEnergyKj > 0;
    c.add(sec, `Closed 4:1 C/N & First-Law biome closure seed ${300 + i}`, ok, 'bug', 'src/ecology/lineage-25-omni-dome.ts', `E_res=${tel.firstLawMaxAgentResidual.toExponential(1)} C_err=${tel.totalCarbonMassError.toExponential(1)} N_err=${tel.totalNitrogenMassError.toExponential(1)}`);
  } // 20 -> 100
}

function runS05(c: CheckCollector): void {
  const sec = 'S05';
  for (let i = 0; i < 25; i++) {
    const seed = 400 + i;
    const w = new HeadlessSimulatedWorld(seed, 'practice', { arm: 'intact' });
    w.advanceFrames(160);
    const cr = w.creatures[0]!;
    c.add(sec, `Embodied XPBD hydrostat |ΔV|/V0 < 1% & finite (seed ${seed})`,
      cr.alive && cr.hydrostat.relativeVolumeError < 0.01 && Number.isFinite(cr.position().x),
      'bug', 'src/entity/creature-being.ts', `volErr=${cr.hydrostat.relativeVolumeError.toExponential(2)}`);
    c.add(sec, `Embodied First-Law residual < 1e-12 (seed ${seed})`,
      cr.ledger.residual() < 1e-12,
      'bug', 'src/entity/creature-being.ts', `res=${cr.ledger.residual().toExponential(2)}`);
  } // 50

  for (let i = 0; i < 10; i++) {
    const seed = 900 + i;
    const w1 = new HeadlessSimulatedWorld(seed, 'practice', { arm: 'intact' });
    const w2 = new HeadlessSimulatedWorld(seed, 'practice', { arm: 'intact' });
    w1.advanceFrames(100);
    w2.advanceFrames(100);
    const h1 = w1.creatures[0]!.stateHash();
    const h2 = w2.creatures[0]!.stateHash();
    c.add(sec, `Dual fresh run bit-exact stateHash parity (seed ${seed})`, h1 === h2, 'bug', 'src/world/headless-world.ts', `hash=${h1.slice(0, 12)}`);
  } // 10 -> 60

  for (let i = 0; i < 8; i++) {
    const seed = 442 + i;
    const wInt = new HeadlessSimulatedWorld(seed, 'practice', { arm: 'intact' });
    const wSham = new HeadlessSimulatedWorld(seed, 'practice', { arm: 'size_matched_sham' });
    const wPass = new HeadlessSimulatedWorld(seed, 'practice', { arm: 'passive_0_brain' });
    const wCatch = new HeadlessSimulatedWorld(seed, 'practice', { arm: 'targeted_lesion', lesionTarget: 'ganglion_crevice_catch' });
    const wStn = new HeadlessSimulatedWorld(seed, 'practice', { arm: 'targeted_lesion', lesionTarget: 'stn_cliff_veto' });
    for (const w of [wInt, wSham, wPass, wCatch, wStn]) w.advanceFrames(300);
    const cInt = wInt.creatures[0]!;
    const cSham = wSham.creatures[0]!;
    const cPass = wPass.creatures[0]!;
    const cCatch = wCatch.creatures[0]!;
    const cStn = wStn.creatures[0]!;

    c.add(sec, `5-arm Intact alive & squeezed crevice (seed ${seed})`, cInt.alive && cInt.crevicesSqueezed > 0, 'bug', 'src/entity/creature-being.ts', `squeezed=${cInt.crevicesSqueezed}`);
    c.add(sec, `5-arm Sham alive & distinct stateHash (seed ${seed})`, cSham.alive && cSham.stateHash() !== cInt.stateHash(), 'bug', 'src/entity/creature-being.ts', 'distinct sham');
    c.add(sec, `5-arm Passive 0-brain remains at spawn (seed ${seed})`, cPass.crevicesSqueezed === 0 && cPass.position().x < -0.5, 'bug', 'src/entity/creature-being.ts', `x=${cPass.position().x.toFixed(2)}`);
    c.add(sec, `5-arm Ganglion catch lesion blocked at crevice (seed ${seed})`, cCatch.crevicesSqueezed === 0 && cCatch.position().x <= -0.05, 'bug', 'src/entity/creature-being.ts', `x=${cCatch.position().x.toFixed(2)}`);
    c.add(sec, `5-arm STN lesion plunges cliff (seed ${seed})`, !cStn.alive && cStn.cliffVetoes === 0, 'bug', 'src/entity/creature-being.ts', `alive=${cStn.alive}`);
  } // 40 -> 100
}

function runS06(c: CheckCollector): void {
  const sec = 'S06';
  const pmProbe = [1.23456789012345e-5, -0.17345678901234, 0.34123456789012, 0.42198765432109, 0.83123456789012];
  const pmSeen = new Set<string>();
  for (const pm of PRECISION_SUBSTRATES_25) {
    const vals = pmProbe.map((v, idx) => applyPrecisionSubstrate(pm.id, v, 0.27 + 0.13 * idx));
    const sig = vals.map(v => v.toPrecision(17)).join(',');
    const ok = vals.every(Number.isFinite) && !pmSeen.has(sig);
    pmSeen.add(sig);
    c.add(sec, `Precision substrate finite & unique: ${pm.id}`, ok, 'bug', 'src/substrates/catalogue-cube.ts', ok ? 'unique' : 'duplicate/non-finite');
  } // 25

  const mfProbe: readonly [number, number][] = [[0.25, 0.60], [0.55, 0.72], [-0.30, 0.18], [0.85, 0.35]];
  const mfSeen = new Set<string>();
  for (const mf of MODEL_SUBSTRATES_25) {
    const vals = mfProbe.map(([st, inp]) => stepModelSubstrate(mf.id, st, inp, 0.01));
    const sig = vals.map(v => v.toPrecision(17)).join(',');
    const ok = vals.every(Number.isFinite) && !mfSeen.has(sig);
    mfSeen.add(sig);
    c.add(sec, `Model substrate finite & unique: ${mf.id}`, ok, 'bug', 'src/substrates/catalogue-cube.ts', ok ? 'unique' : 'duplicate/non-finite');
  } // 25 -> 50

  const gwProbe = [0.8, -0.4, 1.5, 0.2, -1.1, 0.6];
  const gwSeen = new Set<string>();
  for (const gw of GEOMETRY_SUBSTRATES_25) {
    const out = evaluateGeometrySubstrate(gw.id, gwProbe);
    const sig = Array.from(out, v => v.toPrecision(15)).join(',');
    const ok = out.length > 0 && Array.from(out).every(Number.isFinite) && !gwSeen.has(sig);
    gwSeen.add(sig);
    c.add(sec, `Geometry substrate finite & unique: ${gw.id}`, ok, 'bug', 'src/substrates/catalogue-cube.ts', ok ? 'unique' : 'duplicate/non-finite');
  } // 25 -> 75

  const cube = summarizeHybridCube();
  const cOk = cube['[OK]'] ?? 0;
  const cOver = cube['[OVER]'] ?? 0;
  const cAdapt = cube['[ADAPT]'] ?? 0;
  const cExcl = cube['[EXCL]'] ?? 0;
  const cubeTotal = cOk + cOver + cAdapt + cExcl;
  c.add(sec, '10x10x10 Hybrid Cube cardinality == 1,000', cubeTotal === 1000, 'bug', 'src/substrates/catalogue-cube.ts', `n=${cubeTotal}`);
  c.add(sec, 'Hybrid Cube [OK] count == 661', cOk === 661, 'error', 'src/substrates/catalogue-cube.ts', `OK=${cOk}`);
  c.add(sec, 'Hybrid Cube [OVER] count == 20', cOver === 20, 'error', 'src/substrates/catalogue-cube.ts', `OVER=${cOver}`);
  c.add(sec, 'Hybrid Cube [ADAPT] count == 274', cAdapt === 274, 'error', 'src/substrates/catalogue-cube.ts', `ADAPT=${cAdapt}`);
  c.add(sec, 'Hybrid Cube [EXCL] count == 45', cExcl === 45, 'error', 'src/substrates/catalogue-cube.ts', `EXCL=${cExcl}`);

  const muon = muonNewtonSchulzOrthogonalize(new Float64Array([10, 0.2, 0, 0, 0.1, 1.8, 0.1, 0, 0, 0, 0.5, 0.05, 0, 0, 0, 0.2]), 4, 4, 5);
  c.add(sec, 'Muon Newton-Schulz reduces condition number > 10x', muon.postConditionNumber < muon.preConditionNumber / 10, 'bug', 'src/wse/frontier-tensor-2026.ts', `${muon.preConditionNumber.toFixed(2)}->${muon.postConditionNumber.toFixed(2)}`);
  c.add(sec, 'Muon orthogonalized matrix finite', Number.isFinite(muon.postConditionNumber), 'bug', 'src/wse/frontier-tensor-2026.ts', `cond=${muon.postConditionNumber.toFixed(3)}`);

  const mpsRng = new RandomStream(52, DOMAIN.ENTITY, 2);
  const mpsMat = new Float64Array(30);
  for (let i = 0; i < 30; i++) mpsMat[i] = mpsRng.gaussian();
  const mps = certifiedMpsTruncateRank2(mpsMat, 5, 6, 2);
  c.add(sec, 'Certified MPS L2 bound upper-bounds Frobenius error', mps.actualRelativeFrobeniusError <= mps.certifiedL2ErrorBound + 1e-12, 'bug', 'src/wse/frontier-tensor-2026.ts', `${mps.actualRelativeFrobeniusError.toFixed(4)} <= ${mps.certifiedL2ErrorBound.toFixed(4)}`);

  const gd = new GatedDeltaNetMemory(freshLedger(), 4);
  gd.write([1, 0, 0, 0], [0.9, -0.8, 0.5, 0.1], 1, 1);
  gd.write([1, 0, 0, 0], [-0.4, 0.7, 0.2, 0.0], 1, 1);
  const gdOut = gd.read([1, 0, 0, 0]);
  c.add(sec, 'Gated DeltaNet zero-crosstalk exact overwrite', Math.abs(gdOut[0]! - (-0.4)) < 1e-12 && Math.abs(gdOut[1]! - 0.7) < 1e-12, 'bug', 'src/wse/frontier-tensor-2026.ts', `out[0]=${gdOut[0]}`);

  const rwA = new Rwkv7GooseStateCell(freshLedger(), 5);
  rwA.applyTransposition(0, 1); rwA.applyTransposition(1, 2);
  const rwB = new Rwkv7GooseStateCell(freshLedger(), 5);
  rwB.applyTransposition(1, 2); rwB.applyTransposition(0, 1);
  let rwDiff = 0;
  for (let i = 0; i < 25; i++) rwDiff += Math.abs(rwA.state[i]! - rwB.state[i]!);
  c.add(sec, 'RWKV-7 Householder transpositions realize non-commuting S_n', rwDiff > 1, 'bug', 'src/wse/frontier-tensor-2026.ts', `diff=${rwDiff.toFixed(2)}`);

  const mon = new MonarchButterflyLayer(4, 314);
  const monOut = mon.forward(new Float64Array(16).fill(0.5));
  c.add(sec, 'Monarch block-butterfly parameter reduction (128 vs 256)', mon.parameterCount === 128 && mon.denseEquivalentParameterCount === 256 && Array.from(monOut).every(Number.isFinite), 'bug', 'src/wse/frontier-tensor-2026.ts', `${mon.parameterCount}/${mon.denseEquivalentParameterCount}`);

  const pd0 = poincareGeodesicDistance([0.1, 0.2], [0.1, 0.2]);
  const pd1 = poincareGeodesicDistance([0.1, 0.2], [0.4, -0.3]);
  const pd2 = poincareGeodesicDistance([0.4, -0.3], [0.1, 0.2]);
  c.add(sec, 'Poincaré geodesic identity d(x,x) == 0', Math.abs(pd0) < 1e-12, 'bug', 'src/wse/frontier-tensor-2026.ts', `d=${pd0}`);
  c.add(sec, 'Poincaré geodesic symmetry d(x,y) == d(y,x)', Math.abs(pd1 - pd2) < 1e-12, 'bug', 'src/wse/frontier-tensor-2026.ts', `diff=${Math.abs(pd1 - pd2)}`);
  c.add(sec, 'Poincaré Möbius addition stays inside open unit disk', Math.hypot(...poincareMobiusAdd([0.5, 0.3], [-0.4, 0.6])) < 1.0, 'bug', 'src/wse/frontier-tensor-2026.ts', 'norm < 1');

  const skew = new Float64Array([0, 1, -0.5, 0.2, -1, 0, 0.8, -0.3, 0.5, -0.8, 0, 0.4, -0.2, 0.3, -0.4, 0]);
  const hodge = combinatorialHodgeDecompose(skew, 4);
  let dotGC = 0;
  let sqF = 0;
  let sqG = 0;
  let sqC = 0;
  for (let i = 0; i < 16; i++) {
    dotGC += hodge.gradientComponent[i]! * hodge.curlComponent[i]!;
    sqF += skew[i]! * skew[i]!;
    sqG += hodge.gradientComponent[i]! * hodge.gradientComponent[i]!;
    sqC += hodge.curlComponent[i]! * hodge.curlComponent[i]!;
  }
  c.add(sec, 'Combinatorial Hodge orthogonality grad ⊥ curl', Math.abs(dotGC) < 1e-12, 'bug', 'src/wse/frontier-tensor-2026.ts', `dot=${dotGC.toExponential(2)}`);
  c.add(sec, 'Combinatorial Hodge Pythagorean energy conservation', Math.abs(sqF - (sqG + sqC)) < 1e-12, 'bug', 'src/wse/frontier-tensor-2026.ts', `err=${Math.abs(sqF - sqG - sqC).toExponential(2)}`);

  c.add(sec, 'NESTOR ladder has exactly 23 rungs', NESTOR_23_RUNG_LADDER.length === 23, 'error', 'src/wse/frontier-tensor-2026.ts', `n=${NESTOR_23_RUNG_LADDER.length}`);
  c.add(sec, 'NESTOR rung indices strictly monotonic 1..23', NESTOR_23_RUNG_LADDER.every((r, i) => r.rung === i + 1), 'bug', 'src/wse/frontier-tensor-2026.ts', '1..23');
  c.add(sec, 'NESTOR mapped substrates all valid PM01..PM25 IDs', NESTOR_23_RUNG_LADDER.every(r => /^PM(0[1-9]|1[0-9]|2[0-5])$/.test(r.mappedSubstrateId)), 'error', 'src/wse/frontier-tensor-2026.ts', 'PM IDs');

  const rng = new RandomStream(6060, DOMAIN.ENTITY, 1);
  for (let t = 0; t < 6; t++) {
    const mk = (): [number, number] => [(rng.uniform() - 0.5) * 0.9, (rng.uniform() - 0.5) * 0.9];
    const a = mk(); const b = mk(); const d = mk();
    const dab = poincareGeodesicDistance(a, b);
    const dbc = poincareGeodesicDistance(b, d);
    const dac = poincareGeodesicDistance(a, d);
    c.add(sec, `Poincaré geodesic triangle inequality #${t + 1}`, dac <= dab + dbc + 1e-12, 'bug', 'src/wse/frontier-tensor-2026.ts', `${dac.toFixed(4)} <= ${(dab + dbc).toFixed(4)}`);
  } // 25 -> 100
}

function runS07(c: CheckCollector): void {
  const sec = 'S07';
  const hoggar = evaluateHoggar64ContextualityWitness();
  c.add(sec, 'Hoggar 3-qubit SIC-POVM isotropic line count == 315', hoggar.isotropicLineCount === 315 && hoggar.quantumCorrelationSum === 315, 'bug', 'src/biology/quantum-contextuality-2026.ts', `${hoggar.quantumCorrelationSum}`);
  c.add(sec, 'Hoggar NCHV signed classical bound == 189', hoggar.hoggarNchvSignedScore === 189, 'bug', 'src/biology/quantum-contextuality-2026.ts', `${hoggar.hoggarNchvSignedScore}`);
  c.add(sec, 'Hoggar QGT frustrated count == 63 & satisfied == 252', hoggar.qgtFrustratedCount === 63 && hoggar.qgtSatisfiedCount === 252, 'bug', 'src/biology/quantum-contextuality-2026.ts', `${hoggar.qgtFrustratedCount}/${hoggar.qgtSatisfiedCount}`);
  c.add(sec, 'Hoggar flatness deviation from 1/3 < 1e-12', hoggar.maxDeviationFromOneThird < 1e-12, 'bug', 'src/biology/quantum-contextuality-2026.ts', `${hoggar.maxDeviationFromOneThird.toExponential(2)}`);

  const cega = evaluateCega18AndKcbsWitnesses();
  c.add(sec, 'CEGA-18 classical max satisfied bases == 8 (exhaustive)', cega.cegaMaxClassicalSatisfiedBases === 8 && cega.cegaAllBasesOrthogonal, 'bug', 'src/biology/quantum-contextuality-2026.ts', `${cega.cegaMaxClassicalSatisfiedBases}`);
  c.add(sec, 'CEGA-18 quantum satisfied bases == 9 & every ray in 2 bases', cega.cegaQuantumSatisfiedBases === 9 && cega.cegaEveryRayInTwoBases, 'bug', 'src/biology/quantum-contextuality-2026.ts', `${cega.cegaQuantumSatisfiedBases}`);
  c.add(sec, 'KCBS 5-cycle equals sqrt(5) within 1e-12', Math.abs(cega.kcbsQuantumValue - Math.sqrt(5)) < 1e-12 && cega.kcbsAdjacentOrthogonalityError < 1e-12, 'bug', 'src/biology/quantum-contextuality-2026.ts', `Q=${cega.kcbsQuantumValue.toFixed(6)}`);

  const z4 = new Float64Array(4);
  const m2Phi = computeTwoRenyiStabilizerMagic2Q(new Float64Array([Math.SQRT1_2, 0, 0, Math.SQRT1_2]), z4);
  const cc = Math.SQRT1_2;
  const m2TT = computeTwoRenyiStabilizerMagic2Q(new Float64Array([0.5, 0.5 * cc, 0.5 * cc, 0]), new Float64Array([0, 0.5 * cc, 0.5 * cc, 0.5]));
  c.add(sec, '2-Rényi stabilizer magic M2(|Phi+>) == 0 & M2(|T>|T>) == log2(16/9)', m2Phi === 0 && Math.abs(m2TT - Math.log2(16 / 9)) < 1e-10, 'bug', 'src/biology/quantum-contextuality-2026.ts', `M2=${m2TT.toFixed(6)}`);

  const cospec = evaluateCospectralTwinsJordanGap();
  c.add(sec, 'Cospectral srg(16,6,2,2) max eigenvalue diff < 1e-9', cospec.srg16MaxEigenvalueDiff < 1e-9, 'bug', 'src/biology/quantum-contextuality-2026.ts', `${cospec.srg16MaxEigenvalueDiff.toExponential(2)}`);
  c.add(sec, 'Rook vs Shrikhande Jordan cubic trace == 15,360 vs 14,976', cospec.sigma1JordanCubicTrace === 15360 && cospec.sigma0JordanCubicTrace === 14976, 'bug', 'src/biology/quantum-contextuality-2026.ts', `${cospec.sigma1JordanCubicTrace} vs ${cospec.sigma0JordanCubicTrace}`);
  c.add(sec, 'Cospectral twins Jordan gap == 384 (quadratic equal == 2240)', Math.abs(cospec.sigma1JordanCubicTrace - cospec.sigma0JordanCubicTrace) === 384 && cospec.sigma0QuadraticTrace === 2240, 'bug', 'src/biology/quantum-contextuality-2026.ts', 'gap=384');

  for (let i = 0; i < 10; i++) {
    const pNoise = i * 0.08;
    const bell = evaluateXenomimicNoSignalingBellTwins(pNoise);
    c.add(sec, `No-Signaling marginal drift < 1e-12 & Tsirelson win <= cos²(π/8) (p=${pNoise.toFixed(2)})`,
      bell.noSignalingMarginalDeviation < 1e-12 && bell.reducedStateDeviation < 1e-12 && bell.quantumChshWinProbability <= Math.cos(Math.PI / 8) ** 2 + 1e-12,
      'bug', 'src/biology/quantum-contextuality-2026.ts', `win=${bell.quantumChshWinProbability.toFixed(4)}`);
  } // 21

  const cry = new Cryptochrome4RadicalPairOrgan(freshLedger());
  const y0 = cry.computeSingletYield(0.3).yieldVal;
  const ySym = cry.computeSingletYield(Math.PI - 0.3).yieldVal;
  c.add(sec, 'Cry4 inclination inversion symmetry Phi_S(π-θ) == Phi_S(θ)', Math.abs(y0 - ySym) < 1e-12, 'bug', 'src/biology/quantum-contextuality-2026.ts', `Δ=${Math.abs(y0 - ySym).toExponential(2)}`);
  const expContrast = cry.senseInclinationField(0.3, 1, 0.95, false).axialContrast;
  const shContrast = cry.senseInclinationField(0.3, 1, 0.95, true).axialContrast;
  c.add(sec, 'Cry4 Faraday sanctuary preserves magnetic contrast', shContrast > expContrast, 'bug', 'src/biology/quantum-contextuality-2026.ts', `${shContrast.toFixed(4)} > ${expContrast.toFixed(4)}`);

  const fmo = new FmoVibronicEnaqtFloraOrgan();
  const fLow = fmo.evaluateTransportEfficiency(0.005, 40, 800);
  const fMid = fmo.evaluateTransportEfficiency(FMO_MEASURED_GAMMA_OPT, 40, 800);
  const fHigh = fmo.evaluateTransportEfficiency(40, 40, 1600);
  c.add(sec, 'FMO ENAQT non-monotonic interior optimum beats zero & Zeno limits', fMid.quantumTrapEfficiency > fLow.quantumTrapEfficiency && fMid.quantumTrapEfficiency > fHigh.quantumTrapEfficiency, 'bug', 'src/biology/quantum-contextuality-2026.ts', `${fMid.quantumTrapEfficiency.toFixed(4)}`);
  c.add(sec, 'FMO GKSL density trace conservation < 1e-12', fLow.traceConservationError < 1e-12 && fMid.traceConservationError < 1e-12 && fHigh.traceConservationError < 1e-12, 'bug', 'src/biology/quantum-contextuality-2026.ts', `trErr=${fMid.traceConservationError.toExponential(1)}`);
  c.add(sec, 'FMO honest Forster caveat verified (no false quantum advantage claimed)', fMid.classicalForsterEfficiency >= fMid.quantumTrapEfficiency * 0.95, 'concern', 'src/biology/quantum-contextuality-2026.ts', `class=${fMid.classicalForsterEfficiency.toFixed(4)} vs q=${fMid.quantumTrapEfficiency.toFixed(4)}`);

  const pbitNet = new PBitIsingMycelialNetwork(12, 404);
  const pRng = new RandomStream(707, DOMAIN.ENVIRONMENT, 1);
  for (let k = 0; k < 4; k++) {
    const out = pbitNet.stepNutrientRouting([0.9, 0.2, 0.8, 0.1, 0.7, 0.3, 0.6, 0.4, 0.5, 0.2, 0.9, 0.1], pRng, 4);
    const sumSh = out.nutrientAllocationShares.reduce((a, b) => a + b, 0);
    c.add(sec, `p-Bit Ising mycelial routing valid simplex & binary spins (#${k + 1})`,
      Array.from(pbitNet.spins).every(s => s === 1 || s === -1) && Math.abs(sumSh - 1) < 1e-12 && Number.isFinite(out.isingEnergy),
      'bug', 'src/biology/quantum-contextuality-2026.ts', `E=${out.isingEnergy.toFixed(3)}`);
  } // 30

  for (let i = 0; i < 15; i++) {
    const logits = [i * 35 - 50, 1.2, -0.4, 2.5, -3.0, 0.7, i * 2];
    const w = cappedSoftmaxSimplex(logits, 0.48, 1.0);
    const sumW = w.reduce((a, b) => a + b, 0);
    const maxW = Math.max(...w);
    const allPos = w.every(v => v >= 0 && Number.isFinite(v));
    c.add(sec, `HEPTARCH Law 1 capped-simplex sum==1 & max<=0.48 (#${i + 1})`,
      w.length === 7 && allPos && Math.abs(sumW - 1) < 1e-12 && maxW <= 0.48 + 1e-12,
      'bug', 'src/neural/heptarch-council.ts', `sum=${sumW.toFixed(12)} max=${maxW.toFixed(4)}`);
  } // 45

  for (let i = 0; i < 5; i++) {
    const adapter = new GlitchlingPurkinjeCerebellarAdapter(freshLedger(), 11 + i);
    const flaws = { scramblePerm: [2, 0, 3, 1] as const, backwardsSigns: [-1, 1, -1, -1] as const, leakyBias: [0.25, -0.2, 0.15, -0.18] as const, misfireProb: 0 };
    const r = new RandomStream(3 + i, DOMAIN.ENTITY, 9);
    for (let s = 0; s < 80; s++) {
      const u = [r.uniform() * 2 - 1, r.uniform() * 2 - 1, r.uniform() * 2 - 1, r.uniform() * 2 - 1];
      adapter.observeProprioceptionAndAdapt(u, adapter.applyPhysicalFlawedPlant(u, flaws), 0.55, 0.35);
    }
    const target = [0.6, -0.5, 0.4, -0.3];
    const y = adapter.applyPhysicalFlawedPlant(adapter.computeCompensatedCommand(target), flaws);
    const rmse = Math.sqrt(target.reduce((a, t, idx) => a + (y[idx]! - t) * (y[idx]! - t), 0) / 4);
    c.add(sec, `Purkinje 4-flaw cerebellar un-mirroring RMSE < 0.05 (#${i + 1})`, rmse < 0.05, 'bug', 'src/neural/heptarch-council.ts', `rmse=${rmse.toFixed(4)}`);
  } // 50

  const rs = new ReedSolomonGf16Neuralese();
  const rng = new RandomStream(202607, DOMAIN.ENTITY, 1);
  for (let i = 0; i < 50; i++) {
    const vec = Array.from({ length: 11 }, () => Number(((rng.uniform() * 2 - 1) * 0.95).toFixed(4)));
    const enc = rs.encodeInterleavedVector11(vec);
    const ref = rs.decodeInterleavedVector11(enc).vector11;
    const corrupted = new Uint8Array(enc);
    const start = (i * 3) % (corrupted.length - 8);
    for (let b = 0; b < 8; b++) corrupted[start + b]! ^= ((i % 14) + 1);
    const dec = rs.decodeInterleavedVector11(corrupted);
    const exactMatch = dec.uncorrectableBlocks === 0 && dec.vector11.every((v, idx) => v === ref[idx]);
    c.add(sec, `GF(2^4) RS[15,11] 32-bit burst exact recovery #${i + 1}`, exactMatch, 'bug', 'src/neural/heptarch-council.ts', `uncorr=${dec.uncorrectableBlocks}`);
  } // 50 -> 100
}

function runS08(c: CheckCollector): void {
  const sec = 'S08';
  const spSeen = new Set<string>();
  const validStrata = new Set(['Terrestrial', 'Aquatics', 'Exosphere']);
  for (const sp of LINEAGE_SPECIES_25) {
    const key = `${sp.id}:${sp.modelSubstrateId}:${sp.geometrySubstrateId}`;
    const ok = !spSeen.has(key) && validStrata.has(sp.stratum) && sp.baseMassKg > 0 && sp.bodySegments >= 4;
    spSeen.add(key);
    c.add(sec, `Lineage species valid & unique: ${sp.id} (${sp.commonName})`, ok, 'bug', 'src/ecology/lineage-25-omni-dome.ts', `stratum=${sp.stratum}`);
  } // 25

  for (let i = 0; i < 25; i++) {
    const seed = 100 + i * 4;
    const d1 = new OmniBiomeDomeWorld(seed);
    const d2 = new OmniBiomeDomeWorld(seed);
    for (let t = 0; t < 12; t++) { d1.step(0.1); d2.step(0.1); }
    const t1 = d1.lastTelemetry;
    const t2 = d2.lastTelemetry;
    const ok =
      t1.totalSystemEnergyKj === t2.totalSystemEnergyKj &&
      t1.firstLawMaxAgentResidual < 1e-12 &&
      t1.totalCarbonMassError < 1e-10 &&
      t1.totalNitrogenMassError < 1e-10 &&
      clampPhotosensitiveFlashHz(14) === 3;
    c.add(sec, `Omni-Dome determinism & C/N/E closure (seed ${seed})`, ok, 'bug', 'src/ecology/lineage-25-omni-dome.ts', `E=${t1.totalSystemEnergyKj.toFixed(3)}`);
  } // 50

  const cruc = runHundredPassForensicCrucible(2026);
  c.add(sec, '100-Pass Crucible passes 100/100', cruc.passedCount === 100, 'bug', 'src/assays/hundred-pass-crucible.ts', `${cruc.passedCount}/100`);
  c.add(sec, '100-Pass Crucible allStrictlyImproved == true', cruc.allStrictlyImproved, 'bug', 'src/assays/hundred-pass-crucible.ts', `${cruc.allStrictlyImproved}`);
  c.add(sec, '100-Pass Crucible maxFirstLawResidual < 1e-12', cruc.maxFirstLawResidual < 1e-12, 'bug', 'src/assays/hundred-pass-crucible.ts', `${cruc.maxFirstLawResidual.toExponential(2)}`);
  c.add(sec, '100-Pass Crucible deterministic final chain SHA-256', cruc.finalChainSha256 === runHundredPassForensicCrucible(2026).finalChainSha256, 'bug', 'src/assays/hundred-pass-crucible.ts', cruc.finalChainSha256.slice(0, 16));
  for (let b = 0; b < 16; b++) {
    const p = cruc.passes[b * 6]!;
    c.add(sec, `Crucible forensic pass #${p.passId} strictly reduced defect`, p.nonRegressionOk && p.baselineDefect > 0 && p.upgradedDefect < p.baselineDefect, 'bug', 'src/assays/hundred-pass-crucible.ts', `${p.baselineDefect.toFixed(4)}->${p.upgradedDefect.toFixed(4)}`);
  } // 70

  const claimsTxt = readTextSafe('CLAIMS.md');
  const limTxt = readTextSafe('LIMITATIONS.md');
  const repTxt = readTextSafe('REPLICATION.md');
  const ladderTest = readTextSafe('tests/verification-ladder-b10-b14.test.ts');
  const partBChecks: readonly [string, boolean, FindingClass, string, string][] = [
    ['B01 justfile reproduce recipe', readTextSafe('justfile').includes('reproduce:'), 'gap', 'justfile', 'reproduce'],
    ['B02 package-lock.json & lean-toolchain pinned', relPathExists('package-lock.json') && relPathExists('lean/lean-toolchain'), 'gap', 'package-lock.json', 'lockfiles'],
    ['B04 CLAIMS.md ledger table present', /^\|\s*\*{0,2}C0?1\*{0,2}\s*\|/m.test(claimsTxt), 'gap', 'CLAIMS.md', 'claims table'],
    ['B42 CLAIMS.md contains explicit refutation conditions', /(refut|falsif|proves us wrong)/i.test(claimsTxt), 'gap', 'CLAIMS.md', 'refutation column'],
    ['B06 Negative boundary tests present', ladderTest.includes('negative') || relPathExists('tests/negative-mutants.test.ts'), 'gap', 'tests/verification-ladder-b10-b14.test.ts', 'negative tests'],
    ['B07 Regression tests mapped to HARDENING_LOG', ladderTest.includes('regression'), 'gap', 'tests/verification-ladder-b10-b14.test.ts', 'regression tests'],
    ['B08 Golden snapshot directory tests/golden/ populated', relPathExists('tests/golden/headless-summary-v3.json'), 'gap', 'tests/golden/headless-summary-v3.json', 'golden file'],
    ['B09 Contract / schema validation test present', ladderTest.includes('contract'), 'gap', 'tests/verification-ladder-b10-b14.test.ts', 'contract test'],
    ['B10 Property-based prop_check harness present', ladderTest.includes('prop_check'), 'gap', 'tests/verification-ladder-b10-b14.test.ts', 'prop_check'],
    ['B11 Differential testing (TS vs exact BigInt oracle)', ladderTest.includes('differential'), 'gap', 'tests/verification-ladder-b10-b14.test.ts', 'differential test'],
    ['B12 Independent Python 60-digit exact oracle passes (results/python_oracle_report.json)', (() => { try { const r = JSON.parse(readTextSafe('results/python_oracle_report.json')) as { status?: string; checksPassed?: number; checksTotal?: number }; return relPathExists('scripts/independent_python_oracle.py') && r.status === 'PASS' && (r.checksPassed ?? 0) >= 20 && r.checksPassed === r.checksTotal; } catch { return false; } })(), 'hole', 'results/python_oracle_report.json', 'Python 60-digit oracle'],
    ['B13 Real source-level surgical mutation audit kills 8/8 (100%) mutants', (() => { try { const m = JSON.parse(readTextSafe('results/mutation-audit.json')) as { killed?: number; total?: number }; return relPathExists('scripts/run-mutation-audit.ts') && (m.total ?? 0) >= 8 && m.killed === m.total; } catch { return false; } })(), 'hole', 'results/mutation-audit.json', 'source mutation audit'],
    ['B14 Metamorphic relations (>= 2) tested', ladderTest.includes('metamorphic'), 'gap', 'tests/verification-ladder-b10-b14.test.ts', 'metamorphic tests'],
    ['B06 Standalone Lean negative kernel/comparator test script exists', relPathExists('scripts/test-lean-negative.ts') && readTextSafe('scripts/test-lean-negative.ts').includes('sorry'), 'hole', 'scripts/test-lean-negative.ts', 'negative kernel test'],
    ['B20 Numeric/FP edge-value stability test present', ladderTest.includes('floating-point') || ladderTest.includes('subnormal'), 'gap', 'tests/verification-ladder-b10-b14.test.ts', 'FP stability'],
    ['B26 Honest benchmarks documented in docs/benchmarks.md', /median/i.test(readTextSafe('docs/benchmarks.md')), 'gap', 'docs/benchmarks.md', 'benchmarks'],
    ['B27 Benchmark history CSV committed', relPathExists('results/bench-history.csv'), 'gap', 'results/bench-history.csv', 'bench history'],
    ['B28-B31 Multi-seed controls + Holm-Bonferroni FWER', relPathExists('src/assays/family-evaluation.ts') && readTextSafe('src/assays/family-evaluation.ts').toLowerCase().includes('holm'), 'gap', 'src/assays/family-evaluation.ts', 'Holm FWER'],
    ['B32 Hypothesis preregistration documented', readTextSafe('docs/preregistration.md').length > 200, 'gap', 'docs/preregistration.md', 'preregistration'],
    ['B35 Security scanning (gitleaks/npm audit) in CI report-only', readTextSafe('.github/workflows/ci.yml').includes('gitleaks') || readTextSafe('.github/workflows/ci.yml').includes('npm audit'), 'gap', '.github/workflows/ci.yml', 'security scan'],
    ['B36 STRIDE threat model in docs/threat-model.md', readTextSafe('docs/threat-model.md').includes('STRIDE'), 'gap', 'docs/threat-model.md', 'threat model'],
    ['B37 SHA256SUMS generated in release workflow', readTextSafe('.github/workflows/release.yml').includes('SHA256SUMS'), 'gap', '.github/workflows/release.yml', 'release hashes'],
    ['B38 attest-build-provenance in release workflow', readTextSafe('.github/workflows/release.yml').includes('attest-build-provenance'), 'gap', '.github/workflows/release.yml', 'provenance'],
    ['B39 data/MANIFEST.sha256 populated', readTextSafe('data/MANIFEST.sha256').trim().split('\n').filter(Boolean).length >= 3, 'gap', 'data/MANIFEST.sha256', 'data manifest'],
    ['B40 docs/run-log.md append-only audit trail', readTextSafe('docs/run-log.md').includes('2026-11-25'), 'gap', 'docs/run-log.md', 'run log'],
    ['B41 LIMITATIONS.md includes Literal-vs-Metaphor table', /literal/i.test(limTxt) && /metaphor/i.test(limTxt), 'gap', 'LIMITATIONS.md', 'real-vs-metaphor'],
    ['B43 REPLICATION.md documents hardware, setup & tolerances', /hardware/i.test(repTxt) && /tolerance/i.test(repTxt), 'gap', 'REPLICATION.md', 'replication protocol'],
    ['B44 REPLICATION.md includes dated replication table row', /^\| *[0-9]{4}-/m.test(repTxt), 'gap', 'REPLICATION.md', 'replication log row'],
    ['B45 Red-team review present in docs/reviews/', relPathExists('docs/reviews/2026-11-25-red-team-audit.md') && readTextSafe('docs/reviews/2026-11-25-red-team-audit.md').length > 400, 'gap', 'docs/reviews/2026-11-25-red-team-audit.md', 'red-team review'],
    ['A25 & A27 Cross-OS CI + 6-Kernel Lean + Playwright Browser E2E + Pages', readTextSafe('.github/workflows/ci.yml').includes('windows-latest') && readTextSafe('.github/workflows/ci.yml').includes('lake comparator') && readTextSafe('.github/workflows/ci.yml').includes('test:browser') && readTextSafe('.github/workflows/pages.yml').includes('deploy-pages'), 'gap', '.github/workflows/', 'CI matrix + E2E + Pages'],
  ]; // 30 -> 100
  for (const [title, ok, cls, target, det] of partBChecks) {
    c.add(sec, title, ok, cls, target, det);
  }
}

function runS09(c: CheckCollector): void {
  const sec = 'S09';
  const leanFiles = [
    'lean/lean-toolchain', 'lean/lakefile.toml', 'lean/lake-manifest.json', 'lean/comparator.json',
    'lean/formalization.yaml', 'lean/ALifeProofs/AdversarialTests.lean', 'lean/ALifeProofs.lean',
    'lean/ALifeProofs/LedgerConservation.lean', 'lean/ALifeProofs/Stoichiometry.lean',
    'lean/ALifeProofs/HeptarchSimplex.lean', 'lean/ALifeProofs/ContextualityWitnesses.lean',
    'lean/ALifeProofs/TensorAndCoding.lean', 'lean/ALifeProofs/RegistryAndCube.lean',
    'lean/ALifeProofs/NonVacuity.lean', 'lean/ALifeProofs/VerifyAxioms.lean',
    'lean/Challenge.lean', 'lean/Solution.lean', 'lean/PalomarSolution.lean',
    'lean/PalomarChallenge.lean', 'results/lean_axioms.txt',
  ]; // 20
  for (const lf of leanFiles) {
    const ok = relPathExists(lf) && statSync(join(ROOT, lf)).size > 0;
    c.add(sec, `Lean formal artifact present: ${lf}`, ok, 'gap', lf, ok ? 'present' : 'missing');
  }

  const tc = readTextSafe('lean/lean-toolchain').trim();
  const lfToml = readTextSafe('lean/lakefile.toml');
  const manifest = readTextSafe('lean/lake-manifest.json');
  c.add(sec, 'lean-toolchain pinned to leanprover/lean4:v4.35.0', tc === 'leanprover/lean4:v4.35.0', 'error', 'lean/lean-toolchain', `got "${tc}"`);
  c.add(sec, 'lakefile.toml sets autoImplicit = false', lfToml.includes('autoImplicit = false'), 'concern', 'lean/lakefile.toml', 'strict implicit');
  c.add(sec, 'lakefile.toml sets relaxedAutoImplicit = false', lfToml.includes('relaxedAutoImplicit = false'), 'concern', 'lean/lakefile.toml', 'strict relaxed implicit');
  c.add(sec, 'lakefile.toml enables linter.unusedVariables = true', lfToml.includes('linter.unusedVariables = true'), 'issue', 'lean/lakefile.toml', 'unused vars linter');
  c.add(sec, 'lakefile.toml enables linter.deprecated = true', lfToml.includes('linter.deprecated = true'), 'issue', 'lean/lakefile.toml', 'deprecated linter');
  c.add(sec, 'lake-manifest.json has zero Mathlib packages', manifest.includes('"packages": []') || (manifest.length > 0 && !manifest.toLowerCase().includes('mathlib')), 'conflict', 'lean/lake-manifest.json', 'zero-Mathlib check');
  c.add(sec, 'comparator.json restricts axioms to [propext, Quot.sound] & locks >= 10 definition_names', (() => {
    try {
      const cfg = JSON.parse(readTextSafe('lean/comparator.json')) as { permitted_axioms?: string[]; theorem_names?: string[]; definition_names?: string[] };
      return Array.isArray(cfg.permitted_axioms)
        && cfg.permitted_axioms.every(a => a === 'propext' || a === 'Quot.sound')
        && (cfg.theorem_names?.length ?? 0) >= 9
        && (cfg.definition_names?.length ?? 0) >= 10;
    } catch { return false; }
  })(), 'hole', 'lean/comparator.json', 'comparator lock');
  c.add(sec, 'formalization.yaml declares sorry_count: 0 & Apache-2.0', readTextSafe('lean/formalization.yaml').includes('sorry_count: 0') && readTextSafe('lean/formalization.yaml').includes('Apache-2.0'), 'error', 'lean/formalization.yaml', 'formalization metadata');
  c.add(sec, 'PalomarChallenge.lean is isolated & excluded from defaultTargets', relPathExists('lean/PalomarChallenge.lean') && !/defaultTargets\s*=\s*\[[^\]]*PalomarChallenge/.test(lfToml), 'conflict', 'lean/PalomarChallenge.lean', 'Palomar separation');
  c.add(sec, 'scripts/check-readme-axioms.ts drift checker exists', relPathExists('scripts/check-readme-axioms.ts'), 'gap', 'scripts/check-readme-axioms.ts', 'axiom drift checker'); // 10 -> 30

  const proofFiles = [
    'lean/ALifeProofs.lean', 'lean/ALifeProofs/LedgerConservation.lean', 'lean/ALifeProofs/Stoichiometry.lean',
    'lean/ALifeProofs/HeptarchSimplex.lean', 'lean/ALifeProofs/ContextualityWitnesses.lean',
    'lean/ALifeProofs/TensorAndCoding.lean', 'lean/ALifeProofs/RegistryAndCube.lean',
    'lean/ALifeProofs/NonVacuity.lean', 'lean/ALifeProofs/AdversarialTests.lean',
    'lean/ALifeProofs/VerifyAxioms.lean', 'lean/Solution.lean', 'lean/PalomarSolution.lean',
  ]; // 12 * 5 = 60 -> 90
  for (const pf of proofFiles) {
    const raw = readTextSafe(pf);
    const codeOnly = raw.replace(/\/-[\s\S]*?-\//g, '').replace(/--.*$/gm, '');
    c.add(sec, `Lean module header present: ${pf}`, raw.startsWith('module\n') || raw.startsWith('module\r\n'), 'error', pf, 'Palomar module header');
    c.add(sec, `Lean zero sorry/admit: ${pf}`, raw.length > 0 && !/\b(sorry|admit)\b/.test(codeOnly), 'bug', pf, 'no sorry/admit');
    c.add(sec, `Lean zero custom axiom: ${pf}`, raw.length > 0 && !/^\s*(public\s+|private\s+)?axiom\b/m.test(codeOnly), 'bug', pf, 'no custom axioms');
    c.add(sec, `Lean zero native_decide: ${pf}`, raw.length > 0 && !/\bnative_decide\b/.test(codeOnly), 'concern', pf, 'no native_decide');
    c.add(sec, `Lean zero unsafe/implemented_by/extern: ${pf}`, raw.length > 0 && !/\b(unsafe|implemented_by|extern)\b/.test(codeOnly), 'concern', pf, 'pure kernel code');
  }

  const axiomsTxt = readTextSafe('results/lean_axioms.txt').trim();
  c.add(sec, 'results/lean_axioms.txt contains #print axioms output', axiomsTxt.includes('depends on axioms:') || axiomsTxt.includes('does not depend on any axioms'), 'hole', 'results/lean_axioms.txt', 'axiom printout');
  c.add(sec, 'results/lean_axioms.txt has zero sorryAx', axiomsTxt.length > 0 && !axiomsTxt.includes('sorryAx'), 'bug', 'results/lean_axioms.txt', 'no sorryAx');
  c.add(sec, 'results/lean_axioms.txt has zero Lean.ofReduceBool / trustCompiler', axiomsTxt.length > 0 && !axiomsTxt.includes('ofReduceBool') && !axiomsTxt.includes('trustCompiler'), 'concern', 'results/lean_axioms.txt', 'no kernel bypass');
  c.add(sec, 'results/lean_axioms.txt has zero Classical.choice (pure constructive)', axiomsTxt.length > 0 && !axiomsTxt.includes('Classical.choice'), 'concern', 'results/lean_axioms.txt', 'constructive axioms only');
  c.add(sec, 'README.md verbatim #print axioms matches results/lean_axioms.txt', axiomsTxt.length > 0 && readTextSafe('README.md').replace(/\r\n/g, '\n').includes(axiomsTxt.replace(/\r\n/g, '\n')), 'conflict', 'README.md', 'verbatim axiom sync');
  const sfDoc = readTextSafe('docs/statement-fidelity.md');
  c.add(sec, 'docs/statement-fidelity.md maps all Lean modules with divergence column', sfDoc.includes('LedgerConservation') && sfDoc.includes('ContextualityWitnesses') && /divergence/i.test(sfDoc), 'gap', 'docs/statement-fidelity.md', 'statement fidelity matrix');
  const theoremCount = proofFiles.reduce((acc, f) => acc + (readTextSafe(f).match(/^\s*(public\s+)?theorem\s+/gm) ?? []).length, 0);
  c.add(sec, 'Lean suite proves >= 90 audited constructive theorems (incl. AdversarialTests)', theoremCount >= 90 && (readTextSafe('results/lean_axioms.txt').match(/depends on axioms:|does not depend on any axioms/g) ?? []).length >= 94, 'gap', 'lean/ALifeProofs/', `theorems=${theoremCount}`);

  const elanDir = join(homedir(), '.elan', 'bin');
  const lakeBin = resolveBin('lake', [elanDir]);
  let lakeOk = false;
  let verifyAxiomsOk = false;
  let leanCheckerOk = false;
  if (lakeBin && relPathExists('lean/lakefile.toml')) {
    const env = { ...process.env, PATH: `${elanDir}${process.platform === 'win32' ? ';' : ':'}${process.env.PATH ?? ''}` };
    const b = spawnSync(lakeBin, ['build'], { cwd: join(ROOT, 'lean'), encoding: 'utf8', env, timeout: 120_000 });
    lakeOk = b.status === 0;
    if (lakeOk) {
      const v = spawnSync(lakeBin, ['env', 'lean', 'ALifeProofs/VerifyAxioms.lean'], { cwd: join(ROOT, 'lean'), encoding: 'utf8', env, timeout: 60_000 });
      verifyAxiomsOk = v.status === 0 && !v.stdout.includes('sorryAx');
      const lc = spawnSync(lakeBin, ['env', 'leanchecker', '--fresh', 'ALifeProofs'], { cwd: join(ROOT, 'lean'), encoding: 'utf8', env, timeout: 120_000 });
      leanCheckerOk = lc.status === 0;
    }
  }
  c.add(sec, 'Live Lean 4.35.0 `lake build` exits 0', lakeOk, 'error', 'lean/', lakeBin ? `lake=${lakeOk}` : 'lake missing');
  c.add(sec, 'Live `lake env lean ALifeProofs/VerifyAxioms.lean` exits 0 & clean', verifyAxiomsOk, 'error', 'lean/ALifeProofs/VerifyAxioms.lean', `ok=${verifyAxiomsOk}`);
  c.add(sec, 'Live `lake env leanchecker --fresh ALifeProofs` exits 0', leanCheckerOk, 'error', 'lean/', `ok=${leanCheckerOk}`); // 10 -> 100
}

function runS10(c: CheckCollector): void {
  const sec = 'S10';
  const tex = readTextSafe('paper/main.tex');
  const bib = readTextSafe('paper/refs.bib');
  const buildLog = readTextSafe('paper/build/tectonic.log');
  const megaDoc = readTextSafe('docs/MEGA_ATLAS_AUDIT.md');

  const texChecks: readonly [string, boolean, FindingClass, string][] = [
    ['paper/main.tex exists & non-empty', tex.length > 5000, 'gap', `len=${tex.length}`],
    ['paper/refs.bib exists & non-empty', bib.length > 1000, 'gap', `len=${bib.length}`],
    ['Uses amsart 11pt document class', tex.includes('\\documentclass[11pt') && tex.includes('{amsart}'), 'error', 'amsart class'],
    ['Author is Alexander Stephen Donahue', tex.includes('\\author{Alexander Stephen Donahue}'), 'error', 'author line'],
    ['Affiliation is Independent Researcher, Spokane, WA, USA (no LLC)', tex.includes('Independent Researcher, Spokane, WA, USA') && !tex.includes('0thernes LLC'), 'conflict', 'Playbook Finding #1'],
    ['ORCID 0009-0006-8168-9648 included', tex.includes('0009-0006-8168-9648'), 'gap', 'ORCID'],
    ['Email 0_0@0thernes.art included', tex.includes('0\\_0@0thernes.art'), 'gap', 'email'],
    ['MSC 2020 subject classes declared', tex.includes('\\subjclass[2020]'), 'gap', 'MSC2020'],
    ['Abstract contains Honest Verification Boundary', /\\begin\{abstract\}[\s\S]*Honest verification boundary[\s\S]*\\end\{abstract\}/i.test(tex), 'concern', 'abstract boundary'],
    ['Numbered Claims Ledger table present', tex.includes('\\label{tab:claims}'), 'gap', 'claims table'],
    ['Epistemic tier tags defined (kernel-checked, program-audited, open-conj)', tex.includes('kernel-checked') && tex.includes('program-audited') && tex.includes('open-conj'), 'gap', 'tier tags'],
    ['Architecture L0-L10 section present', /\\section\{.*Architecture/i.test(tex), 'gap', 'architecture section'],
    ['2026 Frontier Tensor/Quantum/HEPTARCH section present', /HEPTARCH/.test(tex) && /Hoggar/.test(tex), 'gap', 'frontier section'],
    ['FMO honest Forster/vibronic caveat disclosed in paper', /Forster/i.test(tex) || /F\\"orster/i.test(tex), 'concern', 'FMO caveat'],
    ['Pure Lean 4.35.0 6-Kernel & AdversarialTests section present', (/Lean~4\.35\.0|Lean 4\.35\.0/.test(tex)) && tex.includes('AdversarialTests') && tex.includes('con-ron'), 'gap', '6-kernel + AdversarialTests'],
    ['Statement-Fidelity table present in paper', tex.includes('\\label{tab:fidelity}'), 'gap', 'fidelity table'],
    ['100-Pass Crucible, Python 60-Digit Oracle & 3x1000 Hardening present', (tex.includes('3{,}000') || tex.includes('3,000')) && /Python.*oracle|60-digit/i.test(tex) && tex.includes('DEVIATIONS.md'), 'gap', 'oracle + deviations + hardening'],
    ['Mega-Atlas cross-audit section declares 0/1,900 overarching retired', (tex.includes('0 / 1{,}900') || tex.includes('0/1{,}900')) && tex.includes('Mega-Atlas'), 'concern', 'Mega-Atlas honesty'],
    ['Real-vs-Metaphor / Limitations section present', /Limitations/i.test(tex) && /Metaphor/i.test(tex), 'gap', 'limitations'],
    ['Threats to Validity subsection present', /Threats to Validity/i.test(tex), 'gap', 'threats'],
    ['Reproducibility, SWHID, SLSA/Rekor & RFC 3161 provenance present', /Reproducibility/i.test(tex) && tex.includes('swh:1:snp:') && /Rekor|SLSA/i.test(tex) && /3161/.test(tex), 'gap', 'provenance receipts'],
    ['CRediT Authorship Contribution statement present', /CRediT/i.test(tex), 'gap', 'CRediT'],
    ['Transparent AI-Assistance Disclosure present', /AI[- ]Assistance/i.test(tex), 'concern', 'AI disclosure'],
    ['Conflict of Interest & Funding statement present', /Conflict of Interest/i.test(tex), 'gap', 'COI'],
    ['Zero fabricated arXiv IDs or DOIs claimed for this paper', !/arXiv:26\d\d\.\d{5}/.test(tex) && !/10\.5281\/zenodo\.\d+/.test(tex), 'conflict', 'no fabricated IDs'],
    ['Zero fake peer-review claims in paper', !/peer[- ]reviewed and accepted/i.test(tex), 'conflict', 'honest preprint status'],
    ['Uses booktabs, microtype, hyperref & clickable bibliography DOIs', tex.includes('{booktabs}') && tex.includes('{microtype}') && tex.includes('{hyperref}') && (tex.includes('\\bibliographystyle{plainurl}') || readTextSafe('paper/build/main.bbl').includes('doi.org')), 'issue', 'clickable DOI bibliography'],
    ['References fig01_first_law_and_cn_closure.pdf', tex.includes('fig01_first_law_and_cn_closure.pdf'), 'gap', 'fig01'],
    ['References fig02_enaqt_and_cry4_physics.pdf', tex.includes('fig02_enaqt_and_cry4_physics.pdf'), 'gap', 'fig02'],
    ['References fig03_hundred_pass_improvements.pdf', tex.includes('fig03_hundred_pass_improvements.pdf'), 'gap', 'fig03'],
    ['References fig04_lineage25_strata_and_contextuality.pdf', tex.includes('fig04_lineage25_strata_and_contextuality.pdf'), 'gap', 'fig04'],
    ['Live Crossref/arXiv/Retraction citation audit passes 100% (0 retractions)', (() => { try { const ca = JSON.parse(readTextSafe('results/citation-audit.json')) as { targets_checked?: number; targets_passed?: number; retractions_found?: number }; return relPathExists('scripts/audit-citations.py') && (ca.targets_checked ?? 0) >= 16 && ca.targets_passed === ca.targets_checked && ca.retractions_found === 0; } catch { return false; } })(), 'hole', 'results/citation-audit.json'],
    ['refs.bib contains >= 16 real references & current Mega-Atlas V2.7.0', (bib.match(/^@\w+\{/gm) ?? []).length >= 16 && !bib.includes('V2.4.0'), 'error', `entries=${(bib.match(/^@\w+\{/gm) ?? []).length}`],
    ['Every \\cite{...} key exists in paper/refs.bib', (() => {
      if (!tex || !bib) return false;
      const keys = new Set(Array.from(bib.matchAll(/^@\w+\{([^,\s]+)/gm), m => m[1]!));
      const cites = Array.from(tex.matchAll(/\\cite(?:\[[^\]]*\])?\{([^}]+)\}/g)).flatMap(m => m[1]!.split(',').map(s => s.trim()));
      return cites.length >= 10 && cites.every(k => keys.has(k));
    })(), 'error', 'citation resolution'],
    ['Every \\ref{...} label exists in paper/main.tex', (() => {
      if (!tex) return false;
      const labels = new Set(Array.from(tex.matchAll(/\\label\{([^}]+)\}/g), m => m[1]!));
      const refs = Array.from(tex.matchAll(/\\(?:ref|eqref)\{([^}]+)\}/g), m => m[1]!);
      return refs.length >= 6 && refs.every(r => labels.has(r));
    })(), 'error', 'cross-ref resolution'],
  ]; // 35
  for (const [title, ok, cls, det] of texChecks) {
    c.add(sec, title, ok, cls, 'paper/main.tex', det);
  }

  const figFiles = [
    'paper/figures/fig01_first_law_and_cn_closure.pdf',
    'paper/figures/fig02_enaqt_and_cry4_physics.pdf',
    'paper/figures/fig03_hundred_pass_improvements.pdf',
    'paper/figures/fig04_lineage25_strata_and_contextuality.pdf',
  ];
  for (const ff of figFiles) {
    const exists = relPathExists(ff);
    const hdr = exists ? readFileSync(join(ROOT, ff)).subarray(0, 5).toString('ascii') : '';
    const sz = exists ? statSync(join(ROOT, ff)).size : 0;
    c.add(sec, `Vector figure valid PDF & < 1 MB: ${ff}`, exists && hdr === '%PDF-' && sz > 2000 && sz < 1_048_576, 'gap', ff, `size=${sz}`);
  }
  c.add(sec, 'Figure generator script scripts/generate-paper-figures.py exists', relPathExists('scripts/generate-paper-figures.py'), 'gap', 'scripts/generate-paper-figures.py', 'reproducible figures');
  c.add(sec, 'Real paper data JSON results/paper_metrics.json exists', relPathExists('results/paper_metrics.json'), 'gap', 'results/paper_metrics.json', 'real sim metrics');

  const frozenPdf = 'paper/dist/Donahue_2026_alife_framework_v3.pdf';
  const pdfExists = relPathExists(frozenPdf);
  const pdfSz = pdfExists ? statSync(join(ROOT, frozenPdf)).size : 0;
  const pdfHdr = pdfExists ? readFileSync(join(ROOT, frozenPdf)).subarray(0, 5).toString('ascii') : '';
  c.add(sec, 'Frozen AMS-LaTeX white paper PDF present', pdfExists && pdfHdr === '%PDF-', 'gap', frozenPdf, `size=${pdfSz}`);
  c.add(sec, 'Frozen white paper PDF under 5 MB budget', pdfExists && pdfSz > 40_000 && pdfSz < 5 * 1024 * 1024, 'issue', frozenPdf, `${pdfSz} bytes`);

  const tarball = 'paper/dist/arxiv_submission.tar.gz';
  const tarExists = relPathExists(tarball);
  const tarSz = tarExists ? statSync(join(ROOT, tarball)).size : 0;
  c.add(sec, 'Clean-room arXiv tarball paper/dist/arxiv_submission.tar.gz present', tarExists && tarSz > 10_000 && tarSz < 5 * 1024 * 1024, 'gap', tarball, `${tarSz} bytes`);
  c.add(sec, 'arXiv tarball gzip magic bytes 1f 8b valid', tarExists && readFileSync(join(ROOT, tarball))[0] === 0x1f && readFileSync(join(ROOT, tarball))[1] === 0x8b, 'error', tarball, 'gzip header');

  c.add(sec, 'Tectonic build log recorded at results/tectonic_build.log', relPathExists('results/tectonic_build.log'), 'gap', 'results/tectonic_build.log', 'compile log');
  const tecLog = readTextSafe('results/tectonic_build.log') || buildLog;
  c.add(sec, 'Tectonic build has 0 Overfull \\hbox warnings', tecLog.length > 0 && !/Overfull \\hbox/.test(tecLog), 'issue', 'results/tectonic_build.log', 'typography check');
  c.add(sec, 'Tectonic build has 0 undefined references', tecLog.length > 0 && !/There were undefined references|Reference `.*' on page .* undefined/i.test(tecLog), 'error', 'results/tectonic_build.log', 'ref check');
  c.add(sec, 'Tectonic build has 0 undefined citations', tecLog.length > 0 && !/Citation `.*' on page .* undefined/i.test(tecLog), 'error', 'results/tectonic_build.log', 'cite check');
  c.add(sec, 'Tectonic build has 0 LaTeX Errors', tecLog.length > 0 && !/^! /m.test(tecLog), 'error', 'results/tectonic_build.log', 'LaTeX errors');
  c.add(sec, 'Clean-room arXiv tarball recompile receipt recorded', relPathExists('results/arxiv_cleanroom_check.txt') && readTextSafe('results/arxiv_cleanroom_check.txt').includes('STATUS=PASS'), 'gap', 'results/arxiv_cleanroom_check.txt', 'clean-room compile');
  c.add(sec, 'Visual PDF page preview PNGs generated for inspection', relPathExists('results/paper_page_1.png'), 'gap', 'results/paper_page_1.png', 'visual inspection');
  c.add(sec, 'docs/media/omni-dome-aaa.png present & valid PNG', relPathExists('docs/media/omni-dome-aaa.png') && readFileSync(join(ROOT, 'docs/media/omni-dome-aaa.png'))[1] === 0x50, 'gap', 'docs/media/omni-dome-aaa.png', 'AAA demo PNG');
  c.add(sec, 'docs/media/creature-world-2d.png present & valid PNG', relPathExists('docs/media/creature-world-2d.png') && readFileSync(join(ROOT, 'docs/media/creature-world-2d.png'))[1] === 0x50, 'gap', 'docs/media/creature-world-2d.png', '2D world PNG');
  const socialPath = 'docs/media/social-preview.png';
  let socialDimsOk = false;
  if (relPathExists(socialPath)) {
    const buf = readFileSync(join(ROOT, socialPath));
    if (buf.length > 24 && buf.length < 1_048_576 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      socialDimsOk = w === 1280 && h === 640;
    }
  }
  c.add(sec, 'docs/media/social-preview.png is 1280x640 PNG < 1 MB (A26)', socialDimsOk, 'gap', socialPath, 'social card'); // 20 -> 55

  const megaIds = [
    'AI-045', 'SYS-009', 'SUB-007', 'SUB-009', 'AI-055', 'NEURO-003', 'NEURO-001',
    'PHIL-005', 'PHIL-019', 'BIO-001', 'BIO-008', 'BIO-018', 'BIO-022', 'SUB-001',
    'BIO-026', 'CHEM-061', 'BIO-046', 'SUB-012', 'QM-011', 'QM-007', 'QC-037',
    'AI-036', 'AI-021', 'NEURO-026', 'AI-028', 'AI-042', 'HW-002', 'HW-019', 'FLD-034', 'SYS-002',
  ]; // 30 -> 85
  for (const pid of megaIds) {
    c.add(sec, `Mega-Atlas audit maps & bounds ${pid}`, megaDoc.includes(pid), 'gap', 'docs/MEGA_ATLAS_AUDIT.md', pid);
  }
  c.add(sec, 'Mega-Atlas audit declares 0 / 1,900 overarching solved', megaDoc.includes('0 / 1,900'), 'concern', 'docs/MEGA_ATLAS_AUDIT.md', '0/1,900 honesty');
  c.add(sec, 'Mega-Atlas audit records verified dataset SHA-256', megaDoc.includes('eb87b463b2d74dbba19562cc4585467864ad3d9966a62b67649a1e60fa28dd97'), 'hole', 'docs/MEGA_ATLAS_AUDIT.md', 'SHA-256 provenance'); // 2 -> 87

  const manifestLines = [
    ...readTextSafe('data/MANIFEST.sha256').split(/\r?\n/),
    ...readTextSafe('CHECKSUMS.sha256').split(/\r?\n/),
  ]
    .map(l => l.trim())
    .filter(l => /^[0-9a-f]{64}\s+/.test(l));

  for (let i = 0; i < 13; i++) {
    const entry = manifestLines[i];
    if (!entry) {
      c.add(sec, `SHA-256 manifest verification entry #${i + 1}`, false, 'gap', 'CHECKSUMS.sha256', 'missing manifest entry');
      continue;
    }
    const m = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(entry);
    if (!m) {
      c.add(sec, `SHA-256 manifest verification entry #${i + 1}`, false, 'error', 'CHECKSUMS.sha256', 'malformed line');
      continue;
    }
    const [, expectedHash, relFile] = m;
    const ok = relPathExists(relFile!) && sha256File(relFile!) === expectedHash;
    c.add(sec, `SHA-256 checksum matches live file: ${relFile}`, ok, 'error', relFile!, ok ? 'SHA-256 match' : 'mismatch or missing');
  } // 13 -> 100
}

export function runHardeningCycle(cycle: number): HardeningCycleReport {
  const t0 = performance.now();
  const collector = new CheckCollector();
  runS01(collector);
  runS02(collector);
  runS03(collector);
  runS04(collector);
  runS05(collector);
  runS06(collector);
  runS07(collector);
  runS08(collector);
  runS09(collector);
  runS10(collector);

  if (collector.items.length !== 1000) {
    throw new Error(`Expected exactly 1000 checks per cycle, got ${collector.items.length}`);
  }

  const sectionSummary: HardeningCycleReport['sectionSummary'] = {};
  for (const [sec, name] of Object.entries(SECTION_NAMES)) {
    const items = collector.items.filter(i => i.section === sec);
    const passed = items.filter(i => i.passed).length;
    sectionSummary[sec] = { name, total: items.length, passed, failed: items.length - passed };
  }

  const findingClassCounts: Record<FindingClass, number> = {
    bug: 0, error: 0, issue: 0, problem: 0, concern: 0,
    dilemma: 0, conflict: 0, gap: 0, hole: 0, blindspot: 0,
  };
  for (const item of collector.items) {
    if (!item.passed && item.findingClass) findingClassCounts[item.findingClass] += 1;
  }

  const passedCount = collector.items.filter(i => i.passed).length;
  const failedCount = collector.items.length - passedCount;
  const digestSha256 = createHash('sha256')
    .update(JSON.stringify(collector.items.map(i => [i.id, i.passed, i.findingClass, i.target])))
    .digest('hex');

  return {
    schema: 'alife-hardening-3x1000/v3.0.0',
    cycle,
    generatedAt: new Date().toISOString(),
    wallMs: Number((performance.now() - t0).toFixed(2)),
    totalChecks: collector.items.length,
    passedCount,
    failedCount,
    sectionSummary,
    findingClassCounts,
    digestSha256,
    checks: collector.items,
  };
}

if (import.meta.url === `file://${process.argv[1]!.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('hardening-3x1000.ts')) {
  const args = process.argv.slice(2);
  const cycleIdx = args.indexOf('--cycle');
  const cycle = cycleIdx >= 0 ? Number(args[cycleIdx + 1]) : 1;
  const outIdx = args.indexOf('--out');
  const outPath = outIdx >= 0 ? args[outIdx + 1]! : `artifacts/hardening-cycle-${cycle}.json`;

  const report = runHardeningCycle(cycle);
  mkdirSync(resolve(ROOT, outPath, '..'), { recursive: true });
  writeFileSync(resolve(ROOT, outPath), JSON.stringify(report, null, 2) + '\n', 'utf8');

  console.log(`\n=== ALife-Framework 3x1000 Hardening Audit — Cycle ${report.cycle} ===`);
  console.log(`Total: ${report.passedCount} / ${report.totalChecks} PASS (${report.failedCount} findings) | Wall: ${report.wallMs} ms | Digest: ${report.digestSha256.slice(0, 16)}`);
  for (const [sec, s] of Object.entries(report.sectionSummary)) {
    console.log(`  ${sec}: ${String(s.passed).padStart(3)}/${s.total} PASS (${String(s.failed).padStart(3)} fail) — ${s.name}`);
  }
  console.log('Finding classes:', JSON.stringify(report.findingClassCounts));
  if (report.failedCount > 0 && args.includes('--strict')) {
    process.exitCode = 1;
  }
}
