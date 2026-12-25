/**
 * 클릭.서울 자동 게시 (Google Apps Script)
 *
 * 시트(clickseoul-board)에 적힌 파일을 드라이브에서 읽어 개인정보를 검사한 뒤
 * GitHub 저장소(automaker)에 올리고 목록을 갱신한다.
 *   - 튜토리얼(aistudy, salarystudy): 생성기가 만든 HTML을 그대로 올리고 목록에 카드를 넣는다.
 *   - 자동화 프로그램(program): 업데이트 HTML의 program-data를 읽어 program/이름.html을 만들고,
 *     program/programs.json에 등록한 뒤 program.html의 목록을 큰 제목 칸 형식으로 다시 만든다.
 *
 * 시트 열:  A 게시할 곳(aistudy | salarystudy | program)  B 파일 링크  C 상태  D 게시일  E 메모
 * 상태:     대기 → (게시됨 | 오류)
 *
 * 토큰은 이 파일에 적지 않는다. 프로젝트 설정 > 스크립트 속성의 GITHUB_TOKEN에서만 읽는다.
 */

var CONFIG = {
  OWNER: 'dododo-eee',
  REPO: 'automaker',
  BRANCH: 'main',
  SECTIONS: { aistudy: 'AI 스터디', salarystudy: '급여 스터디', program: '자동화 프로그램' },
  MAX_BYTES: 2 * 1024 * 1024,          // 한 파일 최대 2MB
  AUTO_MINUTES: 10,                    // 자동 게시 주기 (분) — 메뉴에서 켠 경우에만 동작
  PROGRAM_LIST: 'program/programs.json',
  PROGRAM_PAGE: 'program.html',
  DEFAULT_GROUP: '자동화 프로그램',
  // 생성기의 예시 문구에 들어 있는 가짜 번호는 검사에서 제외한다
  PII_ALLOW: ['010-0000-0000', '010-1234-5678', 'doddoleeee@gmail.com']
};

var COL = { PLACE: 1, LINK: 2, STATUS: 3, DATE: 4, MEMO: 5 };
var AUTO_FN = 'publishAuto';
var LIST_START = '<!-- AUTO_LIST_START -->', LIST_END = '<!-- AUTO_LIST_END -->';
var PROGRAM_CSS = [
  ':root{--lemon:#FFFA85;--paper:#FFFEF9;--ink:#191A12;--sub:#52523C;--outer:#E9E9DB;--line:#C9C9B5;--line-strong:#9D9D6E;--lime:#D7F56B;--serif:"KoPub Batang","Noto Serif KR","바탕",serif;--sans:"Apple SD Gothic Neo","Noto Sans KR","맑은 고딕",system-ui,sans-serif}',
  '*{box-sizing:border-box}',
  'body{margin:0;background:var(--outer);color:var(--ink);font:16px/1.7 var(--sans);word-break:keep-all}',
  'a{color:inherit}',
  '.page{max-width:880px;margin:0 auto;padding:16px}',
  '.site-header{background:var(--line);border:1px solid var(--line-strong);border-radius:8px 8px 0 0;padding:0 24px;display:flex;align-items:center;gap:8px 24px;flex-wrap:wrap}',
  '.brand{font-family:var(--serif);font-weight:800;font-size:22px;text-decoration:none;margin-right:auto;padding:14px 0}',
  '.site-nav{display:flex;gap:0 24px;flex-wrap:wrap}',
  '.site-nav a{text-decoration:none;font-weight:700;padding:18px 2px 14px;border-bottom:5px solid transparent}',
  '.site-nav a[aria-current="page"]{border-bottom-color:var(--lime)}',
  '.box{background:var(--paper);border:1px solid var(--line);border-top:0;border-radius:0 0 8px 8px;padding:40px 48px}',
  '.eyebrow{font-weight:700;font-size:14px;margin:0 0 12px;color:var(--sub)}',
  'h1{font-family:var(--serif);font-weight:800;font-size:clamp(30px,4.5vw,46px);line-height:1.2;margin:0 0 16px}',
  '.lead{color:var(--sub);font-size:17px;margin:0 0 24px}',
  '.meta{display:flex;gap:8px 24px;flex-wrap:wrap;margin:0 0 8px;font-size:14px}',
  '.meta dt{display:inline;font-weight:700;color:var(--sub)}',
  '.meta dd{display:inline;margin:0 0 0 4px}',
  'h2{font-family:var(--serif);font-size:22px;margin:32px 0 12px;border-top:1px solid var(--line);padding-top:20px}',
  'ul.feat{padding-left:20px;margin:0}',
  '.note{margin:0}',
  '.btn{display:inline-block;margin-top:28px;background:var(--ink);color:var(--paper);font-weight:700;text-decoration:none;padding:12px 24px;border-radius:4px}',
  '.muted{color:var(--sub);margin-top:28px}',
  '.back{display:inline-block;margin-top:28px;font-weight:700}',
  '.site-footer{text-align:center;font-size:13px;color:var(--sub);padding:24px 0}',
  '.site-footer p{margin:0}',
  '@media (max-width:560px){.box{padding:28px 20px}.site-header{padding:0 16px}}'
].join('\n');

