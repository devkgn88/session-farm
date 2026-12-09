// 공개용 파일 만들기: node installer/build.js
//   dist/SessionFarm/                 올릴 파일만 모은 폴더 (git에 올라간 파일 중 개발용 제외)
//   dist/SessionFarm-<버전>.zip        압축본 (bin/install.bat 으로 설치)
//   dist/SessionFarm-Setup-<버전>.exe  설치 프로그램 (Inno Setup 7 필요)
// © 2026 김가남 (Ganam Kim) · MIT License
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const STAGE = path.join(DIST, 'SessionFarm');
const version = require(path.join(ROOT, 'package.json')).version;
// 배포 파일(zip·exe)에서 뺄 것: 작업 일지·설치 프로그램 만드는 도구(installer/)·README 그림·git 설정
// (docs/의 영어 README·CONTRIBUTING은 넣는다)
const SKIP = [/^TASKS\.md$/, /^installer\//, /^docs\/.*\.png$/, /^\.gitignore$/];
// GitHub 저장소에 올릴 소스(dist/repo-upload): 작업 일지만 뺀다
const REPO_SKIP = [/^TASKS\.md$/];

const all = execFileSync('git', ['-c', 'core.quotepath=off', 'ls-files'], { cwd: ROOT, encoding: 'utf8' })
  .split('\n').filter(f => f && fs.existsSync(path.join(ROOT, f)));
const copy = (list, dest) => { for (const f of list) { const to = path.join(dest, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), to); } };
fs.rmSync(DIST, { recursive: true, force: true });
const files = all.filter(f => !SKIP.some(r => r.test(f)));
copy(files, STAGE);
const repoFiles = all.filter(f => !REPO_SKIP.some(r => r.test(f)));
copy(repoFiles, path.join(DIST, 'repo-upload'));
console.log(`[1/3] 배포 ${files.length}개 → dist/SessionFarm · 저장소 업로드용 ${repoFiles.length}개 → dist/repo-upload`);

const zip = path.join(DIST, `SessionFarm-${version}.zip`);
execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::CreateFromDirectory('${STAGE}', '${zip}', 'Optimal', $true, [Text.Encoding]::UTF8)`]); // 한글 파일 이름이 안 깨지게 UTF-8로
console.log(`[2/3] ${path.basename(zip)} (${Math.round(fs.statSync(zip).size / 1024)} KB)`);

const ISCC = process.env.ISCC || [
  path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Inno Setup 7', 'ISCC.exe'),
  path.join(process.env['ProgramFiles(x86)'] || '', 'Inno Setup 7', 'ISCC.exe'),
  path.join(process.env.ProgramFiles || '', 'Inno Setup 7', 'ISCC.exe'),
].find(p => fs.existsSync(p));
if (!ISCC) { console.log('[3/3] Inno Setup 7(ISCC.exe)을 못 찾아서 설치 프로그램은 건너뛰어요.'); process.exit(0); }
execFileSync(ISCC, ['/Q', `/DAppVersion=${version}`, `/DStage=${STAGE}`, path.join(__dirname, 'session-farm.iss')], { stdio: 'inherit' });
const exe = path.join(DIST, `SessionFarm-Setup-${version}.exe`);
console.log(`[3/3] ${path.basename(exe)} (${Math.round(fs.statSync(exe).size / 1024)} KB)`);
