
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { PokemonTemplate, PokemonInstance, GameState, Move } from './types';
import { POKEMON_DB, MAP_DATA, HEAL_TILES } from './constants';

const randInt = (a: number, b: number) => Math.floor(Math.random() * (b - a + 1)) + a;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const expNeeded = (level: number) => 50 + (level - 1) * 10;

const createInstance = (template: PokemonTemplate, level: number = 5, noLegendaryBuff: boolean = false): PokemonInstance => {
    const isLegendary = !!template.isLegendary;
    let hp = Math.floor(template.maxHp * (1 + level / 20) + level * 2);
    let atk = Math.floor(template.atk * (1 + level / 50));

    if (isLegendary && !noLegendaryBuff) {
        hp = Math.floor(hp * 3.0);
        atk = Math.floor(atk * 3.0);
    }

    return {
        ...template,
        level,
        maxHp: hp,
        currentHp: hp,
        baseAtk: atk,
        exp: 0,
        uid: Math.random()
    };
};

const moveBorderClass = (type: string) => {
    const t = (type || 'Normal').toLowerCase();
    switch (t) {
        case 'fire': return "border-2 border-red-400";
        case 'water': return "border-2 border-blue-400";
        case 'grass': return "border-2 border-emerald-400";
        case 'electric': return "border-2 border-yellow-400";
        case 'psychic': return "border-2 border-purple-400";
        case 'dragon': return "border-2 border-indigo-400";
        case 'flying': return "border-2 border-sky-400";
        case 'dark': return "border-2 border-slate-400";
        case 'ghost': return "border-2 border-violet-400";
        default: return "border-2 border-gray-400";
    }
};