/* ───────── 시트 메뉴 ───────── */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('클릭.서울')
    .addItem('대기 항목 게시하기', 'publishPending')
    .addSeparator()
    .addItem('자동 게시 켜기 (10분마다)', 'autoOnMenu_')
    .addItem('자동 게시 끄기', 'autoOffMenu_')
    .addSeparator()
    .addItem('토큰 연결 확인', 'checkToken')
    .addToUi();
}

/** 토큰이 들어 있는지, 저장소에 닿는지만 확인한다 (토큰 값은 보여 주지 않는다). */
function checkToken() {
  var ui = SpreadsheetApp.getUi();
  try {
    gh_('get', '/repos/' + CONFIG.OWNER + '/' + CONFIG.REPO);
    ui.alert('연결됨', CONFIG.OWNER + '/' + CONFIG.REPO + ' 저장소에 접근할 수 있습니다.', ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('연결 실패', String(e.message || e), ui.ButtonSet.OK);
  }
}

/* ───────── 자동 게시 (시간 트리거, 메뉴에서 켠 경우에만) ───────── */

function autoOnMenu_() {
  autoOn_();
  SpreadsheetApp.getUi().alert('자동 게시 켜짐', CONFIG.AUTO_MINUTES + '분마다 상태가 「대기」인 줄을 찾아 게시합니다.\n끄려면 「자동 게시 끄기」를 누르세요.', SpreadsheetApp.getUi().ButtonSet.OK);
}

function autoOffMenu_() {
  autoOff_();
  SpreadsheetApp.getUi().alert('자동 게시 꺼짐', '이제 「대기 항목 게시하기」를 눌러야 게시됩니다.', SpreadsheetApp.getUi().ButtonSet.OK);
}

function autoOn_() {
  autoOff_();
  ScriptApp.newTrigger(AUTO_FN).timeBased().everyMinutes(CONFIG.AUTO_MINUTES).create();
}

function autoOff_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === AUTO_FN) ScriptApp.deleteTrigger(t);
  });
}

/** 시간 트리거가 부른다. 화면 창 없이 「대기」 줄만 게시한다. */
function publishAuto() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
    if (!id) return;
    publishSheet_(SpreadsheetApp.openById(id).getSheets()[0]);
  } finally {
    lock.releaseLock();
  }
}

/* ───────── 게시 ───────── */

function publishPending() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    SpreadsheetApp.getUi().alert('다른 게시가 진행 중입니다. 잠시 뒤에 다시 눌러 주세요.');
    return;
  }
  var r;
  try {
    r = publishSheet_(SpreadsheetApp.getActiveSheet());
  } finally {
    lock.releaseLock();
  }
  SpreadsheetApp.getUi().alert('게시 ' + r.done + '건, 오류 ' + r.failed + '건', '오류는 메모 칸을 확인하세요.', SpreadsheetApp.getUi().ButtonSet.OK);
}

