// Generated from src/muz-holdem-trainer.jsx by tools/build.mjs. Do not edit by hand.
"use strict";
const { useReducer } = React;
/* =========================================================================
   1. CARDS & DECK
   ========================================================================= */
const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K", "A"];
const SUITS = ["♠", "♥", "♦", "♣"];
const RANK_VAL = Object.fromEntries(RANKS.map((r, i) => [r, i + 2]));
const isRed = (s) => s === "♥" || s === "♦";
const cardStr = (c) => c.r + c.s;
function buildDeck() {
    return SUITS.flatMap((s) => RANKS.map((r) => ({ r, s })));
}
/** Crypto-grade random integer in [0, max) — avoids weak Math.random patterns on some phones. */
function randomInt(max) {
    if (typeof crypto !== "undefined" && crypto.getRandomValues) {
        const buf = new Uint32Array(1);
        const limit = Math.floor(0x100000000 / max) * max;
        do {
            crypto.getRandomValues(buf);
        } while (buf[0] >= limit);
        return buf[0] % max;
    }
    return Math.floor(Math.random() * max);
}
const sameHole = (a, b) => a.length === 2 && b.length === 2 &&
    new Set([...a, ...b].map(cardStr)).size === 2;
function shuffle(cards) {
    const d = [...cards];
    for (let i = d.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [d[i], d[j]] = [d[j], d[i]];
    }
    return d;
}
/* =========================================================================
   2. HAND EVALUATION (best 5 of N cards)
   ========================================================================= */
const CATEGORY_NAMES = ["High Card", "Pair", "Two Pair", "Three of a Kind", "Straight", "Flush", "Full House", "Four of a Kind", "Straight Flush"];
function combinations(arr, k) {
    const out = [];
    (function build(start, chosen) {
        if (chosen.length === k) {
            out.push([...chosen]);
            return;
        }
        for (let i = start; i < arr.length; i++) {
            chosen.push(arr[i]);
            build(i + 1, chosen);
            chosen.pop();
        }
    })(0, []);
    return out;
}
function evaluate5(cards) {
    const vals = cards.map((c) => RANK_VAL[c.r]).sort((a, b) => b - a);
    const flush = cards.every((c) => c.s === cards[0].s);
    const uniq = [...new Set(vals)];
    const isWheel = JSON.stringify(uniq) === JSON.stringify([14, 5, 4, 3, 2]);
    const straight = uniq.length === 5 && (uniq[0] - uniq[4] === 4 || isWheel);
    const straightHigh = isWheel ? 5 : uniq[0];
    const counts = {};
    vals.forEach((v) => (counts[v] = (counts[v] || 0) + 1));
    const groups = Object.entries(counts)
        .map(([v, c]) => ({ v: +v, c }))
        .sort((a, b) => b.c - a.c || b.v - a.v);
    if (straight && flush)
        return [8, [straightHigh]];
    if (groups[0].c === 4)
        return [7, [groups[0].v, groups[1].v]];
    if (groups[0].c === 3 && groups[1].c === 2)
        return [6, [groups[0].v, groups[1].v]];
    if (flush)
        return [5, vals];
    if (straight)
        return [4, [straightHigh]];
    if (groups[0].c === 3)
        return [3, groups.map((g) => g.v)];
    if (groups[0].c === 2 && groups[1].c === 2)
        return [2, groups.map((g) => g.v)];
    if (groups[0].c === 2)
        return [1, groups.map((g) => g.v)];
    return [0, vals];
}
function compareHand(a, b) {
    if (a[0] !== b[0])
        return a[0] - b[0];
    for (let i = 0; i < Math.max(a[1].length, b[1].length); i++) {
        const diff = (a[1][i] || 0) - (b[1][i] || 0);
        if (diff)
            return diff;
    }
    return 0;
}
/** Returns { value, cards } — the best 5-card hand out of 5-7 cards. */
function bestHand(cards) {
    let best = null, bestCards = null;
    for (const combo of combinations(cards, 5)) {
        const value = evaluate5(combo);
        if (!best || compareHand(value, best) > 0) {
            best = value;
            bestCards = combo;
        }
    }
    return { value: best, cards: bestCards };
}
/** Order a 5-card hand for display: matched cards together (quads, trips, pairs), then the rest high to low.
    Straights stay in sequence (5-high straight shows 5 4 3 2 A). */
function orderForDisplay(cards) {
    const count = (r) => cards.filter((c) => c.r === r).length;
    const v = (c) => RANK_VAL[c.r];
    const sorted = [...cards].sort((a, b) => count(b.r) - count(a.r) || v(b) - v(a));
    const vals = sorted.map(v);
    const isWheel = new Set(vals).size === 5 && [14, 5, 4, 3, 2].every((x) => vals.includes(x));
    return isWheel ? [...sorted.slice(1), sorted[0]] : sorted;
}
/** Human-readable winning hand, marking which cards were the player's hole cards. */
function describeHand(hole, board) {
    const { value, cards } = bestHand([...hole, ...board]);
    const holeSet = new Set(hole.map(cardStr));
    const ordered = orderForDisplay(cards);
    const shown = ordered.map((c) => (holeSet.has(cardStr(c)) ? `[${cardStr(c)}]` : cardStr(c)));
    return `${CATEGORY_NAMES[value[0]]}: ${shown.join(" ")} ([bracketed] = hole cards)`;
}
/* =========================================================================
   3. PRE-FLOP TIERS & EQUITY ESTIMATION
   ========================================================================= */
const TIERS = [
    { tier: "Premium", pct: "78-82%", examples: "AA, KK, QQ, AK" },
    { tier: "Good", pct: "55-62%", examples: "JJ-99, AQ, KQs" },
    { tier: "Marginal", pct: "40-48%", examples: "22-88, suited Ax/broadway" },
    { tier: "Weak", pct: "~24%", examples: "everything else" },
];
function preflopTier([a, b]) {
    const va = RANK_VAL[a.r], vb = RANK_VAL[b.r];
    const hi = Math.max(va, vb), lo = Math.min(va, vb);
    const suited = a.s === b.s, pair = va === vb;
    if (pair && hi >= 10)
        return { tier: "Premium", pct: 82 };
    if (hi === 14 && lo >= 11)
        return { tier: "Premium", pct: 78 };
    if (pair && hi >= 7)
        return { tier: "Good", pct: 62 };
    if (hi >= 11 && lo >= 10)
        return { tier: "Good", pct: 58 };
    if (suited && hi === 14)
        return { tier: "Good", pct: 55 };
    if (pair)
        return { tier: "Marginal", pct: 48 };
    if (suited && hi >= 10)
        return { tier: "Marginal", pct: 44 };
    if (hi >= 13 || (hi >= 11 && suited))
        return { tier: "Marginal", pct: 40 };
    return { tier: "Weak", pct: 24 };
}
function unusedCards(...groups) {
    const used = new Set(groups.flat().map(cardStr));
    return buildDeck().filter((c) => !used.has(cardStr(c)));
}
/** Monte Carlo win% for `hole` given `board`, vs N random opponents. */
function estimateEquity(hole, board, numOpponents, trials = 150) {
    const pool = unusedCards(hole, board);
    let wins = 0, ties = 0;
    for (let t = 0; t < trials; t++) {
        const shuffled = shuffle(pool);
        const fullBoard = [...board, ...shuffled.slice(0, 5 - board.length)];
        let cursor = 5 - board.length;
        const opponents = Array.from({ length: numOpponents }, () => {
            const hand = [shuffled[cursor], shuffled[cursor + 1]];
            cursor += 2;
            return hand;
        });
        const my = bestHand([...hole, ...fullBoard]).value;
        let iAmBest = true, tie = false;
        for (const opp of opponents) {
            const cmp = compareHand(bestHand([...opp, ...fullBoard]).value, my);
            if (cmp > 0) {
                iAmBest = false;
                break;
            }
            if (cmp === 0)
                tie = true;
        }
        if (iAmBest)
            tie ? ties++ : wins++;
    }
    return Math.round(((wins + ties * 0.5) / trials) * 100);
}
function equityFor(hole, board, numOpponents) {
    return board.length === 0
        ? { eq: preflopTier(hole).pct, source: `preflop tier (${preflopTier(hole).tier})` }
        : { eq: estimateEquity(hole, board, Math.max(1, numOpponents)), source: `Monte Carlo vs ${Math.max(1, numOpponents)} opp.` };
}
function potOddsPct(toCall, potAfterCall) {
    return toCall > 0 ? Math.round((toCall / potAfterCall) * 100) : 0;
}
function recommend(eq, potOdds) {
    if (eq >= 65)
        return { action: "RAISE", reason: `Win% (${eq}) well above break-even — value bet.` };
    if (eq >= potOdds + 8)
        return { action: "CALL", reason: `Win% (${eq}) beats break-even (${potOdds}) — profitable.` };
    if (eq >= potOdds - 3)
        return { action: "BORDERLINE", reason: `Win% (${eq}) close to break-even (${potOdds}) — marginal.` };
    return { action: "FOLD", reason: `Win% (${eq}) below break-even (${potOdds}) — losing call.` };
}
/* =========================================================================
   4. GAME CONSTANTS & BOT AI
   ========================================================================= */
const VERSION = "v46";
const STARTING_STACK = 500;
const SMALL_BLIND = 25;
const BIG_BLIND = 50;
const BOT_PROFILES = [
    { id: "doug", name: "Doug", looseness: 0.5 },
    { id: "pam", name: "Pam", looseness: 0.15 },
    { id: "ray", name: "Ray", looseness: 0.75 },
];
const PLAYER_ORDER = ["you", "doug", "pam", "ray"];
function decideBotAction(bot, board) {
    const available = bot.stack - bot.chipsInHand;
    if (available <= 0)
        return { type: "fold" };
    const eq = board.length === 0 ? preflopTier(bot.hole).pct : estimateEquity(bot.hole, board, 1, 60);
    const threshold = 45 - bot.looseness * 15;
    if (eq > 68)
        return { type: "raise", amount: Math.min(BIG_BLIND * 2, available) };
    if (eq > threshold)
        return { type: board.length === 0 || Math.random() > 0.5 ? "call" : "check" };
    if (Math.random() < bot.looseness * 0.25)
        return { type: "call" };
    return { type: "fold" };
}
/* =========================================================================
   4b. SETTINGS & BOT BRAIN
   ========================================================================= */
