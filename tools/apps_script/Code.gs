/**
 * 클릭.서울 자동 게시 (Google Apps Script)
 *
 * 시트(clickseoul-board)에 적힌 튜토리얼 HTML을 드라이브에서 읽어
 * 개인정보를 검사한 뒤 GitHub 저장소(automaker)에 올리고 목록에 카드를 넣는다.
 *
 * 시트 열:  A 게시할 곳(aistudy | salarystudy)  B 파일 링크  C 상태  D 게시일  E 메모
 * 상태:     대기 → (게시됨 | 오류)
 *
 * 토큰은 이 파일에 적지 않는다. 프로젝트 설정 > 스크립트 속성의 GITHUB_TOKEN에서만 읽는다.
 */

var CONFIG = {
  OWNER: 'dododo-eee',
  REPO: 'automaker',
  BRANCH: 'main',
  SECTIONS: { aistudy: 'AI 스터디', salarystudy: '급여 스터디' },
  MAX_BYTES: 2 * 1024 * 1024,          // 한 파일 최대 2MB
  // 생성기의 예시 문구에 들어 있는 가짜 번호는 검사에서 제외한다
  PII_ALLOW: ['010-0000-0000', '010-1234-5678', 'doddoleeee@gmail.com']
};

var COL = { PLACE: 1, LINK: 2, STATUS: 3, DATE: 4, MEMO: 5 };

/* ───────── 시트 메뉴 ───────── */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('클릭.서울')
    .addItem('대기 항목 게시하기', 'publishPending')
    .addItem('토큰 연결 확인', 'checkToken')
    .addToUi();
}

/** 토큰이 들어 있는지, 저장소에 닿는지만 확인한다 (토큰 값은 보여 주지 않는다). */
function checkToken() {
  var ui = SpreadsheetApp.getUi();
  try {
    var r = gh_('get', '/repos/' + CONFIG.OWNER + '/' + CONFIG.REPO);
    ui.alert('연결됨', CONFIG.OWNER + '/' + CONFIG.REPO + ' 저장소에 접근할 수 있습니다.', ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('연결 실패', String(e.message || e), ui.ButtonSet.OK);
  }
}

/* ───────── 게시 ───────── */

function publishPending() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    SpreadsheetApp.getUi().alert('다른 게시가 진행 중입니다. 잠시 뒤에 다시 눌러 주세요.');
    return;
  }
  var done = 0, failed = 0;
  try {
    var sheet = SpreadsheetApp.getActiveSheet();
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
  } finally {
    lock.releaseLock();
  }
  SpreadsheetApp.getUi().alert('게시 ' + done + '건, 오류 ' + failed + '건', '오류는 메모 칸을 확인하세요.', SpreadsheetApp.getUi().ButtonSet.OK);
}

function publishRow_(sheet, row) {
  var place = String(sheet.getRange(row, COL.PLACE).getValue()).trim();
  var link = String(sheet.getRange(row, COL.LINK).getValue()).trim();
  if (!CONFIG.SECTIONS[place]) throw new Error('게시할 곳은 aistudy 또는 salarystudy만 쓸 수 있습니다.');

  var file = DriveApp.getFileById(fileIdFromLink_(link));
  var name = file.getName();
  if (!/^[A-Za-z0-9_-]+\.html$/.test(name)) {
    throw new Error('파일 이름은 영문, 숫자, _, -만 쓰고 .html로 끝나야 합니다: ' + name);
  }
  if (file.getSize() > CONFIG.MAX_BYTES) throw new Error('파일이 2MB보다 큽니다.');
  var html = file.getBlob().getDataAsString('UTF-8');

  var info = parseTutorial_(html);
  if (info.section !== place) {
    throw new Error('시트의 게시할 곳(' + place + ')과 파일 안의 구분(' + info.section + ')이 다릅니다.');
  }
  var hits = scanPii_(html);
  if (hits.length) throw new Error('개인정보로 보이는 값이 있어 올리지 않았습니다: ' + hits.join(', '));

  var id = name.replace(/\.html$/, '');
  var tutorialPath = place + '/' + name;
  putFile_(tutorialPath, html, '튜토리얼 추가: ' + info.title);

  var listPath = place + '.html';
  var cur = getFile_(listPath);
  var card = buildCard_(id, place, info);
  var next = upsertCard_(cur.text, id, card);
  putFile_(listPath, next, '목록에 카드 추가: ' + info.title, cur.sha);

  return 'https://click.seoul.kr/' + tutorialPath;
}

/* ───────── 순수 함수 (시험하기 쉽게 분리) ───────── */

function fileIdFromLink_(link) {
  var m = String(link).match(/\/d\/([-\w]{20,})/) || String(link).match(/[?&]id=([-\w]{20,})/) || String(link).match(/^([-\w]{25,})$/);
  if (!m) throw new Error('드라이브 파일 링크에서 파일 번호를 찾지 못했습니다.');
  return m[1];
}

