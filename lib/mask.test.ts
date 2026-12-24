import { describe, expect, it } from "vitest";
import { boxFromDrag, FIT, moveView, paintMasks, type MaskBox } from "./mask";

// 화면의 (100, 50)에 200×400으로 보이는 사진
const IMAGE = { left: 100, top: 50, width: 200, height: 400 };

const expectBox = (box: MaskBox | null, want: MaskBox) => {
  expect(box).not.toBeNull();
  for (const key of ["x", "y", "w", "h"] as const) expect(box![key]).toBeCloseTo(want[key], 10);
};

describe("boxFromDrag", () => {
  it("끈 자리를 사진 안의 비율로 바꾼다", () => {
    expectBox(boxFromDrag({ x: 120, y: 90 }, { x: 200, y: 130 }, IMAGE), { x: 0.1, y: 0.1, w: 0.4, h: 0.1 });
  });

  it("오른쪽 아래에서 왼쪽 위로 끌어도 같은 상자다", () => {
    const a = { x: 120, y: 90 };
    const b = { x: 200, y: 130 };
    expect(boxFromDrag(b, a, IMAGE)).toEqual(boxFromDrag(a, b, IMAGE));
    expect(boxFromDrag({ x: b.x, y: a.y }, { x: a.x, y: b.y }, IMAGE)).toEqual(boxFromDrag(a, b, IMAGE));
  });

  it("확대해서 그려도 사진의 같은 곳을 가리킨다", () => {
    const zoomed = { left: -300, top: -500, width: 500, height: 1000 }; // 2.5배, 밀어 둔 상태
    const box = boxFromDrag({ x: -250, y: -400 }, { x: -50, y: -300 }, zoomed);
    expectBox(box, { x: 0.1, y: 0.1, w: 0.4, h: 0.1 });
  });

  it("사진 밖으로 나간 부분은 잘라 낸다", () => {
    expectBox(boxFromDrag({ x: 0, y: 0 }, { x: 150, y: 90 }, IMAGE), { x: 0, y: 0, w: 0.25, h: 0.1 });
    expectBox(boxFromDrag({ x: 250, y: 410 }, { x: 999, y: 999 }, IMAGE), { x: 0.75, y: 0.9, w: 0.25, h: 0.1 });
  });

  it("사진에 닿지 않았으면 상자를 만들지 않는다", () => {
    expect(boxFromDrag({ x: 10, y: 60 }, { x: 60, y: 200 }, IMAGE)).toBeNull();
  });

  it("살짝 누른 것은 상자로 보지 않는다", () => {
    expect(boxFromDrag({ x: 150, y: 90 }, { x: 150, y: 90 }, IMAGE)).toBeNull();
    expect(boxFromDrag({ x: 150, y: 90 }, { x: 157, y: 97 }, IMAGE)).toBeNull();
  });

  it("한 줄을 옆으로 그으면 줄이 가려지게 12px 두께로 넓힌다", () => {
    // 세로 90을 가운데로 84~96
    expectBox(boxFromDrag({ x: 120, y: 90 }, { x: 200, y: 90 }, IMAGE), { x: 0.1, y: 34 / 400, w: 0.4, h: 12 / 400 });
  });

  it("사진이 아직 그려지지 않았으면 상자를 만들지 않는다", () => {
    expect(boxFromDrag({ x: 0, y: 0 }, { x: 90, y: 90 }, { left: 0, top: 0, width: 0, height: 0 })).toBeNull();
  });
});

describe("paintMasks", () => {
  function paint(boxes: MaskBox[], width: number, height: number) {
    const rects: number[][] = [];
    const ctx = { fillStyle: "", fillRect: (...rect: number[]) => void rects.push(rect) };
    paintMasks(ctx, boxes, width, height);
    return { rects, color: ctx.fillStyle };
  }

  it("검은색으로, 상자보다 1px씩 넓게 칠한다", () => {
    const { rects, color } = paint([{ x: 0.25, y: 0.5, w: 0.5, h: 0.25 }], 100, 200);
    expect(color).toBe("#000");
    expect(rects).toEqual([[24, 99, 52, 52]]);
  });

  it("소수점 자리는 바깥쪽 픽셀까지 칠한다", () => {
    // 가로 10.5~20.5 → 10~21 → 1px씩 넓혀 9~22
    expect(paint([{ x: 0.105, y: 0.105, w: 0.1, h: 0.1 }], 100, 100).rects).toEqual([[9, 9, 13, 13]]);
  });

  it("사진 가장자리를 넘지 않는다", () => {
    expect(paint([{ x: 0, y: 0, w: 1, h: 1 }], 80, 120).rects).toEqual([[0, 0, 80, 120]]);
  });

  it("상자마다 한 번씩 칠한다", () => {
    const box = { x: 0.1, y: 0.1, w: 0.1, h: 0.1 };
    expect(paint([box, { ...box, x: 0.5 }], 100, 100).rects).toHaveLength(2);
    expect(paint([], 100, 100).rects).toEqual([]);
  });
});

describe("moveView", () => {
  const SHEET = { width: 400, height: 600 };
  const STAGE = { width: 400, height: 700 };
  const move = (view: typeof FIT, from: [number, number], to: [number, number], zoom: number) =>
    moveView(view, { x: from[0], y: from[1] }, { x: to[0], y: to[1] }, zoom, SHEET, STAGE);

  it("벌린 손가락 사이의 자리는 그대로 있다", () => {
    // 가운데에서 (100, 50) 떨어진 곳은 2배로 커지면 (200, 100)이 되므로, 그만큼 되밀어 제자리에 둔다
    expect(move(FIT, [100, 50], [100, 50], 2)).toEqual({ scale: 2, x: -100, y: -50 });
  });

  it("두 손가락을 함께 옮기면 사진이 따라온다", () => {
    expect(move({ scale: 2, x: 0, y: 0 }, [0, 0], [30, -40], 1)).toEqual({ scale: 2, x: 30, y: -40 });
  });

  it("사진 가장자리보다 더 밀리지 않는다", () => {
    // 2배면 800×1200. 가로 (800-400)/2 = 200, 세로 (1200-700)/2 = 250까지
    expect(move({ scale: 2, x: 0, y: 0 }, [0, 0], [999, -999], 1)).toEqual({ scale: 2, x: 200, y: -250 });
  });

  it("칸보다 작아지지 않고, 다 줄이면 가운데로 돌아온다", () => {
    expect(move({ scale: 2, x: 150, y: 90 }, [10, 10], [10, 10], 0.1)).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it("5배까지만 커진다", () => {
    expect(move(FIT, [0, 0], [0, 0], 99).scale).toBe(5);
  });
});