const DEFAULT_SETTINGS = { fullRounds: false, variedBots: false, bluffing: false, view: "players", coach: true };
const PRESETS = {
    easy: { fullRounds: false, variedBots: false, bluffing: false },
    intermediate: { fullRounds: true, variedBots: true, bluffing: true },
};
const presetOf = (st) => Object.keys(PRESETS).find((k) => Object.entries(PRESETS[k]).every(([key, v]) => st[key] === v)) || "custom";
const MAX_BOT_RAISES = 3; // per street, stops endless raising wars
/** Personalities used when "Varied player styles" is on. tight = how good a hand they need, aggr = how often/big they bet. */
const STYLES = {
    doug: { label: "Steady", tight: 0.5, aggr: 0.5, bluff: 0.12 },
    pam: { label: "Rock", tight: 0.75, aggr: 0.25, bluff: 0.04 },
    ray: { label: "Maniac", tight: 0.25, aggr: 0.85, bluff: 0.28 },
};
const roundChips = (x) => Math.max(BIG_BLIND, Math.round(x / 25) * 25);
/** Varied-style decision: weighs hand strength against the price to call, with each player's personality. */
function styledDecision(bot, ctx) {
    const st = STYLES[bot.id];
    const preflop = ctx.board.length === 0;
    // strength = how good the hand is one-on-one (drives betting); eq = real chance vs everyone still in (drives calling)
    const strength = preflop ? preflopTier(bot.hole).pct : estimateEquity(bot.hole, ctx.board, 1, 60);
    const eq = preflop ? strength / Math.max(1, ctx.opponents * 0.7) : estimateEquity(bot.hole, ctx.board, Math.max(1, ctx.opponents), 60);
    const potOdds = ctx.owed > 0 ? (ctx.owed / (ctx.pot + ctx.owed)) * 100 : 0;
    const size = st.aggr > 0.7 ? roundChips(ctx.pot) : st.aggr < 0.35 ? BIG_BLIND : roundChips(ctx.pot / 2);
    if (strength >= 78 - st.aggr * 30 && Math.random() < 0.3 + st.aggr * 0.7)
        return { type: "raise", size };
    if (ctx.owed === 0)
        return strength >= 62 - st.aggr * 25 && Math.random() < st.aggr * 0.8 ? { type: "raise", size } : { type: "check" };
    if (eq >= potOdds + (st.tight - 0.5) * 45)
        return { type: "call" };
    if (Math.random() < (1 - st.tight) * 0.35)
        return { type: "call" }; // loose "curiosity" call
    return { type: "fold" };
}
/** Every bot decision goes through here. With all options off it is exactly the original (Easy) behaviour. */
function botBrain(bot, ctx, rules) {
    let d = rules.variedBots ? styledDecision(bot, ctx) : { type: decideBotAction(bot, ctx.board).type, size: BIG_BLIND * 2 };
    if (rules.bluffing && (d.type === "check" || d.type === "fold") && ctx.owed <= ctx.pot / 2) {
        const rate = rules.variedBots ? STYLES[bot.id].bluff : 0.12;
        if (Math.random() < (ctx.board.length >= 3 ? rate : rate / 2))
            d = { type: "raise", size: roundChips(ctx.pot / 2), bluff: true };
    }
    // keep it legal: never fold for free, never check facing a bet, respect the raise cap
    if (d.type === "raise" && ctx.raisesThisStreet >= MAX_BOT_RAISES)
        d = { type: "call" };
    if (d.type === "fold" && ctx.owed === 0)
        d = { type: "check" };
    if (d.type === "check" && ctx.owed > 0)
        d = { type: "call" };
    if (d.type === "call" && ctx.owed === 0)
        d = { type: "check" };
    return d;
}
/** Apply a bot's decision to the table. Returns the new players, chips added, a log line and whether it raised. */
function applyBotMove(players, id, d, owed) {
    const bot = players[id];
    const name = bot.name;
    if (d.type === "fold")
        return { players: withAction(players, id, "Folded", { folded: true }), added: 0, line: `${name} folds.`, raised: false };
    if (d.type === "check")
        return { players: withAction(players, id, "Checked"), added: 0, line: `${name} checks.`, raised: false };
    const available = bot.stack - bot.chipsInHand;
    const amount = Math.min(d.type === "raise" ? owed + d.size : owed, available);
    const raised = amount > owed;
    const text = amount === available ? `All-in ${amount}` : raised ? `Raised, put in ${amount}` : `Called ${amount}`;
    const line = raised ? (owed === 0 ? `${name} bets ${amount}.` : `${name} raises, putting in ${amount}.`) : `${name} calls ${amount}.`;
    return { players: withAction(players, id, text, { chipsInHand: bot.chipsInHand + amount }), added: amount, line, raised };
}
/* =========================================================================
   5. GAME ENGINE — pure functions over a single `state` object
   ========================================================================= */
function newPlayer(id, name, stack, extra = {}) {
    return { id, name, stack, hole: [], chipsInHand: 0, folded: false, eliminated: false, lastAction: "", ...extra };
}
function initialState() {
    return {
        stage: "idle", // idle | betting | resolved | gameover
        street: "preflop", // preflop | flop | turn | river
        deck: [],
        board: [],
        players: {
            you: newPlayer("you", "You", STARTING_STACK),
            doug: newPlayer("doug", "Doug", STARTING_STACK, { looseness: 0.5 }),
            pam: newPlayer("pam", "Pam", STARTING_STACK, { looseness: 0.15 }),
            ray: newPlayer("ray", "Ray", STARTING_STACK, { looseness: 0.75 }),
        },
        dealerId: "you",
        blinds: null,
        pot: 0,
        toCall: 0,
        handsPlayed: 0,
        handsWon: 0,
        netChips: 0,
        log: [],
        advice: null,
        explainer: null,
        gameOverMessage: null,
        pendingGameOverMessage: null,
        prevStacks: null,
        lastHandResult: null, // { pot, contributions: {id: amount}, winnerId }
        raisersThisStreet: [],
        awaitingRaiseResponse: false,
        settings: { ...DEFAULT_SETTINGS },
        handRules: { ...PRESETS.easy }, // copied from settings when each hand is dealt
        queue: [], // full betting rounds: who still has to act this street
        raiseCount: 0,
    };
}
const activeIds = (players) => PLAYER_ORDER.filter((id) => !players[id].eliminated);
const nextActiveId = (fromId, players) => {
    const order = PLAYER_ORDER;
    let i = order.indexOf(fromId);
    for (let step = 1; step <= order.length; step++) {
        const candidate = order[(i + step) % order.length];
        if (!players[candidate].eliminated)
            return candidate;
    }
    return fromId;
};
function postBlind(players, id, amount, label) {
    const p = players[id];
    const posted = Math.min(amount, p.stack);
    return { ...players, [id]: { ...p, chipsInHand: p.chipsInHand + posted, lastAction: `${label} ${posted}` } };
}
/** Record what a player just did, for the visual player status. */
const withAction = (players, id, text, changes = {}) => ({ ...players, [id]: { ...players[id], ...changes, lastAction: text } });
/** Clear last actions at the start of a street (folded/out players keep their status). */
const clearActions = (players) => Object.fromEntries(PLAYER_ORDER.map((id) => [id, players[id].folded ? players[id] : { ...players[id], lastAction: "" }]));
/** Deals a new hand: rotates dealer, posts blinds, resets per-hand fields. */
function dealHand(state) {
    const active = activeIds(state.players);
    if (active.length < 2)
        return state; // caller should have already ended the game
    const snapshot = Object.fromEntries(PLAYER_ORDER.map((id) => [id, state.players[id].stack]));
    let deck = shuffle(buildDeck());
    const prevHole = state.players.you.hole;
    // never deal you the exact same two cards as last hand
    while (sameHole(prevHole, deck.slice(-2)))
        deck = shuffle(buildDeck());
    const dealerId = state.handsPlayed === 0 ? state.dealerId : nextActiveId(state.dealerId, state.players);
    const dealOrder = active.slice(active.indexOf(dealerId)).concat(active.slice(0, active.indexOf(dealerId)));
    const sbId = dealOrder[1 % dealOrder.length];
    const bbId = dealOrder[2 % dealOrder.length];
    let players = {};
    for (const id of PLAYER_ORDER) {
        const base = state.players[id];
        players[id] = base.eliminated
            ? { ...base, hole: [], folded: true, chipsInHand: 0, lastAction: "Out" }
            : { ...base, hole: [deck.pop(), deck.pop()], folded: false, chipsInHand: 0, lastAction: "" };
    }
    players = postBlind(players, sbId, SMALL_BLIND, "Small blind");
    players = postBlind(players, bbId, BIG_BLIND, "Big blind");
    const pot = players[sbId].chipsInHand + players[bbId].chipsInHand;
    const toCall = bbId === "you" ? 0 : BIG_BLIND - players.you.chipsInHand;
    return {
        ...state,
        stage: "betting",
        street: "preflop",
        deck, board: [],
        players,
        dealerId,
        blinds: { dealerId, sbId, bbId },
        pot,
        toCall: Math.max(0, toCall),
        handsPlayed: state.handsPlayed + 1,
        log: [`Dealer: ${state.players[dealerId] ? state.players[dealerId].name : dealerId}. ${players[sbId].name || sbId} posts SB ${SMALL_BLIND}, ${players[bbId].name || bbId} posts BB ${BIG_BLIND}. Pot: ${pot}.`],
        advice: computeAdvice(players.you.hole, [], pot, toCall, active.length - 1),
        explainer: null,
        gameOverMessage: null,
        prevStacks: snapshot,
        showdown: null,
        raisersThisStreet: [],
    };
}
function computeAdvice(hole, board, pot, toCall, numOpponents) {
    const { eq, source } = equityFor(hole, board, numOpponents);
    const finalPot = pot + toCall;
    const potOdds = potOddsPct(toCall, finalPot);
    return { eq, source, potOdds, callAmt: toCall, potAmt: finalPot, ...recommend(eq, potOdds) };
}
/** Apply the human player's action. If we're only responding to a bot's raise (bots already
    acted this street), skip straight to street-advance/showdown instead of running bots again. */
function applyYourAction(state, type, raiseBy = 0) {
    const you = state.players.you;
    let players = state.players;
    let pot = state.pot;
    if (type === "fold") {
        players = withAction(players, "you", "Folded", { folded: true });
        return resolveAfterFold({ ...state, players, log: [`You fold.`, ...state.log] });
    }
    const available = you.stack - you.chipsInHand;
    let amount = 0, note;
    if (type === "call") {
        amount = Math.min(state.toCall, available);
        note = amount < state.toCall ? `You call all-in for ${amount}.` : `You call ${amount}.`;
    }
    else if (type === "raise") {
        const desired = state.toCall + raiseBy;
        amount = Math.min(desired, available);
        note = amount < desired ? `You go all-in for ${amount}.` : `You raise to ${amount}.`;
    }
    else
        note = available <= 0 ? "You're all-in — next card." : "You check.";
    const yourAction = available <= 0 ? "All-in" : type === "check" ? "Checked" : type === "call" ? `Called ${amount}` : `Raised, put in ${amount}`;
    players = withAction(players, "you", yourAction, { chipsInHand: you.chipsInHand + amount });
    pot += amount;
    const log = [note, ...state.log];
    const next = { ...state, players, pot, log, toCall: 0, awaitingRaiseResponse: false };
    return state.awaitingRaiseResponse ? advanceAfterBetting(next) : runBotsThenAdvance(next);
}
/** Move past the current street once betting is settled: showdown on the river, otherwise deal on. */
function advanceAfterBetting(state) {
    const stillIn = activeIds(state.players).filter((id) => !state.players[id].folded);
    if (stillIn.length === 1)
        return stillIn[0] === "you" ? awardUncontestedWin(state) : resolveAfterFold(state);
    return state.street === "river" ? resolveShowdown(state) : dealNextStreet(state);
}
/** Bots act in turn. If any bot raises, stop and hand control back to the player to respond —
    otherwise resolve the street (showdown on the river, or deal the next card). */
function runBotsThenAdvance(state) {
    let players = state.players;
    let pot = state.pot;
    const log = [...state.log];
    const raisers = [];
    let raiseTarget = 0; // highest chipsInHand any live bot has reached this street
    for (const id of PLAYER_ORDER) {
        if (id === "you")
            continue;
        const bot = players[id];
        if (bot.folded || bot.eliminated)
            continue;
        // what this bot must add to match the biggest total anyone still in has put in
        const highest = Math.max(...PLAYER_ORDER.filter((pid) => !players[pid].folded && !players[pid].eliminated).map((pid) => players[pid].chipsInHand));
        const owed = Math.max(0, highest - bot.chipsInHand);
        const available = bot.stack - bot.chipsInHand;
        if (available <= 0) {
            players = withAction(players, id, "All-in");
            continue;
        } // all-in: stays in, can't act
        const live = PLAYER_ORDER.filter((pid) => !players[pid].folded && !players[pid].eliminated).length;
        const d = botBrain(bot, { board: state.board, owed, pot, opponents: live - 1, raisesThisStreet: raisers.length }, state.handRules || PRESETS.easy);
        const move = applyBotMove(players, id, d, owed);
        players = move.players;
        pot += move.added;
        if (move.raised)
            raisers.push(bot.name);
        if (!players[id].folded)
            raiseTarget = Math.max(raiseTarget, players[id].chipsInHand);
        log.unshift(move.line);
    }
    const stillIn = activeIds(players).filter((id) => !players[id].folded);
    const next = { ...state, players, pot, log, raisersThisStreet: raisers };
    if (stillIn.length === 1 && stillIn[0] === "you")
        return awardUncontestedWin(next);
    if (stillIn.length === 1)
        return resolveAfterFold(next); // you already folded above; safety net
    const owed = raiseTarget - players.you.chipsInHand;
    const youCanAct = !players.you.folded && players.you.stack - players.you.chipsInHand > 0;
    if (owed > 0 && youCanAct) {
        return {
            ...next,
            toCall: owed,
            awaitingRaiseResponse: true,
            log: [`You owe ${owed} to stay in after that raise.`, ...log],
            advice: computeAdvice(players.you.hole, state.board, pot, owed, stillIn.filter((id) => id !== "you").length),
            explainer: null,
        };
    }
    return advanceAfterBetting(next);
}
function dealNextStreet(state) {
    const deck = [...state.deck];
    const draw = (n) => Array.from({ length: n }, () => deck.pop());
    const streetMap = { preflop: ["flop", 3], flop: ["turn", 1], turn: ["river", 1] };
    const [street, count] = streetMap[state.street];
    const board = [...state.board, ...draw(count)];
    const opponents = activeIds(state.players).filter((id) => id !== "you" && !state.players[id].folded).length;
    return {
        ...state,
        deck, board, street,
        players: clearActions(state.players),
        toCall: 0,
        advice: computeAdvice(state.players.you.hole, board, state.pot, 0, opponents),
        explainer: null,
        raisersThisStreet: [],
        log: [`— ${street} —`, ...state.log],
    };
}
/* =========================================================================
   5b. FULL BETTING ROUNDS — real table order; action continues until everyone
       has matched the biggest bet or folded. Used when settings.fullRounds is on.
   ========================================================================= */
