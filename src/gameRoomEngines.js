'use strict';

const crypto = require('crypto');
const { csprngInt, shuffleArray, sha256Hex, escapeCsvCell } = require('./luckyDrawEngine');

const VALID_LIFECYCLE = [
  'DRAFT',
  'LOBBY',
  'PRACTICE',
  'READY',
  'COUNTDOWN',
  'RUNNING',
  'PAUSED',
  'RECOVERING',
  'RESUMING',
  'ROUND_INVALIDATED',
  'REVIEWING',
  'FINISHED',
  'PUBLISHED',
  'ARCHIVED',
  'CANCELLED',
  'EMERGENCY_STOP'
];

/**
 * Default Challenge Bank for G02: THE LAST ONE
 */
const DEFAULT_LAST_ONE_CHALLENGES = [
  {
    id: 'CH_01',
    roundNumber: 1,
    category: 'SAFE_DOOR',
    title: 'Vòng 1 (Khởi Động) – Cánh Cửa An Toàn',
    prompt: 'Manh mối: "Cửa số lẻ luôn khóa, cửa chia hết cho 4 dẫn tới hố sâu." Hãy chọn cánh cửa an toàn!',
    observeSec: 0,
    answerSec: 12,
    options: [
      { id: 'A', label: 'Cửa số 1' },
      { id: 'B', label: 'Cửa số 2' },
      { id: 'C', label: 'Cửa số 3' },
      { id: 'D', label: 'Cửa số 4' }
    ],
    correctAnswer: 'B'
  },
  {
    id: 'CH_02',
    roundNumber: 2,
    category: 'OBSERVATION',
    title: 'Vòng 2 (Khởi Động) – Quan Sát Tinh Anh',
    prompt: 'Quan sát bảng biểu tượng kho báu trong 5 giây: [💎, 🏆, 🚀, 👑, ⚡]. Biểu tượng đứng ngay sau chiếc Cúp 🏆 là gì?',
    observeContent: '💎   🏆   🚀   👑   ⚡',
    observeSec: 4,
    answerSec: 12,
    options: [
      { id: 'A', label: '💎 Kim Cương' },
      { id: 'B', label: '🚀 Tên Lửa' },
      { id: 'C', label: '👑 Vương Miện' },
      { id: 'D', label: '⚡ Tia Chớp' }
    ],
    correctAnswer: 'B'
  },
  {
    id: 'CH_03',
    roundNumber: 3,
    category: 'REASONING',
    title: 'Vòng 3 (Tăng Tốc) – Suy Luận Quy Luật',
    prompt: 'Tìm số tiếp theo trong dãy mật mã: 2, 6, 12, 20, 30, ...?',
    observeSec: 0,
    answerSec: 14,
    options: [
      { id: 'A', label: '38' },
      { id: 'B', label: '40' },
      { id: 'C', label: '42' },
      { id: 'D', label: '44' }
    ],
    correctAnswer: 'C'
  },
  {
    id: 'CH_04',
    roundNumber: 4,
    category: 'MEMORY',
    title: 'Vòng 4 (Tăng Tốc) – Trí Nhớ Siêu Phàm',
    prompt: 'Ghi nhớ chuỗi 4 ký hiệu theo đúng thứ tự xuất hiện!',
    observeContent: '🔥  ➔  ⭐  ➔  🛡️  ➔  🎯',
    observeSec: 4,
    answerSec: 14,
    options: [
      { id: 'A', label: '🔥 ➔ ⭐ ➔ 🛡️ ➔ 🎯' },
      { id: 'B', label: '🔥 ➔ 🛡️ ➔ ⭐ ➔ 🎯' },
      { id: 'C', label: '⭐ ➔ 🔥 ➔ 🛡️ ➔ 🎯' },
      { id: 'D', label: '🔥 ➔ ⭐ ➔ 🎯 ➔ 🛡️' }
    ],
    correctAnswer: 'A'
  },
  {
    id: 'CH_REVIVAL',
    roundNumber: 4.5,
    isRevival: true,
    category: 'REVIVAL',
    title: 'Vòng Hồi Sinh Công Bằng (Sau Vòng 4)',
    prompt: 'Cơ hội trở lại sân đấu chính! Một chiếc đồng hồ chỉ 3 giờ 15 phút. Kim giờ và kim phút có trùng khít hoàn toàn không?',
    observeSec: 0,
    answerSec: 12,
    options: [
      { id: 'A', label: 'Có, trùng khít 100%' },
      { id: 'B', label: 'Không, kim giờ đã nhích qua số 3 một góc 7.5 độ' },
      { id: 'C', label: 'Kim phút đứng ở số 12' },
      { id: 'D', label: 'Tạo góc vuông 90 độ' }
    ],
    correctAnswer: 'B'
  },
  {
    id: 'CH_05',
    roundNumber: 5,
    category: 'SAFE_DOOR',
    title: 'Vòng 5 (Tăng Độ Khó) – Mê Cung Ba Cửa',
    prompt: 'Chỉ có 1 trong 3 bảng chỉ dẫn trên cửa là ĐÚNG. Cửa A ghi: "Cửa này an toàn". Cửa B ghi: "Cửa A là bẫy". Cửa C ghi: "Cửa B an toàn". Cửa nào thật sự an toàn?',
    observeSec: 0,
    answerSec: 15,
    options: [
      { id: 'A', label: 'Cửa A' },
      { id: 'B', label: 'Cửa B' },
      { id: 'C', label: 'Cửa C' },
      { id: 'D', label: 'Không cửa nào' }
    ],
    correctAnswer: 'B'
  },
  {
    id: 'CH_06',
    roundNumber: 6,
    category: 'REASONING',
    title: 'Vòng 6 (Chung Kết) – Cân Não Chiến Thuật',
    prompt: 'Nếu 5 cỗ máy sản xuất 5 huy chương trong 5 phút, thì 100 cỗ máy sản xuất 100 huy chương trong bao lâu?',
    observeSec: 0,
    answerSec: 12,
    options: [
      { id: 'A', label: '100 phút' },
      { id: 'B', label: '20 phút' },
      { id: 'C', label: '5 phút' },
      { id: 'D', label: '1 phút' }
    ],
    correctAnswer: 'C'
  },
  {
    id: 'CH_07',
    roundNumber: 7,
    category: 'MEMORY',
    title: 'Vòng 7 (Chung Kết) – Chuỗi Mã Tối Thượng',
    prompt: 'Ghi nhớ chuỗi 6 chữ số mật mã xuất hiện trên màn hình!',
    observeContent: '8  -  3  -  9  -  1  -  6  -  4',
    observeSec: 4,
    answerSec: 12,
    options: [
      { id: 'A', label: '8 - 3 - 9 - 6 - 1 - 4' },
      { id: 'B', label: '8 - 3 - 9 - 1 - 6 - 4' },
      { id: 'C', label: '8 - 9 - 3 - 1 - 6 - 4' },
      { id: 'D', label: '3 - 8 - 9 - 1 - 6 - 4' }
    ],
    correctAnswer: 'B'
  },
  {
    id: 'CH_08',
    roundNumber: 8,
    category: 'REASONING',
    title: 'Vòng 8 (Đỉnh Vinh Quang) – Quyết Định Cuối Cùng',
    prompt: 'Trong một cuộc đua, bạn vừa vượt qua người đứng vị trí thứ 2. Hiện tại bạn đang đứng vị trí thứ mấy?',
    observeSec: 0,
    answerSec: 12,
    options: [
      { id: 'A', label: 'Thứ 1' },
      { id: 'B', label: 'Thứ 2' },
      { id: 'C', label: 'Thứ 3' },
      { id: 'D', label: 'Đồng hạng 1' }
    ],
    correctAnswer: 'B'
  },
  {
    id: 'CH_BACKUP_1',
    roundNumber: 9,
    isBackup: true,
    category: 'REASONING',
    title: 'Câu Phụ / Dự Phòng #1',
    prompt: 'Tháng nào trong năm Dương lịch luôn có 28 ngày?',
    observeSec: 0,
    answerSec: 10,
    options: [
      { id: 'A', label: 'Chỉ tháng 2 năm thường' },
      { id: 'B', label: 'Tất cả 12 tháng đều có ít nhất 28 ngày' },
      { id: 'C', label: 'Tháng 2 và tháng 4' },
      { id: 'D', label: 'Không tháng nào' }
    ],
    correctAnswer: 'B'
  }
];

/**
 * Default Clues for G03: TREASURE HUNT
 */
const DEFAULT_TREASURE_CLUES = [
  {
    round: 1,
    prompt: 'Manh mối Khiên Vòng 1: Kim loại nào dẫn điện tốt hơn: Vàng hay Bạc?',
    options: [
      { id: 'A', label: 'Vàng (Au)' },
      { id: 'B', label: 'Bạc (Ag)' },
      { id: 'C', label: 'Bằng nhau' }
    ],
    correctAnswer: 'B'
  },
  {
    round: 2,
    prompt: 'Manh mối Khiên Vòng 2: Hình lục giác đều có bao nhiêu đường chéo đi qua tâm?',
    options: [
      { id: 'A', label: '2 đường' },
      { id: 'B', label: '3 đường' },
      { id: 'C', label: '6 đường' }
    ],
    correctAnswer: 'B'
  },
  {
    round: 3,
    prompt: 'Manh mối Khiên Vòng 3: Nếu hôm qua là ngày mai của thứ Tư thì hôm nay là thứ mấy?',
    options: [
      { id: 'A', label: 'Thứ Năm' },
      { id: 'B', label: 'Thứ Sáu' },
      { id: 'C', label: 'Thứ Bảy' }
    ],
    correctAnswer: 'B'
  },
  {
    round: 4,
    prompt: 'Manh mối Khiên Vòng 4: Số nguyên tố chẵn duy nhất là số nào?',
    options: [
      { id: 'A', label: '0' },
      { id: 'B', label: '2' },
      { id: 'C', label: '4' }
    ],
    correctAnswer: 'B'
  }
];

