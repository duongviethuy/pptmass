// Chạy từ bất kỳ thư mục nào bằng Node.js và TypeScript của dự án.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import ts from 'typescript';

const bank = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(bank);
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
const check = process.argv.includes('--check');
const notes = new Map();
for (const line of read(path.join(bank, 'purposes.md')).split('\n')) {
  if (!line.startsWith('- `')) continue;
  const [, keys, text] = line.match(/^- `([^`]+)` — (.+)$/) ?? [];
  assert(text, `Sai định dạng: ${line}`);
  for (const key of keys.split(' ')) {
    assert(!notes.has(key), `Trùng: ${key}`);
    notes.set(key, text);
  }
}
const used = new Set(), missing = [], stale = [];
const intro = '> Sinh bằng `node memory-bank/index.mjs`. Không sửa trực tiếp. Vị trí tính từ 1.\n';
const catalog = ['# Danh mục hàm và module', intro, 'Mỗi dòng: vị trí · tên(tham số) · nhiệm vụ. `↳` là hàm cục bộ. Xem thêm [callback](callbacks.md) và [mô tả gốc](purposes.md).'];
const callbacks = ['# Callback và hàm ẩn danh', intro, 'Tra theo file và dòng:cột. Ngữ cảnh là hàm bao, sự kiện JSX hoặc lời gọi trực tiếp; không phải kết luận về tác dụng phụ.'];
const modules = ['# Bản đồ phụ thuộc nội bộ', intro, 'Các import/re-export tĩnh (kể cả type), tên export trực tiếp và dấu vân tay mã nguồn để phát hiện thay đổi ngay cả khi tên hàm giữ nguyên.'];
let named = 0, inline = 0, sql = 0, files = 0;
const clean = value => value.replace(/\s+/g, ' ').replaceAll('`', "'").slice(0, 110);
function describe(file, name, fallback) {
  for (const key of [`${file}:${name}`, name]) {
    if (notes.has(key)) { used.add(key); return notes.get(key); }
  }
  if (fallback) return fallback;
  missing.push(`${file}:${name}`);
  return '**Thiếu mô tả**';
}
const roles = new Map(Object.entries({
  map:'biến đổi từng phần tử', flatMap:'biến đổi rồi gộp kết quả', filter:'lọc phần tử',
  find:'tìm phần tử', findIndex:'tìm vị trí', some:'kiểm tra có phần tử thỏa mãn',
  every:'kiểm tra toàn bộ phần tử', reduce:'tích lũy kết quả', forEach:'xử lý từng phần tử',
  sort:'so sánh để sắp xếp', catch:'xử lý lỗi', then:'xử lý kết quả bất đồng bộ',
  finally:'hoàn tất xử lý', refine:'kiểm tra điều kiện dữ liệu', transform:'chuyển đổi dữ liệu',
  useMemo:'tính giá trị ghi nhớ', useEffect:'đồng bộ với bên ngoài', useLayoutEffect:'đồng bộ bố cục',
  useState:'khởi tạo trạng thái', setTimeout:'thực hiện sau độ trễ', setInterval:'thực hiện định kỳ',
  requestAnimationFrame:'cập nhật ở khung hình kế', Promise:'thực thi tác vụ bất đồng bộ',
  replace:'tính chuỗi thay thế', addEventListener:'xử lý sự kiện', from:'chuyển đổi phần tử',
}));
function context(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isJsxAttribute(p)) return `${p.parent.parent.tagName.getText()}.${p.name.getText()} · xử lý thuộc tính JSX`;
    if (ts.isCallExpression(p) || ts.isNewExpression(p)) {
      const method = p.expression.name?.getText() ?? clean(p.expression.getText());
      const target = ts.isVariableDeclaration(p.parent) ? `${clean(p.parent.name.getText())} = ` : '';
      const role = roles.get(method) ?? (/^set[A-Z]/.test(method) ? 'cập nhật theo trạng thái trước' : 'callback');
      return `${target}${method} · ${role}`;
    }
    if (ts.isReturnStatement(p)) return 'hàm trả về (thường để dọn hiệu ứng React)';
    if (ts.isVariableDeclaration(p)) return clean(p.name.getText());
    if (ts.isFunctionLike(p)) break;
  }
  return 'biểu thức';
}
function getName(node) {
  if (ts.isConstructorDeclaration(node)) return 'constructor';
  if (node.name) return node.name.getText();
  let p = node.parent;
  while (ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isSatisfiesExpression(p) ||
    (ts.isCallExpression(p) && /^(?:React\.)?(useCallback|memo|forwardRef|cache)$/.test(p.expression.getText()))) p = p.parent;
  if (ts.isVariableDeclaration(p) || ts.isPropertyAssignment(p)) return p.name.getText();
  if (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.EqualsToken) return p.left.getText();
  return '';
}
function scan(file, source) {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  assert.equal(sf.parseDiagnostics.length, 0, `Không phân tích được ${file}`);
  const imports = [], exports = [], rows = [], extras = [];
  for (const stmt of sf.statements) {
    if (stmt.moduleSpecifier && /^(@\/|\.)/.test(stmt.moduleSpecifier.text)) imports.push(stmt.moduleSpecifier.text);
    if (ts.isExportDeclaration(stmt)) exports.push(stmt.exportClause?.getText() ?? '*');
    if (!stmt.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    if (stmt.name) exports.push(stmt.name.getText());
    if (ts.isVariableStatement(stmt)) exports.push(...stmt.declarationList.declarations.map(d => d.name.getText()));
  }
  modules.push(`- Import: ${imports.join(', ') || '—'}`, `- Export: ${exports.join(', ') || '—'}`);
  function visit(node, owner = '') {
    if (ts.isFunctionLike(node) && node.body) {
      const name = getName(node);
      const {line, character} = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      const loc = `[${line+1}:${character+1}](../${encodeURI(file)}#L${line+1})`;
      if (name) {
        const args = node.parameters.map(p => clean(p.name.getText())).join(', ');
        const doc = node.jsDoc?.[0]?.comment;
        const purpose = describe(file, name, typeof doc === 'string' ? doc.replace(/\s+/g, ' ') : '');
        rows.push(`- ${loc} ${owner ? `↳ ${owner} → ` : ''}\`${clean(name)}(${args})\` — ${purpose}`);
        owner = name;
        named++;
      } else {
        const params = node.parameters.map(param => clean(param.name.getText())).join(', ');
        const call = ts.isCallExpression(node.body) ? ` → ${clean(node.body.expression.getText())}` : '';
        extras.push(`- ${loc} \`${owner || 'module'} → ${context(node)} (${params})${call}\``);
        inline++;
      }
    }
    ts.forEachChild(node, child => visit(child, owner));
  }
  visit(sf);
  catalog.push(`\n## ${file}\n`, ...(rows.length ? rows : ['Không có triển khai hàm có tên.']));
  if (extras.length) callbacks.push(`\n## ${file}\n`, ...extras);
}
const ignored = new Set(['node_modules','.git','.next','.cline','.clinerules','.agents','memory-bank','coverage','dist','build','out','public','.vercel']);
function walk(dir) {
  for (const entry of fs.readdirSync(path.join(root, dir), {withFileTypes:true}).sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
    const file = path.posix.join(dir, entry.name);
    if (entry.isDirectory() && !ignored.has(entry.name) && !entry.name.startsWith('.')) walk(file);
    if (!entry.isFile() || !/\.(?:[cm]?[jt]sx?|sql)$/.test(file) || file.endsWith('.d.ts') || entry.name.startsWith('.')) continue;
    const source = read(path.join(root,file));
    files++;
    modules.push(`\n## [${file}](../${encodeURI(file)}) · ${createHash('sha256').update(source).digest('hex').slice(0,12)}\n`);
    if (!file.endsWith('.sql')) { scan(file,source); continue; }
    catalog.push(`\n## ${file}\n`);
    for (const m of source.matchAll(/^\s*create\s+(?:or\s+replace\s+)?(function|table|trigger)\s+(?:if\s+not\s+exists\s+)?([\w.]+)/gim)) {
      const line = source.slice(0,m.index + m[0].search(/\S/)).split('\n').length;
      modules.push(`- ${m[1]}: ${m[2]}`);
      if (m[1].toLowerCase() !== 'function') continue;
      catalog.push(`- [${line}](../${encodeURI(file)}#L${line}) \`${m[2]}\` — ${describe(file,m[2])}`);
      sql++;
    }
  }
}
walk('');
assert(files && named && sql && inline, 'Thiếu nhóm nguồn');
const summary = `${files} tệp · ${named} hàm có tên · ${inline} hàm ẩn danh · ${sql} hàm SQL`;
catalog.splice(2,0,summary,'');
for (const [name, lines] of Object.entries({'functions.md':catalog,'callbacks.md':callbacks,'modules.md':modules})) {
  const file = path.join(bank,name), content = lines.join('\n')+'\n';
  if (fs.existsSync(file) && read(file) === content) continue;
  if (check) stale.push(name); else fs.writeFileSync(file,content);
}
const unused = [...notes.keys()].filter(k => !used.has(k));
console.log(summary, {missing, unused, stale});
if (missing.length || unused.length || stale.length) process.exitCode = 1;