const canAct = (p) => !p.folded && !p.eliminated && p.stack - p.chipsInHand > 0;
const seatsFrom = (startId) => { const i = PLAYER_ORDER.indexOf(startId); return [...PLAYER_ORDER.slice(i), ...PLAYER_ORDER.slice(0, i)]; };
const seatAfter = (id) => PLAYER_ORDER[(PLAYER_ORDER.indexOf(id) + 1) % PLAYER_ORDER.length];
const livePlayers = (players) => PLAYER_ORDER.filter((id) => !players[id].folded && !players[id].eliminated);
const owedBy = (players, id) => Math.max(0, Math.max(...livePlayers(players).map((x) => players[x].chipsInHand)) - players[id].chipsInHand);
/** Who must act this street, in table order from `startId`. If no betting is possible but you're
    still in the hand, you get one turn anyway so each new card is shown before moving on. */
function buildQueue(players, startId) {
    let q = seatsFrom(startId).filter((id) => canAct(players[id]));
    if (q.length <= 1 && q.every((id) => owedBy(players, id) === 0))
        q = [];
    if (!q.length && !players.you.folded && !players.you.eliminated)
        q = ["you"];
    return q;
}
/** After a raise, everyone else who can still bet must respond, starting with the next seat. */
const requeueAfterRaise = (players, raiserId) => seatsFrom(seatAfter(raiserId)).filter((id) => id !== raiserId && canAct(players[id]));
function startHandFull(state) {
    if (state.stage !== "betting")
        return state;
    return runTable({ ...state, queue: buildQueue(state.players, seatAfter(state.blinds.bbId)), raiseCount: 0 });
}
function botActsFull(state, id) {
    const owed = owedBy(state.players, id);
    const ctx = { board: state.board, owed, pot: state.pot, opponents: livePlayers(state.players).length - 1, raisesThisStreet: state.raiseCount };
    const move = applyBotMove(state.players, id, botBrain(state.players[id], ctx, state.handRules), owed);
    return {
        ...state,
        players: move.players,
        pot: state.pot + move.added,
        log: [move.line, ...state.log],
        queue: move.raised ? requeueAfterRaise(move.players, id) : state.queue.slice(1),
        raiseCount: state.raiseCount + (move.raised ? 1 : 0),
        raisersThisStreet: move.raised ? [...state.raisersThisStreet, state.players[id].name] : state.raisersThisStreet,
    };
}
/** Pause for your decision: work out what you owe and refresh the advice. */
function waitForYou(state) {
    const toCall = owedBy(state.players, "you");
    const opponents = livePlayers(state.players).length - 1;
    return { ...state, stage: "betting", toCall, advice: computeAdvice(state.players.you.hole, state.board, state.pot, toCall, opponents) };
}
/** Run the table until it's your turn or the hand ends. */
function runTable(state) {
    let s = state;
    for (let guard = 0; guard < 200; guard++) {
        const live = livePlayers(s.players);
        if (live.length === 1)
            return live[0] === "you" ? awardUncontestedWin(s) : resolveAfterFold(s);
        if (!s.queue.length) {
            if (s.street === "river")
                return resolveShowdown(s);
            const next = dealNextStreet(s);
            s = { ...next, queue: buildQueue(next.players, seatAfter(s.blinds.dealerId)), raiseCount: 0 };
            continue;
        }
        if (s.queue[0] === "you")
            return waitForYou(s);
        s = botActsFull(s, s.queue[0]);
    }
    return resolveShowdown({ ...s, log: ["(Betting stopped after too many actions.)", ...s.log] });
}
function applyYourActionFull(state, type, raiseBy = 0) {
    const you = state.players.you;
    if (type === "fold") {
        return resolveAfterFold({ ...state, players: withAction(state.players, "you", "Folded", { folded: true }), log: ["You fold.", ...state.log] });
    }
    const owed = owedBy(state.players, "you");
    const available = you.stack - you.chipsInHand;
    const amount = type === "call" ? Math.min(owed, available) : type === "raise" ? Math.min(owed + raiseBy, available) : 0;
    const raised = amount > owed;
    const note = available <= 0 ? "You're all-in — next card."
        : type === "check" ? "You check."
            : amount === available ? `You go all-in for ${amount}.`
                : raised ? `You raise, putting in ${amount}.` : `You call ${amount}.`;
    const text = available <= 0 ? "All-in" : type === "check" ? "Checked" : raised ? `Raised, put in ${amount}` : `Called ${amount}`;
    const players = withAction(state.players, "you", text, { chipsInHand: you.chipsInHand + amount });
    return runTable({
        ...state,
        players,
        pot: state.pot + amount,
        log: [note, ...state.log],
        queue: raised ? requeueAfterRaise(players, "you") : state.queue.slice(1),
    });
}
/** Player folded: remaining bots play out (auto-completing the board) and best bot wins the pot. */
/** You folded: remaining players' cards are run out and the pot settled among them. */
function resolveAfterFold(state) {
    const deck = [...state.deck];
    const board = [...state.board];
    while (board.length < 5)
        board.push(deck.pop());
    const contenders = activeIds(state.players).filter((id) => !state.players[id].folded);
    return settleHand({ ...state, board }, contenders, (w) => `${state.players[w].name} wins — ${describeHand(state.players[w].hole, board)}`);
}
function awardUncontestedWin(state) {
    return settleHand(state, ["you"], () => "All opponents folded — you win the pot uncontested.");
}
function resolveShowdown(state) {
    const contenders = activeIds(state.players).filter((id) => !state.players[id].folded);
    const ranked = rankHands(state.players, contenders, state.board);
    const tied = ranked.filter((e) => compareHand(e.value, ranked[0].value) === 0);
    if (tied.length > 1) {
        return settleHand(state, contenders, () => `Showdown: split pot — ${tied.map((e) => e.name).join(" & ")} tie with ${tied[0].category.toLowerCase()}.`);
    }
    return settleHand(state, contenders, (w) => w === "you"
        ? `Showdown: you win! ${describeHand(state.players.you.hole, state.board)}`
        : `Showdown: ${state.players[w].name} wins — ${describeHand(state.players[w].hole, state.board)}`);
}
/** Main pot + side pots. A player can only win, from each opponent, up to what they put in themselves;
    each slice goes to the best hand among players who covered it, and ties split. Returns { id: chips won }. */
/** Split the chips into pots. Each pot: { kind: "main" | "side" | "returned", amount, eligible, winners, shares }.
    A player can only win, from each opponent, up to what they put in themselves; ties split the pot. */
function computePots(players, contenderIds, board) {
    const contrib = Object.fromEntries(PLAYER_ORDER.map((id) => [id, players[id].chipsInHand]));
    const value = (id) => (board.length >= 3 ? bestHand([...players[id].hole, ...board]).value : [0, []]);
    const deepest = Math.max(...contenderIds.map((id) => contrib[id]));
    const levels = [...new Set(Object.values(contrib))].filter((l) => l > 0).sort((a, b) => a - b);
    const pots = [];
    let prev = 0;
    for (const level of levels) {
        const amount = PLAYER_ORDER.reduce((sum, id) => sum + Math.min(contrib[id], level) - Math.min(contrib[id], prev), 0);
        prev = level;
        if (amount <= 0)
            continue;
        const eligible = contenderIds.filter((id) => contrib[id] >= Math.min(level, deepest));
        let best = null, winners = [];
        for (const id of eligible) {
            const v = value(id), cmp = best ? compareHand(v, best) : 1;
            if (cmp > 0) {
                best = v;
                winners = [id];
            }
            else if (cmp === 0)
                winners.push(id);
        }
        const last = pots[pots.length - 1];
        if (last && last.eligible.join() === eligible.join()) {
            last.amount += amount;
            continue;
        } // same players → same pot
        pots.push({ amount, eligible, winners });
    }
    pots.forEach((pot, i) => {
        pot.kind = pot.eligible.length === 1 && pots.length > 1 ? "returned" : i === 0 ? "main" : "side";
        const share = Math.floor(pot.amount / pot.winners.length);
        pot.shares = Object.fromEntries(pot.winners.map((id, j) => [id, share + (j === 0 ? pot.amount - share * pot.winners.length : 0)]));
    });
    return pots;
}
/** Chips won per player, summed across all pots. */
function payoutsFrom(pots) {
    const out = Object.fromEntries(PLAYER_ORDER.map((id) => [id, 0]));
    pots.forEach((pot) => Object.entries(pot.shares).forEach(([id, amt]) => { out[id] += amt; }));
    return out;
}
const computePayouts = (players, contenderIds, board) => payoutsFrom(computePots(players, contenderIds, board));
/** One plain-English line per pot, e.g. "Side pot 700 (You, Doug): You". */
function describePot(pot, players, withAmount = true) {
    const names = (ids) => ids.map((id) => players[id].name).join(" & ");
    const amt = withAmount ? `${pot.amount} ` : "";
    if (pot.kind === "returned")
        return `${amt}${withAmount ? "r" : "R"}eturned to ${names(pot.winners)} (nobody matched it)`;
    const label = pot.kind === "main" ? "Main pot" : "Side pot";
    const who = pot.eligible.length > 1 ? ` between ${names(pot.eligible)}` : "";
    return `${label}${withAmount ? " " + pot.amount : ""}${who} → ${names(pot.winners)}${pot.winners.length > 1 ? " (split)" : ""}`;
}
/** Single place chips move at the end of a hand: everyone pays what they put in and collects what they won. */
function settleHand(state, contenderIds, headline) {
    const ranked = state.board.length >= 3 ? rankHands(state.players, contenderIds, state.board) : contenderIds.map((id) => ({ id }));
    const winnerId = ranked[0].id;
    const pots = computePots(state.players, contenderIds, state.board);
    const payouts = payoutsFrom(pots);
    const players = Object.fromEntries(PLAYER_ORDER.map((id) => {
        const p = state.players[id];
        return [id, { ...p, stack: p.stack - p.chipsInHand + payouts[id], chipsInHand: 0 }];
    }));
    const extras = pots.length > 1 ? pots.slice().reverse().map((pot) => describePot(pot, state.players)) : [];
    // full record at a showdown: every player's best hand, so any result can be checked card by card
    const record = contenderIds.length > 1 && state.board.length === 5
        ? ["Shared cards: " + state.board.map(cardStr).join(" "),
            ...ranked.slice().reverse().map((e) => `  ${state.players[e.id].name}: ${describeHand(state.players[e.id].hole, state.board)}`)]
        : [];
    const you = state.players.you;
    return finishHand({
        ...state,
        players,
        log: [...extras, headline(winnerId), ...record, ...state.log],
        netDelta: payouts.you - you.chipsInHand,
        youWon: winnerId === "you",
        lastHandResult: { ...captureHandResult(state.players, state.pot, winnerId, state.prevStacks), payouts, pots },
        showdown: { ...buildShowdown(state.players, contenderIds, state.board), pots: pots.length > 1 ? pots.map((pot) => ({ ...pot, text: describePot(pot, state.players, false) })) : null },
    });
}
/** Rank contenders' best 5-card hands, best first. Each entry: { id, name, hole, cards, category }. */
function rankHands(players, ids, board) {
    if (board.length < 3)
        return [];
    return ids
        .map((id) => {
        const { value, cards } = bestHand([...players[id].hole, ...board]);
        return { id, name: players[id].name, hole: players[id].hole, cards, value, category: CATEGORY_NAMES[value[0]] };
    })
        .sort((a, b) => compareHand(b.value, a.value));
}
/** Winner + next-best hand for the end-of-hand display. If no one else was in, compare with your folded hand. */
/** End-of-hand display: the winner plus a comparison hand.
    You won → compare with the next-best hand still in. You lost → compare with your own hand. */