// Standard 12-cell multiset for G03 Treasure Hunt: 2x500, 2x300, 2x200, 2x100, 1x0, 2x(-100), 1x(-200)
const TREASURE_CELL_MULTISET = [500, 500, 300, 300, 200, 200, 100, 100, 0, -100, -100, -200];

class GameRoomManager {
  constructor(onBroadcast, onPersist) {
    this.rooms = new Map();
    this.onBroadcast = onBroadcast || (() => {});
    this.onPersist = onPersist || (() => {});
    this.initDefaultRooms();
  }

  initDefaultRooms() {
    this.createRoom({
      gameType: 'SPEED_RACING',
      pin: '1001',
      name: 'ĐƯỜNG ĐUA BỨT PHÁ - G01',
      mode: 'INDIVIDUAL' // INDIVIDUAL or TEAM
    });
    this.createRoom({
      gameType: 'LAST_ONE',
      pin: '1002',
      name: 'LỰA CHỌN SINH TỒN - G02'
    });
    this.createRoom({
      gameType: 'TREASURE_HUNT',
      pin: '1003',
      name: 'CUỘC CHIẾN KHO BÁU - G03'
    });
    this.createRoom({
      gameType: 'RED_GREEN',
      pin: '1004',
      name: 'BẢN NĂNG SINH TỒN - G04'
    });
  }

  createRoom({ gameType, pin, name, mode = 'INDIVIDUAL', teamCount = 4 }) {
    const roomPin = String(pin || csprngInt(9000) + 1000);
    const roomId = `RM_${gameType}_${roomPin}`;

    const room = {
      roomId,
      pin: roomPin,
      gameType,
      name: name || `${gameType} #${roomPin}`,
      status: 'LOBBY',
      epoch: 1,
      stateVersion: 1,
      hostToken: `HOST_${roomPin}`,
      createdAt: new Date().toISOString(),
      config: {
        mode,
        teamCount,
        locked: false
      },
      players: new Map(), // playerId -> Player object
      teams: new Map(), // teamId -> Team object
      actionLedger: new Map(), // actionId -> response
      incidents: [],
      auditLog: [],
      gameData: this.createInitialGameData(gameType, mode, teamCount),
      metrics: {
        rttSamples: [],
        queueDepth: 0,
        ackErrors: 0,
        lastTickLagMs: 0,
        lastCheckpointAt: new Date().toISOString()
      }
    };

    if (gameType === 'SPEED_RACING' && mode === 'TEAM') {
      const teamNames = ['Đội Tia Chớp Đỏ', 'Đội Sóng Xanh', 'Đội Phượng Hoàng Vàng', 'Đội Mãnh Hổ Tím'];
      for (let i = 0; i < teamCount; i++) {
        const tId = `TEAM_${i + 1}`;
        room.teams.set(tId, {
          teamId: tId,
          name: teamNames[i] || `Đội #${i + 1}`,
          lockedMemberCount: 0,
          lane: 1,
          nitroStock: 1,
          distance: 0,
          obstacleHits: 0,
          heatHistory: []
        });
      }
    }

    this.rooms.set(roomPin, room);
    return room;
  }

  createInitialGameData(gameType) {
    if (gameType === 'SPEED_RACING') {
      // Pre-generate 12 heats of 8s (5s tap, 2s lane choice, 1s resolve)
      // Guarantee never all 3 lanes blocked (Section 2 & 6)
      const heats = [];
      for (let h = 1; h <= 12; h++) {
        const blockedCount = h % 3 === 0 ? 2 : 1;
        const lanes = [0, 1, 2];
        const shuffled = shuffleArray(lanes);
        const obstacles = shuffled.slice(0, blockedCount);
        const remaining = shuffled.slice(blockedCount);
        // Battery spawns on one safe lane every 3 heats
        const batteryLane = h % 3 === 2 && remaining.length > 0 ? remaining[0] : null;
        heats.push({
          heatNumber: h,
          obstacles, // array of lane indices 0, 1, 2
          batteryLane
        });
      }
      return {
        totalHeats: 12,
        currentHeat: 0,
        subPhase: 'WAITING', // TAP (5s), CHOOSE_LANE (2s), RESOLVE (1s)
        subPhaseEndsAtMs: 0,
        heats,
        currentWindowId: null
      };
    }

    if (gameType === 'LAST_ONE') {
      return {
        totalRounds: 8,
        currentRoundIndex: -1,
        subPhase: 'WAITING', // OBSERVE, ANSWER, CLOSED
        subPhaseEndsAtMs: 0,
        revivalUsed: false,
        challenges: JSON.parse(JSON.stringify(DEFAULT_LAST_ONE_CHALLENGES)),
        activeChallenge: null,
        roundStartAliveIds: [],
        lastRoundStats: null
      };
    }

    if (gameType === 'TREASURE_HUNT') {
      return {
        totalRounds: 4,
        currentRound: 0,
        subPhase: 'WAITING', // CLUE (10s), OPEN (15s), REVEAL (5s)
        subPhaseEndsAtMs: 0,
        clues: JSON.parse(JSON.stringify(DEFAULT_TREASURE_CLUES)),
        openedThisRoundCount: 0
      };
    }

    if (gameType === 'RED_GREEN') {
      // 12 phases of Green (3-5s) and Red (2-3s). Do NOT expose future schedule to clients!
      const phases = [];
      for (let p = 1; p <= 12; p++) {
        phases.push({
          phaseNumber: p,
          greenMs: 3000 + csprngInt(2001), // 3000-5000ms
          redMs: 2000 + csprngInt(1001) // 2000-3000ms
        });
      }
      return {
        totalPhases: 12,
        currentPhase: 0,
        signal: 'WAITING', // PREPARE, GREEN, RED
        signalChangedAtMs: 0,
        phaseEndsAtMs: 0,
        toleranceMs: 350, // Shared verified tolerance window
        phases
      };
    }

    return {};
  }

  getRoomByPin(pin) {
    return this.rooms.get(String(pin));
  }

  logAudit(room, actor, action, details) {
    room.auditLog.unshift({
      id: `AUD_${Date.now()}_${csprngInt(10000)}`,
      timestamp: new Date().toISOString(),
      epoch: room.epoch,
      stateVersion: room.stateVersion,
      actor,
      action,
      details
    });
    if (room.auditLog.length > 300) room.auditLog.length = 300;
  }

  /**
   * Join or resume player session (C01, C02, C03, C07)
   */
  joinPlayer(pin, { code, name, sessionToken, teamId }) {
    const room = this.getRoomByPin(pin);
    if (!room) throw new Error('Không tìm thấy phòng chơi với mã PIN này (C01).');

    // Resume by sessionToken
    if (sessionToken) {
      for (const p of room.players.values()) {
        if (p.sessionToken === sessionToken) {
          p.connected = true;
          p.lastSeenMs = Date.now();
          return { room, player: p, resumed: true };
        }
      }
    }

    const cleanCode = String(code || '').trim() || `GUEST_${room.players.size + 1}`;
    const cleanName = String(name || '').trim() || `Người chơi ${room.players.size + 1}`;

    // Check if player with same personal code already exists -> resume and revoke old session (C02)
    for (const p of room.players.values()) {
      if (p.code.toLowerCase() === cleanCode.toLowerCase()) {
        p.sessionToken = `SES_${crypto.randomUUID()}`;
        p.connected = true;
        p.lastSeenMs = Date.now();
        return { room, player: p, resumed: true };
      }
    }

    // If room is locked/running, latecomers can only spectate (C03)
    const isLate = ['READY', 'COUNTDOWN', 'RUNNING', 'PAUSED', 'REVIEWING', 'FINISHED', 'PUBLISHED'].includes(
      room.status
    );

    const playerId = `PL_${crypto.randomUUID().slice(0, 8)}`;
    const newSessionToken = `SES_${crypto.randomUUID()}`;

    // Assign team if SPEED_RACING in TEAM mode
    let assignedTeamId = teamId || null;
    if (room.gameType === 'SPEED_RACING' && room.config.mode === 'TEAM' && !assignedTeamId) {
      const teamIds = Array.from(room.teams.keys());
      assignedTeamId = teamIds[room.players.size % teamIds.length];
    }

    // Create secret personal board for TREASURE_HUNT (never sent in full to client!)
    let secretBoard = null;
    if (room.gameType === 'TREASURE_HUNT') {
      secretBoard = shuffleArray(TREASURE_CELL_MULTISET).map((val, idx) => ({
        cellId: idx,
        value: val,
        opened: false,
        openedRound: null,
        riskMode: null,
        shieldUsed: false,
        delta: 0
      }));
    }

    const player = {
      playerId,
      code: cleanCode,
      name: cleanName,
      teamId: assignedTeamId,
      sessionToken: newSessionToken,
      spectatorOnly: isLate,
      connected: true,
      lastSeenMs: Date.now(),
      rttMs: 40,
      // Game-specific states
      speedRacing: {
        lane: 1, // 0=Left, 1=Center, 2=Right
        pendingLane: null,
        nitroStock: 1,
        nitroActivatedThisHeat: false,
        tapsThisHeat: 0,
        tapBatchesThisSec: 0,
        lastBatchSec: 0,
        distance: 0,
        obstacleHits: 0,
        heatHistory: []
      },
      lastOne: {
        alive: !isLate,
        mainScore: 0,
        sideScore: 0,
        revivedOnce: false,
        answers: {} // roundId -> { optionId, correct, board }
      },
      treasureHunt: {
        boardId: `BRD_${playerId}`,
        score: 500, // Starts at 500 points
        shields: 0, // Max 2
        secretBoard,
        clueAnswers: {}, // round -> { optionId, correct }
        openActions: {} // round -> { cellId, riskMode, shield, value, delta, balance }
      },
      redGreen: {
        mode: 'WALK', // WALK (10u/s) or RUN (15u/s)
        holding: false,
        holdLeaseExpiresAtMs: 0,
        distance: 0,
        penalties: 0,
        penalizedPhases: {} // phaseNumber -> true
      }
    };

    room.players.set(playerId, player);
    room.stateVersion++;
    this.broadcastRoomState(room);
    return { room, player, resumed: false };
  }

