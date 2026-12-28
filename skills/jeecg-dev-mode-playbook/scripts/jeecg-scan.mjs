#!/usr/bin/env node
// jeecg-scan.mjs — 只读、无依赖的 Jeecg 模块体检（启发式，不是编译/测试替代品）
// 用法: node jeecg-scan.mjs <模块目录> [--json] [--max-files=4000] [--max-findings=120]
// 只读取 .java / .xml / pom.xml；不写入、不联网、不执行构建。
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
if (argv.includes('--help') || argv.includes('-h')) {
  console.log('用法: node jeecg-scan.mjs <模块目录> [--json] [--max-files=N] [--max-findings=N]');
  process.exit(0);
}
const jsonOut = argv.includes('--json');
const argNum = (name, def) => {
  const hit = argv.find(a => a.startsWith(name + '='));
  const n = hit ? Number(hit.slice(name.length + 1)) : def;
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : def;
};
const MAX_FILES = argNum('--max-files', 4000);
const MAX_FINDINGS = argNum('--max-findings', 120);
const rootArg = argv.find(a => !a.startsWith('-'));
const root = path.resolve(rootArg || '.');
if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error('目录不存在: ' + root);
  process.exit(2);
}

const SKIP_DIRS = new Set(['.git', '.idea', '.vscode', '.codegraph', 'target', 'build', 'out', 'node_modules', 'logs', 'tmp', 'dist']);
const files = [];
let truncated = false;
const stack = [root];
while (stack.length) {
  const dir = stack.pop();
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) stack.push(p);
    } else if (e.isFile()) {
      const lower = e.name.toLowerCase();
      if (lower.endsWith('.java') || lower.endsWith('.xml')) {
        if (files.length >= MAX_FILES) { truncated = true; continue; }
        files.push(p);
      }
    }
  }
}
const rel = p => path.relative(root, p).replace(/\\/g, '/');
const readText = p => { try { return fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''); } catch { return ''; } };
const norm = p => p.replace(/\\/g, '/');

function lineStartsOf(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return starts;
}
function lineAt(starts, index) {
  let lo = 0, hi = starts.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= index) lo = mid; else hi = mid - 1; }
  return lo + 1;
}
// 保留换行与字符长度，把注释与字符串/字符字面量内容抹成空格，便于正则不误报
function maskJava(src) {
  const chars = src.split('');
  const n = chars.length;
  const textBlocks = [];
  let i = 0;
  const blank = (a, b) => { for (let k = a; k < b; k++) if (chars[k] !== '\n' && chars[k] !== '\r') chars[k] = ' '; };
  while (i < n) {
    const c = chars[i], d = chars[i + 1];
    if (c === '/' && d === '/') {
      let j = i; while (j < n && chars[j] !== '\n') j++;
      blank(i, j); i = j; continue;
    }
    if (c === '/' && d === '*') {
      let j = i + 2; while (j < n && !(chars[j] === '*' && chars[j + 1] === '/')) j++;
      const end = Math.min(n, j + 2); blank(i, end); i = end; continue;
    }
    if (c === '"' && d === '"' && chars[i + 2] === '"') {
      const start = i; let j = i + 3;
      while (j < n && !(chars[j] === '"' && chars[j + 1] === '"' && chars[j + 2] === '"')) {
        if (chars[j] === '\\') j++;
        j++;
      }
      const end = Math.min(n, j + 3); textBlocks.push(start); blank(i, end); i = end; continue;
    }
    if (c === '"' || c === "'") {
      const q = c; let j = i + 1;
      while (j < n && chars[j] !== q) {
        if (chars[j] === '\\') j++;
        if (q === "'" && chars[j] === '\n') break;
        j++;
      }
      const end = Math.min(n, j + 1); blank(i, end); i = end; continue;
    }
    i++;
  }
  return { masked: chars.join(''), textBlocks };
}

