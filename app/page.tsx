"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";

// --- Constants & Types ---
const BOARD_WIDTH = 10;
const BOARD_HEIGHT = 20;

const TETROMINOS = {
  I: { shape: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]], color: "cell-I" },
  J: { shape: [[1, 0, 0], [1, 1, 1], [0, 0, 0]], color: "cell-J" },
  L: { shape: [[0, 0, 1], [1, 1, 1], [0, 0, 0]], color: "cell-L" },
  O: { shape: [[1, 1], [1, 1]], color: "cell-O" },
  S: { shape: [[0, 1, 1], [1, 1, 0], [0, 0, 0]], color: "cell-S" },
  T: { shape: [[0, 1, 0], [1, 1, 1], [0, 0, 0]], color: "cell-T" },
  Z: { shape: [[1, 1, 0], [0, 1, 1], [0, 0, 0]], color: "cell-Z" },
};

type TetrominoKey = keyof typeof TETROMINOS;
const TETROMINO_KEYS: TetrominoKey[] = ["I", "J", "L", "O", "S", "T", "Z"];

interface Piece {
  pos: { x: number; y: number };
  shape: number[][];
  color: string;
}

// --- Helper Functions ---
const createEmptyBoard = () =>
  Array.from(Array(BOARD_HEIGHT), () => Array(BOARD_WIDTH).fill([0, "empty"]));

const randomPiece = (): Piece => {
  const key = TETROMINO_KEYS[Math.floor(Math.random() * TETROMINO_KEYS.length)];
  const tetromino = TETROMINOS[key];
  return {
    pos: { x: Math.floor(BOARD_WIDTH / 2) - 2, y: 0 },
    shape: tetromino.shape,
    color: tetromino.color,
  };
};