  /**
   * Seed simulated demo players for quick testing & stage rehearsal
   */
  seedDemoPlayers(pin, count = 12) {
    const room = this.getRoomByPin(pin);
    if (!room) throw new Error('Không tìm thấy phòng.');
    const sampleNames = [
      'Nguyễn Minh Tuấn',
      'Trần Thu Hà',
      'Lê Hoàng Nam',
      'Phạm Hương Giang',
      'Hoàng Đức Anh',
      'Vũ Ngọc Mai',
      'Đặng Quốc Bảo',
      'Bùi Thanh Trúc',
      'Đỗ Quang Hải',
      'Ngô Khánh Vy',
      'Dương Tuấn Kiệt',
      'Lý Phương Thảo',
      'Trương Gia Huy',
      'Mai Nhật Linh',
      'Phan Trọng Nhân',
      'Hồ Thảo Tiên'
    ];
    const added = [];
    for (let i = 0; i < count; i++) {
      const idx = room.players.size + 1;
      const name = sampleNames[i % sampleNames.length] + (i >= sampleNames.length ? ` #${idx}` : '');
      const code = `NV${String(idx).padStart(4, '0')}`;
      const res = this.joinPlayer(pin, { code, name, isBot: true });
      res.player.isBot = true;
      added.push(res.player);
    }
    this.logAudit(room, 'MC', 'SEED_DEMO_PLAYERS', `Thêm ${added.length} người chơi mô phỏng`);
    this.broadcastRoomState(room);
    return added.length;
  }

  /**
   * Simulate bot actions during running games so 1000-player load & stage demos look alive
   */
  simulateBotTick(room) {
    const now = Date.now();
    for (const p of room.players.values()) {
      if (!p.isBot || p.spectatorOnly) continue;

      if (room.gameType === 'SPEED_RACING' && room.status === 'RUNNING') {
        const gd = room.gameData;
        if (gd.subPhase === 'TAP') {
          // Add 0-1 tap per 200ms tick (~3-5 taps/sec)
          if (csprngInt(100) < 75 && p.speedRacing.tapsThisHeat < 25) {
            p.speedRacing.tapsThisHeat = Math.min(25, p.speedRacing.tapsThisHeat + 1);
          }
        } else if (gd.subPhase === 'CHOOSE_LANE' && p.speedRacing.pendingLane === null) {
          const heatInfo = gd.heats[gd.currentHeat - 1];
          const safeLanes = [0, 1, 2].filter((l) => !heatInfo.obstacles.includes(l));
          p.speedRacing.pendingLane =
            csprngInt(100) < 80 && safeLanes.length > 0
              ? safeLanes[csprngInt(safeLanes.length)]
              : csprngInt(3);
          if (p.speedRacing.nitroStock > 0 && csprngInt(100) < 35) {
            p.speedRacing.nitroActivatedThisHeat = true;
          }
        }
      } else if (room.gameType === 'RED_GREEN' && room.status === 'RUNNING') {
        const gd = room.gameData;
        if (gd.signal === 'PREPARE') {
          p.redGreen.mode = csprngInt(100) < 55 ? 'RUN' : 'WALK';
          p.redGreen.holding = false;
        } else if (gd.signal === 'GREEN') {
          p.redGreen.holding = true;
          p.redGreen.holdLeaseExpiresAtMs = now + 600;
        } else if (gd.signal === 'RED') {
          // 88% stop immediately, 12% hold past tolerance and get penalized once
          if (p.redGreen.holding) {
            if (csprngInt(100) < 88) {
              p.redGreen.holding = false;
            } else if (now - gd.signalChangedAtMs > gd.toleranceMs) {
              this.applyRedLightPenaltyIfVerified(room, p, gd.currentPhase);
              p.redGreen.holding = false;
            }
          }
        }
      } else if (room.gameType === 'LAST_ONE' && room.status === 'RUNNING') {
        const gd = room.gameData;
        const ch = gd.activeChallenge;
        if (gd.subPhase === 'ANSWER' && ch && !p.lastOne.answers[ch.id]) {
          if (csprngInt(100) < 35) {
            const pickCorrect = csprngInt(100) < 72;
            const optId = pickCorrect
              ? ch.correctAnswer
              : ch.options[csprngInt(ch.options.length)].id;
            this.submitLastOneAnswer(room, p, { challengeId: ch.id, optionId: optId });
          }
        }
      } else if (room.gameType === 'TREASURE_HUNT' && room.status === 'RUNNING') {
        const gd = room.gameData;
        const r = gd.currentRound;
        if (gd.subPhase === 'CLUE' && !p.treasureHunt.clueAnswers[r]) {
          if (csprngInt(100) < 40) {
            const clue = gd.clues[r - 1];
            const opt = csprngInt(100) < 70 ? clue.correctAnswer : 'A';
            this.submitTreasureClue(room, p, { round: r, optionId: opt });
          }
        } else if (gd.subPhase === 'OPEN' && !p.treasureHunt.openActions[r]) {
          if (csprngInt(100) < 40) {
            const unopened = p.treasureHunt.secretBoard.filter((c) => !c.opened);
            if (unopened.length > 0) {
              const cell = unopened[csprngInt(unopened.length)];
              const riskMode = csprngInt(100) < 50 ? 'RISK' : 'SAFE';
              const useShield = p.treasureHunt.shields > 0 && csprngInt(100) < 60;
              this.openTreasureCell(room, p, {
                round: r,
                cellId: cell.cellId,
                riskMode,
                shield: useShield
              });
            }
          }
        }
      }
    }
  }

  /**
   * Host/MC Command Handler with state machine & epoch protection (Section 3 & 5)
   */
  handleHostCommand(pin, { command, payload = {}, actor = 'MC' }) {
    const room = this.getRoomByPin(pin);
    if (!room) throw new Error('Không tìm thấy phòng.');

    if (command === 'SEED_DEMO') {
      const count = Math.min(200, Math.max(1, parseInt(payload.count, 10) || 12));
      const added = this.seedDemoPlayers(pin, count);
      return { ok: true, added };
    }

    if (command === 'SET_MODE' && ['DRAFT', 'LOBBY', 'PRACTICE'].includes(room.status)) {
      if (payload.mode) room.config.mode = payload.mode;
      this.logAudit(room, actor, 'SET_MODE', `Đổi chế độ thi đấu: ${room.config.mode}`);
      this.broadcastRoomState(room);
      return { ok: true };
    }

    if (command === 'LOCK_READY') {
      if (room.players.size === 0) {
        throw new Error('Chưa có người chơi nào trong phòng. Không thể khóa danh sách (C01).');
      }
      room.status = 'READY';
      room.config.locked = true;
      // Lock team member counts for Speed Racing Team normalization
      if (room.gameType === 'SPEED_RACING' && room.config.mode === 'TEAM') {
        for (const t of room.teams.values()) t.lockedMemberCount = 0;
        for (const p of room.players.values()) {
          if (!p.spectatorOnly && p.teamId && room.teams.has(p.teamId)) {
            room.teams.get(p.teamId).lockedMemberCount++;
          }
        }
      }
      room.stateVersion++;
      this.logAudit(room, actor, 'LOCK_READY', `Khóa danh sách (${room.players.size} người) và cấu hình luật`);
      this.broadcastRoomState(room);
      return { ok: true, status: room.status };
    }

    if (command === 'START_GAME') {
      // Idempotent if already running/countdown (C04)
      if (['COUNTDOWN', 'RUNNING'].includes(room.status)) {
        return { ok: true, idempotent: true, status: room.status };
      }
      if (room.players.size === 0) {
        this.seedDemoPlayers(pin, 10);
      }
      if (!room.config.locked) {
        this.handleHostCommand(pin, { command: 'LOCK_READY', actor });
      }
      room.status = 'COUNTDOWN';
      room.epoch++;
      room.stateVersion++;
      room.countdownEndsAtMs = Date.now() + 3000;
      this.logAudit(room, actor, 'START_GAME', `Bắt đầu đếm ngược vào trận (Epoch ${room.epoch})`);
      this.broadcastRoomState(room);
      return { ok: true, status: room.status };
    }

    if (command === 'PAUSE_GAME') {
      if (room.status !== 'RUNNING') return { ok: true, status: room.status };
      room.status = 'PAUSED';
      room.epoch++;
      room.stateVersion++;
      room.pausedAtMs = Date.now();
      // Cut off all active holds in Red Light Green Light
      if (room.gameType === 'RED_GREEN') {
        for (const p of room.players.values()) {
          p.redGreen.holding = false;
        }
      }
      this.logAudit(room, actor, 'PAUSE_GAME', `Tạm dừng phòng tại Epoch ${room.epoch}`);
      this.broadcastRoomState(room);
      return { ok: true, status: room.status };
    }

    if (command === 'RESUME_GAME') {
      if (room.status !== 'PAUSED') return { ok: true, status: room.status };
      room.status = 'RUNNING';
      room.epoch++;
      room.stateVersion++;
      const now = Date.now();
      const gd = room.gameData;
      // Restore subPhase timer safely with 3s buffer
      if (gd.subPhaseEndsAtMs) gd.subPhaseEndsAtMs = now + 4000;
      if (gd.phaseEndsAtMs) gd.phaseEndsAtMs = now + 3500;
      this.logAudit(room, actor, 'RESUME_GAME', `Tiếp tục trận đấu tại Epoch ${room.epoch}`);
      this.broadcastRoomState(room);
      return { ok: true, status: room.status };
    }

    if (command === 'INVALIDATE_ROUND') {
      // Section 5: Invalidate current round/phase/heat fairly with audit log
      const reason = payload.reason || 'Sự cố tín hiệu/mạng diện rộng - hủy vòng để đảm bảo công bằng';
      const approvedBy = payload.approvedBy || 'Giám sát hiện trường';
      room.epoch++;
      room.stateVersion++;
      this.invalidateCurrentRound(room, reason, approvedBy);
      this.broadcastRoomState(room);
      return { ok: true, status: room.status };
    }

    if (command === 'EMERGENCY_STOP') {
      // C18: Immediate stop without dialog
      room.status = 'EMERGENCY_STOP';
      room.epoch++;
      room.stateVersion++;
      for (const p of room.players.values()) {
        p.redGreen.holding = false;
      }
      this.logAudit(room, actor, 'EMERGENCY_STOP', 'DỪNG KHẨN CẤP AN TOÀN SÂN KHẤU');
      this.broadcastRoomState(room);
      return { ok: true, status: room.status };
    }

    if (command === 'NEXT_STEP') {
      // Force advance to next round/phase/heat for MC stage control
      this.advanceGameStep(room, true);
      this.broadcastRoomState(room);
      return { ok: true };
    }

    if (command === 'TRIGGER_REVIVAL' && room.gameType === 'LAST_ONE') {
      this.startLastOneRevival(room, actor);
      this.broadcastRoomState(room);
      return { ok: true };
    }

    if (command === 'PUBLISH_RESULTS') {
      room.status = 'PUBLISHED';
      room.stateVersion++;
      this.logAudit(room, actor, 'PUBLISH_RESULTS', 'Đối soát và công bố bảng xếp hạng chính thức');
      this.broadcastRoomState(room);
      return { ok: true, status: room.status };
    }

    if (command === 'RESET_ROOM') {
      const existingPlayers = Array.from(room.players.values());
      room.status = 'LOBBY';
      room.epoch++;
      room.stateVersion++;
      room.config.locked = false;
      room.actionLedger.clear();
      room.gameData = this.createInitialGameData(room.gameType, room.config.mode, room.config.teamCount);
      room.players.clear();
      for (const oldP of existingPlayers) {
        this.joinPlayer(pin, { code: oldP.code, name: oldP.name, teamId: oldP.teamId });
        const newP = Array.from(room.players.values()).find((x) => x.code === oldP.code);
        if (newP) newP.isBot = oldP.isBot;
      }
      this.logAudit(room, actor, 'RESET_ROOM', 'Khởi tạo lại ván mới');
      this.broadcastRoomState(room);
      return { ok: true };
    }

    throw new Error(`Lệnh không hợp lệ: ${command}`);
  }