function buildShowdown(players, contenderIds, board) {
    const you = players.you;
    if (board.length < 3)
        return { holeOnly: you.hole, youWon: contenderIds[0] === "you", winnerName: players[contenderIds[0]].name }; // ended before the flop
    const ranked = rankHands(players, contenderIds, board);
    const winner = ranked[0];
    const tied = ranked.filter((e) => compareHand(e.value, winner.value) === 0);
    const split = tied.length > 1;
    if (winner.id === "you" || (split && tied.some((e) => e.id === "you"))) {
        const other = split ? tied.find((e) => e.id !== "you") : ranked[1] || null;
        const mine = ranked.find((e) => e.id === "you");
        return { split, winner: { ...mine, name: "You" }, compare: other, compareTitle: split ? "Tied with" : "Next best" };
    }
    const yours = rankHands(players, ["you"], board)[0];
    const vs = compareHand(yours.value, winner.value);
    const verdict = !you.folded ? null
        : vs > 0 ? { tone: "bad", text: `You folded, but your hand would have beaten ${winner.name}'s — staying in would have won the pot.` }
            : vs === 0 ? { tone: "mid", text: `You folded, but your hand exactly matches ${winner.name}'s — staying in would have split the pot (a tie).` }
                : { tone: "good", text: `You folded, and ${winner.name}'s hand beats yours — folding saved you chips.` };
    return { split, winner, compare: { ...yours, name: you.folded ? "You (folded)" : "You" }, compareTitle: "Your hand", verdict };
}
function captureHandResult(players, pot, winnerId, prevStacks) {
    const contributions = Object.fromEntries(PLAYER_ORDER.map((id) => [id, players[id].chipsInHand]));
    return { pot, contributions, winnerId, prevStacks };
}
function finishHand(state) {
    const you = state.players.you;
    const updatedYou = { ...you, chipsInHand: 0 }; // stack already settled in settleHand
    const players = { ...state.players, you: updatedYou };
    const eliminated = markEliminated(players);
    const gameOverMessage = checkGameOver(eliminated);
    return {
        ...state,
        players: eliminated,
        stage: "resolved",
        advice: null,
        netChips: state.netChips + (state.netDelta || 0),
        handsWon: state.handsWon + (state.youWon ? 1 : 0),
        pendingGameOverMessage: gameOverMessage,
        lastHandResult: state.lastHandResult,
        showdown: state.showdown || null,
        lastShowdown: state.showdown || null, // kept through the next hand for the "Last hand" button
    };
}
function markEliminated(players) {
    const out = {};
    for (const id of PLAYER_ORDER)
        out[id] = players[id].stack <= 0 ? { ...players[id], eliminated: true } : players[id];
    return out;
}
function checkGameOver(players) {
    const remaining = activeIds(players);
    if (players.you.eliminated)
        return "You've lost all your chips — game over.";
    if (remaining.length < 2) {
        const winner = remaining[0];
        return winner ? `${players[winner].name} wins the game — everyone else is out of chips!` : "Game over.";
    }
    return null;
}
/* =========================================================================
   6. REDUCER
   ========================================================================= */