// --- Main Component ---
export default function Tetris() {
  const [userName, setUserName] = useState("");
  const [gameStatus, setGameStatus] = useState<"START" | "PLAYING" | "PAUSED" | "GAMEOVER">("START");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [board, setBoard] = useState(createEmptyBoard());
  const [piece, setPiece] = useState<Piece | null>(null);
  const [nextPiece, setNextPiece] = useState<Piece | null>(null);
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [lines, setLines] = useState(0);
  const [timer, setTimer] = useState(0);
  const [finalTime, setFinalTime] = useState("");
  const [rankings, setRankings] = useState<{name: string, finishtime: string}[]>([]);

  const pieceRef = useRef<Piece | null>(null);
  const boardRef = useRef(board);
  const gameStatusRef = useRef(gameStatus);
  const levelRef = useRef(level);

  // --- Google Sheets Integration ---
  const saveToSheet = useCallback(async (gameData: any) => {
    setSaveStatus("saving");
    setErrorMsg("");
    try {
      const response = await fetch("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(gameData),
      });
      const result = await response.json();
      if (result.success) {
        setSaveStatus("success");
        setRankings(result.rankings || []);
      } else {
        setSaveStatus("error");
        setErrorMsg(result.error || "Unknown Server Error");
      }
    } catch (error: any) {
      console.error("Save failed:", error);
      setSaveStatus("error");
      setErrorMsg(error.message || "Network Error");
    }
  }, []);

  // Keep refs in sync
  useEffect(() => { pieceRef.current = piece; }, [piece]);
  useEffect(() => { boardRef.current = board; }, [board]);
  useEffect(() => { gameStatusRef.current = gameStatus; }, [gameStatus]);
  useEffect(() => { levelRef.current = level; }, [level]);

  const checkCollision = useCallback((p: Piece, b: any[][], moveX = 0, moveY = 0) => {
    for (let y = 0; y < p.shape.length; y++) {
      for (let x = 0; x < p.shape[y].length; x++) {
        if (p.shape[y][x] !== 0) {
          const nextY = y + p.pos.y + moveY;
          const nextX = x + p.pos.x + moveX;
          if (
            nextY >= BOARD_HEIGHT ||
            nextX < 0 || nextX >= BOARD_WIDTH ||
            (nextY >= 0 && b[nextY][nextX][0] !== 0)
          ) {
            return true;
          }
        }
      }
    }
    return false;
  }, []);

  const sweepLines = useCallback((currentBoard: any[][]) => {
    let cleared = 0;
    const newBoard = currentBoard.reduce((acc, row) => {
      if (row.every((cell) => cell[0] !== 0)) {
        cleared++;
        acc.unshift(new Array(BOARD_WIDTH).fill([0, "empty"]));
        return acc;
      }
      acc.push(row);
      return acc;
    }, [] as any[][]);

    if (cleared > 0) {
      const points = [0, 100, 300, 500, 800][cleared] * levelRef.current;
      setScore((s) => s + points);
      setLines((l) => {
        const newTotal = l + cleared;
        const nextLevel = Math.floor(newTotal / 10) + 1;
        if (nextLevel > levelRef.current) setLevel(nextLevel);
        return newTotal;
      });
    }
    return newBoard;
  }, []);

  const spawnPiece = useCallback((currentBoard: any[][], next: Piece) => {
    if (checkCollision(next, currentBoard)) {
      setGameStatus("GAMEOVER");
      const timeStr = formatTime(timerRef.current);
      setFinalTime(timeStr);
      saveToSheet({ name: userName, finishtime: timeStr });
      return;
    }
    setPiece(next);
    setNextPiece(randomPiece());
  }, [checkCollision, userName, saveToSheet]);

  const lockPiece = useCallback(() => {
    const currPiece = pieceRef.current;
    if (!currPiece) return;

    const newBoard = [...boardRef.current];
    currPiece.shape.forEach((row, y) => {
      row.forEach((value, x) => {
        if (value !== 0) {
          const bY = y + currPiece.pos.y;
          const bX = x + currPiece.pos.x;
          if (newBoard[bY] && newBoard[bY][bX]) newBoard[bY][bX] = [1, currPiece.color];
        }
      });
    });

    const sweptBoard = sweepLines(newBoard);
    setBoard(sweptBoard);
    if (nextPiece) spawnPiece(sweptBoard, nextPiece);
  }, [sweepLines, nextPiece, spawnPiece]);

  const drop = useCallback(() => {
    const currPiece = pieceRef.current;
    if (!currPiece || gameStatusRef.current !== "PLAYING") return;
    if (!checkCollision(currPiece, boardRef.current, 0, 1)) {
      setPiece({ ...currPiece, pos: { ...currPiece.pos, y: currPiece.pos.y + 1 } });
    } else {
      lockPiece();
    }
  }, [checkCollision, lockPiece]);

  const hardDrop = useCallback(() => {
    let currPiece = pieceRef.current;
    if (!currPiece || gameStatusRef.current !== "PLAYING") return;
    let dist = 0;
    while (!checkCollision(currPiece, boardRef.current, 0, dist + 1)) dist++;
    const finalPiece = { ...currPiece, pos: { ...currPiece.pos, y: currPiece.pos.y + dist } };
    const newBoard = [...boardRef.current];
    finalPiece.shape.forEach((row, y) => {
      row.forEach((value, x) => {
        if (value !== 0) {
          const bY = y + finalPiece.pos.y;
          const bX = x + finalPiece.pos.x;
          if (newBoard[bY] && newBoard[bY][bX]) newBoard[bY][bX] = [1, finalPiece.color];
        }
      });
    });
    const sweptBoard = sweepLines(newBoard);
    setBoard(sweptBoard);
    if (nextPiece) spawnPiece(sweptBoard, nextPiece);
  }, [checkCollision, sweepLines, nextPiece, spawnPiece]);

  const move = useCallback((dir: number) => {
    const currPiece = pieceRef.current;
    if (!currPiece || gameStatusRef.current !== "PLAYING") return;
    if (!checkCollision(currPiece, boardRef.current, dir, 0)) {
      setPiece({ ...currPiece, pos: { ...currPiece.pos, x: currPiece.pos.x + dir } });
    }
  }, [checkCollision]);

  const rotate = useCallback((dir: number) => {
    const currPiece = pieceRef.current;
    if (!currPiece || gameStatusRef.current !== "PLAYING") return;
    const cloned = JSON.parse(JSON.stringify(currPiece));
    const rotated = cloned.shape[0].map((_: any, i: number) => cloned.shape.map((col: any) => col[i]));
    if (dir > 0) cloned.shape = rotated.map((row: any) => row.reverse());
    else cloned.shape = rotated.reverse();

    const originalPos = { ...cloned.pos };
    const kicks = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
    let success = false;
    for (const kick of kicks) {
      cloned.pos.x = originalPos.x + kick.x;
      cloned.pos.y = originalPos.y + kick.y;
      if (!checkCollision(cloned, boardRef.current)) { success = true; break; }
    }
    if (success) setPiece(cloned);
  }, [checkCollision]);

  const togglePause = useCallback(() => {
    setGameStatus((prev) => (prev === "PLAYING" ? "PAUSED" : prev === "PAUSED" ? "PLAYING" : prev));
  }, []);

  const resetGame = useCallback(() => {
    const first = randomPiece();
    const second = randomPiece();
    setBoard(createEmptyBoard()); setPiece(first); setNextPiece(second);
    setScore(0); setLevel(1); setLines(0); setTimer(0); setSaveStatus("idle");
    setGameStatus("PLAYING");
  }, []);

  const timerRef = useRef(0);
  useEffect(() => { timerRef.current = timer; }, [timer]);

  const formatTime = (seconds: number) => {
    const min = Math.floor(seconds / 60);
    const sec = seconds % 60;
    return `${min}:${sec.toString().padStart(2, "0")}`;
  };

  useEffect(() => {
    if (gameStatus !== "PLAYING") return;
    const intervalId = setInterval(drop, Math.max(100, 1000 - (levelRef.current - 1) * 50));
    return () => clearInterval(intervalId);
  }, [gameStatus, drop]);

  useEffect(() => {
    if (gameStatus !== "PLAYING") return;
    const interval = setInterval(() => setTimer((t) => t + 1), 1000);
    return () => clearInterval(interval);
  }, [gameStatus]);

  useEffect(() => {
    if (lines >= 3 && gameStatus === "PLAYING") {
      setGameStatus("GAMEOVER");
      const timeStr = formatTime(timerRef.current);
      setFinalTime(timeStr);
      saveToSheet({ name: userName, finishtime: timeStr });
    }
  }, [lines, gameStatus, userName, saveToSheet]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (gameStatus === "START") return;
      const key = e.key.toLowerCase();
      if (key === "p") togglePause();
      if (gameStatus !== "PLAYING") return;
      if (e.key === "ArrowLeft") move(-1);
      else if (e.key === "ArrowRight") move(1);
      else if (e.key === "ArrowDown") drop();
      else if (e.key === "ArrowUp" || key === "z") rotate(1);
      else if (key === "x") rotate(-1);
      else if (e.key === " ") hardDrop();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [gameStatus, move, drop, rotate, hardDrop, togglePause]);

  const getGhostY = useCallback(() => {
    if (!piece) return 0;
    let dist = 0;
    while (!checkCollision(piece, board, 0, dist + 1)) dist++;
    return piece.pos.y + dist;
  }, [piece, board, checkCollision]);

  if (gameStatus === "START") {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen text-white bg-black p-4">
        <div className="glass p-10 rounded-3xl flex flex-col items-center gap-8 max-w-md w-full border-accent/20">
          <h1 className="text-6xl font-black neon-text uppercase tracking-widest text-center">TETRIS</h1>
          <div className="w-full space-y-4">
            <input
              type="text"
              placeholder="Enter your name"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-3 text-lg focus:outline-none focus:ring-2 focus:ring-accent transition-all text-center"
            />
            <button
              onClick={() => userName && resetGame()}
              disabled={!userName}
              className={`w-full py-4 rounded-xl text-xl font-bold transition-all transform active:scale-95 ${
                userName ? "bg-accent hover:bg-accent/80 cursor-pointer shadow-[0_0_15px_rgba(188,19,254,0.4)]" : "bg-white/5 text-white/20 cursor-not-allowed"
              }`}
            >
              START GAME
            </button>
          </div>
        </div>
        <footer className="absolute bottom-8 text-center text-white/40 space-y-1 font-medium">
          <p className="text-xs uppercase tracking-widest opacity-80 decoration-accent underline decoration-2 underline-offset-4 mb-2">Student Information</p>
          <div className="flex flex-col gap-1 text-white/60">
            <p>과목명 : AI코딩을 활용한 창의적 앱 개발</p>
            <p>학과 : 신소재공학과</p>
            <p>이름 : 노선정</p>
          </div>
        </footer>
      </div>
    );
  }

  if (gameStatus === "GAMEOVER") {
    const isWin = lines >= 3;
    return (
      <div className="flex flex-col items-center justify-center min-h-screen text-white bg-[#1a1a1a] p-6 font-sans">
        <div className="flex flex-col items-center gap-4 mb-8 text-center animate-in fade-in slide-in-from-top-4 duration-1000">
          <div className="text-6xl mb-2 text-[#FFC107]">🏆</div>
          <h2 className="text-4xl font-bold tracking-tight">{isWin ? "미션 완료!" : "게임 종료"}</h2>
          <p className="text-white/60 text-sm">{isWin ? "당신의 새로운 기록이 달성되었습니다." : "아쉽네요! 다시 도전해보세요."}</p>
        </div>

        <div className="bg-white rounded-2xl p-8 mb-10 w-full max-w-[280px] shadow-2xl transform transition-transform hover:scale-105 duration-300">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">TIME</p>
          <p className="text-5xl font-black text-black tabular-nums">{finalTime}</p>
        </div>

        <div className="w-full max-w-[360px] bg-[#2a2a2a] border border-white/10 rounded-[2rem] p-6 shadow-xl">
          <div className="flex items-center justify-center gap-2 mb-6">
            <span className="text-xs">🏆</span>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.2em]">TOP 3 RANKING</p>
          </div>
                <div className="space-y-3">
            {[0, 1, 2].map((idx) => {
              const rank = rankings[idx] || { name: "-", finishtime: "--:--" };
              const colors = ["bg-[#FFC107] text-black", "bg-[#9e9e9e] text-white", "bg-[#cd7f32] text-white"];
              return (
                <div key={idx} className="flex items-center bg-[#3a3a3a] px-5 py-3.5 rounded-2xl hover:bg-[#444] transition-colors gap-4">
                  {/* 순위 아이콘 (왼쪽 고정) */}
                  <div className={`w-10 h-10 flex-shrink-0 rounded-full flex items-center justify-center text-sm font-black ${colors[idx]}`}>
                    {idx + 1}
                  </div>
                  
                  {/* 이름: 아이콘 옆에 착 붙음 (왼쪽 정렬) */}
                  <span className="text-base font-bold text-white/90 flex-1 text-left">
                    {rank.name}
                  </span>
                  
                  {/* 시간: 우측 끝으로 밀림 (긴 문자열이 들어와도 시간만 추출하도록 처리) */}
                  <span className="text-base font-mono font-bold text-white/80 text-right">
                    {rank.finishtime && rank.finishtime.includes("GMT") 
                      ? (rank.finishtime.match(/(\d{1,2}:\d{2})/) || [null, rank.finishtime])[1] 
                      : rank.finishtime}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <button onClick={() => setGameStatus("START")} className="mt-12 group relative flex items-center justify-center">
          <div className="absolute -inset-1 bg-gradient-to-r from-[#FFC107] to-amber-600 rounded-xl blur opacity-25 group-hover:opacity-50 transition duration-1000"></div>
          <div className="relative px-12 py-4 bg-[#2a2a2a] rounded-xl text-lg font-bold hover:bg-[#333] transition-all border border-white/5">다시 시작하기</div>
        </button>

        <p className={`mt-6 text-[10px] font-bold uppercase tracking-widest ${saveStatus === "success" ? "text-green-500" : "text-white/20"}`}>
          {saveStatus === "saving" ? "데이터 저장 중..." : saveStatus === "success" ? "✓ 구글 시트에 기록됨" : saveStatus === "error" ? "⚠ 저장 오류" : ""}
        </p>
      </div>
    );
  }

  const ghostY = getGhostY();

  return (
    <div className="flex flex-col lg:flex-row items-center justify-center min-h-screen bg-black text-white p-4 gap-4 lg:gap-8 overflow-y-auto">
      <div className="hidden lg:flex flex-col gap-6 w-[220px]">
        <div className="glass p-5 rounded-2xl border-white/5 space-y-3">
          <p className="text-xs font-bold uppercase tracking-widest text-white/40 border-b border-white/10 pb-2">Stats</p>
          <div className="space-y-4">
            <div><p className="text-[10px] text-white/40 uppercase">Score</p><p className="text-2xl font-black text-accent">{score.toLocaleString()}</p></div>
            <div><p className="text-[10px] text-white/40 uppercase">Level / Lines</p><p className="text-lg font-bold">{level} / {lines}/3</p></div>
            <div><p className="text-[10px] text-white/40 uppercase">Time</p><p className="text-lg font-mono">{formatTime(timer)}</p></div>
          </div>
        </div>
      </div>

      <div className="relative group flex flex-col items-center">
        <div className="glass p-1.5 rounded-2xl border-white/10 neon-border bg-black/40 relative overflow-hidden">
          {/* Pause Overlay */}
          {gameStatus === "PAUSED" && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/20 backdrop-blur-md transition-all duration-300">
              <h2 className="text-4xl font-black text-white tracking-widest drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]">PAUSED</h2>
            </div>
          )}
          <div className="grid grid-cols-10 gap-px bg-white/5">
            {board.map((row, y) => row.map((cell, x) => {
              let cellClass = cell[1] === "empty" ? "cell-empty" : `cell-${cell[1].split('-')[1]}`;
              if (piece) {
                piece.shape.forEach((pRow, pY) => pRow.forEach((val, pX) => {
                  if (val !== 0 && ghostY + pY === y && piece.pos.x + pX === x && cellClass === "cell-empty") cellClass = `${piece.color} opacity-20 border-dashed`;
                }));
                piece.shape.forEach((pRow, pY) => pRow.forEach((val, pX) => {
                  if (val !== 0 && piece.pos.y + pY === y && piece.pos.x + pX === x) cellClass = piece.color;
                }));
              }
              return <div key={`${x}-${y}`} className={`w-6 h-6 sm:w-8 sm:h-8 ${cellClass} rounded-[2px]`} />;
            }))}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:gap-6 w-full max-w-[320px] lg:w-[220px]">
        <div className="glass p-4 lg:p-5 rounded-2xl border-white/5 flex flex-col items-center gap-3">
          <p className="text-center text-xs font-bold uppercase tracking-widest text-white/40 w-full border-b border-white/10 pb-2">Next Block</p>
          <div className="flex items-center justify-center h-16 w-full">
            {nextPiece && (
              <div className="grid" style={{ gridTemplateColumns: `repeat(${nextPiece.shape[0].length}, 1fr)`, gap: '1px' }}>
                {nextPiece.shape.map((row) => row.map((val, x) => (
                  <div key={x} className={`w-3 h-3 lg:w-4 lg:h-4 ${val !== 0 ? nextPiece.color : "bg-transparent"} rounded-[1px]`} />
                )))}
              </div>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2">
          <div className="grid grid-cols-2 gap-2">
            <button onClick={togglePause} className="glass py-2 rounded-xl text-xs font-bold hover:bg-white/10">P (Pause)</button>
            <button onClick={() => setGameStatus("START")} className="glass py-2 rounded-xl text-xs font-bold hover:bg-white/10 text-accent">Restart</button>
          </div>
          <button onClick={() => setGameStatus("START")} className="glass py-2 rounded-xl text-xs font-bold text-red-400 hover:bg-white/10 w-full">Exit</button>
        </div>
      </div>
    </div>
  );
}