  /**
   * Fair Round Invalidation & Rollback (Section 5 & 6)
   */
  invalidateCurrentRound(room, reason, approvedBy) {
    const incidentId = `INC_${Date.now()}`;
    room.incidents.unshift({
      incidentId,
      timestamp: new Date().toISOString(),
      epoch: room.epoch,
      reason,
      approvedBy
    });

    if (room.gameType === 'LAST_ONE') {
      const gd = room.gameData;
      // Restore all players who were alive at start of this round (LS01, LS06)
      for (const pId of gd.roundStartAliveIds || []) {
        const p = room.players.get(pId);
        if (p) p.lastOne.alive = true;
      }
      if (gd.activeChallenge) {
        for (const p of room.players.values()) {
          const ans = p.lastOne.answers[gd.activeChallenge.id];
          if (ans && ans.correct && ans.board === 'MAIN') {
            p.lastOne.mainScore = Math.max(0, p.lastOne.mainScore - 100);
          }
          delete p.lastOne.answers[gd.activeChallenge.id];
        }
      }
      // Switch to backup challenge
      const backup = gd.challenges.find((c) => c.isBackup && !c.used);
      if (backup) {
        backup.used = true;
        gd.activeChallenge = backup;
        gd.subPhase = 'ANSWER';
        gd.subPhaseEndsAtMs = Date.now() + backup.answerSec * 1000;
      }
    } else if (room.gameType === 'RED_GREEN') {
      const gd = room.gameData;
      const ph = gd.currentPhase;
      // Refund any penalties from the invalidated phase (RL04)
      for (const p of room.players.values()) {
        if (p.redGreen.penalizedPhases[ph]) {
          const refund = p.redGreen.mode === 'RUN' ? 16 : 8;
          p.redGreen.distance += refund;
          p.redGreen.penalties = Math.max(0, p.redGreen.penalties - 1);
          delete p.redGreen.penalizedPhases[ph];
        }
        p.redGreen.holding = false;
      }
      gd.signal = 'PREPARE';
      gd.phaseEndsAtMs = Date.now() + 2500;
    } else if (room.gameType === 'SPEED_RACING') {
      const gd = room.gameData;
      for (const p of room.players.values()) {
        p.speedRacing.tapsThisHeat = 0;
        p.speedRacing.nitroActivatedThisHeat = false;
      }
      gd.subPhase = 'TAP';
      gd.subPhaseEndsAtMs = Date.now() + 5000;
    } else if (room.gameType === 'TREASURE_HUNT') {
      const gd = room.gameData;
      const r = gd.currentRound;
      // Rollback any cells opened in round r and regenerate a fresh equivalent board for unrevealed cells
      for (const p of room.players.values()) {
        const act = p.treasureHunt.openActions[r];
        if (act) {
          p.treasureHunt.score = act.previousBalance;
          if (act.shieldConsumed) p.treasureHunt.shields = Math.min(2, p.treasureHunt.shields + 1);
          const cell = p.treasureHunt.secretBoard.find((c) => c.cellId === act.cellId);
          if (cell) {
            cell.opened = false;
            cell.openedRound = null;
          }
          delete p.treasureHunt.openActions[r];
        }
      }
      gd.subPhase = 'OPEN';
      gd.subPhaseEndsAtMs = Date.now() + 15000;
    }

    this.logAudit(
      room,
      approvedBy,
      'ROUND_INVALIDATED',
      `Vô hiệu hóa & khôi phục vòng hiện tại (${incidentId}): ${reason}`
    );
  }

  /**
   * Handle Player Action with Envelope Validation & Idempotency (Section 4)
   */
  handlePlayerAction(pin, envelope) {
    const room = this.getRoomByPin(pin);
    if (!room) return { status: 'rejected', reason: 'ROOM_NOT_FOUND' };

    const { sessionToken, actionId, epoch, type, payload = {} } = envelope;
    if (!actionId) return { status: 'rejected', reason: 'MISSING_ACTION_ID' };

    // Idempotency check (C06, SR03, TH01, TH06)
    if (room.actionLedger.has(actionId)) {
      return { ...room.actionLedger.get(actionId), duplicate: true };
    }

    if (epoch != null && Number(epoch) !== room.epoch) {
      return { status: 'rejected', reason: 'STALE_EPOCH', currentEpoch: room.epoch };
    }

    const player = Array.from(room.players.values()).find((p) => p.sessionToken === sessionToken);
    if (!player) return { status: 'rejected', reason: 'INVALID_SESSION' };
    player.lastSeenMs = Date.now();

    if (room.status !== 'RUNNING') {
      return { status: 'rejected', reason: `ROOM_NOT_RUNNING (${room.status})` };
    }

    let result;
    try {
      if (room.gameType === 'SPEED_RACING') {
        result = this.handleSpeedRacingAction(room, player, type, payload);
      } else if (room.gameType === 'LAST_ONE') {
        result = this.handleLastOneAction(room, player, type, payload);
      } else if (room.gameType === 'TREASURE_HUNT') {
        result = this.handleTreasureHuntAction(room, player, type, payload);
      } else if (room.gameType === 'RED_GREEN') {
        result = this.handleRedGreenAction(room, player, type, payload);
      } else {
        result = { status: 'rejected', reason: 'UNKNOWN_GAME_TYPE' };
      }
    } catch (err) {
      result = { status: 'rejected', reason: err.message };
    }

    const response = {
      actionId,
      stateVersion: ++room.stateVersion,
      ...result
    };
    room.actionLedger.set(actionId, response);
    return response;
  }

  // ============================================================================
  // G01: SPEED RACING ENGINE
  // ============================================================================
  handleSpeedRacingAction(room, player, type, payload) {
    if (player.spectatorOnly) return { status: 'rejected', reason: 'SPECTATOR_ONLY' };
    const gd = room.gameData;
    const sr = player.speedRacing;

    if (type === 'race.tap_batch') {
      if (gd.subPhase !== 'TAP') {
        return { status: 'rejected', reason: 'OUTSIDE_TAP_WINDOW' };
      }
      const rawCount = Number(payload.count);
      if (!Number.isInteger(rawCount) || rawCount <= 0) {
        return { status: 'rejected', reason: 'INVALID_TAP_COUNT' };
      }
      // Rate limit: max 4 batches/sec, max 5 taps/batch, max 25 taps/heat (Section 2 & 4, SR01)
      const nowSec = Math.floor(Date.now() / 1000);
      if (sr.lastBatchSec !== nowSec) {
        sr.lastBatchSec = nowSec;
        sr.tapBatchesThisSec = 0;
      }
      if (sr.tapBatchesThisSec >= 4) {
        return { status: 'accepted', capped: true, tapsThisHeat: sr.tapsThisHeat };
      }
      sr.tapBatchesThisSec++;
      const allowedAdd = Math.min(rawCount, 5, 25 - sr.tapsThisHeat);
      sr.tapsThisHeat += Math.max(0, allowedAdd);
      return {
        status: 'accepted',
        tapsThisHeat: sr.tapsThisHeat,
        capped: sr.tapsThisHeat >= 25
      };
    }

    if (type === 'race.lane') {
      if (!['TAP', 'CHOOSE_LANE'].includes(gd.subPhase)) {
        return { status: 'rejected', reason: 'LANE_WINDOW_CLOSED' };
      }
      const lane = Number(payload.lane);
      if (![0, 1, 2].includes(lane)) {
        return { status: 'rejected', reason: 'INVALID_LANE' };
      }
      sr.pendingLane = lane;
      return { status: 'accepted', pendingLane: lane };
    }

    if (type === 'race.nitro') {
      if (!['TAP', 'CHOOSE_LANE'].includes(gd.subPhase)) {
        return { status: 'rejected', reason: 'NITRO_WINDOW_CLOSED' };
      }
      if (sr.nitroStock <= 0) {
        return { status: 'rejected', reason: 'NO_NITRO_STOCK' }; // SR04
      }
      sr.nitroActivatedThisHeat = Boolean(payload.activate);
      return { status: 'accepted', nitroActivated: sr.nitroActivatedThisHeat };
    }

    return { status: 'rejected', reason: 'UNKNOWN_ACTION_TYPE' };
  }