export default function App() {
    // Game State
    const [gameState, setGameState] = useState<GameState>('start');
    const [playerTeam, setPlayerTeam] = useState<PokemonInstance[]>([]);
    const [activeIdx, setActiveIdx] = useState(0);
    const [enemy, setEnemy] = useState<PokemonInstance | null>(null);
    const [pos, setPos] = useState({ x: 3, y: 3 });
    const [isBusy, setIsBusy] = useState(false);
    const [mustSwitch, setMustSwitch] = useState(false);
    const [view, setView] = useState<'main' | 'moves'>('main');
    const [menuOpen, setMenuOpen] = useState(false);
    const [isBattleSwitch, setIsBattleSwitch] = useState(false);
    const [vsActive, setVsActive] = useState(false);
    const [logs, setLogs] = useState<string[]>([]);
    const [showCenterToast, setShowCenterToast] = useState(false);
    const [flashActive, setFlashActive] = useState(false);
    const [shakePlayer, setShakePlayer] = useState(false);
    const [shakeEnemy, setShakeEnemy] = useState(false);
    const [ballAnimActive, setBallAnimActive] = useState(false);
    const [ballShakeActive, setBallShakeActive] = useState(false);

    const logEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [logs]);

    const addLog = (msg: string) => {
        setLogs(prev => [...prev, msg]);
    };

    const getMaxPlayerLevel = () => {
        if (playerTeam.length === 0) return 1;
        return Math.max(...playerTeam.map(p => p.level));
    };

    const chooseWildLevel = (maxLv: number) => {
        const special = Math.random() < 0.20;
        let lv;
        if (special) {
            lv = Math.random() < 0.5 ? maxLv + randInt(6, 10) : maxLv - randInt(1, 2);
        } else {
            const avgLv = Math.floor(playerTeam.reduce((acc, p) => acc + p.level, 0) / playerTeam.length);
            lv = avgLv + randInt(-1, 1);
        }
        return clamp(lv, 1, 20);
    };

    const handleStarterSelect = (s: PokemonTemplate) => {
        const first = createInstance(s, 5);
        setPlayerTeam([first]);
        setGameState('lobby');
    };

    const movePlayer = useCallback((dx: number, dy: number) => {
        if (gameState !== 'lobby' || isBusy) return;
        const nx = pos.x + dx;
        const ny = pos.y + dy;

        if (nx < 0 || nx >= MAP_DATA[0].length || ny < 0 || ny >= MAP_DATA.length || MAP_DATA[ny][nx] === 2) {
            return;
        }

        setPos({ x: nx, y: ny });

        if (MAP_DATA[ny][nx] === 3) {
            setPlayerTeam(team => team.map(p => ({ ...p, currentHp: p.maxHp })));
        }

        if (MAP_DATA[ny][nx] === 1 && Math.random() < 0.15) {
            initiateBattle();
        }
    }, [gameState, isBusy, pos, playerTeam]);

    useEffect(() => {
        const handleKey = (e: KeyboardEvent) => {
            const k = e.key.toLowerCase();
            if (k === 'arrowup') movePlayer(0, -1);
            if (k === 'arrowdown') movePlayer(0, 1);
            if (k === 'arrowleft') movePlayer(-1, 0);
            if (k === 'arrowright') movePlayer(1, 0);
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [movePlayer]);

    const initiateBattle = async () => {
        const maxLv = getMaxPlayerLevel();
        const isLegend = Math.random() < 0.10;
        let t: PokemonTemplate;
        let enemyLevel: number;

        if (isLegend) {
            t = POKEMON_DB.legendary[Math.floor(Math.random() * POKEMON_DB.legendary.length)];
            enemyLevel = maxLv + 10;
        } else {
            t = POKEMON_DB.wild[Math.floor(Math.random() * POKEMON_DB.wild.length)];
            enemyLevel = chooseWildLevel(maxLv);
        }

        const newEnemy = createInstance(t, enemyLevel);
        setEnemy(newEnemy);
        setGameState('battle');
        setMustSwitch(false);
        setView('main');
        setLogs([]);

        const firstHealthyIdx = playerTeam.findIndex(p => p.currentHp > 0);
        if (firstHealthyIdx === -1) {
            endBattle(true);
            return;
        }
        setActiveIdx(firstHealthyIdx);

        setVsActive(true);
        await new Promise(r => setTimeout(r, 2000));
        setVsActive(false);

        addLog(newEnemy.isLegendary ? `CẢNH BÁO: ${newEnemy.name} HUYỀN THOẠI XUẤT HIỆN!` : `Gặp ${newEnemy.name} hoang dã!`);
    };

    const enemyTurn = async (currentEnemy: PokemonInstance, currentPlayer: PokemonInstance) => {
        if (!currentEnemy || currentEnemy.currentHp <= 0) return;
        const move = currentEnemy.moves[Math.floor(Math.random() * currentEnemy.moves.length)];
        
        addLog(`${currentEnemy.name} dùng ${move.name}!`);
        setShakePlayer(true);
        setFlashActive(true);
        
        const dmg = Math.max(1, Math.floor((move.pwr / 5) * (currentEnemy.level / 5) + (currentEnemy.baseAtk / 18)));
        const newPlayerHp = Math.max(0, currentPlayer.currentHp - dmg);
        
        setPlayerTeam(prev => {
            const next = [...prev];
            next[activeIdx] = { ...currentPlayer, currentHp: newPlayerHp };
            return next;
        });

        await new Promise(r => setTimeout(r, 600));
        setShakePlayer(false);
        setFlashActive(false);

        if (newPlayerHp <= 0) {
            addLog(`${currentPlayer.name} đã ngất xỉu!`);
            const hasHealthy = playerTeam.some((pk, i) => i !== activeIdx && pk.currentHp > 0);
            if (!hasHealthy) {
                setTimeout(() => endBattle(true), 900);
            } else {
                setMustSwitch(true);
            }
        }
    };

    const useMove = async (m: Move) => {
        if (isBusy || !enemy) return;
        setIsBusy(true);
        const player = playerTeam[activeIdx];

        addLog(`${player.name} tung chiêu ${m.name}!`);
        setShakeEnemy(true);

        const dmg = Math.max(0, Math.floor((m.pwr / 5) * (player.level / 5) + (player.baseAtk / 20) + 5));
        const newEnemyHp = Math.max(0, enemy.currentHp - dmg);
        const updatedEnemy = { ...enemy, currentHp: newEnemyHp };
        setEnemy(updatedEnemy);

        await new Promise(r => setTimeout(r, 600));
        setShakeEnemy(false);

        if (newEnemyHp <= 0) {
            addLog(`${enemy.name} đã bại trận!`);
            const diff = enemy.level - player.level;
            const gain = diff > 0 ? diff * 30 : (diff === 0 ? 20 : Math.max(1, 20 - 2 * Math.abs(diff)));
            addLog(`${player.name} nhận được ${gain} EXP!`);
            
            setPlayerTeam(prev => {
                const next = [...prev];
                let p = { ...next[activeIdx] };
                p.exp += gain;
                while (p.exp >= expNeeded(p.level)) {
                    p.exp -= expNeeded(p.level);
                    p.level++;
                    p.maxHp += 10;
                    p.baseAtk += 2;
                    p.currentHp = p.maxHp;
                    addLog(`CHÚC MỪNG! ${p.name} lên cấp ${p.level}!`);
                }
                next[activeIdx] = p;
                return next;
            });

            setTimeout(() => endBattle(false), 900);
            return;
        }

        await enemyTurn(updatedEnemy, player);
        setIsBusy(false);
        setView('main');
    };

    const throwBall = async () => {
        if (isBusy || mustSwitch || !enemy) return;
        setIsBusy(true);
        addLog("Đang ném Pokeball...");
        setBallAnimActive(true);

        await new Promise(r => setTimeout(r, 900));
        setBallAnimActive(false);

        for (let i = 0; i < 3; i++) {
            setBallShakeActive(true);
            await new Promise(r => setTimeout(r, 600));
            setBallShakeActive(false);
        }

        const hpRatio = enemy.currentHp / enemy.maxHp;
        const pMaxLv = getMaxPlayerLevel();
        let rate;
        
        // GIẢM TỈ LỆ BẮT:
        // Pokémon huyền thoại: tỉ lệ cơ bản cực thấp (2%-10%) + thưởng máu thấp (tối đa 15%) => Max ~25%
        // Pokémon thường: tỉ lệ cơ bản thấp hơn (30%-50% thay vì 75%-80%) + thưởng máu thấp (tối đa 20%) => Max ~70%
        if (enemy.isLegendary) {
            rate = clamp((0.02 + Math.random() * 0.08) + (1 - hpRatio) * 0.15, 0.01, 0.25);
        } else {
            const baseRate = enemy.level < pMaxLv ? 0.40 : 0.30;
            rate = clamp(baseRate + (1 - hpRatio) * 0.20, 0.05, 0.70);
        }

        if (Math.random() < rate) {
            addLog(`THÀNH CÔNG! Đã thu phục ${enemy.name}!`);
            setShowCenterToast(true);
            setPlayerTeam(prev => [...prev, enemy]);
            await new Promise(r => setTimeout(r, 1500));
            setShowCenterToast(false);
            endBattle(false);
        } else {
            addLog(`${enemy.name} đã thoát ra!`);
            await enemyTurn(enemy, playerTeam[activeIdx]);
            setIsBusy(false);
        }
    };

    const tryRunAway = async () => {
        if (isBusy || mustSwitch || !enemy) return;
        setIsBusy(true);
        addLog("Đang chạy trốn...");
        await new Promise(r => setTimeout(r, 500));
        if (Math.random() < (enemy.isLegendary ? 0.4 : 0.7)) {
            addLog("Chạy trốn thành công!");
            endBattle(false);
        } else {
            addLog("Chạy trốn thất bại!");
            await enemyTurn(enemy, playerTeam[activeIdx]);
            setIsBusy(false);
        }
    };

    const endBattle = (forcedHeal: boolean = false) => {
        if (forcedHeal) {
            setPlayerTeam(team => team.map(p => ({ ...p, currentHp: p.maxHp })));
            const spot = HEAL_TILES[Math.floor(Math.random() * HEAL_TILES.length)];
            setPos({ x: spot.x, y: spot.y });
        }
        setGameState('lobby');
        setEnemy(null);
        setIsBusy(false);
        setMustSwitch(false);
    };

    const toggleMenu = (battleSwitch: boolean = false) => {
        setIsBattleSwitch(battleSwitch);
        setMenuOpen(!menuOpen);
    };

    const handleSwitch = (idx: number) => {
        if (isBattleSwitch) {
            if (playerTeam[idx].currentHp <= 0 || idx === activeIdx) return;
            setActiveIdx(idx);
            setMustSwitch(false);
            setView('main');
            addLog(`Vào đi, ${playerTeam[idx].name}!`);
            setMenuOpen(false);
        } else {
            if (idx === 0) return;
            setPlayerTeam(prev => {
                const next = [...prev];
                const selected = next.splice(idx, 1)[0];
                next.unshift(selected);
                return next;
            });
        }
    };

    if (gameState === 'start') {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center text-white p-6 bg-slate-900">
                <div className="animate-bounce-slow mb-6">
                    <svg width="80" height="80" viewBox="0 0 100 100">
                        <circle cx="50" cy="50" r="45" fill="white" stroke="black" strokeWidth="5"/>
                        <path d="M5 50 A 45 45 0 0 1 95 50 L 5 50" fill="#ef4444" stroke="black" strokeWidth="2"/>
                        <circle cx="50" cy="50" r="12" fill="white" stroke="black" strokeWidth="5"/>
                    </svg>
                </div>
                <h1 className="text-5xl font-black mb-4 text-yellow-400 drop-shadow-[0_4px_0_#1e40af] uppercase text-center">ACE SYSTEM</h1>
                <p className="mb-10 text-[10px] opacity-60 uppercase tracking-[0.3em] font-bold text-center">Chọn cộng sự đầu tiên của bạn</p>
                <div className="flex flex-wrap justify-center gap-6">
                    {POKEMON_DB.starters.map(s => (
                        <button key={s.id} onClick={() => handleStarterSelect(s)} className="bg-slate-800 p-6 rounded-3xl hover:bg-slate-700 transition-all border-b-8 border-black flex flex-col items-center w-36 sm:w-40 active:translate-y-1 active:border-b-4 group">
                            <img src={s.img} className="w-24 h-24 pixelated group-hover:scale-110 transition-transform drop-shadow-lg" alt={s.name} />
                            <p className="font-black uppercase mt-2 text-xs">{s.name}</p>
                            <div className="mt-2 flex gap-1">
                                <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                                <span className="w-2 h-2 rounded-full bg-slate-600"></span>
                            </div>
                        </button>
                    ))}
                </div>
            </div>
        );
    }

    return (
        <div className="relative min-h-screen bg-slate-950 overflow-hidden font-sans">
            {/* LOBBY SCREEN */}
            <div className={`min-h-screen flex flex-col items-center justify-center ${gameState === 'battle' ? 'hidden' : ''}`}>
                <div className="relative bg-slate-800 p-1 rounded-2xl border-4 border-slate-700 shadow-2xl overflow-hidden scale-90 sm:scale-100">
                    <div>
                        {MAP_DATA.map((row, y) => (
                            <div key={y} className="flex">
                                {row.map((cell, x) => (
                                    <div key={x} className={`w-10 h-10 sm:w-12 sm:h-12 border border-black/5 flex items-center justify-center ${cell === 1 ? 'grass-tile' : cell === 2 ? 'wall-tile' : cell === 3 ? 'heal-tile' : 'path-tile'}`}>
                                        {cell === 3 && <span className="text-sm drop-shadow-md">🏥</span>}
                                        {pos.x === x && pos.y === y && (
                                            <div className="w-7 h-7 bg-red-500 rounded-full border-2 border-white shadow-lg animate-pulse" />
                                        )}
                                    </div>
                                ))}
                            </div>
                        ))}
                    </div>
                </div>

                <div className="mt-8 grid grid-cols-3 gap-2 sm:hidden">
                    <div />
                    <button className="d-pad-btn" onClick={() => movePlayer(0, -1)}>▲</button>
                    <div />
                    <button className="d-pad-btn" onClick={() => movePlayer(-1, 0)}>◀</button>
                    <button className="d-pad-btn" onClick={() => movePlayer(0, 1)}>▼</button>
                    <button className="d-pad-btn" onClick={() => movePlayer(1, 0)}>▶</button>
                </div>

                <button onClick={() => toggleMenu()} className="absolute top-6 right-6 z-50 p-4 bg-yellow-400 rounded-2xl border-b-4 border-yellow-600 shadow-xl font-black text-slate-900 flex items-center gap-2 hover:scale-105 active:scale-95 transition-all">
                    <span className="text-xs">ĐỘI HÌNH</span>
                    <span className="bg-red-500 text-white text-[10px] px-2 py-0.5 rounded-full">{playerTeam.length}</span>
                </button>
                <div className="mt-8 px-6 py-2 bg-white/5 text-white/40 text-[9px] rounded-full font-bold tracking-widest uppercase">
                    Sử dụng phím mũi tên để di chuyển
                </div>
            </div>

            {/* VS SCREEN */}
            {vsActive && (
                <div className="fixed inset-0 bg-black/90 z-[90] flex items-center justify-center">
                    <div className="flex items-center gap-8">
                        <img src={playerTeam[activeIdx]?.img} className="w-32 h-32 pixelated vs-slide-left" style={{ transform: 'scaleX(-1)' }} />
                        <h1 className="text-8xl font-black text-red-500 vs-text">VS</h1>
                        <img src={enemy?.img} className="w-32 h-32 pixelated vs-slide-right" />
                    </div>
                </div>
            )}

            {/* BATTLE SCREEN */}
            {gameState === 'battle' && enemy && (
                <div className="fixed inset-0 battle-bg z-[80] flex flex-col">
                    <div className={`absolute inset-0 pointer-events-none z-50 ${flashActive ? 'flash-red' : ''}`} />
                    {showCenterToast && (
                        <div className="absolute inset-0 z-[120] flex items-center justify-center pointer-events-none">
                            <div className="px-8 py-4 rounded-2xl bg-black/60 text-white font-black uppercase tracking-widest border-2 border-yellow-400 shadow-2xl">
                                BẮT THÀNH CÔNG
                            </div>
                        </div>
                    )}
                    
                    <div className="relative w-full flex-1 overflow-hidden">
                        {/* ENEMY */}
                        <div className="absolute top-8 right-6 flex flex-col items-end z-20">
                            <div className="bg-white/90 backdrop-blur-md p-3 rounded-xl shadow-lg border-b-4 border-gray-300 w-48 mb-4 transform transition-all hover:scale-105">
                                <div className="flex justify-between items-baseline mb-1">
                                    <p className="font-black text-xs uppercase text-slate-800 tracking-tight">{enemy.name}</p>
                                    <p className="text-[10px] font-black text-slate-500">Lv {enemy.level}</p>
                                </div>
                                <div className="h-2.5 bg-gray-200 rounded-full overflow-hidden border border-gray-300">
                                    <div className="h-full bg-emerald-500 transition-all duration-500" style={{ width: `${(enemy.currentHp/enemy.maxHp)*100}%` }} />
                                </div>
                                <p className="text-[9px] mt-1 text-right text-slate-500 font-bold font-mono">{enemy.currentHp}/{enemy.maxHp}</p>
                            </div>
                            <div className="w-32 h-32 sm:w-48 sm:h-48 flex items-center justify-center relative">
                                <img src={enemy.img} className={`w-full h-full object-contain pixelated animate-bounce-slow drop-shadow-xl ${enemy.isLegendary ? 'legendary-glow' : ''} ${shakeEnemy ? 'shake' : ''}`} />
                                <div className={`absolute inset-0 flex items-center justify-center z-50 pointer-events-none ${ballAnimActive ? 'ball-animation' : 'hidden'}`}>
                                    <svg className={`w-12 h-12 ${ballShakeActive ? 'ball-shake' : ''}`} viewBox="0 0 100 100">
                                        <circle cx="50" cy="50" r="48" fill="white" stroke="black" strokeWidth="4"/>
                                        <path d="M2 50 A 48 48 0 0 1 98 50 L 2 50" fill="#ef4444" stroke="black" strokeWidth="2"/>
                                        <circle cx="50" cy="50" r="15" fill="white" stroke="black" strokeWidth="6"/>
                                    </svg>
                                </div>
                            </div>
                        </div>

                        {/* PLAYER */}
                        <div className="absolute bottom-4 left-6 flex flex-col-reverse items-start z-20">
                            <div className="bg-white/90 backdrop-blur-md p-3 rounded-xl shadow-lg border-b-4 border-gray-300 w-56 mt-4 transform transition-all hover:scale-105">
                                <div className="flex justify-between items-baseline mb-1">
                                    <p className="font-black text-sm uppercase text-slate-800 tracking-tight">{playerTeam[activeIdx].name}</p>
                                    <p className="text-[10px] font-black text-blue-600">Lv {playerTeam[activeIdx].level}</p>
                                </div>
                                <div className="h-3 bg-gray-200 rounded-full overflow-hidden border border-gray-300 mb-1.5">
                                    <div className="h-full bg-blue-500 transition-all duration-500" style={{ width: `${(playerTeam[activeIdx].currentHp/playerTeam[activeIdx].maxHp)*100}%` }} />
                                </div>
                                <div className="flex justify-between items-center text-[10px] font-black text-slate-400">
                                    <span className="font-mono text-slate-600">{playerTeam[activeIdx].currentHp}/{playerTeam[activeIdx].maxHp} HP</span>
                                    <div className="flex items-center gap-2 w-24">
                                        <span className="text-[8px] text-blue-400">EXP</span>
                                        <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                                            <div className="h-full bg-blue-400 transition-all" style={{ width: `${(playerTeam[activeIdx].exp / expNeeded(playerTeam[activeIdx].level)) * 100}%` }} />
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div className="w-40 h-40 sm:w-56 sm:h-56 flex items-center justify-center relative">
                                <img src={playerTeam[activeIdx].img} className={`w-full h-full object-contain pixelated animate-bobbing-player drop-shadow-xl ${shakePlayer ? 'shake' : ''}`} />
                            </div>
                        </div>
                    </div>

                    {/* CONTROLS */}
                    <div className="bg-slate-900 p-4 flex flex-col sm:flex-row gap-4 border-t-8 border-slate-800 h-auto sm:h-[180px] z-[100] shrink-0 shadow-2xl relative">
                        <div className="flex-1 bg-black/40 p-3 rounded-xl text-white font-mono text-[11px] overflow-y-auto custom-scrollbar border border-white/5 h-24 sm:h-full shadow-inner">
                            {logs.map((log, idx) => (
                                <div key={idx} className="mb-1.5 text-slate-200 border-l-2 border-yellow-500/30 pl-2 py-0.5">
                                    <span className="text-yellow-500 font-black mr-2">»</span>{log}
                                </div>
                            ))}
                            <div ref={logEndRef} />
                        </div>
                        <div className="grid grid-cols-2 gap-2 w-full sm:w-[400px]">
                            {mustSwitch ? (
                                <button onClick={() => toggleMenu(true)} className="bg-blue-600 col-span-2 py-4 text-white rounded-xl font-black uppercase text-[11px] hover:bg-blue-500">THAY ĐỔI POKÉMON</button>
                            ) : view === 'main' ? (
                                <>
                                    <button onClick={() => setView('moves')} className="bg-red-500 shadow-[0_4px_0_#991b1b] text-white rounded-xl font-black uppercase text-[11px] py-3 active:translate-y-1 active:shadow-none transition-all">CHIẾN ĐẤU</button>
                                    <button onClick={throwBall} className="bg-orange-500 shadow-[0_4px_0_#9a3412] text-white rounded-xl font-black uppercase text-[11px] py-3 active:translate-y-1 active:shadow-none transition-all">TÚI ĐỒ (BẮT)</button>
                                    <button onClick={() => toggleMenu(true)} className="bg-blue-500 shadow-[0_4px_0_#1e40af] text-white rounded-xl font-black uppercase text-[11px] py-3 active:translate-y-1 active:shadow-none transition-all">ĐỔI POKÉMON</button>
                                    <button onClick={tryRunAway} className="bg-slate-600 shadow-[0_4px_0_#334155] text-white rounded-xl font-black uppercase text-[11px] py-3 active:translate-y-1 active:shadow-none transition-all">CHẠY TRỐN</button>
                                </>
                            ) : (
                                <>
                                    {playerTeam[activeIdx].moves.map((m, i) => (
                                        <button key={i} onClick={() => useMove(m)} className={`bg-slate-700 text-[10px] text-white rounded-xl font-black uppercase py-3 active:translate-y-1 transition-all ${moveBorderClass(m.type)}`}>
                                            {m.name}
                                        </button>
                                    ))}
                                    <button onClick={() => setView('main')} className="bg-slate-500 col-span-2 text-[8px] h-8 text-white rounded-xl font-black uppercase hover:bg-slate-400">QUAY LẠI</button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* TEAM OVERLAY */}
            {menuOpen && (
                <div className="fixed inset-0 bg-slate-950/98 backdrop-blur-md text-white p-6 z-[200] flex flex-col items-center">
                    <div className="flex justify-between items-center mb-8 w-full max-w-xl">
                        <div className="flex flex-col">
                            <h2 className="text-3xl font-black italic uppercase text-yellow-400">ĐỘI HÌNH</h2>
                            <p className="text-[9px] text-white/40 font-bold uppercase tracking-widest">
                                {isBattleSwitch ? 'Chọn Pokemon để ra trận' : 'Chọn để đặt làm Chủ Lực (Ace)'}
                            </p>
                        </div>
                        {!mustSwitch && (
                            <button onClick={() => setMenuOpen(false)} className="bg-red-500 w-12 h-12 rounded-full font-black hover:bg-red-400 shadow-lg flex items-center justify-center transition-colors">✕</button>
                        )}
                    </div>
                    <div className="grid gap-3 w-full max-w-xl overflow-y-auto custom-scrollbar pr-2 flex-1 pb-10">
                        {playerTeam.map((p, i) => {
                            const isAce = i === 0;
                            const isFainted = p.currentHp <= 0;
                            const isCurrentlyInBattle = i === activeIdx && gameState === 'battle';
                            return (
                                <div key={p.uid} onClick={() => handleSwitch(i)} className={`bg-slate-900 p-4 rounded-3xl flex items-center gap-4 transition-all cursor-pointer relative group ${isAce ? 'ace-border' : 'border-2 border-slate-800 hover:bg-slate-800'} ${isFainted ? 'opacity-30 grayscale' : ''}`}>
                                    {isAce && <div className="ace-tag">ACE</div>}
                                    <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center overflow-hidden">
                                        <img src={p.img} className={`w-14 h-14 pixelated group-hover:scale-110 transition-transform ${p.isLegendary ? 'legendary-glow' : ''}`} alt={p.name} />
                                    </div>
                                    <div className="flex-1">
                                        <div className="flex justify-between items-center">
                                            <p className={`font-black uppercase ${isAce ? 'text-yellow-400' : 'text-white'} text-xs`}>{p.name}</p>
                                            <p className="text-[9px] font-black text-slate-500">LV {p.level}</p>
                                        </div>
                                        <div className="h-2 bg-slate-800 rounded-full mt-2 overflow-hidden border border-white/5">
                                            <div className="h-full bg-blue-500 transition-all" style={{ width: `${(p.currentHp/p.maxHp)*100}%` }} />
                                        </div>
                                        <div className="flex justify-between mt-1">
                                            <p className="text-[8px] text-slate-400 font-black">{p.currentHp}/{p.maxHp} HP</p>
                                            {isCurrentlyInBattle && <span className="text-[7px] text-emerald-400 font-black tracking-tighter animate-pulse">ĐANG CHIẾN ĐẤU</span>}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
