/**
 * Apps Script gắn với Google Sheet "Punch Calm – Dữ liệu (Quotes & Feedback)", dùng chung cho nhiều app:
 *  - doGet  ?action=quotes → trả danh sách câu nhắc ở tab "Quotes" (cột A, từ dòng 2) cho Punch Calm
 *  - doPost              → ghi góp ý từ /feedback.html vào tab của từng app (xem APP_SHEETS) + email báo
 * Cách cài: xem apps-script/README.md
 */

const DEFAULT_SHEET = 'Punch calm feedback';            // Punch Calm (không gửi field app) ghi vào đây như cũ
const APP_SHEETS = { 'Ăn gì?': 'Ăn gì' };    // app -> tên tab góp ý
const QUOTES_SHEET = 'Punch calm quotes';
const SEND_EMAIL = true; // false nếu không muốn nhận email báo
const TYPES = { bug: 'Báo lỗi', idea: 'Ý tưởng', other: 'Khác' };

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || '';
  if (action !== 'quotes') return json_({ ok: true, hint: 'Dùng ?action=quotes' });
  const sheet = SpreadsheetApp.getActive().getSheetByName(QUOTES_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return json_({ quotes: [] });
  const quotes = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues()
    .map(function (r) { return String(r[0]).trim(); })
    .filter(function (q) { return q.length > 1; })
    .slice(0, 500);
  return json_({ quotes: quotes });
}

function doPost(e) {
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (data.kind === 'error') return logError_(data);
    const message = String(data.message || '').trim().slice(0, 2000);
    if (message.length < 3) return json_({ ok: false, error: 'empty' });

    const app = String(data.app || 'Punch Calm').slice(0, 30);
    const type = TYPES[data.type] || TYPES.other;
    const contact = String(data.contact || '').trim().slice(0, 120);
    const page = String(data.page || '').slice(0, 300);
    const ua = String(data.userAgent || '').slice(0, 300);

    // Chặn spam đơn giản: tối đa 20 góp ý mỗi 10 phút cho toàn bộ script.
    const cache = CacheService.getScriptCache();
    const count = Number(cache.get('rate') || 0);
    if (count >= 20) return json_({ ok: false, error: 'rate' });
    cache.put('rate', String(count + 1), 600);

    const sheet = getSheet_(APP_SHEETS[app] || DEFAULT_SHEET);
    // Thêm ' trước nội dung để Sheet không hiểu nhầm thành công thức.
    sheet.appendRow([new Date(), type, safe_(message), safe_(contact), page, ua, 'Mới']);

    if (SEND_EMAIL) {
      MailApp.sendEmail({
        to: Session.getEffectiveUser().getEmail(),
        subject: '[' + app + '] ' + type + ': ' + message.slice(0, 60),
        body: 'Loại: ' + type + '\nLiên hệ: ' + (contact || '(không để lại)') +
          '\n\n' + message + '\n\nXem tất cả: ' + SpreadsheetApp.getActive().getUrl(),
      });
    }
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

/**
 * Báo lỗi / crash tự động từ app (src/telemetry/errorLog.ts) → tab ERRORS_SHEET.
 * Không gửi email, giới hạn riêng (không ăn vào giới hạn của góp ý).
 */
function logError_(data) {
  const cache = CacheService.getScriptCache();
  const count = Number(cache.get('errRate') || 0);
  if (count >= 300) return json_({ ok: false, error: 'rate' }); // tối đa 300 lỗi / 10 phút
  cache.put('errRate', String(count + 1), 600);

  const s = function (v, n) { return safe_(String(v == null ? '' : v).slice(0, n)); };
  const sheet = getErrorSheet_();
  sheet.appendRow([
    new Date(), s(data.app || 'Punch Calm', 30), s(data.level, 10), s(data.name, 80), s(data.message, 500),
    s(data.inApp, 30), s(data.build, 40), s(data.session, 20), s(JSON.stringify(data.context || {}), 1500),
    s(data.breadcrumbs, 3000), s(data.stack, 3000), s(data.page, 200), s(data.userAgent, 300),
  ]);
  return json_({ ok: true });
}

const ERRORS_SHEET = 'Punch calm errors';
function getErrorSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sheet = ss.getSheetByName(ERRORS_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(ERRORS_SHEET);
    sheet.appendRow(['Thời gian', 'App', 'Mức', 'Loại lỗi', 'Nội dung', 'Trong app', 'Bản build', 'Phiên',
      'Trạng thái game', 'Các bước trước lỗi', 'Stack', 'Trang', 'Trình duyệt']);
    sheet.setFrozenRows(1);
    sheet.getRange('A1:M1').setFontWeight('bold').setBackground('#f3f3f3');
    sheet.setColumnWidth(5, 380);
  }
  return sheet;
}

function getSheet_(name) {
  const ss = SpreadsheetApp.getActive();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(['Thời gian', 'Loại', 'Nội dung', 'Liên hệ', 'Trang', 'Trình duyệt', 'Trạng thái']);
    sheet.setFrozenRows(1);
    sheet.getRange('A1:G1').setFontWeight('bold').setBackground('#f3f3f3');
    sheet.setColumnWidth(3, 420);
  }
  return sheet;
}

function safe_(s) {
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Chạy hàm này 1 lần trong trình soạn thảo để cấp quyền và tạo các tab góp ý. */
function setup() {
  getSheet_(DEFAULT_SHEET);
  Object.keys(APP_SHEETS).forEach(function (k) { getSheet_(APP_SHEETS[k]); });
  getErrorSheet_();
}