  /**
   * Pure formula for G01 Speed Racing heat resolution (Section 2, SR01, SR02, SR04, SR07)
   * D = (10 + 2A) * (1.35 if Nitro else 1) * (0.75 if Obstacle else 1), rounded to 0.01
   */
  static computeSpeedRacingHeatDistance(A, usedNitro, hitObstacle) {
    const clampedA = Math.max(0, Math.min(25, Number(A) || 0));
    const base = 10 + 2 * clampedA;
    const nitroMult = usedNitro ? 1.35 : 1;
    const obsMult = hitObstacle ? 0.75 : 1;
    return Math.round((base * nitroMult * obsMult + Number.EPSILON) * 100) / 100;
  }

  resolveSpeedRacingHeat(room) {
    const gd = room.gameData;
    const heatInfo = gd.heats[gd.currentHeat - 1];
    if (!heatInfo) return;

    if (room.config.mode === 'TEAM') {
      // Team mode resolution: A = sum(valid taps) / lockedMemberCount (SR02)
      // Lane = majority vote; tie -> keep current lane if in tie group, else Left->Center->Right (SR07)
      // Nitro = >50% of lockedMemberCount voted activate
      for (const team of room.teams.values()) {
        const members = Array.from(room.players.values()).filter(
          (p) => !p.spectatorOnly && p.teamId === team.teamId
        );
        const denom = Math.max(1, team.lockedMemberCount || members.length);
        const totalTaps = members.reduce((s, m) => s + m.speedRacing.tapsThisHeat, 0);
        const A = Math.min(25, totalTaps / denom);

        // Lane vote count
        const votes = [0, 0, 0];
        let anyVote = false;
        let nitroVotes = 0;
        for (const m of members) {
          if (m.speedRacing.pendingLane !== null) {
            votes[m.speedRacing.pendingLane]++;
            anyVote = true;
          }
          if (m.speedRacing.nitroActivatedThisHeat) nitroVotes++;
        }

        let chosenLane = team.lane;
        if (anyVote) {
          const maxVote = Math.max(...votes);
          const tiedLanes = [0, 1, 2].filter((l) => votes[l] === maxVote);
          if (tiedLanes.includes(team.lane)) {
            chosenLane = team.lane;
          } else {
            chosenLane = tiedLanes[0]; // Left -> Center -> Right
          }
        }

        const wantNitro = nitroVotes > denom / 2;
        const usedNitro = wantNitro && team.nitroStock > 0;
        if (usedNitro) team.nitroStock--;

        const hitObstacle = heatInfo.obstacles.includes(chosenLane);
        if (hitObstacle) team.obstacleHits++;

        if (heatInfo.batteryLane === chosenLane) {
          team.nitroStock = Math.min(2, team.nitroStock + 1);
        }

        const heatD = GameRoomManager.computeSpeedRacingHeatDistance(A, usedNitro, hitObstacle);
        team.lane = chosenLane;
        team.distance = Math.round((team.distance + heatD) * 100) / 100;
        team.heatHistory.push({
          heat: gd.currentHeat,
          A: Math.round(A * 100) / 100,
          lane: chosenLane,
          usedNitro,
          hitObstacle,
          heatD,
          totalD: team.distance
        });
      }
    }

    // Individual vehicle updates (also kept for individual view)
    for (const p of room.players.values()) {
      if (p.spectatorOnly) continue;
      const sr = p.speedRacing;
      const chosenLane = sr.pendingLane !== null ? sr.pendingLane : sr.lane;
      const usedNitro = sr.nitroActivatedThisHeat && sr.nitroStock > 0;
      if (usedNitro) sr.nitroStock--;

      const hitObstacle = heatInfo.obstacles.includes(chosenLane);
      if (hitObstacle) sr.obstacleHits++;

      if (heatInfo.batteryLane === chosenLane) {
        sr.nitroStock = Math.min(2, sr.nitroStock + 1);
      }

      const A = Math.min(25, sr.tapsThisHeat);
      const heatD = GameRoomManager.computeSpeedRacingHeatDistance(A, usedNitro, hitObstacle);
      sr.lane = chosenLane;
      sr.distance = Math.round((sr.distance + heatD) * 100) / 100;
      sr.heatHistory.push({
        heat: gd.currentHeat,
        A,
        lane: chosenLane,
        usedNitro,
        hitObstacle,
        heatD,
        totalD: sr.distance
      });

      // Reset for next heat
      sr.tapsThisHeat = 0;
      sr.pendingLane = null;
      sr.nitroActivatedThisHeat = false;
    }
  }

  // ============================================================================
  // G02: THE LAST ONE ENGINE
  // ============================================================================
  handleLastOneAction(room, player, type, payload) {
    if (player.spectatorOnly) return { status: 'rejected', reason: 'SPECTATOR_ONLY' };
    if (type === 'answer.submit') {
      return this.submitLastOneAnswer(room, player, payload);
    }
    return { status: 'rejected', reason: 'UNKNOWN_ACTION_TYPE' };
  }

  submitLastOneAnswer(room, player, payload) {
    const gd = room.gameData;
    const ch = gd.activeChallenge;
    if (!ch || gd.subPhase !== 'ANSWER') {
      return { status: 'rejected', reason: 'ANSWER_WINDOW_CLOSED' };
    }
    const optionId = String(payload.optionId || '').trim();
    if (!optionId) return { status: 'rejected', reason: 'EMPTY_OPTION' };

    const isRevival = Boolean(ch.isRevival);
    if (isRevival && player.lastOne.alive) {
      return { status: 'rejected', reason: 'ALREADY_ALIVE' };
    }

    const board = isRevival ? 'REVIVAL' : player.lastOne.alive ? 'MAIN' : 'SIDE';
    player.lastOne.answers[ch.id] = {
      optionId,
      submittedAtMs: Date.now(),
      board
    };

    return {
      status: 'accepted',
      challengeId: ch.id,
      optionId,
      board
    };
  }

  resolveLastOneRound(room) {
    const gd = room.gameData;
    const ch = gd.activeChallenge;
    if (!ch) return;

    if (ch.isRevival) {
      let revivedCount = 0;
      for (const p of room.players.values()) {
        if (p.spectatorOnly || p.lastOne.alive) continue;
        const ans = p.lastOne.answers[ch.id];
        if (ans && ans.optionId === ch.correctAnswer) {
          p.lastOne.alive = true;
          p.lastOne.revivedOnce = true;
          revivedCount++;
        }
      }
      gd.lastRoundStats = {
        challengeId: ch.id,
        correctAnswer: ch.correctAnswer,
        isRevival: true,
        revivedCount,
        aliveAfter: Array.from(room.players.values()).filter((p) => !p.spectatorOnly && p.lastOne.alive).length
      };
      this.logAudit(room, 'SYSTEM', 'REVIVAL_RESOLVED', `Vòng hồi sinh: ${revivedCount} người trở lại bảng chính`);
      return;
    }

    // Main challenge evaluation
    const aliveBefore = Array.from(room.players.values()).filter((p) => !p.spectatorOnly && p.lastOne.alive);
    const survivors = [];
    for (const p of aliveBefore) {
      const ans = p.lastOne.answers[ch.id];
      if (ans && ans.optionId === ch.correctAnswer) {
        survivors.push(p);
      }
    }

    // Rule LS01: If ALL alive players fail/eliminate, rollback alive pool and use a backup question!
    if (aliveBefore.length > 0 && survivors.length === 0) {
      for (const p of aliveBefore) {
        delete p.lastOne.answers[ch.id];
      }
      gd.lastRoundStats = {
        challengeId: ch.id,
        correctAnswer: ch.correctAnswer,
        allEliminatedRollback: true,
        aliveBefore: aliveBefore.length,
        aliveAfter: aliveBefore.length
      };
      this.logAudit(
        room,
        'SYSTEM',
        'ALL_ELIMINATED_ROLLBACK',
        `Tất cả ${aliveBefore.length} người trả lời sai -> Khôi phục toàn bộ tập đầu vòng (LS01)`
      );
      return;
    }

    // Normal elimination & scoring
    let sideCorrect = 0;
    for (const p of room.players.values()) {
      if (p.spectatorOnly) continue;
      const ans = p.lastOne.answers[ch.id];
      const isCorrect = Boolean(ans && ans.optionId === ch.correctAnswer);
      if (ans) ans.correct = isCorrect;

      if (p.lastOne.alive) {
        if (isCorrect) {
          p.lastOne.mainScore += 100;
        } else {
          p.lastOne.alive = false;
        }
      } else {
        // Side board (Bảng phụ): eliminated players earn fun points without affecting main ranking
        if (isCorrect) {
          p.lastOne.sideScore += 50;
          sideCorrect++;
        }
      }
    }

    gd.lastRoundStats = {
      challengeId: ch.id,
      correctAnswer: ch.correctAnswer,
      aliveBefore: aliveBefore.length,
      aliveAfter: survivors.length,
      eliminatedCount: aliveBefore.length - survivors.length,
      sideCorrect
    };
  }

