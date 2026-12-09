// sessionfarm:// 링크를 Windows에 등록한다 (HKCU = 내 계정만, 관리자 권한 필요 없음)
// 화면의 [🔌 다시 켜기] 버튼이 이 링크를 열면 launch.vbs가 실행돼 서버를 켜고, 이미 떠 있는 창을 앞으로 꺼낸다.
// launch.vbs는 인자를 안 받으므로 다른 사이트가 이 링크를 열어도 "텃밭 켜기" 말고는 할 수 있는 게 없다.
const { execFile } = require('child_process');
const path = require('path');

function registerProtocol(dir = path.join(__dirname, '..', 'bin')) {
  if (process.platform !== 'win32') return Promise.resolve(false);
  const wscript = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'wscript.exe');
  const cmd = `"${wscript}" "${path.join(dir, 'launch.vbs')}"`;
  const KEY = 'HKCU\\Software\\Classes\\sessionfarm';
  const steps = [
    [KEY, '/ve', '/d', 'URL:Session Farm'],
    [KEY, '/v', 'URL Protocol', '/d', ''],
    [KEY + '\\shell\\open\\command', '/ve', '/d', cmd],
  ];
  return steps.reduce((p, args) => p.then(ok => new Promise(res =>
    execFile('reg', ['add', ...args, '/f'], { windowsHide: true }, err => res(ok && !err)))), Promise.resolve(true));
}

module.exports = { registerProtocol };