function parseTutorial_(html) {
  var m = String(html).match(/<script type="application\/json" id="tutorial-data">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('튜토리얼 데이터를 찾지 못했습니다. 생성기에서 내려받은 파일인지 확인하세요.');
  var d;
  try { d = JSON.parse(m[1]); } catch (e) { throw new Error('튜토리얼 데이터를 읽지 못했습니다.'); }
  if (!d.title || !d.steps || !d.steps.length) throw new Error('제목이나 단계가 비어 있습니다.');
  if (!CONFIG.SECTIONS[d.section]) throw new Error('파일 안의 구분 값이 올바르지 않습니다.');
  return { section: d.section, category: d.category || '', title: String(d.title), summary: String(d.summary || '') };
}

/** 개인정보처럼 생긴 값을 찾아 돌려준다. 값 자체는 앞부분만 보여 준다. */
function scanPii_(text) {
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

function buildCard_(id, place, info) {
  var date = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
  return '<article class="item tutorial-card" data-category="' + esc_(info.category) + '" data-id="' + esc_(id) + '">\n' +
    '  <p class="item-label"><span class="badge">' + esc_(info.category || '안내') + '</span><time datetime="' + date + '">' + date + '</time></p>\n' +
    '  <h3 class="item-sub"><a href="' + place + '/' + esc_(id) + '.html">' + esc_(info.title) + '</a></h3>\n' +
    '  <p class="item-desc">' + esc_(info.summary) + '</p>\n' +
    '</article>\n';
}

/** 같은 data-id 카드가 있으면 바꾸고, 없으면 목록 맨 위에 넣는다. */
function upsertCard_(listHtml, id, card) {
  var start = '<!-- AUTO_LIST_START -->', end = '<!-- AUTO_LIST_END -->';
  var a = listHtml.indexOf(start), b = listHtml.indexOf(end);
  if (a < 0 || b < 0 || b < a) throw new Error('목록 페이지에서 카드 자리 표시를 찾지 못했습니다.');
  var head = listHtml.slice(0, a + start.length);
  var body = listHtml.slice(a + start.length, b);
  var tail = listHtml.slice(b);
  var re = new RegExp('<article class="item tutorial-card"[^>]*data-id="' + id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"[\\s\\S]*?</article>\\n?');
  if (re.test(body)) body = body.replace(re, card);
  else body = '\n' + card + body.replace(/^\n+/, '');
  return head + body + tail;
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

/* ───────── 웹앱: 생성기가 보낸 HTML을 드라이브에 올리고 시트에 한 줄 넣는다 ─────────
 * 배포: 배포 > 새 배포 > 유형 "웹 앱" > 실행 사용자 "나" > 액세스 "모든 사용자"
 * 보안: 암호(UPLOAD_KEY)가 맞아야만 동작한다. 암호는 스크립트 속성에만 둔다.
 * 스크립트 속성: UPLOAD_KEY, FOLDER_ID(드라이브 clickseoul-tutorial 폴더 ID), SHEET_ID(시트 ID)
 */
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
    if (html.length > CONFIG.MAX_BYTES) return json({ ok: false, message: '파일이 너무 큽니다.' });

    var info = parseTutorial_(html);                    // 튜토리얼 데이터가 있는지 확인
    var hits = scanPii_(html);
    if (hits.length) return json({ ok: false, message: '개인정보로 보이는 값이 있어 올리지 않았습니다: ' + hits.join(', ') });

    // 드라이브: 같은 이름이 있으면 내용만 바꾸고, 없으면 새로 만든다
    var folder = DriveApp.getFolderById(props.getProperty('FOLDER_ID'));
    var found = folder.getFilesByName(name);
    var file, isNew = !found.hasNext();
    if (isNew) file = folder.createFile(name, html, MimeType.HTML);
    else { file = found.next(); file.setContent(html); }
    var link = file.getUrl();

    // 시트: 같은 링크 줄이 있으면 다시 넣지 않는다 (중복 방지)
    var book = SpreadsheetApp.openById(props.getProperty('SHEET_ID'));
    var sheet = book.getSheets()[0];
    var last = sheet.getLastRow();
    var links = last >= 2 ? sheet.getRange(2, COL.LINK, last - 1, 1).getValues() : [];
    var dup = links.some(function (r) { return String(r[0]) === link; });
    if (!dup) {
      sheet.appendRow([info.section, link, '대기', '', info.title]);
    }
    return json({ ok: true, url: link, message: (isNew ? '새로 올림' : '다시 올림') + (dup ? ', 시트 줄은 이미 있음' : ', 시트에 한 줄 추가') });
  } catch (err) {
    return json({ ok: false, message: String(err && err.message ? err.message : err) });
  }
}
