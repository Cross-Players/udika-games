'use strict';

const crypto = require('crypto');

/**
 * Unbiased CSPRNG integer in [0, maxExclusive)
 */
function csprngInt(maxExclusive) {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error('maxExclusive must be a positive integer');
  }
  return crypto.randomInt(0, maxExclusive);
}

/**
 * Partial Fisher-Yates sampling without replacement using OS CSPRNG
 */
function sampleWithoutReplacement(items, count) {
  if (!Array.isArray(items)) throw new Error('items must be an array');
  if (count < 0 || count > items.length) {
    throw new Error(`Cannot sample ${count} from ${items.length} items`);
  }
  const pool = items.slice();
  const result = [];
  for (let i = 0; i < count; i++) {
    const j = i + csprngInt(pool.length - i);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
    result.push(pool[i]);
  }
  return result;
}

/**
 * Full Fisher-Yates shuffle using OS CSPRNG
 */
function shuffleArray(items) {
  return sampleWithoutReplacement(items, items.length);
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(typeof data === 'string' ? data : JSON.stringify(data)).digest('hex');
}

function escapeCsvCell(val) {
  const s = String(val == null ? '' : val);
  // Prevent CSV formula injection (R012, R187)
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Parse participant list from raw text (CSV/TSV/lines) with validation (R001-R012, R076-R086)
 */
function parseParticipantsInput(rawText, mode = 'replace', existingList = []) {
  const lines = String(rawText || '')
    .normalize('NFC')
    .split(/\r?\n/);

  const valid = [];
  const rejected = [];
  const duplicateCodes = [];
  const seenCodes = new Set();

  if (mode === 'append') {
    for (const p of existingList) {
      if (p.code) seenCodes.add(String(p.code).toLowerCase());
    }
  }

  let emptyLines = 0;
  let lineIndex = 0;

  for (const rawLine of lines) {
    lineIndex++;
    const line = rawLine.trim();
    if (!line) {
      emptyLines++;
      continue;
    }

    // Split by tab, semicolon, comma, or pipe
    const parts = line.split(/[\t;|,]/).map((s) => s.trim());

    // Skip obvious header row on line 1
    if (
      lineIndex === 1 &&
      parts.some((p) => /^(mã|ma|code|id|stt|họ tên|ho ten|name|phòng ban|department)$/i.test(p))
    ) {
      rejected.push({ line: lineIndex, raw: rawLine, reason: 'Dòng tiêu đề (tự động bỏ qua)' });
      continue;
    }

    let code = '';
    let name = '';
    let dept = '';
    let custom = '';

    if (parts.length === 1) {
      // Single column: decide if code-only or name-only
      if (/^[A-Za-z0-9_-]+$/.test(parts[0]) && /\d/.test(parts[0])) {
        code = parts[0];
        name = `Mã ${parts[0]}`;
      } else {
        name = parts[0];
        code = String(existingList.length + valid.length + 1).padStart(4, '0');
      }
    } else {
      code = parts[0];
      name = parts[1] || `Mã ${parts[0]}`;
      dept = parts[2] || '';
      custom = parts[3] || '';
    }

    // Check scientific notation loss of precision (R076)
    if (/^\d+(\.\d+)?e\+\d+$/i.test(code)) {
      rejected.push({
        line: lineIndex,
        raw: rawLine,
        reason: 'Mã bị biến dạng ký hiệu khoa học (R076) - cần file gốc dạng chuỗi'
      });
      continue;
    }

    if (code.length > 64) {
      rejected.push({ line: lineIndex, raw: rawLine, reason: 'Mã quá dài (>64 ký tự)' });
      continue;
    }

    const codeKey = code.toLowerCase();
    if (seenCodes.has(codeKey)) {
      duplicateCodes.push({ line: lineIndex, code, name, reason: 'Trùng mã định danh (R005/R016)' });
      rejected.push({ line: lineIndex, raw: rawLine, reason: `Trùng mã định danh: ${code}` });
      continue;
    }

    seenCodes.add(codeKey);
    valid.push({
      id: `P_${crypto.randomUUID().slice(0, 8)}_${lineIndex}`,
      code: String(code), // Preserve leading zeros (R008, R161)
      name: String(name),
      dept: String(dept),
      custom: String(custom),
      eligible: true,
      hasWon: false,
      wonPrizeId: null,
      wonRoundId: null,
      claimStatus: 'PENDING' // PENDING, CLAIMED, ABSENT, DECLINED
    });
  }

  return {
    totalLines: lines.length,
    emptyLines,
    validCount: valid.length,
    rejectedCount: rejected.length,
    duplicateCount: duplicateCodes.length,
    participants: mode === 'append' ? existingList.concat(valid) : valid,
    rejected,
    duplicateCodes
  };
}

function createDefaultProject() {
  const defaultRaw = [
    '00101,Nguyễn Văn An,Khối Công Nghệ,Bàn 01',
    '00102,Trần Thị Bình,Khối Kinh Doanh,Bàn 01',
    '00103,Lê Hoàng Cường,Khối Tài Chính,Bàn 02',
    '00104,Phạm Minh Dung,Khối Nhân Sự,Bàn 02',
    '00105,Hoàng Gia Huy,Khối Công Nghệ,Bàn 03',
    '00106,Vũ Thị Lan Anh,Khối Marketing,Bàn 03',
    '00107,Đặng Quốc Khánh,Khối Vận Hành,Bàn 04',
    '00108,Bùi Phương Thảo,Khối Kinh Doanh,Bàn 04',
    '00109,Đỗ Tuấn Kiệt,Khối Công Nghệ,Bàn 05',
    '00110,Ngô Thanh Hà,Khối Tài Chính,Bàn 05',
    '00111,Dương Gia Bảo,Khối Sản Xuất,Bàn 06',
    '00112,Lý Ngọc Ánh,Khối Marketing,Bàn 06',
    '00113,Trương Đình Phong,Khối Vận Hành,Bàn 07',
    '00114,Mai Thảo Nguyên,Khối Nhân Sự,Bàn 07',
    '00115,Phan Nhật Minh,Khối Công Nghệ,Bàn 08',
    '00116,Hồ Bích Ngọc,Khối Kinh Doanh,Bàn 08',
    '00117,Tạ Quang Vinh,Khối Sản Xuất,Bàn 09',
    '00118,Lương Thu Trang,Khối Tài Chính,Bàn 09',
    '00119,Võ Minh Quân,Khối Công Nghệ,Bàn 10',
    '00120,Đinh Bảo Châu,Khối Marketing,Bàn 10',
    '00121,Nguyễn Hải Đăng,Khối Vận Hành,Bàn 11',
    '00122,Trần Khánh Linh,Khối Nhân Sự,Bàn 11',
    '00123,Lê Trọng Tấn,Khối Sản Xuất,Bàn 12',
    '00124,Phạm Yến Nhi,Khối Kinh Doanh,Bàn 12'
  ].join('\n');

  const parsed = parseParticipantsInput(defaultRaw, 'replace', []);

  return {
    id: 'PRJ_UDIKA_2026',
    code: 'YEP-2026',
    name: 'GALA YEAR END PARTY 2026',
    client: 'UDIKA EVENT & GAMESHOW',
    date: '2026-11-25',
    location: 'Grand Ballroom - Trung Tâm Hội Nghị',
    slogan: 'FAIR CHANCE – REAL WINNERS',
    theme: 'luxury-gold', // luxury-gold, fortune-red, future-tech, emerald-premium, corporate-minimal, festival-neon
    aspectRatio: '16:9',
    displayFormat: 'CODE_NAME_DEPT', // CODE_ONLY, NAME_ONLY, CODE_NAME, CODE_NAME_DEPT
    status: 'READY', // DRAFT, PREPARED, READY, LOCKED, DRAWING, COMPLETED, ARCHIVED
    rehearsalMode: false,
    lockedSnapshotHash: null,
    lockedAt: null,
    algorithmVersion: 'UDIKA-CSPRNG-FY-v1.0',
    currentPrizeId: 'PRZ_MAY_MAN',
    activeAnimation: null,
    participants: parsed.participants,
    prizes: [
      {
        id: 'PRZ_MAY_MAN',
        name: 'Giải May Mắn',
        giftName: 'Voucher Mua Sắm 1.000.000đ',
        sponsor: 'UDIKA Corp',
        totalSlots: 6,
        drawnCount: 0,
        perTurn: 3,
        drawStyle: 'BATCH_GRID', //DIGIT_REEL, NAME_REEL, WHEEL, LOTTO_CAGE, GIFT_BOX, BATCH_GRID
        durationSec: 5,
        order: 1
      },
      {
        id: 'PRZ_KHUYEN_KHICH',
        name: 'Giải Khuyến Khích',
        giftName: 'Tai Nghe Không Dây Cao Cấp',
        sponsor: 'UDIKA Audio',
        totalSlots: 4,
        drawnCount: 0,
        perTurn: 2,
        drawStyle: 'NAME_REEL',
        durationSec: 6,
        order: 2
      },
      {
        id: 'PRZ_BA',
        name: 'Giải Ba',
        giftName: 'Đồng Hồ Thông Minh SmartWatch',
        sponsor: 'UDIKA Tech',
        totalSlots: 2,
        drawnCount: 0,
        perTurn: 1,
        drawStyle: 'WHEEL',
        durationSec: 7,
        order: 3
      },
      {
        id: 'PRZ_NHI',
        name: 'Giải Nhì',
        giftName: 'Máy Tính Bảng Tablet Pro',
        sponsor: 'UDIKA Digital',
        totalSlots: 2,
        drawnCount: 0,
        perTurn: 1,
        drawStyle: 'LOTTO_CAGE',
        durationSec: 8,
        order: 4
      },
      {
        id: 'PRZ_NHAT',
        name: 'Giải Nhất',
        giftName: 'Điện Thoại Flagship 512GB',
        sponsor: 'UDIKA Mobile',
        totalSlots: 1,
        drawnCount: 0,
        perTurn: 1,
        drawStyle: 'GIFT_BOX',
        durationSec: 9,
        order: 5
      },
      {
        id: 'PRZ_DAC_BIET',
        name: 'Giải Đặc Biệt',
        giftName: 'Xe Máy Điện Cao Cấp & 80.000.000đ',
        sponsor: 'Tập Đoàn UDIKA',
        totalSlots: 1,
        drawnCount: 0,
        perTurn: 1,
        drawStyle: 'DIGIT_REEL',
        durationSec: 10,
        order: 6
      }
    ],
    drawRounds: [],
    rehearsalRounds: [],
    idempotencyMap: {},
    auditLog: [
      {
        id: 'AUD_INIT',
        timestamp: new Date().toISOString(),
        actor: 'SYSTEM',
        action: 'PROJECT_CREATED',
        details: 'Khởi tạo dự án mặc định với Fair Draw Engine CSPRNG'
      }
    ]
  };
}

class LuckyDrawEngine {
  constructor(initialProject, onPersist) {
    this.project = initialProject || createDefaultProject();
    this.onPersist = onPersist || (() => {});
  }

  persist() {
    this.onPersist(this.project);
  }

  logAudit(actor, action, details) {
    this.project.auditLog.unshift({
      id: `AUD_${Date.now()}_${csprngInt(10000)}`,
      timestamp: new Date().toISOString(),
      actor,
      action,
      details
    });
    if (this.project.auditLog.length > 500) {
      this.project.auditLog.length = 500;
    }
  }

  getEligiblePool() {
    return this.project.participants.filter((p) => p.eligible && !p.hasWon);
  }

  getSummary() {
    const totalParticipants = this.project.participants.length;
    const eligibleCount = this.getEligiblePool().length;
    const wonCount = this.project.participants.filter((p) => p.hasWon).length;
    const totalPrizeSlots = this.project.prizes.reduce((acc, p) => acc + p.totalSlots, 0);
    const drawnPrizeSlots = this.project.prizes.reduce((acc, p) => acc + p.drawnCount, 0);
    return {
      totalParticipants,
      eligibleCount,
      wonCount,
      totalPrizeSlots,
      drawnPrizeSlots,
      remainingPrizeSlots: Math.max(0, totalPrizeSlots - drawnPrizeSlots)
    };
  }

  updateSettings(payload, actor = 'ADMIN') {
    const allowedWhenLocked = ['theme', 'aspectRatio', 'displayFormat', 'currentPrizeId', 'rehearsalMode'];
    const isLocked = ['LOCKED', 'DRAWING', 'COMPLETED'].includes(this.project.status);

    for (const key of Object.keys(payload)) {
      if (isLocked && !allowedWhenLocked.includes(key)) {
        throw new Error(`Dữ liệu đã khóa (${this.project.status}). Không thể sửa trường ${key} (R137).`);
      }
    }

    if (payload.name != null) this.project.name = String(payload.name);
    if (payload.code != null) this.project.code = String(payload.code);
    if (payload.client != null) this.project.client = String(payload.client);
    if (payload.date != null) this.project.date = String(payload.date);
    if (payload.location != null) this.project.location = String(payload.location);
    if (payload.slogan != null) this.project.slogan = String(payload.slogan);
    if (payload.theme != null) this.project.theme = String(payload.theme);
    if (payload.aspectRatio != null) this.project.aspectRatio = String(payload.aspectRatio);
    if (payload.displayFormat != null) this.project.displayFormat = String(payload.displayFormat);
    if (payload.currentPrizeId != null) this.project.currentPrizeId = String(payload.currentPrizeId);
    if (typeof payload.rehearsalMode === 'boolean') {
      this.project.rehearsalMode = payload.rehearsalMode;
    }

    this.logAudit(actor, 'UPDATE_SETTINGS', `Cập nhật cấu hình chương trình`);
    this.persist();
    return this.project;
  }

  importParticipants(rawText, mode = 'replace', actor = 'ADMIN') {
    if (['LOCKED', 'DRAWING', 'COMPLETED'].includes(this.project.status)) {
      throw new Error('Danh sách đã khóa trước khi quay. Không thể sửa hoặc nhập đè danh sách (R017, R137).');
    }
    const report = parseParticipantsInput(rawText, mode, this.project.participants);
    this.project.participants = report.participants;
    this.project.status = 'READY';
    this.logAudit(
      actor,
      'IMPORT_PARTICIPANTS',
      `Nhập danh sách (${mode}): ${report.validCount} hợp lệ, ${report.rejectedCount} từ chối`
    );
    this.persist();
    return report;
  }

  savePrize(prizeData, actor = 'ADMIN') {
    if (['LOCKED', 'DRAWING', 'COMPLETED'].includes(this.project.status)) {
      throw new Error('Cơ cấu giải đã khóa. Không thể thêm hoặc sửa giải sau khi khóa (R025, R108).');
    }
    const totalSlots = Math.max(1, parseInt(prizeData.totalSlots, 10) || 1);
    const perTurn = Math.max(1, Math.min(totalSlots, parseInt(prizeData.perTurn, 10) || 1));
    const durationSec = Math.max(3, Math.min(60, parseInt(prizeData.durationSec, 10) || 8));

    if (prizeData.id) {
      const idx = this.project.prizes.findIndex((p) => p.id === prizeData.id);
      if (idx >= 0) {
        this.project.prizes[idx] = {
          ...this.project.prizes[idx],
          name: String(prizeData.name || this.project.prizes[idx].name),
          giftName: String(prizeData.giftName || this.project.prizes[idx].giftName),
          sponsor: String(prizeData.sponsor ?? this.project.prizes[idx].sponsor),
          totalSlots,
          perTurn,
          drawStyle: String(prizeData.drawStyle || this.project.prizes[idx].drawStyle),
          durationSec
        };
      }
    } else {
      const newPrize = {
        id: `PRZ_${Date.now()}`,
        name: String(prizeData.name || 'Giải Mới'),
        giftName: String(prizeData.giftName || 'Phần quà sự kiện'),
        sponsor: String(prizeData.sponsor || ''),
        totalSlots,
        drawnCount: 0,
        perTurn,
        drawStyle: String(prizeData.drawStyle || 'DIGIT_REEL'),
        durationSec,
        order: this.project.prizes.length + 1
      };
      this.project.prizes.push(newPrize);
    }

    this.logAudit(actor, 'SAVE_PRIZE', `Cập nhật cơ cấu giải: ${prizeData.name}`);
    this.persist();
    return this.project.prizes;
  }

  deletePrize(prizeId, actor = 'ADMIN') {
    if (['LOCKED', 'DRAWING', 'COMPLETED'].includes(this.project.status)) {
      throw new Error('Cơ cấu giải đã khóa.');
    }
    this.project.prizes = this.project.prizes.filter((p) => p.id !== prizeId);
    if (this.project.currentPrizeId === prizeId && this.project.prizes[0]) {
      this.project.currentPrizeId = this.project.prizes[0].id;
    }
    this.logAudit(actor, 'DELETE_PRIZE', `Xóa giải ${prizeId}`);
    this.persist();
  }

  lockProject(actor = 'ADMIN') {
    const eligible = this.getEligiblePool();
    const totalSlots = this.project.prizes.reduce((s, p) => s + (p.totalSlots - p.drawnCount), 0);
    if (eligible.length === 0) {
      throw new Error('Danh sách tham gia trống. Không thể khóa để quay (R106).');
    }
    if (totalSlots > eligible.length) {
      throw new Error(
        `Tổng số suất giải (${totalSlots}) vượt quá số người đủ điều kiện (${eligible.length}) (R033).`
      );
    }

    const snapshotPayload = {
      projectCode: this.project.code,
      algorithmVersion: this.project.algorithmVersion,
      participants: this.project.participants.map((p) => ({ id: p.id, code: p.code, name: p.name })),
      prizes: this.project.prizes.map((p) => ({
        id: p.id,
        name: p.name,
        totalSlots: p.totalSlots,
        perTurn: p.perTurn
      }))
    };

    this.project.lockedSnapshotHash = sha256Hex(snapshotPayload);
    this.project.lockedAt = new Date().toISOString();
    this.project.status = 'LOCKED';
    this.logAudit(
      actor,
      'LOCK_PROJECT',
      `Khóa danh sách & cơ cấu giải. Snapshot SHA-256: ${this.project.lockedSnapshotHash.slice(0, 16)}...`
    );
    this.persist();
    return {
      status: this.project.status,
      lockedAt: this.project.lockedAt,
      lockedSnapshotHash: this.project.lockedSnapshotHash
    };
  }

  /**
   * Execute Fair Draw transaction (Section 05 & 06)
   * Strictly prohibits pre-selecting winners, weights, or altering committed results.
   */
  executeDraw({ requestId, prizeId, actor = 'MC' }) {
    if (!requestId) throw new Error('Thiếu requestId để đảm bảo idempotency (R029).');

    // Idempotency check (R029): return same round if requestId already committed
    if (this.project.idempotencyMap[requestId]) {
      const existingRoundId = this.project.idempotencyMap[requestId];
      const existing =
        this.project.drawRounds.find((r) => r.roundId === existingRoundId) ||
        this.project.rehearsalRounds.find((r) => r.roundId === existingRoundId);
      if (existing) return { idempotentReplay: true, round: existing };
    }

    const targetPrizeId = prizeId || this.project.currentPrizeId;
    const prize = this.project.prizes.find((p) => p.id === targetPrizeId);
    if (!prize) throw new Error('Không tìm thấy giải thưởng hợp lệ (R101).');

    // Rehearsal Mode (Section 08, R019, R107, R194): completely separate from official data
    if (this.project.rehearsalMode) {
      const pool = this.project.participants.slice();
      const count = Math.min(prize.perTurn, prize.totalSlots, pool.length);
      if (count <= 0) throw new Error('Không đủ người để quay thử.');
      const sampled = sampleWithoutReplacement(pool, count);
      const nowMs = Date.now();
      const rehearsalRound = {
        roundId: `REH_${nowMs}_${csprngInt(10000)}`,
        requestId,
        isRehearsal: true,
        prizeId: prize.id,
        prizeName: `${prize.name} (TỔNG DUYỆT)`,
        giftName: prize.giftName,
        drawStyle: prize.drawStyle,
        durationSec: prize.durationSec,
        startedAtMs: nowMs,
        revealAtMs: nowMs + prize.durationSec * 1000,
        state: 'ANIMATING', // ANIMATING, REVEALED
        winners: sampled.map((w) => ({
          participantId: w.id,
          code: w.code,
          name: w.name,
          dept: w.dept,
          custom: w.custom
        })),
        verificationHash: sha256Hex({ requestId, isRehearsal: true, winners: sampled.map((w) => w.id) })
      };
      this.project.rehearsalRounds.unshift(rehearsalRound);
      this.project.idempotencyMap[requestId] = rehearsalRound.roundId;
      this.project.activeAnimation = rehearsalRound;
      this.logAudit(actor, 'REHEARSAL_DRAW', `Quay tổng duyệt giải ${prize.name} (${count} suất)`);
      this.persist();
      return { idempotentReplay: false, round: rehearsalRound };
    }

    // Official Draw checks
    if (this.project.status === 'COMPLETED') {
      throw new Error('Chương trình đã kết thúc và khóa biên bản (R198).');
    }
    if (!['LOCKED', 'DRAWING'].includes(this.project.status)) {
      this.lockProject(actor);
    }

    const remainingSlots = prize.totalSlots - prize.drawnCount;
    if (remainingSlots <= 0) {
      throw new Error(`Giải "${prize.name}" đã quay đủ ${prize.totalSlots} suất (R102).`);
    }

    const eligiblePool = this.getEligiblePool();
    const drawCount = Math.min(prize.perTurn, remainingSlots, eligiblePool.length);
    if (drawCount <= 0) {
      throw new Error('Không còn đủ người đủ điều kiện để quay (R033).');
    }

    // Atomic CSPRNG selection without replacement (Section 05)
    const winners = sampleWithoutReplacement(eligiblePool, drawCount);
    const nowMs = Date.now();
    const roundId = `RND_${nowMs}_${csprngInt(100000)}`;

    const winnerRecords = winners.map((w, idx) => ({
      slotId: `${prize.id}_SLOT_${prize.drawnCount + idx + 1}`,
      participantId: w.id,
      code: w.code,
      name: w.name,
      dept: w.dept,
      custom: w.custom,
      claimStatus: 'PENDING'
    }));

    const verificationHash = sha256Hex({
      roundId,
      requestId,
      snapshotHash: this.project.lockedSnapshotHash,
      prizeId: prize.id,
      winners: winnerRecords.map((w) => ({ slotId: w.slotId, id: w.participantId, code: w.code })),
      eligibleBefore: eligiblePool.length,
      eligibleAfter: eligiblePool.length - drawCount
    });

    // Commit in-memory transaction before persistence
    for (const w of winners) {
      w.hasWon = true;
      w.wonPrizeId = prize.id;
      w.wonRoundId = roundId;
    }
    prize.drawnCount += drawCount;
    this.project.status = 'DRAWING';

    const round = {
      roundId,
      requestId,
      isRehearsal: false,
      prizeId: prize.id,
      prizeName: prize.name,
      giftName: prize.giftName,
      drawStyle: prize.drawStyle,
      durationSec: prize.durationSec,
      startedAtMs: nowMs,
      revealAtMs: nowMs + prize.durationSec * 1000,
      state: 'ANIMATING', // ANIMATING, PAUSED, REVEALED
      pausedRemainingMs: null,
      eligibleBefore: eligiblePool.length,
      eligibleAfter: eligiblePool.length - drawCount,
      winners: winnerRecords,
      verificationHash,
      createdAt: new Date(nowMs).toISOString()
    };

    this.project.drawRounds.unshift(round);
    this.project.idempotencyMap[requestId] = roundId;
    this.project.activeAnimation = round;

    this.logAudit(
      actor,
      'OFFICIAL_DRAW_COMMIT',
      `Quay chính thức ${prize.name} (${drawCount} người trúng, còn lại ${round.eligibleAfter} người đủ điều kiện). Mã kiểm chứng: ${verificationHash.slice(0, 12)}`
    );
    this.persist();
    return { idempotentReplay: false, round };
  }

  /**
   * Replacement draw ONLY when an existing winner is verified ABSENT or DECLINED (Section 07, R027, R051, R052, R110)
   */
  executeReplacementDraw({ requestId, originalRoundId, participantId, reason, approvedBy, actor = 'MC' }) {
    if (!reason || !approvedBy) {
      throw new Error('Quay thay thế bắt buộc phải có lý do và người giám sát phê duyệt độc lập (R027).');
    }
    if (this.project.idempotencyMap[requestId]) {
      const existingId = this.project.idempotencyMap[requestId];
      const existing = this.project.drawRounds.find((r) => r.roundId === existingId);
      if (existing) return { idempotentReplay: true, round: existing };
    }

    const origRound = this.project.drawRounds.find((r) => r.roundId === originalRoundId);
    if (!origRound) throw new Error('Không tìm thấy lượt quay gốc.');
    const winnerSlot = origRound.winners.find((w) => w.participantId === participantId);
    if (!winnerSlot) throw new Error('Không tìm thấy người trúng gốc trong lượt này.');

    const participant = this.project.participants.find((p) => p.id === participantId);
    if (participant) {
      participant.claimStatus = 'ABSENT_REPLACED';
    }
    winnerSlot.claimStatus = 'ABSENT_REPLACED';
    winnerSlot.replacedReason = reason;
    winnerSlot.approvedBy = approvedBy;

    const eligiblePool = this.getEligiblePool();
    if (eligiblePool.length === 0) {
      throw new Error('Không còn người đủ điều kiện để quay thay thế.');
    }

    const [newWinner] = sampleWithoutReplacement(eligiblePool, 1);
    newWinner.hasWon = true;
    newWinner.wonPrizeId = origRound.prizeId;

    const nowMs = Date.now();
    const roundId = `REP_${nowMs}_${csprngInt(100000)}`;
    newWinner.wonRoundId = roundId;

    const replacementRecord = {
      slotId: winnerSlot.slotId, // Linked to original slot (R110 - does NOT increase total prize slots)
      replacedParticipantId: participantId,
      replacedCode: winnerSlot.code,
      replacedName: winnerSlot.name,
      reason,
      approvedBy,
      participantId: newWinner.id,
      code: newWinner.code,
      name: newWinner.name,
      dept: newWinner.dept,
      custom: newWinner.custom,
      claimStatus: 'PENDING'
    };

    const round = {
      roundId,
      requestId,
      isRehearsal: false,
      isReplacement: true,
      originalRoundId,
      prizeId: origRound.prizeId,
      prizeName: `${origRound.prizeName} (Quay Thay Thế)`,
      giftName: origRound.giftName,
      drawStyle: origRound.drawStyle,
      durationSec: 5,
      startedAtMs: nowMs,
      revealAtMs: nowMs + 5000,
      state: 'ANIMATING',
      eligibleBefore: eligiblePool.length,
      eligibleAfter: eligiblePool.length - 1,
      winners: [replacementRecord],
      verificationHash: sha256Hex({ roundId, originalRoundId, slotId: winnerSlot.slotId, newWinner: newWinner.id }),
      createdAt: new Date(nowMs).toISOString()
    };

    this.project.drawRounds.unshift(round);
    this.project.idempotencyMap[requestId] = roundId;
    this.project.activeAnimation = round;

    this.logAudit(
      actor,
      'REPLACEMENT_DRAW',
      `Quay thay thế suất ${winnerSlot.slotId} (vắng mặt: ${winnerSlot.code} - ${winnerSlot.name}, lý do: ${reason}, duyệt bởi: ${approvedBy}) -> Người trúng mới: ${newWinner.code} - ${newWinner.name}`
    );
    this.persist();
    return { idempotentReplay: false, round };
  }

  /**
   * Timeline controls only affect visual presentation, NEVER alter the committed result (R021, R065, R170)
   */
  controlAnimation(action, actor = 'MC') {
    const anim = this.project.activeAnimation;
    if (!anim) return null;
    const now = Date.now();

    if (action === 'PAUSE' && anim.state === 'ANIMATING') {
      anim.state = 'PAUSED';
      anim.pausedRemainingMs = Math.max(500, anim.revealAtMs - now);
    } else if (action === 'RESUME' && anim.state === 'PAUSED') {
      anim.state = 'ANIMATING';
      anim.revealAtMs = now + (anim.pausedRemainingMs || 2000);
      anim.pausedRemainingMs = null;
    } else if (action === 'REVEAL_NOW' || action === 'STATIC_REVEAL') {
      anim.state = 'REVEALED';
      anim.revealAtMs = now;
      anim.staticFallback = action === 'STATIC_REVEAL';
    } else if (action === 'REPLAY') {
      anim.state = 'ANIMATING';
      anim.startedAtMs = now;
      anim.revealAtMs = now + (anim.durationSec || 5) * 1000;
      anim.staticFallback = false;
    }

    this.logAudit(actor, `ANIM_${action}`, `Điều khiển hiệu ứng lượt ${anim.roundId}: ${action}`);
    this.persist();
    return anim;
  }

  updateClaimStatus({ roundId, participantId, status, actor = 'ADMIN' }) {
    const round = this.project.drawRounds.find((r) => r.roundId === roundId);
    if (!round) throw new Error('Không tìm thấy lượt quay.');
    const w = round.winners.find((x) => x.participantId === participantId);
    if (!w) throw new Error('Không tìm thấy người trúng.');
    w.claimStatus = status;
    const p = this.project.participants.find((x) => x.id === participantId);
    if (p) p.claimStatus = status;
    this.logAudit(actor, 'CLAIM_STATUS', `Cập nhật nhận giải ${w.code} (${w.name}): ${status}`);
    this.persist();
    return w;
  }

  reconcile() {
    const summary = this.getSummary();
    const wonInList = this.project.participants.filter((p) => p.hasWon);
    const activeWinnersInRounds = [];
    for (const r of this.project.drawRounds) {
      for (const w of r.winners) {
        if (w.claimStatus !== 'ABSENT_REPLACED') {
          activeWinnersInRounds.push(w);
        }
      }
    }
    const uniqueWinnerIds = new Set(wonInList.map((p) => p.id));
    const hasDuplicates = uniqueWinnerIds.size !== wonInList.length;

    return {
      passed: !hasDuplicates && activeWinnersInRounds.length === summary.drawnPrizeSlots,
      summary,
      activeEffectiveWinners: activeWinnersInRounds.length,
      totalHistoricalWinners: wonInList.length,
      zeroDuplicateWinners: !hasDuplicates,
      snapshotHash: this.project.lockedSnapshotHash,
      algorithmVersion: this.project.algorithmVersion
    };
  }

  exportCsvReport() {
    const rows = [
      ['Mã Chương Trình', this.project.code, 'Tên Chương Trình', this.project.name],
      ['Thuật Toán', this.project.algorithmVersion, 'Snapshot SHA-256', this.project.lockedSnapshotHash || 'Chưa khóa'],
      [],
      ['Mã Lượt', 'Giải Thưởng', 'Phần Quà', 'Mã Dự Thưởng', 'Họ Tên', 'Đơn Vị', 'Trạng Thái Nhận Giải', 'Mã Kiểm Chứng', 'Thời Gian']
    ];

    for (const r of this.project.drawRounds.slice().reverse()) {
      for (const w of r.winners) {
        rows.push([
          r.roundId,
          r.prizeName,
          r.giftName,
          `\t${w.code}`, // Preserve leading zeros in Excel
          w.name,
          w.dept || '',
          w.claimStatus,
          r.verificationHash.slice(0, 16),
          r.createdAt
        ]);
      }
    }

    return '\uFEFF' + rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  }
}

module.exports = {
  csprngInt,
  sampleWithoutReplacement,
  shuffleArray,
  sha256Hex,
  escapeCsvCell,
  parseParticipantsInput,
  createDefaultProject,
  LuckyDrawEngine
};