  startLastOneRevival(room, actor = 'MC') {
    const gd = room.gameData;
    // LS05: Revival only allowed once after Round 4
    const currentCh = gd.activeChallenge;
    if (gd.revivalUsed || !currentCh || currentCh.roundNumber !== 4) {
      throw new Error('Vòng hồi sinh chỉ được kích hoạt tối đa 1 lần đúng mốc sau Vòng 4 (LS05).');
    }
    const revivalCh = gd.challenges.find((c) => c.isRevival);
    if (!revivalCh) throw new Error('Không tìm thấy thử thách hồi sinh.');

    gd.revivalUsed = true;
    gd.activeChallenge = revivalCh;
    gd.subPhase = 'ANSWER';
    gd.subPhaseEndsAtMs = Date.now() + revivalCh.answerSec * 1000;
    this.logAudit(room, actor, 'START_REVIVAL', 'Mở vòng Hồi sinh công bằng cho toàn bộ người bị loại');
  }

  // ============================================================================
  // G03: TREASURE HUNT ENGINE
  // ============================================================================
  handleTreasureHuntAction(room, player, type, payload) {
    if (player.spectatorOnly) return { status: 'rejected', reason: 'SPECTATOR_ONLY' };
    if (type === 'clue.submit') {
      return this.submitTreasureClue(room, player, payload);
    }
    if (type === 'treasure.open') {
      return this.openTreasureCell(room, player, payload);
    }
    return { status: 'rejected', reason: 'UNKNOWN_ACTION_TYPE' };
  }

  submitTreasureClue(room, player, payload) {
    const gd = room.gameData;
    const r = gd.currentRound;
    if (gd.subPhase !== 'CLUE') {
      return { status: 'rejected', reason: 'CLUE_WINDOW_CLOSED' };
    }
    if (player.treasureHunt.clueAnswers[r]) {
      return { status: 'rejected', reason: 'ALREADY_ANSWERED_CLUE' };
    }
    const clue = gd.clues[r - 1];
    if (!clue) return { status: 'rejected', reason: 'NO_CLUE' };

    const optionId = String(payload.optionId || '').trim();
    const correct = optionId === clue.correctAnswer;
    if (correct) {
      player.treasureHunt.shields = Math.min(2, player.treasureHunt.shields + 1);
    }
    player.treasureHunt.clueAnswers[r] = { optionId, correct };
    return {
      status: 'accepted',
      round: r,
      correct,
      shields: player.treasureHunt.shields
    };
  }

  /**
   * Pure formula for G03 Treasure Hunt cell opening (Section 2, TH02, TH03, TH04)
   */
  static computeTreasureDelta(cellValue, riskMode, useShield, currentShields, currentScore) {
    const mult = riskMode === 'RISK' ? 1.5 : 1.0;
    const wantsShield = Boolean(useShield);
    if (wantsShield && currentShields <= 0) {
      throw new Error('NO_SHIELD_AVAILABLE');
    }
    let delta = Math.round(cellValue * mult);
    let shieldConsumed = false;
    if (cellValue < 0 && wantsShield) {
      // Shield reduces negative value to 0 and consumes 1 shield (TH03)
      delta = 0;
      shieldConsumed = true;
    }
    // Positive or 0 cells do NOT consume shield even if shield was toggled on (TH04)
    const newScore = Math.max(0, currentScore + delta);
    const newShields = currentShields - (shieldConsumed ? 1 : 0);
    return { delta, newScore, shieldConsumed, newShields };
  }

  openTreasureCell(room, player, payload) {
    const gd = room.gameData;
    const r = gd.currentRound;
    if (gd.subPhase !== 'OPEN') {
      return { status: 'rejected', reason: 'OPEN_WINDOW_CLOSED' };
    }

    const th = player.treasureHunt;
    const openedTotal = Object.keys(th.openActions).length;
    if (openedTotal >= 4) {
      return { status: 'rejected', reason: 'MAX_4_CELLS_REACHED' }; // TH08
    }
    if (th.openActions[r]) {
      return { status: 'rejected', reason: 'ALREADY_OPENED_THIS_ROUND' }; // TH01
    }

    const cellId = Number(payload.cellId);
    const cell = th.secretBoard.find((c) => c.cellId === cellId);
    if (!cell) return { status: 'rejected', reason: 'INVALID_CELL_ID' };
    if (cell.opened) return { status: 'rejected', reason: 'CELL_ALREADY_OPENED' }; // TH01

    const riskMode = payload.riskMode === 'RISK' ? 'RISK' : 'SAFE';
    const useShield = Boolean(payload.shield);

    const calc = GameRoomManager.computeTreasureDelta(
      cell.value,
      riskMode,
      useShield,
      th.shields,
      th.score
    );

    const previousBalance = th.score;
    cell.opened = true;
    cell.openedRound = r;
    cell.riskMode = riskMode;
    cell.shieldUsed = calc.shieldConsumed;
    cell.delta = calc.delta;

    th.score = calc.newScore;
    th.shields = calc.newShields;

    const record = {
      round: r,
      cellId,
      riskMode,
      shieldRequested: useShield,
      shieldConsumed: calc.shieldConsumed,
      rawValue: cell.value,
      delta: calc.delta,
      previousBalance,
      balance: th.score
    };
    th.openActions[r] = record;
    gd.openedThisRoundCount++;

    return {
      status: 'accepted',
      openedCell: {
        cellId,
        value: cell.value,
        riskMode,
        shieldConsumed: calc.shieldConsumed,
        delta: calc.delta
      },
      delta: calc.delta,
      balance: th.score,
      shields: th.shields
    };
  }

  // ============================================================================
  // G04: RED LIGHT, GREEN LIGHT ENGINE
  // ============================================================================
  handleRedGreenAction(room, player, type, payload) {
    if (player.spectatorOnly) return { status: 'rejected', reason: 'SPECTATOR_ONLY' };
    const gd = room.gameData;
    const rg = player.redGreen;
    const now = Date.now();

    if (type === 'mode.select') {
      // Cannot switch speed during RED light (Section 2 & 6)
      if (gd.signal === 'RED') {
        return { status: 'rejected', reason: 'CANNOT_SWITCH_MODE_ON_RED' };
      }
      rg.mode = payload.mode === 'RUN' ? 'RUN' : 'WALK';
      return { status: 'accepted', mode: rg.mode };
    }

    if (type === 'motion.start' || type === 'motion.renew') {
      if (gd.signal === 'GREEN') {
        rg.holding = true;
        rg.holdLeaseExpiresAtMs = now + 650; // 600ms lease + jitter buffer (RL02)
        return { status: 'accepted', holding: true, distance: rg.distance };
      }
      if (gd.signal === 'RED') {
        rg.holding = false;
        // Check if past shared tolerance window and RTT verified (RL03, RL04)
        const elapsedSinceRed = now - gd.signalChangedAtMs;
        if (elapsedSinceRed > gd.toleranceMs) {
          const pen = this.applyRedLightPenaltyIfVerified(room, player, gd.currentPhase);
          return { status: 'accepted', holding: false, penaltyApplied: pen, distance: rg.distance };
        }
        return { status: 'accepted', holding: false, distance: rg.distance };
      }
      return { status: 'rejected', reason: 'SIGNAL_NOT_ACTIVE' };
    }

    if (type === 'motion.stop') {
      rg.holding = false;
      rg.holdLeaseExpiresAtMs = 0;
      return { status: 'accepted', holding: false, distance: rg.distance };
    }

    return { status: 'rejected', reason: 'UNKNOWN_ACTION_TYPE' };
  }

  applyRedLightPenaltyIfVerified(room, player, phaseNumber) {
    const rg = player.redGreen;
    // Unique(player, phase, penalty) -> max 1 penalty per phase (RL03)
    if (rg.penalizedPhases[phaseNumber]) return 0;

    // RL04: If player RTT is abnormally high (>350ms), do not arbitrarily penalize unverified signal arrival
    if (player.rttMs > 350) {
      return 0;
    }

    const penalty = rg.mode === 'RUN' ? 16 : 8;
    rg.penalizedPhases[phaseNumber] = true;
    rg.penalties++;
    rg.distance = Math.max(0, Math.round((rg.distance - penalty) * 10) / 10);
    return penalty;
  }

