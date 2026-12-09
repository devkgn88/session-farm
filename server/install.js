// 세션 텃밭 설치 — bin/install.bat 이 부른다.
// 단계마다 화면과 logs/install.log 에 남겨서, 안 되면 왜 안 됐는지 바로 보이게 한다.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const APP = path.join(__dirname, '..'); // 앱 폴더 (package.json·node_modules가 여기)
const LOG = path.join(APP, 'logs', 'install.log');
const NO_SHORTCUT = !!process.env.FARM_NO_SHORTCUT; // 테스트·설치 프로그램용: 바로가기는 안 만든다 (설치 프로그램이 직접 만듦)

function say(msg) {
  console.log('  ' + msg);
  try { fs.mkdirSync(path.dirname(LOG), { recursive: true }); fs.appendFileSync(LOG, `${new Date().toISOString()} ${msg}\n`); } catch {}
}
function fail(msg) { say('[X] ' + msg); process.exitCode = 1; }

(function main() {
  say('=== 세션 텃밭 설치 ===');
  say(`폴더: ${APP}`);

  // 1) Node 버전
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18) return fail(`Node.js ${process.versions.node} 이에요. 18 이상이 필요해요 → https://nodejs.org 에서 LTS 설치`);
  say(`[v] Node.js ${process.versions.node}`);

  // 2) Claude는 따로 설치할 필요 없음 — 아래 패키지 안의 claude.exe를 쓰고, 로그인은 앱의 🔑 로그인 버튼으로

  // 3) 패키지 설치
  say('[1/2] 필요한 패키지 설치 중... (1~2분 걸려요)');
  // Node를 막 설치한 직후엔 PATH에 npm이 아직 없을 수 있어서, 지금 도는 node 옆의 npm을 먼저 쓴다
  const nodeDir = path.dirname(process.execPath), npmCli = path.join(nodeDir, 'node_modules', 'npm', 'bin', 'npm-cli.js');
  const env = { ...process.env, PATH: nodeDir + path.delimiter + (process.env.PATH || '') };
  const args = ['install', '--no-audit', '--no-fund', '--omit=dev'];
  const npm = fs.existsSync(npmCli)
    ? spawnSync(process.execPath, [npmCli, ...args], { cwd: APP, stdio: 'inherit', env })
    : spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, { cwd: APP, stdio: 'inherit', shell: process.platform === 'win32', env });
  if (npm.error) return fail('npm을 실행하지 못했어요: ' + npm.error.message);
  if (npm.status !== 0) return fail(`npm install 실패 (종료 코드 ${npm.status}). 위 메시지를 확인해 주세요. 회사·학교 네트워크라면 npm 레지스트리·프록시 설정을 확인하세요.`);
  if (!fs.existsSync(path.join(APP, 'node_modules', '@anthropic-ai', 'claude-agent-sdk'))) return fail('패키지가 제대로 안 깔렸어요 (claude-agent-sdk 없음).');
  say('[v] 패키지 설치 완료');

  // 4) 바로가기
  if (NO_SHORTCUT) { say('[2/2] (테스트: 바로가기 만들기 생략)'); }
  else {
    say('[2/2] 바탕화면/시작 메뉴 바로가기 만드는 중...');
    const ps = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(APP, 'bin', 'install-shortcut.ps1')],
      { cwd: APP, encoding: 'utf8', windowsHide: true });
    if (ps.error || ps.status !== 0) {
      say('[!] 바로가기를 못 만들었어요: ' + String(ps.error?.message || ps.stderr || ps.stdout).trim().slice(0, 300));
      say('    대신 bin 폴더의 launch.vbs 를 더블클릭해서 실행할 수 있어요.');
    } else {
      for (const l of String(ps.stdout).split(/\r?\n/).filter(Boolean)) say('    ' + l.trim());
      say("[v] 바로가기 완료 → 바탕화면의 '세션 텃밭' 아이콘으로 실행하세요.");
    }
  }
  // 5) 텃밭 열기 — 예전 버전 서버가 떠 있으면 끄고 새 버전으로 (업데이트도 install.bat 하나로 끝나게)
  say('[+] 텃밭을 새 버전으로 여는 중...');
  const rs = spawnSync(process.execPath, [path.join(__dirname, 'restart.js')], { cwd: APP, encoding: 'utf8', windowsHide: true, timeout: 90000 });
  for (const l of String(rs.stdout || '').split(/\r?\n/).filter(Boolean)) say('    ' + l.trim());
  if (rs.error || rs.status !== 0) say("[!] 자동으로 못 열었어요. 바탕화면의 '세션 텃밭' 아이콘으로 열어 주세요 (안 되면 bin/restart.bat).");
  say('완료!');
})();