function reducer(state, action) {
    switch (action.type) {
        case "DEAL_HAND": {
            const rules = { fullRounds: state.settings.fullRounds, variedBots: state.settings.variedBots, bluffing: state.settings.bluffing };
            const dealt = dealHand({ ...state, handRules: rules });
            return { ...(rules.fullRounds ? startHandFull(dealt) : dealt), explainerOpen: false };
        }
        case "SET_SETTINGS": return { ...state, settings: { ...state.settings, ...action.patch } };
        case "PLAYER_ACTION": {
            const next = (state.handRules.fullRounds ? applyYourActionFull : applyYourAction)(state, action.action, action.raiseBy);
            const keepOpen = state.explainerOpen && next.stage === "betting";
            return { ...next, explainer: keepOpen ? buildExplainer(next) : null, explainerOpen: keepOpen };
        }
        case "EXPLAIN": return { ...state, explainer: buildExplainer(state), explainerOpen: true };
        case "HIDE_EXPLAIN": return { ...state, explainer: null, explainerOpen: false };
        case "CONTINUE": return state.pendingGameOverMessage
            ? { ...state, stage: "gameover", gameOverMessage: state.pendingGameOverMessage, pendingGameOverMessage: null }
            : state;
        case "NEW_GAME": return { ...initialState(), settings: state.settings };
        default: return state;
    }
}
/* ---- board dangers: what opponents could have, judged only from the shared cards ---- */
const RANK_LABEL = { 1: "A", 11: "J", 12: "Q", 13: "K", 14: "A" };
const rankLabel = (v) => RANK_LABEL[v] || String(v);
const SUIT_NAME = { "♠": "spades", "♥": "hearts", "♦": "diamonds", "♣": "clubs" };
/** Returns warnings, most serious first: { level: "danger" | "watch", short, text, beatsYou }. */
function boardThreats(board, hole) {
    if (board.length < 3)
        return [];
    const yours = hole.length ? bestHand([...hole, ...board]).value[0] : -1;
    const yourName = yours >= 0 ? CATEGORY_NAMES[yours] : "";
    const out = [];
    const vsYou = (cat) => yours >= 0 && yours < cat;
    // flush: 3+ of one suit on the board means two of that suit in someone's hand makes a flush
    for (const suit of SUITS) {
        const n = board.filter((c) => c.s === suit).length;
        const mine = hole.filter((c) => c.s === suit);
        if (n >= 3) {
            const need = n >= 5 ? "Every player has this flush — highest card of the suit wins" : n === 4 ? `Anyone holding just one ${suit} has a flush` : `Anyone holding two ${suit} has a flush`;
            const youHaveIt = n + mine.length >= 5;
            const nut = mine.some((c) => c.r === "A");
            const note = youHaveIt ? (nut ? " You have the best possible flush (ace)." : " You have a flush too, but a higher one could beat you.") : vsYou(5) ? ` That beats your ${yourName.toLowerCase()}.` : "";
            out.push({ level: youHaveIt ? "good" : "danger", short: youHaveIt ? `You have a flush ${suit}` : `Flush possible ${suit}`, text: `${n} ${SUIT_NAME[suit]} on the board. ${need}.${note}`, beatsYou: !youHaveIt && vsYou(5) });
        }
        else if (n === 2 && board.length < 5) {
            out.push({ level: "watch", short: `Flush draw ${suit}`, text: `Two ${SUIT_NAME[suit]} on the board. Another ${suit} would give anyone holding two ${SUIT_NAME[suit]} a flush.`, beatsYou: false });
        }
    }
    // straight: any 5-rank window with 3+ ranks on the board (ace counts high and low)
    const ranks = new Set(board.flatMap((c) => (c.r === "A" ? [14, 1] : [RANK_VAL[c.r]])));
    const needs = [];
    let boardStraight = false;
    for (let lo = 10; lo >= 1; lo--) {
        const win = [4, 3, 2, 1, 0].map((k) => lo + k);
        const missing = win.filter((v) => !ranks.has(v));
        if (missing.length === 0)
            boardStraight = true;
        else if (missing.length <= 2)
            needs.push(missing.map(rankLabel).join("-"));
    }
    const uniqNeeds = [...new Set(needs)];
    if (boardStraight || uniqNeeds.length) {
        const yourStraight = yours === 4;
        const singles = uniqNeeds.filter((n) => !n.includes("-"));
        const doubles = uniqNeeds.filter((n) => n.includes("-"));
        const orList = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} or ${xs[xs.length - 1]}` : xs[0]);
        const how = singles.length
            ? `Four cards close in rank — anyone holding a ${orList(singles)} has a straight.`
            : `Cards close in rank. Holding ${orList(doubles.slice(0, 3))}${doubles.length > 3 ? " (and others)" : ""} makes a straight.`;
        const note = yourStraight ? " You have a straight — make sure a higher one isn't possible." : vsYou(4) ? ` That beats your ${yourName.toLowerCase()}.` : "";
        out.push({ level: yourStraight ? "good" : "danger", short: yourStraight ? "You have a straight" : "Straight possible",
            text: (boardStraight ? "The board itself is a straight — everyone has at least that." : how) + note,
            beatsYou: !yourStraight && vsYou(4) });
    }
    // paired board: full house / four of a kind become possible
    const counts = {};
    board.forEach((c) => (counts[c.r] = (counts[c.r] || 0) + 1));
    const pairs = Object.entries(counts).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || RANK_VAL[b[0]] - RANK_VAL[a[0]]);
    if (pairs.length) {
        const [r, n] = pairs[0];
        const lbl = r === "T" ? "10" : r;
        const text = n >= 3 ? `Three ${lbl}s on the board. One more ${lbl} is four of a kind; any pair makes a full house.`
            : `Pair of ${lbl}s on the board. Anyone holding a ${lbl} has three of a kind, and a full house is possible.`;
        const sharedPairOnly = yours === 1 && !hole.some((c) => c.r === r);
        const extra = sharedPairOnly ? " That pair is on the board, so every player has it — on its own it's worth little, and your other cards decide."
            : yours >= 0 && yours < 6 ? ` Your ${yourName.toLowerCase()} could be beaten by a full house.` : "";
        out.push({ level: "danger", short: n >= 3 ? `Trips on board (${lbl})` : `Paired board (${lbl})`, text: text + extra, beatsYou: false });
    }
    const order = { danger: 0, good: 1, watch: 2 };
    return out.sort((a, b) => order[a.level] - order[b.level]);
}
function qualitativeStrength(eq) {
    if (eq >= 65)
        return "high";
    if (eq >= 45)
        return "medium";
    if (eq >= 30)
        return "low";
    return "very low";
}
function buildExplainer(state) {
    const { advice, board, players, raisersThisStreet } = state;
    if (!advice)
        return null;
    const hole = players.you.hole;
    const isPreflop = board.length === 0;
    const handLabel = isPreflop ? `${preflopTier(hole).tier} starting hand` : CATEGORY_NAMES[bestHand([...hole, ...board]).value[0]];
    const aggression = raisersThisStreet && raisersThisStreet.length > 0;
    let strength = qualitativeStrength(advice.eq);
    if (aggression && strength === "high")
        strength = "medium";
    else if (aggression && strength === "medium")
        strength = "low";
    const lines = [`Hand quality: ${strength} (${handLabel})`];
    if (aggression)
        lines.push(`${raisersThisStreet.join(" and ")} raised this street — downgrading your read, a raise usually means real strength.`);
    if (advice.callAmt > 0) {
        const priceWord = advice.eq >= advice.potOdds ? "reasonable" : "too steep";
        lines.push(`Price to call: ${priceWord} for a ${strength}-quality hand.`);
    }
    const action = strength === "high" ? "Bet or raise"
        : strength === "medium" ? (advice.callAmt === 0 ? "Check" : advice.eq < advice.potOdds ? "Fold" : "Call, don't raise")
            : strength === "low" ? (advice.callAmt === 0 ? "Check, it's free" : "Fold — only continue if free")
                : (advice.callAmt === 0 ? "Check, it's free" : "Fold");
    const danger = boardThreats(board, hole).find((t) => t.beatsYou);
    if (danger)
        lines.push(`${danger.short} on the board — it would beat your hand, so be careful with big bets.`);
    lines.push(`Do: ${action}`);
    lines.push(`Why: ${strength === "high" ? "you're very likely ahead of what opponents are holding — build the pot while you have the edge."
        : strength === "medium" ? "you're roughly competitive but not clearly ahead — avoid putting in extra chips chasing it."
            : strength === "low" ? "you're behind more often than not — only worth seeing another card if it costs you nothing."
                : "you're very likely behind — continuing loses chips over time."}`);
    return lines;
}
/* =========================================================================
   7. UI COMPONENTS
   ========================================================================= */
const COLORS = { bg: "#0a2921aa", border: "#d4af7a33", gold: "#d4af7a", panel: "#0a2921aa" };
function CardView({ card }) {
    return (React.createElement("div", { style: { width: 40, height: 56, background: "#f2e9d8", borderRadius: 5, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: isRed(card.s) ? "#a33" : "#1a1a1a", fontWeight: "bold", fontSize: 15, boxShadow: "0 2px 4px rgba(0,0,0,.4)" } },
        React.createElement("div", null, card.r),
        React.createElement("div", { style: { fontSize: 18, marginTop: -4 } }, card.s)));
}
function BigButton({ onClick, label, sub, color, dark, tall }) {
    return (React.createElement("button", { onClick: onClick, style: { background: color, color: dark ? "#0a2921" : "#f2e9d8", border: "none", padding: "16px 8px", minHeight: tall ? 84 : 64, borderRadius: 12, cursor: "pointer", fontFamily: "inherit", fontSize: tall ? 22 : 18, fontWeight: "bold", touchAction: "manipulation", width: "100%" } },
        label,
        sub && React.createElement("div", { style: { fontSize: 12, fontWeight: "normal", opacity: .8, marginTop: 3 } }, sub)));
}
/** One player's hand at showdown: best 5 cards (hole cards outlined gold). */
/** Big +/− chips badge for one player's result this hand. */
function NetBadge({ net }) {
    if (net === null || net === undefined)
        return null;
    const color = net > 0 ? GREEN : net < 0 ? RED : "#f2e9d8";
    return (React.createElement("div", { style: { flexShrink: 0, textAlign: "right", padding: "4px 10px", borderRadius: 10, background: `${color}22`, border: `1px solid ${color}88` } },
        React.createElement("div", { style: { fontSize: 20, fontWeight: "bold", color, lineHeight: 1.1 } },
            net > 0 ? "+" : net < 0 ? "−" : "",
            Math.abs(net)),
        React.createElement("div", { style: { fontSize: 10, opacity: .7 } }, net > 0 ? "chips won" : net < 0 ? "chips lost" : "even")));
}
function ShowdownHand({ title, entry, highlight, net }) {
    const holeSet = new Set(entry.hole.map(cardStr));
    return (React.createElement("div", { style: { padding: 12, borderRadius: 8, border: `1px solid ${highlight ? "#d4af7a" : "#d4af7a33"}`, background: highlight ? "#d4af7a1a" : "transparent" } },
        React.createElement("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 8 } },
            React.createElement("div", { style: { fontSize: 13 } },
                React.createElement("span", { style: { opacity: .65 } },
                    title,
                    ": "),
                React.createElement("strong", { style: { color: highlight ? "#d4af7a" : "inherit" } }, entry.name),
                " \u2014 ",
                entry.category),
            React.createElement(NetBadge, { net: net })),
        React.createElement("div", { style: { fontSize: 11, letterSpacing: 1, opacity: .6, marginBottom: 4 } }, "PRE-FLOP CARDS"),
        React.createElement("div", { style: { display: "flex", gap: 6, marginBottom: 10 } }, entry.hole.map((c, i) => (React.createElement("div", { key: i, style: { borderRadius: 7, outline: "3px solid #d4af7a", outlineOffset: 1 } },
            React.createElement(CardView, { card: c }))))),
        React.createElement("div", { style: { fontSize: 11, letterSpacing: 1, opacity: .6, marginBottom: 4 } }, "BEST 5-CARD HAND"),
        React.createElement("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" } }, orderForDisplay(entry.cards).map((c, i) => (React.createElement("div", { key: i, style: { borderRadius: 7, outline: holeSet.has(cardStr(c)) ? "3px solid #d4af7a" : "none", outlineOffset: 1 } },
            React.createElement(CardView, { card: c }))))),
        React.createElement("div", { style: { fontSize: 11, opacity: .55, marginTop: 6 } }, "Gold outline = one of their pre-flop cards")));
}
/** Shown when the chips split into more than one pot (someone was all-in for less). */
function PotBreakdown({ pots }) {
    const color = { main: COLORS.gold, side: "#7fa8c9", returned: "#f2e9d899" };
    return (React.createElement("div", { style: { padding: 12, borderRadius: 8, border: "1px solid #7fa8c955", background: "#7fa8c914" } },
        React.createElement("div", { style: { fontSize: 13, marginBottom: 8, lineHeight: 1.4 } },
            "Someone was ",
            React.createElement("strong", null, "all-in"),
            " for less, so the chips were split into separate pots. Each player can only win as much from each opponent as they put in themselves."),
        pots.map((pot, i) => (React.createElement("div", { key: i, style: { display: "flex", gap: 10, alignItems: "center", padding: "6px 0", borderTop: i ? "1px solid #f2e9d81a" : "none" } },
            React.createElement("span", { style: { minWidth: 64, fontSize: 18, fontWeight: "bold", color: color[pot.kind] } }, pot.amount),
            React.createElement("span", { style: { fontSize: 14 } }, pot.text))))));
}
/** After you fold: what would have happened if you'd stayed in to the showdown. */
function VerdictBanner({ verdict }) {
    const color = { good: GREEN, mid: COLORS.gold, bad: RED }[verdict.tone];
    return (React.createElement("div", { style: { padding: "10px 12px", borderRadius: 8, background: `${color}22`, border: `1px solid ${color}`, fontSize: 14, lineHeight: 1.4 } },
        React.createElement("strong", { style: { color } }, verdict.tone === "good" ? "Good fold. " : verdict.tone === "mid" ? "Would have tied. " : "Folded a winner. "),
        verdict.text,
        React.createElement("div", { style: { fontSize: 11, opacity: .6, marginTop: 3 } }, "Based on the final cards; the betting might have gone differently if you'd stayed in.")));
}
function ShowdownPanel({ showdown, result }) {
    const net = (id) => (result && result.payouts ? result.payouts[id] - result.contributions[id] : null);
    if (!showdown)
        return null;
    return (React.createElement(Panel, { title: "Hand result" },
        React.createElement("div", { style: { display: "flex", flexDirection: "column", gap: 10 } }, showdown.holeOnly ? (React.createElement("div", null,
            React.createElement("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 8 } },
                React.createElement("div", { style: { fontSize: 13 } },
                    showdown.youWon ? "You won before the flop — everyone else folded." : `${showdown.winnerName || "Another player"} won before the flop.`,
                    " Your hand:"),
                React.createElement(NetBadge, { net: net("you") })),
            React.createElement("div", { style: { display: "flex", gap: 6 } }, showdown.holeOnly.map((c, i) => React.createElement(CardView, { key: i, card: c }))))) : (React.createElement(React.Fragment, null,
            showdown.pots && React.createElement(PotBreakdown, { pots: showdown.pots }),
            showdown.split && React.createElement("div", { style: { padding: "10px 12px", borderRadius: 8, background: "#d4af7a22", border: `1px solid ${COLORS.gold}`, fontSize: 15 } },
                React.createElement("strong", { style: { color: COLORS.gold } }, "Split pot \u2014 a tie."),
                " The best hands are exactly equal, so the pot is shared."),
            showdown.verdict && React.createElement(VerdictBanner, { verdict: showdown.verdict }),
            React.createElement(ShowdownHand, { title: showdown.split ? "Tied" : showdown.pots ? "Best hand (main pot)" : "Winner", entry: showdown.winner, highlight: true, net: net(showdown.winner.id) }),
            showdown.compare
                ? React.createElement(ShowdownHand, { title: showdown.compareTitle, entry: showdown.compare, net: net(showdown.compare.id) })
                : React.createElement("div", { style: { fontSize: 12, opacity: .6 } }, "Opponents folded \u2014 their cards stay hidden."))))));
}
function Panel({ title, children }) {
    return (React.createElement("div", { style: { background: COLORS.panel, border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: 16 } },
        React.createElement("div", { style: { fontSize: 12, opacity: .6, marginBottom: 10, letterSpacing: 1, textTransform: "uppercase" } }, title),
        children));
}
const TOTAL_CHIPS = STARTING_STACK * PLAYER_ORDER.length;
const GREEN = "#6fbf73", RED = "#e07a6a";
/** Visual scoreboard: rank badge, stack bar (share of all chips), change from last hand, and the working. */
function Scoreboard({ players, lastHandResult, title = "Scoreboard" }) {
    const prevStacks = lastHandResult ? lastHandResult.prevStacks : null;
    const winParts = (id) => {
        const pots = lastHandResult.pots;
        if (!pots || pots.length < 2)
            return ` + ${wonBy(id)} won`;
        const label = { main: "main pot", side: "side pot", returned: "returned" };
        return pots.filter((pot) => pot.shares[id]).map((pot) => ` + ${pot.shares[id]} ${label[pot.kind]}`).join("");
    };
    const wonBy = (id) => (lastHandResult.payouts ? lastHandResult.payouts[id] : lastHandResult.winnerId === id ? lastHandResult.pot : 0);
    const afterHand = (p) => {
        if (!lastHandResult)
            return p.stack;
        const put = lastHandResult.contributions[p.id];
        return prevStacks[p.id] - put + wonBy(p.id);
    };
    const ranked = PLAYER_ORDER.map((id) => ({ ...players[id], stack: afterHand(players[id]) })).sort((a, b) => b.stack - a.stack);
    const total = ranked.reduce((sum, p) => sum + p.stack, 0);
    return (React.createElement(Panel, { title: title },
        React.createElement("div", { style: { display: "flex", flexDirection: "column", gap: 14 } },
            ranked.map((p, i) => {
                const prev = prevStacks ? prevStacks[p.id] : null;
                const delta = prev !== null ? p.stack - prev : 0;
                const put = lastHandResult ? lastHandResult.contributions[p.id] : 0;
                const won = lastHandResult && lastHandResult.winnerId === p.id;
                const isYou = p.id === "you";
                return (React.createElement("div", { key: p.id, style: { opacity: p.eliminated ? .4 : 1 } },
                    React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10 } },
                        React.createElement("div", { style: { width: 30, height: 30, borderRadius: 15, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "bold", fontSize: 14, background: i === 0 ? COLORS.gold : "#f2e9d822", color: i === 0 ? "#0a2921" : "#f2e9d8" } }, i + 1),
                        React.createElement("div", { style: { flex: 1, fontSize: 16, fontWeight: isYou ? "bold" : "normal", color: isYou ? COLORS.gold : "inherit" } },
                            p.name,
                            won ? " 🏆" : "",
                            p.eliminated ? " — out" : ""),
                        prev !== null && delta !== 0 && (React.createElement("span", { style: { fontSize: 13, fontWeight: "bold", padding: "3px 8px", borderRadius: 10, background: delta > 0 ? "#6fbf7333" : "#e07a6a33", color: delta > 0 ? GREEN : RED } },
                            delta > 0 ? "+" : "",
                            delta)),
                        React.createElement("div", { style: { fontSize: 20, fontWeight: "bold", minWidth: 52, textAlign: "right" } }, p.stack)),
                    React.createElement("div", { style: { height: 8, borderRadius: 4, background: "#f2e9d814", margin: "6px 0 4px 40px", overflow: "hidden" } },
                        React.createElement("div", { style: { height: "100%", width: `${(p.stack / TOTAL_CHIPS) * 100}%`, background: isYou ? COLORS.gold : "#7fa8c9", borderRadius: 4 } })),
                    prev !== null && (React.createElement("div", { style: { fontSize: 12, opacity: .6, marginLeft: 40 } }, wonBy(p.id) > 0 ? `${prev} − ${put} put in${winParts(p.id)} = ${p.stack}`
                        : put > 0 ? `${prev} − ${put} put in = ${p.stack}` : "no change"))));
            }),
            React.createElement("div", { style: { fontSize: 12, opacity: .55, textAlign: "right" } },
                "Total chips in play: ",
                total,
                " of ",
                TOTAL_CHIPS))));
}
/** Full-screen scoreboard you can open any time, then return to the game. */
function ScoresOverlay(props) {
    return (React.createElement("div", { style: { position: "fixed", inset: 0, zIndex: 50, overflowY: "auto", background: "radial-gradient(ellipse at center, #0f3d2e 0%, #0a2921 60%, #071a15 100%)", padding: "20px 12px" } },
        React.createElement("div", { style: { maxWidth: 640, margin: "0 auto", display: "flex", flexDirection: "column", gap: 16 } },
            React.createElement(Scoreboard, { ...props, title: "Scores after last hand" }),
            React.createElement(BigButton, { onClick: props.onClose, label: "Back to game", color: COLORS.gold, dark: true, tall: true }))));
}
/** Round poker-chip badge, e.g. SB 25 / BB 50 / D. */
function ChipBadge({ text, color, size = 34, ink = "#fff" }) {
    return (React.createElement("span", { style: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: size, height: size, borderRadius: size / 2, background: color, color: ink, fontSize: size * 0.32, fontWeight: "bold", border: "3px dashed #ffffffaa", boxShadow: "0 2px 4px rgba(0,0,0,.4)", lineHeight: 1.05, textAlign: "center", flexShrink: 0 } }, text));
}
const BLIND_STYLE = { sb: { label: "SB", amount: SMALL_BLIND, color: "#3a6fb0" }, bb: { label: "BB", amount: BIG_BLIND, color: "#b04a3a" } };
function positionsFor(id, blinds) {
    if (!blinds)
        return [];
    const out = [];
    if (blinds.dealerId === id)
        out.push(React.createElement(ChipBadge, { key: "d", text: "D", color: "#d4af7a", ink: "#0a2921", size: 30 }));
    if (blinds.sbId === id)
        out.push(React.createElement(ChipBadge, { key: "sb", text: React.createElement(React.Fragment, null,
                "SB",
                React.createElement("br", null),
                "25"), color: BLIND_STYLE.sb.color, size: 34 }));
    if (blinds.bbId === id)
        out.push(React.createElement(ChipBadge, { key: "bb", text: React.createElement(React.Fragment, null,
                "BB",
                React.createElement("br", null),
                "50"), color: BLIND_STYLE.bb.color, size: 34 }));
    return out;
}
/** Two-option switch, e.g. Players | Log. */
function Segmented({ options, value, onChange }) {
    return (React.createElement("div", { style: { display: "flex", gap: 4, padding: 4, borderRadius: 12, border: "2px solid #f2e9d844", minHeight: 52, boxSizing: "border-box" } }, options.map((o) => {
        const on = value === o.value;
        return (React.createElement("button", { key: o.value, onClick: () => onChange(o.value), style: { flex: 1, borderRadius: 8, border: on ? "1px solid #d4af7a88" : "1px solid transparent", fontFamily: "inherit", fontSize: 15, fontWeight: on ? "bold" : "normal", cursor: "pointer", touchAction: "manipulation", background: on ? "#d4af7a22" : "transparent", color: on ? COLORS.gold : "#f2e9d899" } }, o.label));
    })));
}
function LogPanel({ log }) {
    return (React.createElement(Panel, { title: "Hand log" },
        React.createElement("div", { style: { fontSize: 13, lineHeight: 1.8, opacity: .85, display: "flex", flexDirection: "column", gap: 4 } }, log.length ? log.map((l, i) => React.createElement("div", { key: i }, l)) : React.createElement("div", { style: { opacity: .5 } }, "No hands played yet."))));
}
const TIER_COLORS = { Premium: "#d4af7a", Good: "#6fbf73", Marginal: "#d99a4e", Weak: "#b0544a" };
/** Right column: the four pre-flop tiers as coloured blocks, yours enlarged. */
function TierLadder({ currentTier }) {
    return (React.createElement("div", { style: { display: "flex", flexDirection: "column", gap: 6 } },
        React.createElement("div", { style: { fontSize: 11, letterSpacing: 1, opacity: .6 } }, "START TIERS"),
        TIERS.map((row) => {
            const mine = row.tier === currentTier;
            const c = TIER_COLORS[row.tier];
            return (React.createElement("div", { key: row.tier, style: { borderRadius: 8, padding: mine ? "9px 8px" : "6px 8px", background: mine ? c : `${c}26`, border: `2px solid ${mine ? "#f2e9d8" : c + "66"}`, color: mine && (row.tier === "Premium" || row.tier === "Good") ? "#0a2921" : "#f2e9d8", boxShadow: mine ? "0 0 12px " + c : "none" } },
                React.createElement("div", { style: { display: "flex", justifyContent: "space-between", gap: 4, fontWeight: "bold", fontSize: 13, whiteSpace: "nowrap" } },
                    React.createElement("span", null, row.tier),
                    React.createElement("span", null, row.pct)),
                React.createElement("div", { style: { fontSize: 10, opacity: mine ? .9 : .6 } },
                    mine ? "YOUR HAND · " : "",
                    row.examples)));
        })));
}
/** Left column: the advice, action first and large. */
function AdviceColumn({ lines }) {
    if (!lines)
        return (React.createElement("div", { style: { fontSize: 14, opacity: .65, lineHeight: 1.5 } },
            "Tap ",
            React.createElement("strong", null, "Explain"),
            " for advice on this hand. It updates after each of your moves."));
    const find = (prefix) => lines.find((l) => l.startsWith(prefix));
    const strip = (l, prefix) => (l ? l.slice(prefix.length).trim() : null);
    const doLine = strip(find("Do:"), "Do:");
    const quality = strip(find("Hand quality:"), "Hand quality:");
    const price = strip(find("Price to call:"), "Price to call:");
    const why = strip(find("Why:"), "Why:");
    const raise = lines.find((l) => l.includes("raised this street"));
    const danger = lines.find((l) => l.includes("it would beat your hand"));
    const level = quality ? quality.split(" ")[0] : "";
    const qColor = level === "high" ? GREEN : level === "medium" ? "#d99a4e" : RED;
    return (React.createElement("div", { style: { display: "flex", flexDirection: "column", gap: 10 } },
        React.createElement("div", null,
            React.createElement("div", { style: { fontSize: 11, letterSpacing: 1, opacity: .6 } }, "DO THIS"),
            React.createElement("div", { style: { fontSize: 20, fontWeight: "bold", color: COLORS.gold, lineHeight: 1.15 } }, doLine)),
        React.createElement("div", null,
            React.createElement("div", { style: { fontSize: 11, letterSpacing: 1, opacity: .6 } }, "HAND QUALITY"),
            React.createElement("div", { style: { fontSize: 15, fontWeight: "bold", color: qColor, textTransform: "capitalize" } }, quality)),
        price && React.createElement("div", { style: { fontSize: 13 } },
            React.createElement("span", { style: { opacity: .6 } }, "Price: "),
            price),
        raise && React.createElement("div", { style: { fontSize: 13, color: RED } },
            "\u26A0 ",
            raise),
        danger && React.createElement("div", { style: { fontSize: 13, color: RED } },
            "\u26A0 ",
            danger),
        why && React.createElement("div", { style: { fontSize: 13, opacity: .85, lineHeight: 1.45 } }, why)));
}
/* ---- compact in-play layout (fits board, buttons and all players on one phone screen) ---- */
/** Board on the left, your two cards on the right, one row. */
const THREAT_COLOR = { danger: "#e07a6a", watch: "#d99a4e", good: "#6fbf73" };
const THREAT_ICON = { danger: "⚠\uFE0E", watch: "⚠\uFE0E", good: "✓" };
/** Short warning chips shown right under the shared cards. */
function ThreatStrip({ threats }) {
    if (!threats.length)
        return null;
    return (React.createElement("div", { style: { display: "flex", flexWrap: "wrap", gap: 6, margin: "-2px 0 10px" } }, threats.map((t) => (React.createElement("span", { key: t.short, style: { fontSize: 13, fontWeight: "bold", padding: "4px 9px", borderRadius: 12, background: `${THREAT_COLOR[t.level]}2e`, color: THREAT_COLOR[t.level], border: `1px solid ${THREAT_COLOR[t.level]}77` } },
        THREAT_ICON[t.level],
        " ",
        t.short)))));
}
function TableRow({ board, hole, street, threats = [] }) {
    const label = (t) => React.createElement("div", { style: { fontSize: 10, letterSpacing: 1.2, opacity: .6, marginBottom: 4, textTransform: "uppercase" } }, t);
    return (React.createElement("div", { style: { marginBottom: 10 } },
        label(`Shared cards · ${street}`),
        React.createElement("div", { style: { display: "flex", gap: 5, minHeight: 56, alignItems: "center", marginBottom: 8 } }, board.length ? board.map((c, i) => React.createElement(CardView, { key: i, card: c })) : React.createElement("span", { style: { opacity: .4, fontSize: 13 } }, "no shared cards yet")),
        React.createElement(ThreatStrip, { threats: threats }),
        label("Your hand"),
        React.createElement("div", { style: { display: "flex", gap: 5 } }, hole.map((c, i) => React.createElement(CardView, { key: i, card: c })))));
}
/** One strip: pot (chips + number + players in), your blind chip if posted, your In / Left. */
function PotStrip({ pot, playersIn, playersTotal, blinds, putIn, stack }) {
    const chips = Math.min(6, Math.max(1, Math.round(pot / 50)));
    const blindKind = blinds && (blinds.bbId === "you" ? "bb" : blinds.sbId === "you" ? "sb" : null);
    const left = Math.max(0, stack - putIn);
    const pct = stack > 0 ? (putIn / stack) * 100 : 0;
    return (React.createElement("div", { style: { padding: "8px 10px", borderRadius: 10, background: "#00000033", border: `1px solid ${COLORS.border}`, marginBottom: 10 } },
        React.createElement("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 } },
            React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
                React.createElement("div", { style: { position: "relative", width: 30, height: 12 + chips * 4 } }, Array.from({ length: chips }, (_, i) => (React.createElement("div", { key: i, style: { position: "absolute", bottom: i * 4, width: 30, height: 10, borderRadius: "50%", background: i % 2 ? "#b04a3a" : COLORS.gold, border: "2px solid #0a2921" } })))),
                React.createElement("div", null,
                    React.createElement("div", { style: { fontSize: 10, letterSpacing: 1.2, opacity: .6 } }, "POT"),
                    React.createElement("div", { style: { fontSize: 24, fontWeight: "bold", color: COLORS.gold, lineHeight: 1 } }, pot),
                    React.createElement("div", { style: { fontSize: 11, opacity: .75, marginTop: 2 } },
                        playersIn,
                        " of ",
                        playersTotal,
                        " in"))),
            blindKind && (React.createElement("div", { style: { textAlign: "center" } },
                React.createElement(ChipBadge, { text: React.createElement(React.Fragment, null,
                        BLIND_STYLE[blindKind].label,
                        React.createElement("br", null),
                        BLIND_STYLE[blindKind].amount), color: BLIND_STYLE[blindKind].color, size: 42 }),
                React.createElement("div", { style: { fontSize: 10, marginTop: 2, color: "#f2e9d8cc" } }, "you posted"))),
            React.createElement("div", { style: { display: "flex", gap: 12, textAlign: "right" } },
                React.createElement("div", null,
                    React.createElement("div", { style: { fontSize: 10, letterSpacing: 1.2, opacity: .6 } }, "YOU IN"),
                    React.createElement("div", { style: { fontSize: 22, fontWeight: "bold", color: COLORS.gold, lineHeight: 1.05 } }, putIn)),
                React.createElement("div", null,
                    React.createElement("div", { style: { fontSize: 10, letterSpacing: 1.2, opacity: .6 } }, "LEFT"),
                    React.createElement("div", { style: { fontSize: 22, fontWeight: "bold", color: GREEN, lineHeight: 1.05 } }, left)))),
        React.createElement("div", { style: { height: 6, borderRadius: 3, overflow: "hidden", display: "flex", marginTop: 8 } },
            React.createElement("div", { style: { width: `${pct}%`, background: COLORS.gold } }),
            React.createElement("div", { style: { flex: 1, background: GREEN } }))));
}
function ActButton({ onClick, label, sub, color }) {
    return (React.createElement("button", { onClick: onClick, style: { background: color, color: "#f2e9d8", border: "none", minHeight: 54, padding: "6px 4px", borderRadius: 10, fontFamily: "inherit", fontSize: 17, fontWeight: "bold", cursor: "pointer", touchAction: "manipulation", width: "100%" } },
        label,
        sub && React.createElement("div", { style: { fontSize: 11, fontWeight: "normal", opacity: .8 } }, sub)));
}
/** Shorter player tiles: name, position chips, status, last action, big In / Left. */
function PlayerGrid({ players, blinds, stage, showStyles }) {
    const statusOf = (p) => {
        if (p.eliminated)
            return { text: "Out", color: "#f2e9d855" };
        if (p.folded)
            return { text: "Folded", color: RED };
        if (stage === "betting" && p.stack - p.chipsInHand <= 0)
            return { text: "All-in", color: COLORS.gold };
        return { text: stage === "betting" ? "In" : "To the end", color: GREEN };
    };
    return (React.createElement("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 } }, PLAYER_ORDER.map((id) => {
        const p = players[id], st = statusOf(p), isYou = id === "you";
        const putIn = stage === "betting" ? p.chipsInHand : 0;
        const left = Math.max(0, p.stack - putIn);
        const pct = p.stack > 0 ? (putIn / p.stack) * 100 : 0;
        const action = p.lastAction && !["Folded", "Out"].includes(p.lastAction) ? p.lastAction : "";
        return (React.createElement("div", { key: id, style: { padding: "7px 9px", borderRadius: 10, border: `2px solid ${isYou ? COLORS.gold : st.color === GREEN ? "#6fbf7355" : "#f2e9d822"}`, background: p.folded || p.eliminated ? "#00000033" : "#f2e9d80a", opacity: p.eliminated ? .45 : 1 } },
            React.createElement("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", height: 36, overflow: "visible" } },
                React.createElement("div", { style: { lineHeight: 1.1 } },
                    React.createElement("strong", { style: { fontSize: 15, color: isYou ? COLORS.gold : "inherit" } }, p.name),
                    showStyles && STYLES[id] && React.createElement("span", { style: { fontSize: 11, opacity: .6 } },
                        " \u00B7 ",
                        STYLES[id].label),
                    React.createElement("div", { style: { fontSize: 12, fontWeight: "bold", color: st.color } },
                        "\u25CF ",
                        st.text)),
                React.createElement("span", { style: { display: "flex", gap: 3 } }, !p.eliminated && positionsFor(id, blinds))),
            React.createElement("div", { style: { fontSize: 11, opacity: .8, height: 15, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, action),
            React.createElement("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline" } },
                React.createElement("span", null,
                    React.createElement("span", { style: { fontSize: 10, opacity: .6 } }, "IN "),
                    React.createElement("strong", { style: { fontSize: 21, color: COLORS.gold } }, putIn)),
                React.createElement("span", null,
                    React.createElement("span", { style: { fontSize: 10, opacity: .6 } }, "LEFT "),
                    React.createElement("strong", { style: { fontSize: 21, color: GREEN } }, left))),
            React.createElement("div", { style: { height: 5, borderRadius: 3, overflow: "hidden", display: "flex", marginTop: 3, background: "#f2e9d814" } },
                React.createElement("div", { style: { width: `${pct}%`, background: COLORS.gold } }),
                React.createElement("div", { style: { flex: 1, background: p.stack > 0 ? GREEN : "transparent" } }))));
    })));
}
/** Coaching area: Explain button lives here; advice + tiers appear only when asked. */
function ThreatDetails({ threats, hasBoard }) {
    if (!hasBoard)
        return null;
    return (React.createElement("div", { style: { marginBottom: 12 } },
        React.createElement("div", { style: { fontSize: 11, letterSpacing: 1.2, opacity: .6, marginBottom: 6 } },
            "WHAT OPPONENTS COULD HAVE ",
            React.createElement("span", { style: { opacity: .8 } }, "(from the shared cards)")),
        threats.length === 0
            ? React.createElement("div", { style: { fontSize: 13, opacity: .8 } }, "\u2713 No flush or straight possible, and the board isn't paired.")
            : threats.map((t) => (React.createElement("div", { key: t.short, style: { fontSize: 13, lineHeight: 1.4, padding: "6px 0", borderTop: "1px solid #f2e9d812" } },
                React.createElement("strong", { style: { color: THREAT_COLOR[t.level] } },
                    THREAT_ICON[t.level],
                    " ",
                    t.short),
                t.beatsYou && React.createElement("span", { style: { fontSize: 11, marginLeft: 6, padding: "1px 6px", borderRadius: 8, background: "#e07a6a", color: "#0a2921", fontWeight: "bold" } }, "BEATS YOU"),
                React.createElement("div", { style: { opacity: .85 } }, t.text))))));
}
function CoachingArea({ lines, open, currentTier, onExplain, onHide, threats = [], hasBoard }) {
    return (React.createElement("div", { style: { padding: 12, borderRadius: 12, background: "#3a2a5a33", border: "1px solid #9a7ad455" } },
        React.createElement(ThreatDetails, { threats: threats, hasBoard: hasBoard }),
        React.createElement("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 } },
            React.createElement("div", { style: { fontSize: 12, letterSpacing: 1.2, opacity: .7 } }, "COACHING"),
            React.createElement("button", { onClick: open ? onHide : onExplain, style: { minHeight: 46, padding: "0 20px", borderRadius: 10, border: "none", background: open ? "transparent" : "#5a4a7a", outline: open ? "1px solid #9a7ad4" : "none", color: "#f2e9d8", fontFamily: "inherit", fontSize: 16, fontWeight: "bold", cursor: "pointer", touchAction: "manipulation" } }, open ? "Hide" : "Explain")),
        open && lines && (React.createElement("div", { style: { display: "grid", gridTemplateColumns: "1fr 138px", gap: 12, marginTop: 12 } },
            React.createElement(AdviceColumn, { lines: lines }),
            React.createElement(TierLadder, { currentTier: currentTier })))));
}
/** Big labelled on/off row for the settings screen. */
function ToggleRow({ label, detail, on, onToggle }) {
    return (React.createElement("button", { onClick: onToggle, style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, width: "100%", textAlign: "left", padding: "12px 14px", minHeight: 60, borderRadius: 12, border: `2px solid ${on ? COLORS.gold : "#f2e9d833"}`, background: on ? "#d4af7a1a" : "transparent", color: "#f2e9d8", fontFamily: "inherit", cursor: "pointer", touchAction: "manipulation" } },
        React.createElement("span", null,
            React.createElement("span", { style: { display: "block", fontSize: 16, fontWeight: "bold" } }, label),
            detail && React.createElement("span", { style: { display: "block", fontSize: 12, opacity: .65, marginTop: 2 } }, detail)),
        React.createElement("span", { style: { width: 52, height: 30, borderRadius: 15, background: on ? COLORS.gold : "#f2e9d833", position: "relative", flexShrink: 0 } },
            React.createElement("span", { style: { position: "absolute", top: 3, left: on ? 25 : 3, width: 24, height: 24, borderRadius: 12, background: "#f2e9d8", transition: "left .2s" } }))));
}
const SectionLabel = ({ children }) => React.createElement("div", { style: { fontSize: 12, letterSpacing: 1.2, opacity: .6, margin: "6px 0 -2px" } }, children);
/** Full-screen settings: difficulty, game options, display options. */
function SettingsOverlay({ settings, onChange, onClose, midHand }) {
    const preset = presetOf(settings);
    const flip = (key) => onChange({ [key]: !settings[key] });
    return (React.createElement("div", { style: { position: "fixed", inset: 0, zIndex: 50, overflowY: "auto", background: "radial-gradient(ellipse at center, #0f3d2e 0%, #0a2921 60%, #071a15 100%)", padding: "20px 12px" } },
        React.createElement("div", { style: { maxWidth: 640, margin: "0 auto", display: "flex", flexDirection: "column", gap: 10 } },
            React.createElement("div", { style: { fontSize: 22, color: COLORS.gold, fontWeight: "bold" } }, "Settings"),
            React.createElement(SectionLabel, null, "DIFFICULTY"),
            React.createElement(Segmented, { options: [{ value: "easy", label: "Easy" }, { value: "intermediate", label: "Intermediate" }], value: preset, onChange: (v) => onChange(PRESETS[v]) }),
            React.createElement("div", { style: { fontSize: 12, opacity: .65 } }, preset === "easy" ? "Simple bots, one pass of betting per round." : preset === "intermediate" ? "Real betting rounds, distinct player styles and bluffs." : "Custom mix of the options below."),
            React.createElement(SectionLabel, null, "GAME OPTIONS"),
            React.createElement(ToggleRow, { label: "Full betting rounds", detail: "Real table order; betting continues until everyone matches or folds.", on: settings.fullRounds, onToggle: () => flip("fullRounds") }),
            React.createElement(ToggleRow, { label: "Varied player styles", detail: "Doug: Steady \u00B7 Pam: Rock (tight) \u00B7 Ray: Maniac (loose, aggressive).", on: settings.variedBots, onToggle: () => flip("variedBots") }),
            React.createElement(ToggleRow, { label: "Bluffing", detail: "Bots sometimes bet or raise with weak hands.", on: settings.bluffing, onToggle: () => flip("bluffing") }),
            midHand && React.createElement("div", { style: { fontSize: 12, color: COLORS.gold } }, "Game option changes start from the next hand."),
            React.createElement(SectionLabel, null, "DISPLAY"),
            React.createElement(Segmented, { options: [{ value: "players", label: "Show players" }, { value: "log", label: "Show hand log" }], value: settings.view, onChange: (v) => onChange({ view: v }) }),
            React.createElement(ToggleRow, { label: "Coaching", detail: "Explain button with advice and starting-hand tiers.", on: settings.coach, onToggle: () => flip("coach") }),
            React.createElement("div", { style: { marginTop: 8 } },
                React.createElement(BigButton, { onClick: onClose, label: "Back to game", color: COLORS.gold, dark: true, tall: true })))));
}
/* ---- remember settings on this phone ---- */
const SETTINGS_KEY = "holdem-trainer-settings";
function loadSettings() {
    try {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") };
    }
    catch {
        return { ...DEFAULT_SETTINGS };
    }
}
function saveSettings(settings) {
    try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    }
    catch { /* storage unavailable — settings just won't persist */ }
}
/* ---- hand rankings reference ---- */
/** Best first. pct = chance a player's best 5 of 7 cards (2 own + 5 shared) is this hand. key = cards that make it. */
const HAND_RANKINGS = [
    { name: "Royal flush", cards: "A♠ K♠ Q♠ J♠ T♠", key: 5, pct: 0.0032, about: "A K Q J 10, all one suit" },
    { name: "Straight flush", cards: "9♥ 8♥ 7♥ 6♥ 5♥", key: 5, pct: 0.0279, about: "Five in a row, all one suit" },
    { name: "Four of a kind", cards: "7♣ 7♦ 7♥ 7♠ K♦", key: 4, pct: 0.168, about: "Four cards of the same rank" },
    { name: "Full house", cards: "Q♠ Q♥ Q♦ 8♣ 8♠", key: 5, pct: 2.60, about: "Three of a kind plus a pair" },
    { name: "Flush", cards: "A♦ J♦ 8♦ 5♦ 2♦", key: 5, pct: 3.03, about: "Any five of one suit" },
    { name: "Straight", cards: "9♣ 8♦ 7♠ 6♥ 5♣", key: 5, pct: 4.62, about: "Five in a row, mixed suits" },
    { name: "Three of a kind", cards: "5♠ 5♥ 5♦ K♣ 2♥", key: 3, pct: 4.83, about: "Three of the same rank" },
    { name: "Two pair", cards: "J♠ J♦ 4♣ 4♥ A♠", key: 4, pct: 23.5, about: "Two different pairs" },
    { name: "One pair", cards: "T♥ T♣ A♦ 7♠ 3♣", key: 2, pct: 43.8, about: "Two of the same rank" },
    { name: "High card", cards: "A♣ J♦ 8♥ 5♠ 3♦", key: 1, pct: 17.4, about: "None of the above — highest card counts" },
];
const parseCards = (text) => text.split(" ").map((x) => ({ r: x[0], s: x.slice(1) }));
const pctText = (p) => (p >= 1 ? `${p.toFixed(1)}%` : p >= 0.1 ? `${p.toFixed(2)}%` : `${p.toFixed(3)}%`);
const oneIn = (p) => { const n = 100 / p; return n >= 1000 ? Math.round(n / 100) * 100 : n >= 10 ? Math.round(n) : Math.round(n * 10) / 10; };
function MiniCard({ card, faded }) {
    return (React.createElement("div", { style: { width: 28, height: 38, borderRadius: 4, background: "#f2e9d8", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", lineHeight: 1, color: isRed(card.s) ? "#a33" : "#1a1a1a", fontWeight: "bold", fontSize: 13, opacity: faded ? .45 : 1, boxShadow: "0 1px 2px rgba(0,0,0,.4)" } },
        React.createElement("span", null, card.r === "T" ? "10" : card.r),
        React.createElement("span", { style: { fontSize: 13 } }, card.s)));
}
/** Full-screen hand rankings: example cards, how often each happens, most likely highlighted. */
function HandsOverlay({ onClose }) {
    const top = Math.max(...HAND_RANKINGS.map((h) => h.pct));
    return (React.createElement("div", { style: { position: "fixed", inset: 0, zIndex: 50, overflowY: "auto", background: "radial-gradient(ellipse at center, #0f3d2e 0%, #0a2921 60%, #071a15 100%)", padding: "16px 10px" } },
        React.createElement("div", { style: { maxWidth: 640, margin: "0 auto", display: "flex", flexDirection: "column", gap: 8 } },
            React.createElement("div", { style: { fontSize: 22, color: COLORS.gold, fontWeight: "bold" } }, "Hand rankings"),
            React.createElement("div", { style: { fontSize: 13, opacity: .75, lineHeight: 1.4 } }, "Best at the top. The percentage is how often a player's best hand ends up as that type by the river, using all 7 cards. It's not the chance of winning."),
            HAND_RANKINGS.map((h, i) => {
                const likely = h.pct === top;
                return (React.createElement("div", { key: h.name, style: { padding: "8px 10px", borderRadius: 10, border: `2px solid ${likely ? COLORS.gold : "#f2e9d81f"}`, background: likely ? "#d4af7a1f" : "#f2e9d808" } },
                    React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
                        React.createElement("span", { style: { width: 24, height: 24, borderRadius: 12, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: "bold", background: i < 3 ? COLORS.gold : "#f2e9d822", color: i < 3 ? "#0a2921" : "#f2e9d8" } }, i + 1),
                        React.createElement("div", { style: { flex: 1, minWidth: 0 } },
                            React.createElement("div", { style: { fontSize: 16, fontWeight: "bold", color: likely ? COLORS.gold : "inherit" } },
                                h.name,
                                likely ? "  ◀ most likely" : ""),
                            React.createElement("div", { style: { fontSize: 11, opacity: .65 } }, h.about)),
                        React.createElement("div", { style: { textAlign: "right", flexShrink: 0 } },
                            React.createElement("div", { style: { fontSize: 17, fontWeight: "bold" } }, pctText(h.pct)),
                            React.createElement("div", { style: { fontSize: 10, opacity: .6 } },
                                "1 in ",
                                oneIn(h.pct).toLocaleString()))),
                    React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10, marginTop: 6, paddingLeft: 32 } },
                        React.createElement("div", { style: { display: "flex", gap: 3 } }, parseCards(h.cards).map((c, j) => React.createElement(MiniCard, { key: j, card: c, faded: j >= h.key }))),
                        React.createElement("div", { style: { flex: 1, height: 8, borderRadius: 4, background: "#f2e9d814", overflow: "hidden" } },
                            React.createElement("div", { style: { height: "100%", width: `${Math.max(1.5, (h.pct / top) * 100)}%`, background: likely ? COLORS.gold : "#7fa8c9", borderRadius: 4 } })))));
            }),
            React.createElement("div", { style: { fontSize: 12, opacity: .75, lineHeight: 1.5, padding: "4px 2px" } },
                React.createElement("strong", null, "Ties:"),
                " same hand type \u2192 higher cards win. Full house compares the three first. Still equal \u2192 the highest leftover card (kicker) decides. Ace can be high (A K Q J 10) or low (5 4 3 2 A) in a straight. Suits never break ties \u2014 fully equal hands split the pot.",
                React.createElement("div", { style: { marginTop: 4, opacity: .8 } }, "Faded cards are kickers, which only matter for ties.")),
            React.createElement(BigButton, { onClick: onClose, label: "Back to game", color: COLORS.gold, dark: true, tall: true }))));
}
/** Full-screen view of the previous hand's result, available any time. */
function LastHandOverlay({ showdown, result, onClose }) {
    return (React.createElement("div", { style: { position: "fixed", inset: 0, zIndex: 50, overflowY: "auto", background: "radial-gradient(ellipse at center, #0f3d2e 0%, #0a2921 60%, #071a15 100%)", padding: "16px 10px" } },
        React.createElement("div", { style: { maxWidth: 640, margin: "0 auto", display: "flex", flexDirection: "column", gap: 10 } },
            React.createElement("div", { style: { fontSize: 22, color: COLORS.gold, fontWeight: "bold" } }, "Last hand"),
            showdown
                ? React.createElement(ShowdownPanel, { showdown: showdown, result: result })
                : React.createElement("div", { style: { fontSize: 15, opacity: .75 } }, "No hand finished yet \u2014 play a hand first."),
            React.createElement(BigButton, { onClick: onClose, label: "Back to game", color: COLORS.gold, dark: true, tall: true }))));
}
/* =========================================================================
   8. MAIN APP
   ========================================================================= */
function PokerTrainer() {
    const [state, dispatch] = useReducer(reducer, undefined, () => ({ ...initialState(), settings: loadSettings() }));
    const [showScores, setShowScores] = React.useState(false);
    const [showSettings, setShowSettings] = React.useState(false);
    const [showHands, setShowHands] = React.useState(false);
    const [showLast, setShowLast] = React.useState(false);
    React.useEffect(() => saveSettings(state.settings), [state.settings]);
    const { coach: helpEnabled, view: sideView } = state.settings;
    const changeSettings = (patch) => dispatch({ type: "SET_SETTINGS", patch });
    const { stage, street, board, players, pot, toCall, log, advice, explainer, gameOverMessage, pendingGameOverMessage, handsPlayed, handsWon, netChips } = state;
    const you = players.you;
    const currentTier = board.length === 0 && you.hole.length ? preflopTier(you.hole).tier : null;
    const playersIn = PLAYER_ORDER.filter((id) => !players[id].folded && !players[id].eliminated).length;
    const playersTotal = PLAYER_ORDER.filter((id) => !players[id].eliminated).length;
    const scoreProps = { players, lastHandResult: state.lastHandResult };
    const threats = stage === "betting" ? boardThreats(board, you.hole) : [];
    const headerBtn = { minHeight: 44, padding: "0 12px", borderRadius: 10, border: `2px solid ${COLORS.gold}`, background: "transparent", color: COLORS.gold, fontFamily: "inherit", fontSize: 15, fontWeight: "bold", cursor: "pointer", touchAction: "manipulation" };
    return (React.createElement("div", { style: { minHeight: "100vh", background: "radial-gradient(ellipse at center, #0f3d2e 0%, #0a2921 60%, #071a15 100%)", fontFamily: "Georgia, serif", color: "#f2e9d8", padding: "10px 8px" } },
        React.createElement("div", { style: { maxWidth: 640, margin: "0 auto", display: "flex", flexDirection: "column", gap: 10 } },
            React.createElement("header", { style: { marginBottom: 4, borderBottom: `1px solid ${COLORS.border}`, paddingBottom: 10 } },
                React.createElement("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 } },
                    React.createElement("div", null,
                        React.createElement("h1", { style: { fontSize: 19, margin: 0, color: COLORS.gold, letterSpacing: .3 } }, "Muz Hold'em Trainer"),
                        React.createElement("div", { style: { fontSize: 10, opacity: .45, marginTop: 2 } },
                            VERSION,
                            " \u00B7 ",
                            presetOf(state.settings) === "custom" ? "Custom" : presetOf(state.settings) === "easy" ? "Easy" : "Intermediate")),
                    React.createElement("div", { style: { fontSize: 12, opacity: .85, textAlign: "right" } },
                        React.createElement("div", null,
                            "Chips: ",
                            you.stack,
                            " (",
                            netChips >= 0 ? "+" : "",
                            netChips,
                            ")"),
                        React.createElement("div", null,
                            "Won: ",
                            handsWon,
                            "/",
                            handsPlayed))),
                React.createElement("div", { style: { display: "flex", gap: 8 } },
                    React.createElement("button", { onClick: () => setShowScores(true), style: { ...headerBtn, flex: 1 } }, "Scores"),
                    React.createElement("button", { onClick: () => setShowHands(true), style: { ...headerBtn, flex: 1 } }, "Hands"),
                    React.createElement("button", { onClick: () => setShowLast(true), style: { ...headerBtn, flex: 1.3, padding: "0 6px" } }, "Last hand"),
                    React.createElement("button", { onClick: () => setShowSettings(true), "aria-label": "Settings", style: { ...headerBtn, padding: 0, width: 52, fontSize: 22 } }, "\u2699"))),
            showScores && React.createElement(ScoresOverlay, { ...scoreProps, onClose: () => setShowScores(false) }),
            showHands && React.createElement(HandsOverlay, { onClose: () => setShowHands(false) }),
            showLast && React.createElement(LastHandOverlay, { showdown: state.lastShowdown, result: state.lastHandResult, onClose: () => setShowLast(false) }),
            showSettings && React.createElement(SettingsOverlay, { settings: state.settings, onChange: changeSettings, onClose: () => setShowSettings(false), midHand: stage === "betting" }),
            stage === "gameover" && (React.createElement("div", { style: { textAlign: "center", padding: "32px 0" } },
                React.createElement("div", { style: { fontSize: 18, color: COLORS.gold, marginBottom: 16, fontWeight: "bold" } }, gameOverMessage),
                React.createElement(BigButton, { onClick: () => dispatch({ type: "NEW_GAME" }), label: "Start New Game", color: COLORS.gold, dark: true, tall: true }))),
            stage === "gameover" && React.createElement(Scoreboard, { ...scoreProps }),
            (stage === "idle" || stage === "resolved") && (React.createElement("div", { style: { textAlign: "center", padding: "24px 0" } }, stage === "resolved" && pendingGameOverMessage
                ? React.createElement(BigButton, { onClick: () => dispatch({ type: "CONTINUE" }), label: "Continue", color: COLORS.gold, dark: true, tall: true })
                : React.createElement(BigButton, { onClick: () => dispatch({ type: "DEAL_HAND" }), label: stage === "idle" ? "Deal Hand" : "Deal Next Hand", color: COLORS.gold, dark: true, tall: true }))),
            (stage === "resolved" || stage === "gameover") && React.createElement(ShowdownPanel, { showdown: state.showdown, result: state.lastHandResult }),
            (stage === "idle" || stage === "resolved") && React.createElement(Scoreboard, { ...scoreProps }),
            stage === "betting" && (React.createElement("div", { style: { background: COLORS.panel, border: `1px solid ${COLORS.border}`, borderRadius: 10, padding: 10 } },
                React.createElement(TableRow, { board: board, hole: you.hole, street: street, threats: helpEnabled ? threats : [] }),
                React.createElement(PotStrip, { pot: pot, playersIn: playersIn, playersTotal: playersTotal, blinds: state.blinds, putIn: you.chipsInHand, stack: you.stack }),
                you.stack - you.chipsInHand > 0 ? (React.createElement("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 } },
                    React.createElement(ActButton, { onClick: () => dispatch({ type: "PLAYER_ACTION", action: "fold" }), label: "Fold", color: "#8a3a3a" }),
                    toCall === 0
                        ? React.createElement(ActButton, { onClick: () => dispatch({ type: "PLAYER_ACTION", action: "check" }), label: "Check", color: "#3a5a8a" })
                        : React.createElement(ActButton, { onClick: () => dispatch({ type: "PLAYER_ACTION", action: "call" }), label: `Call (${Math.min(toCall, you.stack - you.chipsInHand)})`, color: "#3a5a8a" }),
                    React.createElement(ActButton, { onClick: () => dispatch({ type: "PLAYER_ACTION", action: "raise", raiseBy: 50 }), label: "Raise 50", sub: `puts in ${Math.min(toCall + 50, you.stack - you.chipsInHand)}`, color: "#6a7a2a" }),
                    React.createElement(ActButton, { onClick: () => dispatch({ type: "PLAYER_ACTION", action: "raise", raiseBy: 100 }), label: "Raise 100", sub: `puts in ${Math.min(toCall + 100, you.stack - you.chipsInHand)}`, color: "#8a6a2a" }))) : (React.createElement("div", null,
                    React.createElement("div", { style: { fontSize: 14, textAlign: "center", marginBottom: 8 } },
                        "You're ",
                        React.createElement("strong", { style: { color: COLORS.gold } }, "all-in"),
                        " \u2014 you stay in the hand, the rest of the cards are dealt."),
                    React.createElement(BigButton, { onClick: () => dispatch({ type: "PLAYER_ACTION", action: "check" }), label: street === "river" ? "Show the cards" : "Deal next card", color: COLORS.gold, dark: true, tall: true }))))),
            sideView === "players" ? React.createElement(PlayerGrid, { players: players, blinds: state.blinds, stage: stage, showStyles: state.handRules.variedBots }) : React.createElement(LogPanel, { log: log }),
            stage === "betting" && helpEnabled && (React.createElement(CoachingArea, { lines: explainer, open: !!state.explainerOpen, currentTier: you.hole.length ? preflopTier(you.hole).tier : null, threats: threats, hasBoard: board.length >= 3, onExplain: () => dispatch({ type: "EXPLAIN" }), onHide: () => dispatch({ type: "HIDE_EXPLAIN" }) })))));
}
ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(PokerTrainer, null));
