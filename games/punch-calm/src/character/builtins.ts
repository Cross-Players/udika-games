import { BUILTIN_PREFIX, type CharacterDef } from "./character";
import { CLOWN_SPRITES, FACE_IN_HEAD } from "../config";
import { assetUrl } from "../baseUrl";

/**
 * Nhân vật có sẵn — luôn có trong mọi bản (kể cả offline), không xoá được.
 * - 5 chú hề mặc định: vẽ + tính điểm theo đường cũ (CLOWN_SPRITES + Hitbox Editor của từng hộp).
 * - 3 nhân vật mẫu vẽ nguyên bản (không dùng ảnh người thật): vùng tính điểm CHỈ ở mặt, không tóc / tai / thân.
 * Toạ độ vùng tính điểm theo hệ "u" (chia cho bề rộng ảnh 512 px; ảnh cao 560 px → aspect 1.09375).
 */
export const BUILTIN_CLOWN_IDS = [0, 1, 2, 3, 4].map((i) => `${BUILTIN_PREFIX}clown-${i + 1}`);
export const BUILTIN_CLOWN_NAMES = ["Hề cười híp mắt", "Hề ngạc nhiên", "Hề nháy mắt", "Hề mỉm cười", "Hề chống cằm"];

export function clownIndex(id: string): number {
  const k = BUILTIN_CLOWN_IDS.indexOf(id);
  return k;
}

const A = 560 / 512;
const u = (px: number) => px / 512;
const sample = (key: string, name: string, category: string, face: { cx: number; cy: number; rx: number; ry: number; py: number }): CharacterDef => ({
  id: `${BUILTIN_PREFIX}${key}`,
  name,
  category,
  favorite: false,
  mode: "head",
  sprite: `${BUILTIN_PREFIX}${key}`,
  original: null,
  thumb: null,
  aspect: A,
  face: null,
  hit: {
    kind: "ellipse",
    cx: u(face.cx),
    cy: u(face.cy),
    rx: u(face.rx),
    ry: u(face.ry),
    rot: 0,
    points: [],
    px: u(face.cx),
    py: u(face.py),
    pr: u(30),
    opaqueOnly: true,
  },
  anchorY: u(480),
  spring: true,
  size: 1,
  version: 1,
  createdAt: 0,
  updatedAt: 0,
});

export const BUILTIN_SAMPLES: CharacterDef[] = [
  sample("person", "Mặt người (mẫu)", "Mẫu", { cx: 256, cy: 340, rx: 128, ry: 100, py: 330 }),
  sample("robot", "Robot", "Mẫu", { cx: 256, cy: 280, rx: 116, ry: 90, py: 290 }),
  sample("mascot", "Mascot", "Mẫu", { cx: 256, cy: 305, rx: 150, ry: 128, py: 318 }),
];

/** Đường dẫn ảnh của nhân vật mẫu (nằm trong bộ tài nguyên offline) */
export function builtinSrc(id: string): string | null {
  const key = id.slice(BUILTIN_PREFIX.length);
  if (["person", "robot", "mascot"].includes(key)) return assetUrl(`img/characters/${key}.webp`);
  const k = BUILTIN_CLOWN_IDS.indexOf(id);
  return k >= 0 ? CLOWN_SPRITES[k].src : null;
}

/** Kích thước 5 ảnh chú hề (rộng × cao) */
const CLOWN_SIZE: [number, number][] = [[520, 478], [520, 533], [520, 505], [520, 554], [520, 558]];

/**
 * 5 chú hề dưới dạng nhân vật của thư viện (để gán vào hộp bất kỳ, hoặc làm nền cho "Thay mặt").
 * Vùng tính điểm = ellipse mặt mặc định (DEFAULT_HIT: rx .7, ry .76, lệch xuống .02; PERFECT .22 quanh mũi),
 * đổi từ đơn vị r sang hệ toạ độ ảnh.
 */
export const BUILTIN_CLOWNS: CharacterDef[] = CLOWN_SPRITES.map((sp, i) => {
  const [w, h] = CLOWN_SIZE[i];
  const aspect = h / w;
  const k = FACE_IN_HEAD / sp.face.r; // r trên mỗi u
  const cx = sp.face.x;
  const cy = sp.face.y * aspect;
  return {
    id: BUILTIN_CLOWN_IDS[i],
    name: BUILTIN_CLOWN_NAMES[i],
    category: "Chú hề",
    favorite: false,
    mode: "head" as const,
    sprite: BUILTIN_CLOWN_IDS[i],
    original: null,
    thumb: null,
    aspect,
    face: null,
    hit: { kind: "ellipse" as const, cx, cy: cy + 0.02 / k, rx: 0.7 / k, ry: 0.76 / k, rot: 0, points: [], px: cx, py: cy + 0.06 / k, pr: 0.22 / k, opaqueOnly: false },
    anchorY: cy + (aspect - cy) * 0.85, // như cách vẽ cũ: lò xo nối ở 85% phần dưới mặt
    spring: true,
    size: 1,
    version: 1,
    createdAt: 0,
    updatedAt: 0,
  };
});

export function builtinDef(id: string): CharacterDef | null {
  return BUILTIN_CLOWNS.find((c) => c.id === id) ?? BUILTIN_SAMPLES.find((c) => c.id === id) ?? null;
}

export const ALL_BUILTINS: CharacterDef[] = [...BUILTIN_CLOWNS, ...BUILTIN_SAMPLES];

export const ALL_BUILTIN_IDS = [...BUILTIN_CLOWN_IDS, ...BUILTIN_SAMPLES.map((c) => c.id)];
