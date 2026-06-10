"use client";

import React from "react";
import clsx from "clsx";

interface DiceProps {
  result: number | null;
  rolling: boolean;
}

// Dot layout: 9 cells (3x3 grid), true = dot present, false = empty
// Cell indices: 0=top-left, 1=top-center, 2=top-right,
//               3=mid-left,  4=center,     5=mid-right,
//               6=bot-left,  7=bot-center, 8=bot-right
const DOT_PATTERNS: Record<number, boolean[]> = {
  1: [false, false, false, false, true, false, false, false, false],
  2: [false, false, true, false, false, false, true, false, false],
  3: [false, false, true, false, true, false, true, false, false],
  4: [true, false, true, false, false, false, true, false, true],
  5: [true, false, true, false, true, false, true, false, true],
  6: [true, false, true, true, false, true, true, false, true],
};

function DiceFace({
  faceValue,
  faceClass,
  isActive,
}: {
  faceValue: number;
  faceClass: string;
  isActive: boolean;
}) {
  const pattern = DOT_PATTERNS[faceValue] || DOT_PATTERNS[1];

  return (
    <div className={clsx("dice-face", faceClass, isActive && "active")}>
      {pattern.map((hasDot, idx) => (
        <div key={idx} className={hasDot ? "dice-dot" : "dice-dot-placeholder"} />
      ))}
    </div>
  );
}

// Which face shows forward for each die result
// The CSS cube has face-front=1, face-back=6, face-right=2, face-left=5, face-top=3, face-bottom=4
// We need to show the correct face facing viewer
const RESULT_TRANSFORM: Record<number, string> = {
  1: "rotateY(0deg)",
  2: "rotateY(-90deg)",
  3: "rotateX(-90deg)",
  4: "rotateX(90deg)",
  5: "rotateY(90deg)",
  6: "rotateY(180deg)",
};

export function Dice({ result, rolling }: DiceProps) {
  const transform = result && !rolling ? RESULT_TRANSFORM[result] : undefined;

  return (
    <div className="dice-scene mx-auto">
      <div
        className={clsx("dice-cube", rolling && "rolling")}
        style={transform && !rolling ? { transform } : undefined}
      >
        <DiceFace faceValue={1} faceClass="face-front" isActive={result === 1 && !rolling} />
        <DiceFace faceValue={6} faceClass="face-back"  isActive={result === 6 && !rolling} />
        <DiceFace faceValue={2} faceClass="face-right" isActive={result === 2 && !rolling} />
        <DiceFace faceValue={5} faceClass="face-left"  isActive={result === 5 && !rolling} />
        <DiceFace faceValue={3} faceClass="face-top"   isActive={result === 3 && !rolling} />
        <DiceFace faceValue={4} faceClass="face-bottom" isActive={result === 4 && !rolling} />
      </div>
    </div>
  );
}