const findings = [];
const seen = new Set();
function add(level, rule, relFile, line, message) {
  const key = relFile + '|' + rule + '|' + line + '|' + message;
  if (seen.has(key)) return;
  seen.add(key);
  findings.push({ level, rule, file: relFile, line, message });
}

const javaRecs = [];
const xmlMappers = [];
const poms = [];
const layers = {};

for (const file of files) {
  const name = path.basename(file);
  if (name.endsWith('.java')) {
    const raw = readText(file);
    if (!raw) continue;
    const { masked, textBlocks } = maskJava(raw);
    const starts = lineStartsOf(raw);
    const r = rel(file);
    const pkg = /\bpackage\s+([\w.]+)\s*;/.exec(masked)?.[1] || '';
    const base = name.slice(0, -5);
    const fqn = pkg ? pkg + '.' + base : base;
    const isInterface = new RegExp('\\binterface\\s+' + base + '\\b').test(masked);
    const role = base.endsWith('Controller') ? 'Controller'
      : base.endsWith('Mapper') ? 'Mapper'
      : (base.endsWith('ServiceImpl') || base.endsWith('Service')) ? 'Service'
      : (base.endsWith('ManagerImpl') || base.endsWith('Manager')) ? 'Manager'
      : /@TableName\b/.test(masked) ? 'Entity' : 'Other';
    layers[role] = (layers[role] || 0) + 1;
    const rec = { file, rel: r, raw, masked, name: base, fqn, pkg, role, isInterface, starts, methods: [] };
    javaRecs.push(rec);

    // ---- Java 9+ 语法/API 候选 ----
    for (const pos of textBlocks) add('candidate', 'JAVA9PLUS', r, lineAt(starts, pos), 'text block """（Java 15）');
    const patterns = [
      [/\brecord\s+[A-Za-z_$][\w$]*\s*\(/g, 'record 声明（Java 16）'],
      [/\bvar\s+[A-Za-z_$][\w$]*\s*=/g, 'var 局部类型推断（Java 10）'],
      [/\binstanceof\s+[A-Za-z_$][\w$.]*(?:\s*<[^;(){}]+>)?\s+[A-Za-z_$][\w$]*\b/g, 'instanceof 模式匹配（Java 16）'],
      [/\.toList\s*\(\s*\)/g, 'Stream.toList()（Java 16）'],
      [/\b(?:List|Set|Map)\.(?:of|copyOf)\s*\(/g, '集合工厂 of/copyOf（Java 9/10）'],
      [/\.isBlank\s*\(/g, 'String.isBlank()（Java 11）'],
      [/\.strip(?:Leading|Trailing)?\s*\(/g, 'String.strip()（Java 11）'],
      [/\.repeat\s*\(/g, 'String.repeat()（Java 11）'],
      [/\.formatted\s*\(/g, 'String.formatted()（Java 15）'],
      [/\bsealed\s+(?:class|interface)\b/g, 'sealed 类型（Java 17）'],
      [/\bcase\s+[^:;\n]+->/g, 'switch 箭头分支（Java 14）'],
    ];
    for (const [re, label] of patterns) {
      re.lastIndex = 0;
      for (const m of masked.matchAll(re)) add('candidate', 'JAVA9PLUS', r, lineAt(starts, m.index), label);
    }
    // ---- 鉴权豁免注解：仅提示核对 ----
    for (const m of masked.matchAll(/@IgnoreAuth\b/g)) add('info', 'IGNORE_AUTH', r, lineAt(starts, m.index), '@IgnoreAuth 匿名访问入口，请确认确实需要');

    // ---- Mapper 接口方法（只解析顶层抽象方法，即分号结尾）----
    if (role === 'Mapper' && isInterface) {
      // 等长替换：方法匹配的下标必须与 raw / masked 一一对齐
      const noAnn = masked.replace(/@[A-Za-z_$][\w$]*(?:\s*\([^()]*\))?/g, x => ' '.repeat(x.length));
      const mre = /(?:^|[\n;{}])\s*(?:(?:public|default|static|abstract)\s+)*(?:<[^{};]+>\s*)?[A-Za-z_$][\w$.]*(?:\s*<[^;{}()]*>)?(?:\s*\[\s*\])*\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)\)\s*(?:throws\s+[^{;]+)?;/g;
      for (const m of noAnn.matchAll(mre)) {
        const argsMasked = m[2];
        // 同一长度同一偏移：用 masked 中参数串的位置回到 raw 取 @Param
        const off = m[0].lastIndexOf(argsMasked);
        const idx = off >= 0 ? m.index + off : -1;
        const rawArgs = idx >= 0 ? raw.slice(idx, idx + argsMasked.length) : '';
        const params = [...rawArgs.matchAll(/@Param\s*\(\s*(?:value\s*=\s*)?"([^"]+)"/g)].map(x => x[1]);
        rec.methods.push({ name: m[1], params });
      }
    }
  } else if (name === 'pom.xml') {
    poms.push({ file, rel: rel(file), raw: readText(file) });
  } else if (name.endsWith('.xml')) {
    const raw = readText(file);
    if (!raw || !/<mapper\b/.test(raw)) continue;
    const r = rel(file);
    const starts = lineStartsOf(raw);
    const namespace = /<mapper\b[^>]*\bnamespace\s*=\s*["']([^"']+)["']/.exec(raw)?.[1] || '';
    const statements = [];
    const sre = /<(select|insert|update|delete)\b([^>]*)>([\s\S]*?)<\/\1\s*>/g;
    for (const m of raw.matchAll(sre)) {
      const id = /\bid\s*=\s*["']([^"']+)["']/.exec(m[2])?.[1] || '(无 id)';
      const body = m[3];
      const locals = new Set();
      for (const x of body.matchAll(/<bind\b[^>]*\bname\s*=\s*["']([^"']+)["']/g)) locals.add(x[1]);
      for (const x of body.matchAll(/<foreach\b[^>]*>/g)) {
        for (const a of x[0].matchAll(/\b(?:item|index)\s*=\s*["']([^"']+)["']/g)) locals.add(a[1]);
      }
      const refs = [];
      for (const x of body.matchAll(/[#$]\{\s*([A-Za-z_$][\w$]*)/g)) {
        refs.push({ sigil: x[0][0], name: x[1] });
      }
      statements.push({ tag: m[1], id, line: lineAt(starts, m.index), refs, locals });
    }
    xmlMappers.push({ rel: r, namespace, statements });
  }
}

// ---- Mapper XML 一致性 ----
const mapperByFqn = new Map(javaRecs.filter(j => j.role === 'Mapper').map(j => [j.fqn, j]));
for (const x of xmlMappers) {
  const iface = mapperByFqn.get(x.namespace);
  if (!iface) {
    add('info', 'XML_NAMESPACE', x.rel, 1, 'namespace "' + (x.namespace || '(缺失)') + '" 在本模块未找到同名 Mapper 接口（可能在其它模块；确认是否拼写错误）');
    continue;
  }
  const byName = new Map();
  for (const m of iface.methods) {
    if (!byName.has(m.name)) byName.set(m.name, []);
    byName.get(m.name).push(m);
  }
  for (const st of x.statements) {
    const methods = byName.get(st.id);
    if (!methods) {
      add('warn', 'XML_ID', x.rel, st.line, '<' + st.tag + ' id="' + st.id + '"> 在 ' + iface.name + ' 中未找到同名抽象方法');
      continue;
    }
    for (const ref of st.refs) {
      if (st.locals.has(ref.name) || ref.name === '_parameter' || ref.name === '_databaseId') continue;
      if (ref.sigil === '$') add('candidate', 'SQL_DOLLAR', x.rel, st.line, '<' + st.tag + ' id="' + st.id + '"> 使用 ${' + ref.name + '} 文本替换；确认来源可信或白名单');
      for (const m of methods) {
        if (m.params.length && !m.params.includes(ref.name)) {
          add('warn', 'PARAM_MISMATCH', x.rel, st.line, '<' + st.tag + ' id="' + st.id + '"> 引用 #/ ${' + ref.name + '}，但 ' + iface.name + '.' + m.name + ' 的 @Param 为 [' + m.params.join(', ') + ']');
        }
      }
    }
  }
}

// ---- Entity / @TableName / 删除字段候选 ----
const entities = [];
const entityBySimple = new Map();
const isDelName = n => /del_?flag/i.test(n) || /^(?:deleted|isDeleted|deleteFlag|isDel|removed|deletedAt|deletedTime)$/i.test(n);
for (const j of javaRecs.filter(j => /@TableName\b/.test(j.masked))) {
  const annotation = /@TableName\s*\(([^)]*)\)/.exec(j.raw)?.[1] || '';
  const table = /"([^"]+)"/.exec(annotation)?.[1] || '(未解析出表名)';
  const cm = /\bclass\s+([A-Za-z_$][\w$]*)(?:\s*<[^>]*>)?\s*(?:extends\s+([\w.]+))?/.exec(j.masked);
  const simple = cm?.[1] || j.name;
  const parent = cm?.[2] ? cm[2].split('.').pop() : null;
  const delFields = [];
  for (const m of j.masked.matchAll(/\bprivate\s+[\w$.<>\[\], ?]+\s+([A-Za-z_$][\w$]*)\s*(?:=[^;]*)?;/g)) {
    if (isDelName(m[1])) delFields.push(m[1]);
  }
  const logicFields = [];
  for (const m of j.masked.matchAll(/@TableLogic\b/g)) {
    const tail = j.masked.slice(m.index, m.index + 300);
    const fm = /\bprivate\s+[\w$.<>\[\], ?]+\s+([A-Za-z_$][\w$]*)/.exec(tail);
    if (fm && !logicFields.includes(fm[1])) logicFields.push(fm[1]);
  }
  const ent = { entity: simple, fqn: j.fqn, table, parent, file: j.rel, line: lineAt(j.starts, j.masked.indexOf('@TableName')), delFields, logicFields };
  entities.push(ent);
  entityBySimple.set(simple, ent);
}
for (const e of entities) {
  const chain = [];
  const inherited = new Set();
  const logicInherited = new Set();
  const unresolved = [];
  let cur = e.parent;
  const visited = new Set([e.entity]);
  while (cur) {
    if (visited.has(cur)) { unresolved.push(cur + '（循环继承）'); break; }
    visited.add(cur);
    const p = entityBySimple.get(cur);
    if (!p) {
      const common = new Set(['Object', 'Serializable', 'Model', 'BaseEntity', 'BaseModel']);
      unresolved.push(cur + (common.has(cur) ? '（框架/常见基类，需查其源码）' : '（未在本次扫描的 @TableName 类中找到）'));
      break;
    }
    chain.push(cur);
    p.delFields.forEach(f => inherited.add(f));
    p.logicFields.forEach(f => logicInherited.add(f));
    cur = p.parent;
  }
  e.chain = chain; e.unresolved = unresolved;
  e.allDel = [...new Set([...e.delFields, ...inherited])];
  e.allLogic = [...new Set([...e.logicFields, ...logicInherited])];
}

// ---- 版本线索 ----
const versions = new Set();
for (const p of poms) {
  for (const m of p.raw.matchAll(/<(java\.version|maven\.compiler\.(?:source|target|release)|spring-boot\.version|jeecg-boot\.version|mybatis-plus\.version)>\s*([^<]+?)\s*</g)) {
    versions.add(m[1] + ' = ' + m[2]);
  }
  const pm = /<parent>([\s\S]*?)<\/parent>/.exec(p.raw);
  if (pm) {
    const aid = /<artifactId>([^<]+)<\/artifactId>/.exec(pm[1])?.[1];
    const ver = /<version>([^<]+)<\/version>/.exec(pm[1])?.[1];
    if (aid && /jeecg|spring-boot/i.test(aid)) versions.add('parent ' + p.rel + ': ' + aid + ':' + (ver || '?'));
  }
  for (const m of p.raw.matchAll(/<dependency>([\s\S]*?)<\/dependency>/g)) {
    const b = m[1];
    const aid = /<artifactId>([^<]+)<\/artifactId>/.exec(b)?.[1];
    const ver = /<version>([^<]+)<\/version>/.exec(b)?.[1];
    if (aid && ver && /jeecg|spring-boot|mybatis-plus/i.test(aid) && versions.size < 40) versions.add(aid + ':' + ver);
  }
}

findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.rule.localeCompare(b.rule));
const result = {
  root,
  scanned: { java: javaRecs.length, xmlMappers: xmlMappers.length, poms: poms.length, truncated, maxFiles: MAX_FILES },
  layers,
  versions: [...versions],
  entities: entities.map(e => ({ entity: e.entity, table: e.table, file: e.file, extends: e.parent, inheritanceChain: e.chain, unresolvedSuperclasses: e.unresolved, delFieldsDeclared: e.delFields, tableLogicDeclared: e.logicFields, delFieldsIncludingScannedParents: e.allDel, tableLogicIncludingScannedParents: e.allLogic })),
  findings,
};

if (jsonOut) {
  console.log(JSON.stringify(result, null, 2));
  process.exit(0);
}

const out = [];
out.push('# Jeecg 模块只读体检（启发式）');
out.push('');
out.push('- 范围: `' + root + '`');
out.push('- 文件: Java ' + javaRecs.length + '，Mapper XML ' + xmlMappers.length + '，pom ' + poms.length + (truncated ? '（达到上限 ' + MAX_FILES + '，结果不完整）' : ''));
out.push('- 分层计数: ' + (Object.keys(layers).length ? Object.entries(layers).map(([k, v]) => k + ' ' + v).join(' / ') : '无'));
out.push('- 构建/版本线索: ' + (versions.size ? [...versions].join('；') : '未在 pom.xml 中发现常见版本属性'));
out.push('');
out.push('## Entity 与删除字段候选');
if (!entities.length) out.push('未发现带 `@TableName` 的类（本模块可能只有接口/XML）。');
for (const e of entities) {
  out.push('- `' + e.table + '` ← `' + e.entity + '`（' + e.file + '）');
  out.push('  - 本类删除相关字段(候选): ' + (e.delFields.length ? e.delFields.join(', ') : '无') + '；@TableLogic: ' + (e.logicFields.length ? e.logicFields.join(', ') : '无'));
  if (e.chain.length) out.push('  - 已扫描父类: ' + e.chain.join(' → ') + '；累计删除字段(候选): ' + (e.allDel.length ? e.allDel.join(', ') : '无') + '；累计 @TableLogic: ' + (e.allLogic.length ? e.allLogic.join(', ') : '无'));
  if (e.unresolved.length) out.push('  - 未解析继承: ' + e.unresolved.join(', ') + '（删除字段/语义必须另行核对）');
}
out.push('');
out.push('## 候选与问题（共 ' + findings.length + ' 条，显示前 ' + Math.min(findings.length, MAX_FINDINGS) + ' 条）');
if (!findings.length) out.push('未发现启发式候选。注意：这只表示未命中下列规则，不代表代码正确或安全。');
for (const f of findings.slice(0, MAX_FINDINGS)) {
  out.push('- [' + f.level + '] `' + f.file + ':' + f.line + '` ' + f.rule + ' — ' + f.message);
}
if (findings.length > MAX_FINDINGS) out.push('- … 其余 ' + (findings.length - MAX_FINDINGS) + ' 条请加 `--max-findings=N` 或 `--json` 查看');
out.push('');
out.push('> 声明: 本脚本只做文本级只读扫描，不解析继承自 jar 的字段、不执行编译/测试/SQL、不验证数据库 schema 与逻辑删除语义。warn 需回读源码；candidate/info 均可能为误报或需人工判断；无输出不代表安全。');
console.log(out.join('\n'));