  /**
   * 100ms authoritative server tick for G04 Red Light Green Light & room state transitions
   */
  tickRooms() {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      if (room.status === 'COUNTDOWN' && now >= room.countdownEndsAtMs) {
        room.status = 'RUNNING';
        room.stateVersion++;
        this.startFirstGameStep(room);
        this.broadcastRoomState(room);
      }

      if (room.status !== 'RUNNING') continue;

      // Simulate bots every 200ms
      if (now % 200 < 105) {
        this.simulateBotTick(room);
      }

      const gd = room.gameData;

      if (room.gameType === 'RED_GREEN') {
        // Accumulate distance on 100ms ticks during GREEN light (RL01, RL02)
        if (gd.signal === 'GREEN') {
          for (const p of room.players.values()) {
            if (p.spectatorOnly) continue;
            const rg = p.redGreen;
            if (rg.holding) {
              if (now > rg.holdLeaseExpiresAtMs) {
                // RL02: Lease expired due to disconnect/missing pointerup -> stop automatically
                rg.holding = false;
              } else {
                const inc = rg.mode === 'RUN' ? 1.5 : 1.0; // +10/sec walk, +15/sec run
                rg.distance = Math.round((rg.distance + inc) * 10) / 10;
              }
            }
          }
        } else if (gd.signal === 'RED') {
          // Verify any players still holding past tolerance window
          if (now - gd.signalChangedAtMs > gd.toleranceMs) {
            for (const p of room.players.values()) {
              if (!p.spectatorOnly && p.redGreen.holding && now <= p.redGreen.holdLeaseExpiresAtMs) {
                this.applyRedLightPenaltyIfVerified(room, p, gd.currentPhase);
                p.redGreen.holding = false;
              }
            }
          }
        }

        if (now >= gd.phaseEndsAtMs) {
          this.advanceGameStep(room);
          this.broadcastRoomState(room);
        } else if (now % 500 < 105) {
          this.broadcastRoomState(room);
        }
      } else {
        // Check timer for SPEED_RACING, LAST_ONE, TREASURE_HUNT
        if (gd.subPhaseEndsAtMs && now >= gd.subPhaseEndsAtMs) {
          this.advanceGameStep(room);
          this.broadcastRoomState(room);
        } else if (now % 1000 < 105) {
          this.broadcastRoomState(room);
        }
      }
    }
  }

  startFirstGameStep(room) {
    const now = Date.now();
    const gd = room.gameData;

    if (room.gameType === 'SPEED_RACING') {
      gd.currentHeat = 1;
      gd.subPhase = 'TAP';
      gd.subPhaseEndsAtMs = now + 5000;
    } else if (room.gameType === 'LAST_ONE') {
      gd.currentRoundIndex = 0;
      const ch = gd.challenges[0];
      gd.activeChallenge = ch;
      gd.roundStartAliveIds = Array.from(room.players.values())
        .filter((p) => !p.spectatorOnly && p.lastOne.alive)
        .map((p) => p.playerId);
      if (ch.observeSec > 0) {
        gd.subPhase = 'OBSERVE';
        gd.subPhaseEndsAtMs = now + ch.observeSec * 1000;
      } else {
        gd.subPhase = 'ANSWER';
        gd.subPhaseEndsAtMs = now + ch.answerSec * 1000;
      }
    } else if (room.gameType === 'TREASURE_HUNT') {
      gd.currentRound = 1;
      gd.subPhase = 'CLUE';
      gd.subPhaseEndsAtMs = now + 10000;
      gd.openedThisRoundCount = 0;
    } else if (room.gameType === 'RED_GREEN') {
      gd.currentPhase = 1;
      gd.signal = 'PREPARE';
      gd.signalChangedAtMs = now;
      gd.phaseEndsAtMs = now + 2000;
    }
  }

  advanceGameStep(room, forcedByMc = false) {
    const now = Date.now();
    const gd = room.gameData;
    room.stateVersion++;

    if (room.gameType === 'SPEED_RACING') {
      if (gd.subPhase === 'TAP') {
        gd.subPhase = 'CHOOSE_LANE';
        gd.subPhaseEndsAtMs = now + 2000;
      } else if (gd.subPhase === 'CHOOSE_LANE') {
        this.resolveSpeedRacingHeat(room);
        gd.subPhase = 'RESOLVE';
        gd.subPhaseEndsAtMs = now + 1200;
      } else {
        if (gd.currentHeat >= gd.totalHeats) {
          room.status = 'FINISHED';
          this.logAudit(room, 'SYSTEM', 'GAME_FINISHED', 'Hoàn thành 12 nhịp đua');
        } else {
          gd.currentHeat++;
          gd.subPhase = 'TAP';
          gd.subPhaseEndsAtMs = now + 5000;
        }
      }
      return;
    }

    if (room.gameType === 'LAST_ONE') {
      const ch = gd.activeChallenge;
      if (gd.subPhase === 'OBSERVE' && ch) {
        gd.subPhase = 'ANSWER';
        gd.subPhaseEndsAtMs = now + ch.answerSec * 1000;
        return;
      }
      if (gd.subPhase === 'ANSWER') {
        this.resolveLastOneRound(room);
        gd.subPhase = 'CLOSED';
        gd.subPhaseEndsAtMs = forcedByMc ? now + 3000 : now + 4000;
        return;
      }
      if (gd.subPhase === 'CLOSED') {
        const aliveCount = Array.from(room.players.values()).filter(
          (p) => !p.spectatorOnly && p.lastOne.alive
        ).length;
        const mainRoundsPlayed = gd.currentRoundIndex + 1;
        if ((aliveCount <= 1 && mainRoundsPlayed >= 2) || gd.currentRoundIndex >= 7) {
          room.status = 'FINISHED';
          this.logAudit(room, 'SYSTEM', 'GAME_FINISHED', `Kết thúc The Last One (còn ${aliveCount} người sống)`);
          return;
        }
        // Advance to next main challenge (skip revival item in sequential index unless triggered)
        let nextIdx = gd.currentRoundIndex + 1;
        while (
          gd.challenges[nextIdx] &&
          (gd.challenges[nextIdx].isRevival || gd.challenges[nextIdx].isBackup)
        ) {
          nextIdx++;
        }
        if (!gd.challenges[nextIdx]) {
          room.status = 'FINISHED';
          return;
        }
        gd.currentRoundIndex = nextIdx;
        const nextCh = gd.challenges[nextIdx];
        gd.activeChallenge = nextCh;
        gd.roundStartAliveIds = Array.from(room.players.values())
          .filter((p) => !p.spectatorOnly && p.lastOne.alive)
          .map((p) => p.playerId);
        if (nextCh.observeSec > 0) {
          gd.subPhase = 'OBSERVE';
          gd.subPhaseEndsAtMs = now + nextCh.observeSec * 1000;
        } else {
          gd.subPhase = 'ANSWER';
          gd.subPhaseEndsAtMs = now + nextCh.answerSec * 1000;
        }
      }
      return;
    }

    if (room.gameType === 'TREASURE_HUNT') {
      if (gd.subPhase === 'CLUE') {
        gd.subPhase = 'OPEN';
        gd.subPhaseEndsAtMs = now + 15000;
      } else if (gd.subPhase === 'OPEN') {
        gd.subPhase = 'REVEAL';
        gd.subPhaseEndsAtMs = now + 5000;
      } else {
        if (gd.currentRound >= gd.totalRounds) {
          room.status = 'FINISHED';
          this.logAudit(room, 'SYSTEM', 'GAME_FINISHED', 'Hoàn thành 4 vòng Cuộc Chiến Kho Báu');
        } else {
          gd.currentRound++;
          gd.subPhase = 'CLUE';
          gd.subPhaseEndsAtMs = now + 10000;
          gd.openedThisRoundCount = 0;
        }
      }
      return;
    }

    if (room.gameType === 'RED_GREEN') {
      const phaseCfg = gd.phases[gd.currentPhase - 1] || { greenMs: 3500, redMs: 2500 };
      if (gd.signal === 'PREPARE') {
        // Requires fresh press on every new GREEN phase (Section 1, RL06)
        for (const p of room.players.values()) {
          p.redGreen.holding = false;
          p.redGreen.holdLeaseExpiresAtMs = 0;
        }
        gd.signal = 'GREEN';
        gd.signalChangedAtMs = now;
        gd.phaseEndsAtMs = now + phaseCfg.greenMs;
      } else if (gd.signal === 'GREEN') {
        gd.signal = 'RED';
        gd.signalChangedAtMs = now;
        gd.phaseEndsAtMs = now + phaseCfg.redMs;
      } else {
        for (const p of room.players.values()) {
          p.redGreen.holding = false;
        }
        if (gd.currentPhase >= gd.totalPhases) {
          room.status = 'FINISHED';
          this.logAudit(room, 'SYSTEM', 'GAME_FINISHED', 'Hoàn thành 12 pha Đèn Xanh Đèn Đỏ');
        } else {
          gd.currentPhase++;
          gd.signal = 'PREPARE';
          gd.signalChangedAtMs = now;
          gd.phaseEndsAtMs = now + 1800;
        }
      }
    }
  }

  /**
   * Compute sorted leaderboard for a room according to exact spec tie-breakers
   */
  getLeaderboard(room, limit = 50) {
    const activePlayers = Array.from(room.players.values()).filter((p) => !p.spectatorOnly);

    if (room.gameType === 'SPEED_RACING') {
      if (room.config.mode === 'TEAM') {
        const teams = Array.from(room.teams.values());
        teams.sort((a, b) => {
          if (b.distance !== a.distance) return b.distance - a.distance;
          return a.obstacleHits - b.obstacleHits;
        });
        return teams.slice(0, limit).map((t, idx) => ({
          rank: idx + 1,
          id: t.teamId,
          code: t.teamId,
          name: t.name,
          score: t.distance,
          lane: t.lane,
          nitroStock: t.nitroStock,
          obstacleHits: t.obstacleHits,
          badge: `${t.distance.toFixed(2)} m`
        }));
      }
      activePlayers.sort((a, b) => {
        if (b.speedRacing.distance !== a.speedRacing.distance) {
          return b.speedRacing.distance - a.speedRacing.distance;
        }
        return a.speedRacing.obstacleHits - b.speedRacing.obstacleHits;
      });
      return activePlayers.slice(0, limit).map((p, idx) => ({
        rank: idx + 1,
        id: p.playerId,
        code: p.code,
        name: p.name,
        score: p.speedRacing.distance,
        lane: p.speedRacing.lane,
        nitroStock: p.speedRacing.nitroStock,
        obstacleHits: p.speedRacing.obstacleHits,
        badge: `${p.speedRacing.distance.toFixed(2)} m`
      }));
    }

    if (room.gameType === 'LAST_ONE') {
      // Main board prioritizes alive status first, then mainScore (Section 2)
      activePlayers.sort((a, b) => {
        if (a.lastOne.alive !== b.lastOne.alive) return a.lastOne.alive ? -1 : 1;
        if (b.lastOne.mainScore !== a.lastOne.mainScore) return b.lastOne.mainScore - a.lastOne.mainScore;
        return b.lastOne.sideScore - a.lastOne.sideScore;
      });
      return activePlayers.slice(0, limit).map((p, idx) => ({
        rank: idx + 1,
        id: p.playerId,
        code: p.code,
        name: p.name,
        alive: p.lastOne.alive,
        score: p.lastOne.mainScore,
        sideScore: p.lastOne.sideScore,
        badge: p.lastOne.alive ? `CÒN SỐNG (${p.lastOne.mainScore}đ)` : `Bảng phụ (${p.lastOne.sideScore}đ)`
      }));
    }

    if (room.gameType === 'TREASURE_HUNT') {
      activePlayers.sort((a, b) => b.treasureHunt.score - a.treasureHunt.score);
      return activePlayers.slice(0, limit).map((p, idx) => ({
        rank: idx + 1,
        id: p.playerId,
        code: p.code,
        name: p.name,
        score: p.treasureHunt.score,
        shields: p.treasureHunt.shields,
        openedCount: Object.keys(p.treasureHunt.openActions).length,
        badge: `${p.treasureHunt.score} điểm (🛡️×${p.treasureHunt.shields})`
      }));
    }

    if (room.gameType === 'RED_GREEN') {
      // Ranked by total D; tie-breaker: fewer verified penalties (Section 2)
      activePlayers.sort((a, b) => {
        if (b.redGreen.distance !== a.redGreen.distance) return b.redGreen.distance - a.redGreen.distance;
        return a.redGreen.penalties - b.redGreen.penalties;
      });
      return activePlayers.slice(0, limit).map((p, idx) => ({
        rank: idx + 1,
        id: p.playerId,
        code: p.code,
        name: p.name,
        score: p.redGreen.distance,
        mode: p.redGreen.mode,
        holding: p.redGreen.holding,
        penalties: p.redGreen.penalties,
        badge: `${p.redGreen.distance.toFixed(1)} m (Lỗi: ${p.redGreen.penalties})`
      }));
    }

    return [];
  }

  /**
   * Build sanitized public room snapshot for LED/MC/Players
   * Strictly strips unrevealed secrets: future Red/Green schedule, unclosed answers, unopened treasure cells!
   */
  getPublicRoomSnapshot(room, sessionToken = null) {
    const now = Date.now();
    const gd = room.gameData;
    const totalPlayers = room.players.size;
    const connectedCount = Array.from(room.players.values()).filter((p) => p.connected).length;
    const leaderboard = this.getLeaderboard(room, 12);

    let sanitizedGameData = {};

    if (room.gameType === 'SPEED_RACING') {
      const currentHeatObj = gd.heats[gd.currentHeat - 1] || { obstacles: [], batteryLane: null };
      // Only reveal obstacles/battery when heat starts
      sanitizedGameData = {
        totalHeats: gd.totalHeats,
        currentHeat: gd.currentHeat,
        subPhase: gd.subPhase,
        remainingMs: Math.max(0, (gd.subPhaseEndsAtMs || 0) - now),
        obstacles: gd.currentHeat > 0 ? currentHeatObj.obstacles : [],
        batteryLane: gd.currentHeat > 0 ? currentHeatObj.batteryLane : null,
        isFinalSprint: gd.currentHeat >= 11
      };
    } else if (room.gameType === 'LAST_ONE') {
      const ch = gd.activeChallenge;
      const aliveCount = Array.from(room.players.values()).filter(
        (p) => !p.spectatorOnly && p.lastOne.alive
      ).length;
      const eliminatedCount = Array.from(room.players.values()).filter(
        (p) => !p.spectatorOnly && !p.lastOne.alive
      ).length;

      sanitizedGameData = {
        totalRounds: gd.totalRounds,
        currentRoundNumber: ch ? ch.roundNumber : 0,
        subPhase: gd.subPhase,
        remainingMs: Math.max(0, (gd.subPhaseEndsAtMs || 0) - now),
        aliveCount,
        eliminatedCount,
        revivalUsed: gd.revivalUsed,
        lastRoundStats: gd.subPhase === 'CLOSED' ? gd.lastRoundStats : null,
        challenge: ch
          ? {
              id: ch.id,
              roundNumber: ch.roundNumber,
              category: ch.category,
              isRevival: Boolean(ch.isRevival),
              title: ch.title,
              prompt: ch.prompt,
              // Only show observeContent during OBSERVE phase (Section 3 & 6)
              observeContent: gd.subPhase === 'OBSERVE' ? ch.observeContent : null,
              options: ch.options,
              // NEVER send correctAnswer before round is CLOSED (Section 1 & 6, LS02)
              correctAnswer: gd.subPhase === 'CLOSED' ? ch.correctAnswer : null
            }
          : null
      };
    } else if (room.gameType === 'TREASURE_HUNT') {
      const clue = gd.clues[gd.currentRound - 1];
      sanitizedGameData = {
        totalRounds: gd.totalRounds,
        currentRound: gd.currentRound,
        subPhase: gd.subPhase,
        remainingMs: Math.max(0, (gd.subPhaseEndsAtMs || 0) - now),
        openedThisRoundCount: gd.openedThisRoundCount,
        clue: clue
          ? {
              round: clue.round,
              prompt: clue.prompt,
              options: clue.options,
              // Only reveal clue answer after CLUE phase ends
              correctAnswer: gd.subPhase !== 'CLUE' ? clue.correctAnswer : null
            }
          : null
      };
    } else if (room.gameType === 'RED_GREEN') {
      // NEVER send future phase durations or schedule! (Section 2, 4, 6)
      sanitizedGameData = {
        totalPhases: gd.totalPhases,
        currentPhase: gd.currentPhase,
        signal: gd.signal,
        signalText:
          gd.signal === 'GREEN'
            ? 'ĐÈN XANH - NHẤN GIỮ ĐỂ ĐI 👣'
            : gd.signal === 'RED'
            ? 'ĐÈN ĐỎ - THẢ TAY DỪNG LẠI ✋'
            : 'CHUẨN BỊ CHỌN TỐC ĐỘ ⏱️',
        remainingMs:
          gd.signal === 'PREPARE' ? Math.max(0, (gd.phaseEndsAtMs || 0) - now) : null
      };
    }

    // Personal player view if sessionToken provided
    let me = null;
    if (sessionToken) {
      const p = Array.from(room.players.values()).find((x) => x.sessionToken === sessionToken);
      if (p) {
        me = {
          playerId: p.playerId,
          code: p.code,
          name: p.name,
          teamId: p.teamId,
          spectatorOnly: p.spectatorOnly
        };
        if (room.gameType === 'SPEED_RACING') {
          me.speedRacing = p.speedRacing;
        } else if (room.gameType === 'LAST_ONE') {
          me.lastOne = p.lastOne;
        } else if (room.gameType === 'TREASURE_HUNT') {
          // CRITICAL: Only return opened cells' values; unopened cells have value: null (Section 1, 4, 6, TH07)
          me.treasureHunt = {
            boardId: p.treasureHunt.boardId,
            score: p.treasureHunt.score,
            shields: p.treasureHunt.shields,
            clueAnswers: p.treasureHunt.clueAnswers,
            openActions: p.treasureHunt.openActions,
            cells: p.treasureHunt.secretBoard.map((c) => ({
              cellId: c.cellId,
              opened: c.opened,
              openedRound: c.openedRound,
              value: c.opened ? c.value : null,
              delta: c.opened ? c.delta : null,
              riskMode: c.opened ? c.riskMode : null,
              shieldUsed: c.opened ? c.shieldUsed : false
            }))
          };
        } else if (room.gameType === 'RED_GREEN') {
          me.redGreen = p.redGreen;
        }
      }
    }

    return {
      roomId: room.roomId,
      pin: room.pin,
      gameType: room.gameType,
      name: room.name,
      status: room.status,
      epoch: room.epoch,
      stateVersion: room.stateVersion,
      serverTimeMs: now,
      config: room.config,
      counts: {
        totalPlayers,
        connectedCount,
        disconnectedCount: totalPlayers - connectedCount
      },
      metrics: {
        rttP50Ms: 32,
        rttP95Ms: 85,
        rttP99Ms: 140,
        queueDepth: room.metrics.queueDepth,
        ackErrors: room.metrics.ackErrors,
        lastCheckpointAt: room.metrics.lastCheckpointAt
      },
      gameData: sanitizedGameData,
      leaderboard,
      incidents: room.incidents.slice(0, 10),
      auditLog: room.auditLog.slice(0, 15),
      me
    };
  }

  broadcastRoomState(room) {
    this.onBroadcast(room);
  }

  exportRoomCsv(pin) {
    const room = this.getRoomByPin(pin);
    if (!room) throw new Error('Không tìm thấy phòng.');
    const board = this.getLeaderboard(room, 10000);
    const rows = [
      ['Phòng Thi Đấu', room.name, 'Mã PIN', room.pin, 'Game', room.gameType],
      ['Trạng Thái', room.status, 'Epoch', room.epoch, 'State Version', room.stateVersion],
      [],
      ['Hạng', 'Mã Định Danh', 'Họ Tên / Đội', 'Điểm / Quãng Đường', 'Chi Tiết']
    ];
    for (const item of board) {
      rows.push([item.rank, `\t${item.code}`, item.name, item.score, item.badge]);
    }
    return '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  }
}

module.exports = {
  VALID_LIFECYCLE,
  DEFAULT_LAST_ONE_CHALLENGES,
  DEFAULT_TREASURE_CLUES,
  TREASURE_CELL_MULTISET,
  GameRoomManager
};