/** 시트의 「대기」 줄을 위에서부터 게시한다. 결과 건수를 돌려준다. */
function publishSheet_(sheet) {
  var done = 0, failed = 0;
  var last = sheet.getLastRow();
  for (var row = 2; row <= last; row++) {
    var status = String(sheet.getRange(row, COL.STATUS).getValue()).trim();
    if (status !== '대기') continue;
    try {
      var res = publishRow_(sheet, row);
      sheet.getRange(row, COL.STATUS).setValue('게시됨');
      sheet.getRange(row, COL.DATE).setValue(Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd'));
      sheet.getRange(row, COL.MEMO).setValue(res);
      done++;
    } catch (e) {
      sheet.getRange(row, COL.STATUS).setValue('오류');
      sheet.getRange(row, COL.MEMO).setValue(String(e.message || e));
      failed++;
    }
    SpreadsheetApp.flush();
  }
  return { done: done, failed: failed };
}

function publishRow_(sheet, row) {
  var place = String(sheet.getRange(row, COL.PLACE).getValue()).trim();
  var link = String(sheet.getRange(row, COL.LINK).getValue()).trim();
  if (!CONFIG.SECTIONS[place]) {
    throw new Error('게시할 곳은 ' + Object.keys(CONFIG.SECTIONS).join(', ') + ' 중 하나여야 합니다.');
  }

  var file = DriveApp.getFileById(fileIdFromLink_(link));
  var name = file.getName();
  if (!/^[A-Za-z0-9_-]+\.html$/.test(name)) {
    throw new Error('파일 이름은 영문, 숫자, _, -만 쓰고 .html로 끝나야 합니다: ' + name);
  }
  if (file.getSize() > CONFIG.MAX_BYTES) throw new Error('파일이 2MB보다 큽니다.');
  var html = file.getBlob().getDataAsString('UTF-8');

  var info = parseData_(html);
  if (info.section !== place) {
    throw new Error('시트의 게시할 곳(' + place + ')과 파일 안의 구분(' + info.section + ')이 다릅니다.');
  }
  var hits = scanPii_(html);
  if (hits.length) throw new Error('개인정보로 보이는 값이 있어 올리지 않았습니다: ' + hits.join(', '));

  var id = name.replace(/\.html$/, '');
  var pagePath = place + '/' + name;

  if (info.kind === 'program') {
    putFile_(pagePath, buildProgramPage_(info), '프로그램 페이지: ' + info.title);
    publishProgramList_(info, id);
  } else {
    putFile_(pagePath, html, '튜토리얼 추가: ' + info.title);
    var listPath = place + '.html';
    var cur = getFile_(listPath);
    var next = upsertCard_(cur.text, id, buildCard_(id, place, info));
    putFile_(listPath, next, '목록에 카드 추가: ' + info.title, cur.sha);
  }

  return 'https://click.seoul.kr/' + pagePath;
}

/** 프로그램을 목록 파일에 등록(같은 id면 바꿈)하고 program.html을 다시 만든다. */
function publishProgramList_(info, id) {
  var reg = readRegistry_();
  var entry = {
    id: id, group: info.group, title: info.title, summary: info.summary,
    description: info.description, download: info.download
  };
  var idx = -1;
  reg.items.forEach(function (it, i) { if (it.id === id) idx = i; });
  if (idx >= 0) reg.items[idx] = entry; else reg.items.push(entry);

  var msg = '프로그램 목록 갱신: ' + info.title;
  putFile_(CONFIG.PROGRAM_LIST, JSON.stringify({ items: reg.items }, null, 2) + '\n', msg, reg.sha);
  var cur = getFile_(CONFIG.PROGRAM_PAGE);
  putFile_(CONFIG.PROGRAM_PAGE, replaceRegion_(cur.text, buildAutoRegion_(reg.items)), msg, cur.sha);
}

/* ───────── 순수 함수 (시험하기 쉽게 분리) ───────── */

function fileIdFromLink_(link) {
  var m = String(link).match(/\/d\/([-\w]{20,})/) || String(link).match(/[?&]id=([-\w]{20,})/) || String(link).match(/^([-\w]{25,})$/);
  if (!m) throw new Error('드라이브 파일 링크에서 파일 번호를 찾지 못했습니다.');
  return m[1];
}

/** 프로그램 업데이트 파일이면 program-data를, 아니면 튜토리얼 데이터를 읽는다. */
function parseData_(html) {
  var p = String(html).match(/<script type="application\/json" id="program-data">([\s\S]*?)<\/script>/);
  if (p) return parseProgram_(p[1]);
  return parseTutorial_(html);
}

function parseTutorial_(html) {
  var m = String(html).match(/<script type="application\/json" id="tutorial-data">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('튜토리얼 데이터를 찾지 못했습니다. 생성기에서 내려받은 파일인지 확인하세요.');
  var d;
  try { d = JSON.parse(m[1]); } catch (e) { throw new Error('튜토리얼 데이터를 읽지 못했습니다.'); }
  if (!d.title) throw new Error('제목이 비어 있습니다.');
  if (!CONFIG.SECTIONS[d.section] || d.section === 'program') throw new Error('파일 안의 구분 값이 올바르지 않습니다.');
  return {
    kind: 'tutorial', section: d.section, category: String(d.category || ''), title: String(d.title), summary: String(d.summary || ''),
    version: '', updated: '', download: '', features: [], notes: '', description: '', group: ''
  };
}

/** 프로그램 업데이트 HTML의 데이터.
 * 예: {"section":"program","group":"자료를 서식으로","title":"데이터 쏙","summary":"한 줄 설명","description":"자세한 설명",
 *      "version":"1.2","updated":"2026-12-18","download":"https://...","features":["..."],"notes":"..."} */
function parseProgram_(json) {
  var d;
  try { d = JSON.parse(json); } catch (e) { throw new Error('프로그램 데이터를 읽지 못했습니다. 쉼표와 따옴표를 확인하세요.'); }
  if (d.section !== 'program') throw new Error('프로그램 파일의 section 값은 "program"이어야 합니다.');
  if (!d.title || !d.summary) throw new Error('프로그램 이름(title)과 한 줄 설명(summary)을 적어 주세요.');
  var updated = String(d.updated || '').trim();
  if (updated && !/^\d{4}-\d{2}-\d{2}$/.test(updated)) throw new Error('업데이트 날짜(updated)는 2026-12-18 형식이어야 합니다.');
  var dl = String(d.download || '').trim();
  if (dl && !/^https:\/\/[^\s"'<>]+$/.test(dl)) throw new Error('내려받기 주소(download)는 https://로 시작해야 합니다.');
  var group = String(d.group || '').trim() || CONFIG.DEFAULT_GROUP;
  return {
    kind: 'program', section: 'program', group: group, category: group,
    title: String(d.title), summary: String(d.summary), description: String(d.description || ''),
    version: String(d.version || ''), updated: updated, download: dl,
    features: Array.isArray(d.features) ? d.features.map(String) : [],
    notes: String(d.notes || ''),
    screenshots: parseScreenshots_(d)
  };
}

/** 개인정보처럼 생긴 값을 찾아 돌려준다. 값 자체는 앞부분만 보여 준다. */
function scanPii_(text) {
  text = String(text).replace(/data:image\/[a-z]+;base64,[A-Za-z0-9+\/=]+/g, '');
  var allow = CONFIG.PII_ALLOW;
  var rules = [
    ['주민등록번호', /\b\d{6}\s?-\s?[1-8]\d{6}\b/g],
    ['휴대전화', /\b01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}\b/g],
    ['이메일', /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g],
    ['계좌번호', /\b\d{2,6}-\d{2,6}-\d{3,8}(?:-\d{1,3})?\b/g]
  ];
  var out = [];
  rules.forEach(function (r) {
    var found = String(text).match(r[1]) || [];
    found.forEach(function (v) {
      if (allow.indexOf(v) >= 0) return;
      if (r[0] === '계좌번호' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return; // 날짜
      out.push(r[0] + ' ' + v.slice(0, 4) + '…');
    });
  });
  return out.filter(function (v, i) { return out.indexOf(v) === i; });
}

function esc_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** 목업 이미지: https 주소 또는 작은 jpeg/png/webp 데이터(data:)만 허용한다. */
function parseImage_(v) {
  var s = String(v || '').trim();
  if (!s) return '';
  if (/^https:\/\/[^\s"'<>]+$/.test(s)) return s;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s)) {
    if (s.length > 700000) throw new Error('목업 이미지가 너무 큽니다. 더 작은 이미지를 넣어 주세요.');
    return s;
  }
  throw new Error('목업 이미지는 https 주소이거나 선택한 이미지 파일이어야 합니다.');
}

/** 여러 시연 화면을 받는다. 구형 image 단일 필드도 그대로 읽는다. */
function parseScreenshots_(d) {
  if (d.screenshots != null && !Array.isArray(d.screenshots)) throw new Error('시연 화면은 배열(screenshots)로 입력하세요.');
  var list = d.screenshots != null ? d.screenshots : (d.image ? [{ src: d.image, caption: '프로그램 화면' }] : []);
  if (list.length > 5) throw new Error('시연 화면은 최대 5장입니다.');
  return list.map(function (item, i) {
    if (!item || typeof item.src !== 'string') throw new Error((i+1) + '번 시연 이미지 형식을 확인하세요.');
    var src = parseImage_(item.src);
    var caption = String(item.caption || '').trim();
    if (!src || !caption || caption.length > 120) throw new Error((i+1) + '번 시연 이미지와 설명을 확인하세요.');
    return { src: src, caption: caption };
  });
}

var DL_ICON = '<svg class="dl-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>';
var EXTRA_CSS = [
  '.page{max-width:1040px}',
  '.program-info{max-width:78ch}',
  '.gallery{margin-top:30px}',
  '.gallery-intro{color:var(--sub);margin:0 0 20px}',
  '.gallery-list{display:grid;gap:26px}',
  '.shot{margin:0;min-width:0}',
  '.shot-button{display:block;width:100%;padding:0;background:#fff;border:1px solid var(--line-strong);border-radius:6px;cursor:zoom-in}',
  '.shot-button img{display:block;width:100%;height:auto;object-fit:contain;border-radius:5px}',
  '.shot figcaption{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:baseline;gap:10px;font-weight:700;margin-top:9px;overflow-wrap:anywhere}',
  '.shot-number{display:inline-grid;place-items:center;min-width:26px;padding:2px 5px;background:var(--lime);font-size:13px;border-radius:3px}',
  '.shot-zoom{font-size:13px;color:var(--sub);font-weight:400;margin-left:auto;white-space:nowrap}',
  '.mock-empty{padding:20px;border:1px solid var(--line);background:#fff;color:var(--sub);border-radius:6px}',
  '.shot-dialog{width:min(96vw,1600px);max-width:96vw;max-height:93vh;overflow:auto;padding:16px;border:1px solid var(--line-strong);border-radius:8px;background:#fff}',
  '.shot-dialog::backdrop{background:rgba(25,26,18,.7)}',
  '.shot-dialog .zoom-head{display:flex;justify-content:space-between;gap:16px;align-items:center;margin-bottom:12px}',
  '.shot-dialog p{margin:0;font-weight:700}',
  '.shot-dialog button{font:inherit;padding:6px 12px;background:var(--paper);color:var(--ink);border:1px solid var(--line-strong);border-radius:4px;cursor:pointer}',
  '.zoom-scroll{overflow:auto;max-height:76vh;max-width:100%;border:1px solid var(--line)}.shot-dialog img{display:block;width:auto;max-width:none;height:auto}.zoom-hint{font-size:13px;color:var(--sub);margin:0 0 8px}',
  '.shot-button:focus-visible,.shot-dialog button:focus-visible{outline:3px solid var(--ink);outline-offset:3px}',
  '.item-more{display:inline-flex;align-items:center;margin-right:20px;vertical-align:middle}',
  '.btn.dl{transition:background .15s,color .15s;display:inline-flex;align-items:center;gap:8px}',
  '.dl-ico{width:16px;height:16px;flex:none}',
  '.btn.dl:hover,.btn.dl:focus-visible{background:#D9F99D;color:#171717}',
  '@media (max-width:760px){.page{max-width:880px}.gallery-list{gap:20px}.shot figcaption{grid-template-columns:auto minmax(0,1fr);gap:6px 10px}.shot-zoom{grid-column:2;margin-left:0}}'
].join('\n');
/** 드라이브 보기 주소를 바로 내려받는 주소로 바꾼다. 다른 주소는 그대로 둔다. */
function dlUrl_(u) {
  var m = String(u).match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([^\/?#&]+)/);
  return m ? 'https://drive.google.com/uc?export=download&id=' + m[1] : String(u);
}

/** 프로그램 상세 페이지(program/이름.html). 제목은 전체 너비, 아래는 왼쪽 안내·내려받기 / 오른쪽 목업(안내 줄부터). */
function buildProgramPage_(info) {
  var today = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
  var date = info.updated || today;
  var feats = info.features.length
    ? '    <h2>주요 기능</h2>\n    <ul class="feat">' + info.features.map(function (f) { return '<li>' + esc_(f) + '</li>'; }).join('') + '</ul>\n'
    : '';
  var notes = info.notes
    ? '    <h2>안내</h2>\n    <p class="note">' + esc_(info.notes).replace(/\n/g, '<br>') + '</p>\n'
    : '';
  var desc = info.description
    ? '    <p class="lead">' + esc_(info.description).replace(/\n/g, '<br>') + '</p>\n'
    : '';
  var btn = info.download
    ? '<a class="btn dl" href="' + esc_(dlUrl_(info.download)) + '" rel="noopener">' + DL_ICON + '내려받기</a>'
    : '<p class="muted">내려받기 준비 중입니다.</p>';
  var version = info.version ? '<div><dt>버전</dt><dd>' + esc_(info.version) + '</dd></div>' : '';
  var shots = info.screenshots || [];
  var fig = shots.length ? '<section class="gallery" aria-labelledby="gallery-title"><h2 id="gallery-title">프로그램 시연 화면</h2><p class="gallery-intro">화면을 누르면 크게 볼 수 있습니다.</p><div class="gallery-list">' +
    shots.map(function(s,i) {
      var n=('0'+(i+1)).slice(-2), cap=esc_(s.caption);
      return '<figure class="shot"><button type="button" class="shot-button" aria-label="'+cap+' 확대" data-caption="'+cap+'"><img src="'+esc_(s.src)+'" alt="'+cap+'" loading="lazy"></button><figcaption><span class="shot-number">'+n+'</span><span class="shot-caption">'+cap+'</span><span class="shot-zoom">확대 보기</span></figcaption></figure>';
    }).join('') + '</div></section><dialog id="shot-dialog" class="shot-dialog" aria-label="프로그램 화면 확대"><div class="zoom-head"><p id="zoom-caption"></p><form method="dialog"><button>닫기</button></form></div><p class="zoom-hint">원본 크기로 표시됩니다. 필요한 경우 가로·세로로 이동하세요.</p><div class="zoom-scroll"><img id="zoom-image" alt=""></div></dialog>' +
    '<script>(function(){var d=document.getElementById("shot-dialog");document.querySelectorAll(".shot-button").forEach(function(b){b.addEventListener("click",function(){var img=document.getElementById("zoom-image");img.src=b.querySelector("img").src;img.alt=b.dataset.caption;document.getElementById("zoom-caption").textContent=b.dataset.caption;d.showModal()})});})();<\/script>'
    : '<section class="gallery"><h2>프로그램 시연 화면</h2><p class="mock-empty">화면 이미지 준비 중</p></section>';
  return '<!DOCTYPE html>\n<html lang="ko">\n<head>\n<meta charset="UTF-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>' + esc_(info.title) + ' · 클릭.서울</title>\n<style>\n' + PROGRAM_CSS + '\n' + EXTRA_CSS + '\n</style>\n</head>\n<body>\n<div class="page">\n' +
    '  <header class="site-header">\n    <a class="brand" href="../index.html">클릭.서울</a>\n    <nav class="site-nav" aria-label="주요 메뉴">\n' +
    '      <a href="../index.html">홈</a>\n      <a href="../program.html" aria-current="page">자동화 프로그램</a>\n' +
    '      <a href="../aistudy.html">AI 스터디</a>\n      <a href="../salarystudy.html">급여 스터디</a>\n    </nav>\n  </header>\n' +
    '  <main class="box">\n' +
    '    <div class="head-full">\n' +
    '    <p class="eyebrow">' + esc_(info.group) + '</p>\n' +
    '    <h1>' + esc_(info.title) + '</h1>\n    <p class="lead">' + esc_(info.summary) + '</p>\n' + desc +
    '    <dl class="meta">' + version + '<div><dt>업데이트</dt><dd>' + esc_(date) + '</dd></div></dl>\n' +
    '    </div>\n' +
    '    <div class="program-info">\n' +
    feats + notes + '    ' + btn + '\n' +
    '    </div>\n' + fig + '\n    <p><a class="back" href="../program.html">← 자동화 프로그램 목록</a></p>\n  </main>\n' +
    '  <footer class="site-footer"><p class="copyright">Copyright © 2026 도똘이. All rights reserved.</p></footer>\n</div>\n' +
    '</body>\n</html>\n';
}

/** 튜토리얼 목록용 카드 (aistudy.html, salarystudy.html) */
function buildCard_(id, place, info) {
  var today = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
  var date = info.updated || today;
  return '<article class="item tutorial-card" data-category="' + esc_(info.category) + '" data-id="' + esc_(id) + '">\n' +
    '  <p class="item-label"><span class="badge">' + esc_(info.category || '안내') + '</span><time datetime="' + date + '">' + date + '</time></p>\n' +
    '  <h3 class="item-sub"><a href="' + place + '/' + esc_(id) + '.html">' + esc_(info.title) + '</a></h3>\n' +
    '  <p class="item-desc">' + esc_(info.summary) + '</p>\n' +
    '</article>\n';
}

/** 튜토리얼 목록: 같은 data-id 카드가 있으면 바꾸고, 없으면 목록 맨 위에 넣는다. */
function upsertCard_(listHtml, id, card) {
  var a = listHtml.indexOf(LIST_START), b = listHtml.indexOf(LIST_END);
  if (a < 0 || b < 0 || b < a) throw new Error('목록 페이지에서 카드 자리 표시를 찾지 못했습니다.');
  var head = listHtml.slice(0, a + LIST_START.length);
  var body = listHtml.slice(a + LIST_START.length, b);
  var tail = listHtml.slice(b);
  var re = new RegExp('<article class="item[^"]*"[^>]*data-id="' + id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"[\\s\\S]*?</article>\\n?');
  if (re.test(body)) body = body.replace(re, card);
  else body = '\n' + card + body.replace(/^\n+/, '');
  return head + body + tail;
}

/** 프로그램 목록: 자리 표시 사이를 통째로 다시 쓴다. */
function replaceRegion_(pageHtml, inner) {
  var a = pageHtml.indexOf(LIST_START), b = pageHtml.indexOf(LIST_END);
  if (a < 0 || b < 0 || b < a) throw new Error('목록 페이지에서 자리 표시(AUTO_LIST)를 찾지 못했습니다.');
  return pageHtml.slice(0, a + LIST_START.length) + '\n' + inner + pageHtml.slice(b);
}

/** 등록된 프로그램 목록. 큰 제목 = 프로그램 이름, 작은 분류 = 분류(group). */
function buildAutoRegion_(items) {
  var body = items.map(function (it) {
    var id = esc_(it.id);
    var dl = it.download
      ? '<a class="item-more dl" href="' + esc_(dlUrl_(it.download)) + '" rel="noopener">내려받기</a>'
      : '<span class="item-state">내려받기 준비 중</span>';
    return '  <section class="box" data-id="' + id + '">\n' +
      '    <p class="item-label">' + esc_(it.group || CONFIG.DEFAULT_GROUP) + '</p>\n' +
      '    <h2 class="box-title">' + esc_(it.title) + '</h2>\n' +
      '    <article class="item">\n' +
      '      <h3 class="item-sub">' + esc_(it.summary) + '</h3>\n' +
      (it.description ? '      <p class="item-desc">' + esc_(it.description) + '</p>\n' : '') +
      '      <a class="item-more" href="program/' + id + '.html">자세히 보기</a>' + dl + '\n' +
      '    </article>\n' +
      '  </section>\n';
  }).join('');
  return '<style>' + EXTRA_CSS.split('\n').filter(function(l){return /^(\.item-more|\.btn\.dl|\.dl-ico)/.test(l)}).join('\n') + '</style>\n' +
    body;
}

/* ───────── GitHub ───────── */

function token_() {
  var t = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!t) throw new Error('스크립트 속성에 GITHUB_TOKEN이 없습니다.');
  return t;
}

function gh_(method, path, body) {
  var opt = {
    method: method,
    muteHttpExceptions: true,
    headers: {
      Authorization: 'Bearer ' + token_(),
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    }
  };
  if (body) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(body); }
  var res = UrlFetchApp.fetch('https://api.github.com' + path, opt);
  var code = res.getResponseCode();
  var json = {};
  try { json = JSON.parse(res.getContentText()); } catch (e) {}
  if (code === 404 && method === 'get' && /\/contents\//.test(path)) return null;
  if (code < 200 || code >= 300) {
    throw new Error('GitHub 응답 ' + code + ': ' + (json.message || '알 수 없는 오류'));
  }
  return json;
}

function contentsPath_(path) {
  return '/repos/' + CONFIG.OWNER + '/' + CONFIG.REPO + '/contents/' + path.split('/').map(encodeURIComponent).join('/');
}

function getFile_(path) {
  var r = gh_('get', contentsPath_(path) + '?ref=' + CONFIG.BRANCH);
  if (!r) throw new Error('저장소에 ' + path + ' 파일이 없습니다.');
  var text = Utilities.newBlob(Utilities.base64Decode(r.content.replace(/\n/g, ''))).getDataAsString('UTF-8');
  return { text: text, sha: r.sha };
}

/** 프로그램 목록 파일을 읽는다. 없으면 빈 목록이다. */
function readRegistry_() {
  var r = gh_('get', contentsPath_(CONFIG.PROGRAM_LIST) + '?ref=' + CONFIG.BRANCH);
  if (!r) return { sha: null, items: [] };
  var text = Utilities.newBlob(Utilities.base64Decode(r.content.replace(/\n/g, ''))).getDataAsString('UTF-8');
  var d;
  try { d = JSON.parse(text); } catch (e) { throw new Error('프로그램 목록 파일을 읽지 못했습니다.'); }
  return { sha: r.sha, items: Array.isArray(d.items) ? d.items : [] };
}

/** 파일을 만들거나(sha 없음, 같은 이름이 있으면 그 파일을 덮어씀) 바꾼다. */
function putFile_(path, text, message, sha) {
  if (!sha) {
    var existing = gh_('get', contentsPath_(path) + '?ref=' + CONFIG.BRANCH);
    if (existing) sha = existing.sha;
  }
  var body = {
    message: message,
    content: Utilities.base64Encode(text, Utilities.Charset.UTF_8),
    branch: CONFIG.BRANCH
  };
  if (sha) body.sha = sha;
  return gh_('put', contentsPath_(path), body);
}

/* ───────── 웹앱: HTML을 드라이브에 올리고 시트에 「대기」 줄을 넣는다 ─────────
 * 배포: 배포 > 새 배포 > 유형 "웹 앱" > 실행 사용자 "나" > 액세스 "모든 사용자"
 * 보안: 암호(UPLOAD_KEY)가 맞아야만 동작한다. 암호는 스크립트 속성에만 둔다.
 * 스크립트 속성: UPLOAD_KEY, FOLDER_ID(드라이브 폴더 ID), SHEET_ID(시트 ID), GITHUB_TOKEN
 * 같은 이름의 파일을 다시 올리면 내용을 바꾸고, 시트 줄을 「대기」로 돌려놓는다 (그래서 다시 게시된다).
 */
/** 읽기 전용 버전 확인. 기존 웹앱에는 이 응답이 없어 새 빌더가 게시 전 중단한다. */
function doGet(e) {
  return ContentService.createTextOutput(JSON.stringify({ok:true,programGallery:2})).setMimeType(ContentService.MimeType.JSON);
}
function doPost(e) {
  var json = function (o) {
    return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  };
  try {
    var props = PropertiesService.getScriptProperties();
    var body = JSON.parse(e.postData.contents);
    var expected = props.getProperty('UPLOAD_KEY');
    if (!expected || body.key !== expected) return json({ ok: false, message: '암호가 맞지 않습니다.' });

    var name = String(body.fileName || '');
    if (!/^[A-Za-z0-9_-]+\.html$/.test(name)) return json({ ok: false, message: '파일 이름 규칙이 맞지 않습니다.' });
    var html = String(body.html || '');
    if (Utilities.newBlob(html).getBytes().length > CONFIG.MAX_BYTES) return json({ ok: false, message: '파일이 너무 큽니다.' });

    var info = parseData_(html);                        // 튜토리얼 또는 프로그램 데이터가 있는지 확인
    var hits = scanPii_(html);
    if (hits.length) return json({ ok: false, message: '개인정보로 보이는 값이 있어 올리지 않았습니다: ' + hits.join(', ') });

    // 드라이브: 같은 이름이 있으면 내용만 바꾸고, 없으면 새로 만든다
    var folder = DriveApp.getFolderById(props.getProperty('FOLDER_ID'));
    var found = folder.getFilesByName(name);
    var file, isNew = !found.hasNext();
    if (isNew) file = folder.createFile(name, html, MimeType.HTML);
    else { file = found.next(); file.setContent(html); }
    var link = file.getUrl();

    // 시트: 같은 링크 줄이 있으면 그 줄을 「대기」로 바꾸고, 없으면 새 줄을 넣는다
    var sheet = SpreadsheetApp.openById(props.getProperty('SHEET_ID')).getSheets()[0];
    var last = sheet.getLastRow();
    var links = last >= 2 ? sheet.getRange(2, COL.LINK, last - 1, 1).getValues() : [];
    var rowNo = -1;
    for (var i = 0; i < links.length; i++) {
      if (String(links[i][0]) === link) { rowNo = i + 2; break; }
    }
    if (rowNo < 0) {
      sheet.appendRow([info.section, link, '대기', '', info.title]);
    } else {
      sheet.getRange(rowNo, COL.PLACE).setValue(info.section);
      sheet.getRange(rowNo, COL.STATUS).setValue('대기');
    }
    var msg = (isNew ? '새로 올림' : '다시 올림') + (rowNo < 0 ? ', 시트에 한 줄 추가' : ', 시트 줄을 대기로 바꿈');
    return json({ ok: true, url: link, message: msg });
  } catch (err) {
    return json({ ok: false, message: String(err && err.message ? err.message : err) });
  }
}
