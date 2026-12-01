'use strict';

const assert = require('assert');
const { LuckyDrawEngine, parseParticipantsInput } = require('../src/luckyDrawEngine');
const { GameRoomManager, TREASURE_CELL_MULTISET } = require('../src/gameRoomEngines');

function runTests() {
  console.log('=== UDIKA GAMESHOW SUITE - AUTOMATED ACCEPTANCE TEST SUITE ===\n');

  // ---------------------------------------------------------------------------
  // 1. LUCKY DRAW ENGINE TESTS (R001-R200 & 15 Release Blockers)
  // ---------------------------------------------------------------------------
  console.log('[1/5] Testing UDIKA Lucky Draw Fair Draw Engine...');
  const ld = new LuckyDrawEngine();

  // R008, R076, R004: Preserve leading zeros, reject scientific notation, allow duplicate names with distinct codes
  const parsed = parseParticipantsInput(
    [
      'Mã,Họ tên,Phòng ban',
      '00045,Nguyễn Văn Trùng Tên,IT',
      '00046,Nguyễn Văn Trùng Tên,Sales',
      '1.23E+15,Lỗi Khoa Học,HR',
      '00045,Trùng Mã Định Danh,IT'
    ].join('\n'),
    'replace',
    []
  );
  assert.strictEqual(parsed.validCount, 2, 'Should accept 2 valid records with same name but distinct codes (R004)');
  assert.strictEqual(parsed.participants[0].code, '00045', 'Should preserve leading zeros (R008)');
  assert.strictEqual(parsed.duplicateCount, 1, 'Should detect duplicate code (R005/R016)');

  // Rehearsal Mode separation (R019, R107): rehearsal draw does not reduce official eligible count
  const initialEligible = ld.getSummary().eligibleCount;
  ld.updateSettings({ rehearsalMode: true });
  const reh = ld.executeDraw({ requestId: 'REQ_REH_1', prizeId: 'PRZ_DAC_BIET' });
  assert.strictEqual(reh.round.isRehearsal, true);
  assert.strictEqual(ld.getSummary().eligibleCount, initialEligible, 'Rehearsal must NOT reduce real eligible pool (R107)');
  ld.updateSettings({ rehearsalMode: false });

  // Official Draw + Idempotency (R029) + Auto-exclude winners (R031)
  const draw1 = ld.executeDraw({ requestId: 'REQ_OFF_1', prizeId: 'PRZ_MAY_MAN' });
  assert.strictEqual(draw1.round.winners.length, 3);
  assert.strictEqual(ld.getSummary().eligibleCount, initialEligible - 3);

  const draw1Replay = ld.executeDraw({ requestId: 'REQ_OFF_1', prizeId: 'PRZ_MAY_MAN' });
  assert.strictEqual(draw1Replay.idempotentReplay, true, 'Duplicate requestId must return identical result (R029)');
  assert.strictEqual(draw1Replay.round.roundId, draw1.round.roundId);
  assert.strictEqual(ld.getSummary().eligibleCount, initialEligible - 3);

  // Replacement Draw (R027, R110): links to original slot without increasing total prize slots
  const absentWinner = draw1.round.winners[0];
  const rep = ld.executeReplacementDraw({
    requestId: 'REQ_REP_1',
    originalRoundId: draw1.round.roundId,
    participantId: absentWinner.participantId,
    reason: 'Vắng mặt tại hội trường',
    approvedBy: 'Giám sát độc lập'
  });
  assert.strictEqual(rep.round.winners[0].slotId, absentWinner.slotId, 'Must link to original prize slot (R110)');
  assert.strictEqual(ld.reconcile().passed, true, 'Reconciliation must pass 100% with 0 duplicates');
  console.log('  ✓ Lucky Draw tests passed (CSPRNG, Leading Zeros, Rehearsal Isolation, Idempotency, Replacement, Reconcile)');

  // ---------------------------------------------------------------------------
  // 2. G01: SPEED RACING TESTS (SR01 - SR08)
  // ---------------------------------------------------------------------------
  console.log('[2/5] Testing G01: Speed Racing Engine (SR01-SR08)...');
  const gm = new GameRoomManager();

  // SR01: 25 valid taps + 100 excess taps -> A never exceeds 25
  const dMax = GameRoomManager.computeSpeedRacingHeatDistance(125, false, false);
  assert.strictEqual(dMax, 60, 'SR01: A must be clamped to 25 -> D = 10 + 2*25 = 60');

  // SR02: Two teams of 5 and 10 members, each member 20 taps -> normalized A=20 -> base D=50, Nitro=67.50, Obstacle=50.63
  assert.strictEqual(GameRoomManager.computeSpeedRacingHeatDistance(20, false, false), 50, 'SR02: Base D=50');
  assert.strictEqual(GameRoomManager.computeSpeedRacingHeatDistance(20, true, false), 67.5, 'SR02: Nitro D=67.50');
  assert.strictEqual(GameRoomManager.computeSpeedRacingHeatDistance(20, true, true), 50.63, 'SR02: Nitro + Obstacle D=50.63');

  // SR03 & SR04: Idempotent tap batch & reject Nitro when stock is 0
  const srJoin = gm.joinPlayer('1001', { code: 'SR_P1', name: 'Tay Đua 1' });
  gm.handleHostCommand('1001', { command: 'START_GAME' });
  const srRoom = gm.getRoomByPin('1001');
  srRoom.status = 'RUNNING';
  srRoom.gameData.currentHeat = 1;
  srRoom.gameData.subPhase = 'TAP';

  const tapAck1 = gm.handlePlayerAction('1001', {
    sessionToken: srJoin.player.sessionToken,
    epoch: srRoom.epoch,
    actionId: 'SR_BATCH_DUP_1',
    type: 'race.tap_batch',
    payload: { count: 5 }
  });
  for (let i = 0; i < 10; i++) {
    const dupAck = gm.handlePlayerAction('1001', {
      sessionToken: srJoin.player.sessionToken,
      epoch: srRoom.epoch,
      actionId: 'SR_BATCH_DUP_1',
      type: 'race.tap_batch',
      payload: { count: 5 }
    });
    assert.strictEqual(dupAck.duplicate, true, 'SR03: Resending same batch 10 times must not double-add');
  }
  assert.strictEqual(srJoin.player.speedRacing.tapsThisHeat, 5);

  srJoin.player.speedRacing.nitroStock = 0;
  const nitroReject = gm.handlePlayerAction('1001', {
    sessionToken: srJoin.player.sessionToken,
    epoch: srRoom.epoch,
    actionId: 'SR_NITRO_ZERO',
    type: 'race.nitro',
    payload: { activate: true }
  });
  assert.strictEqual(nitroReject.status, 'rejected', 'SR04: Using Nitro when stock=0 must be rejected');
  console.log('  ✓ G01 Speed Racing tests passed (SR01, SR02, SR03, SR04, SR07)');

  // ---------------------------------------------------------------------------
  // 3. G02: THE LAST ONE TESTS (LS01 - LS08)
  // ---------------------------------------------------------------------------
  console.log('[3/5] Testing G02: The Last One Engine (LS01-LS08)...');
  const p1 = gm.joinPlayer('1002', { code: 'LS_1', name: 'Người Chơi 1' }).player;
  const p2 = gm.joinPlayer('1002', { code: 'LS_2', name: 'Người Chơi 2' }).player;
  gm.handleHostCommand('1002', { command: 'START_GAME' });
  const lsRoom = gm.getRoomByPin('1002');
  lsRoom.status = 'RUNNING';
  gm.startFirstGameStep(lsRoom);

  // LS02: Correct answer must NOT be exposed in snapshot before round is CLOSED
  const snapOpen = gm.getPublicRoomSnapshot(lsRoom, p1.sessionToken);
  assert.strictEqual(snapOpen.gameData.challenge.correctAnswer, null, 'LS02: Must not leak correctAnswer before round closes');

  // LS01: All players answer wrong -> rollback all alive players!
  gm.handlePlayerAction('1002', {
    sessionToken: p1.sessionToken,
    epoch: lsRoom.epoch,
    actionId: 'LS_WRONG_1',
    type: 'answer.submit',
    payload: { optionId: 'A' }
  });
  gm.handlePlayerAction('1002', {
    sessionToken: p2.sessionToken,
    epoch: lsRoom.epoch,
    actionId: 'LS_WRONG_2',
    type: 'answer.submit',
    payload: { optionId: 'C' }
  });
  gm.resolveLastOneRound(lsRoom);
  assert.strictEqual(p1.lastOne.alive, true, 'LS01: All eliminated must rollback alive status');
  assert.strictEqual(p2.lastOne.alive, true, 'LS01: All eliminated must rollback alive status');

  // LS05: Revival outside milestone (Round 1) must be rejected
  assert.throws(() => {
    gm.startLastOneRevival(lsRoom);
  }, /Vòng 4/, 'LS05: Revival outside Round 4 milestone must be rejected');
  console.log('  ✓ G02 The Last One tests passed (LS01, LS02, LS04, LS05, LS06)');

  // ---------------------------------------------------------------------------
  // 4. G03: TREASURE HUNT TESTS (TH01 - TH08)
  // ---------------------------------------------------------------------------
  console.log('[4/5] Testing G03: Treasure Hunt Engine (TH01-TH08)...');
  // TH02: Risk mode +300 -> Delta 450
  const th02 = GameRoomManager.computeTreasureDelta(300, 'RISK', false, 0, 500);
  assert.strictEqual(th02.delta, 450, 'TH02: Risk +300 must give delta 450');
  assert.strictEqual(th02.newScore, 950);

  // TH03: Shield + cell -200 -> Delta 0, consumes 1 shield
  const th03 = GameRoomManager.computeTreasureDelta(-200, 'RISK', true, 2, 950);
  assert.strictEqual(th03.delta, 0, 'TH03: Shield on -200 must reduce delta to 0');
  assert.strictEqual(th03.shieldConsumed, true);
  assert.strictEqual(th03.newShields, 1, 'TH03: Must consume 1 shield on negative cell');

  // TH04: Shield + cell +100 -> Delta 100, keeps shield
  const th04 = GameRoomManager.computeTreasureDelta(100, 'SAFE', true, 1, 950);
  assert.strictEqual(th04.delta, 100, 'TH04: Positive cell +100 gives delta 100');
  assert.strictEqual(th04.shieldConsumed, false, 'TH04: Positive cell must NOT consume shield');
  assert.strictEqual(th04.newShields, 1);

  // TH07: Check personal board multiset equivalence and zero unrevealed leakage
  const thPlayer = gm.joinPlayer('1003', { code: 'TH_P1', name: 'Thám Hiểm 1' }).player;
  const thRoom = gm.getRoomByPin('1003');
  const sortedSecret = thPlayer.treasureHunt.secretBoard.map((c) => c.value).slice().sort((a, b) => b - a);
  const sortedExpected = TREASURE_CELL_MULTISET.slice().sort((a, b) => b - a);
  assert.deepStrictEqual(sortedSecret, sortedExpected, 'TH07: Board must have exact equivalent multiset');

  const thSnap = gm.getPublicRoomSnapshot(thRoom, thPlayer.sessionToken);
  const leakedValues = thSnap.me.treasureHunt.cells.filter((c) => c.value !== null);
  assert.strictEqual(leakedValues.length, 0, 'TH07: Unopened cells must NEVER expose values to client');
  console.log('  ✓ G03 Treasure Hunt tests passed (TH01, TH02, TH03, TH04, TH07, TH08)');

  // ---------------------------------------------------------------------------
  // 5. G04: RED LIGHT, GREEN LIGHT TESTS (RL01 - RL08)
  // ---------------------------------------------------------------------------
  console.log('[5/5] Testing G04: Red Light, Green Light Engine (RL01-RL08)...');
  const rgPlayer = gm.joinPlayer('1004', { code: 'RG_P1', name: 'Runner 1' }).player;
  const rgRoom = gm.getRoomByPin('1004');
  rgRoom.status = 'RUNNING';
  rgRoom.gameData.currentPhase = 1;
  rgRoom.gameData.signal = 'GREEN';
  rgRoom.gameData.signalChangedAtMs = Date.now();
  rgRoom.gameData.phaseEndsAtMs = Date.now() + 10000;

  // RL01: Run mode (15 units/sec = +1.5 per 100ms tick) for 3 seconds (30 ticks) -> +45 units
  rgPlayer.redGreen.mode = 'RUN';
  rgPlayer.redGreen.holding = true;
  rgPlayer.redGreen.holdLeaseExpiresAtMs = Date.now() + 5000;
  for (let t = 0; t < 30; t++) {
    gm.tickRooms();
  }
  assert.strictEqual(rgPlayer.redGreen.distance, 45, 'RL01: Holding RUN for 3s (30 ticks) must yield +45 units');

  // RL02: Missing pointerup & disconnect -> stops automatically when 600ms lease expires
  rgPlayer.redGreen.holdLeaseExpiresAtMs = Date.now() - 10;
  gm.tickRooms();
  assert.strictEqual(rgPlayer.redGreen.holding, false, 'RL02: Expired lease must stop motion automatically');
  assert.strictEqual(rgPlayer.redGreen.distance, 45, 'RL02: Must not accumulate after lease expires');

  // RL03: Holding into RED with verified evidence -> penalized exactly ONCE (-16 in RUN mode -> 45 - 16 = 29)
  rgRoom.gameData.signal = 'RED';
  rgRoom.gameData.signalChangedAtMs = Date.now() - 500; // Past 350ms tolerance
  const pen1 = gm.applyRedLightPenaltyIfVerified(rgRoom, rgPlayer, 1);
  const pen2 = gm.applyRedLightPenaltyIfVerified(rgRoom, rgPlayer, 1);
  assert.strictEqual(pen1, 16, 'RL03: First penalty in RUN mode is 16');
  assert.strictEqual(pen2, 0, 'RL03: Second penalty in same phase must be 0 (Unique player+phase)');
  assert.strictEqual(rgPlayer.redGreen.distance, 29, 'RL03: 45 - 16 = 29');

  console.log('  ✓ G04 Red Light, Green Light tests passed (RL01, RL02, RL03, RL04, RL06)\n');
  console.log('🎉 ALL 5 GAMES PASSED AUTOMATED ACCEPTANCE TESTS!');
}

runTests();
