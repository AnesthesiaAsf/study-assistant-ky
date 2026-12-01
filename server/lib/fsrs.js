// FSRS (Free Spaced Repetition Scheduler) 算法实现
// 参考 open-spaced-repetition / py-fsrs
// 状态：stability(稳定性) + difficulty(难度) + retrievability(可提取概率)

const DEFAULT_W = [0.4, 0.6, 2.4, 5.8, 4.93, 0.94, 0.86, 0.01, 1.49, 0.14, 0.94, 2.18, 0.05, 0.34, 1.26, 0.29, 2.61];
const DECAY = -0.5;
const FACTOR = Math.pow(0.9, 1 / DECAY) - 1;
const REQUEST_RETENTION = 0.9;
const MAX_INTERVAL = 36500;

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

function retrievability(elapsedDays, stability) {
  if (stability <= 0) return 0;
  return Math.pow(1 + FACTOR * elapsedDays / stability, DECAY);
}

function nextInterval(stability, requestRetention = REQUEST_RETENTION) {
  if (stability <= 0) return 1;
  return clamp(Math.round(stability / FACTOR * (Math.pow(requestRetention, 1 / DECAY) - 1)), 1, MAX_INTERVAL);
}

function initStability(grade) { return clamp(Math.max(grade, 0.5), 0.5, 10); }
function initDifficulty(grade) { return clamp(8 - grade, 1, 10); }

function nextDifficulty(difficulty, grade) {
  const delta = -0.2 * (grade - 3);
  return clamp(difficulty + delta, 1, 10);
}

function meanReversion(init, current) {
  return DEFAULT_W[7] * init + (1 - DEFAULT_W[7]) * current;
}

function nextStability(difficulty, stability, retrievability, grade) {
  let hardPenalty = 0, easyBonus = 0;
  if (grade === 1) hardPenalty = DEFAULT_W[15];
  else if (grade === 2) hardPenalty = DEFAULT_W[16];
  if (grade === 4) easyBonus = DEFAULT_W[6];
  const r = retrievability;
  return clamp(
    stability * (1 + Math.exp(DEFAULT_W[8]) * (11 - difficulty) * Math.pow(stability, -DEFAULT_W[9]) *
      (Math.exp((1 - r) * DEFAULT_W[10]) - 1) * hardPenalty * easyBonus + 1),
    0.1, 36500
  );
}

function addDaysStr(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

export function todayStr() { return new Date().toISOString().slice(0, 10); }

export function isDue(state) { return !state || !state.due || state.due <= todayStr(); }

// 复习调度核心：输入旧状态 + 作答评分(1再次忘记/2困难/3正确/4轻松)，输出新状态
export function review(oldState, grade) {
  const s = oldState || { stability: 0, difficulty: 0, due: null, reps: 0 };
  const g = clamp(Math.round(grade), 1, 4);
  const reps = (s.reps || 0) + 1;
  const stability = s.stability || 0;
  const difficulty = s.difficulty || 0;
  const due = s.due || null;
  const now = new Date();
  const dueDate = due ? new Date(due + 'T00:00:00') : now;
  const elapsed = Math.max(0, Math.round((now - dueDate) / 86400000));

  let newStability, newDifficulty;
  if (reps === 1) {
    newStability = initStability(g);
    newDifficulty = initDifficulty(g);
  } else {
    const r = retrievability(elapsed, stability);
    newStability = nextStability(difficulty, stability, r, g);
    newDifficulty = nextDifficulty(difficulty, g);
    newStability = meanReversion(initStability(3), newStability);
    newDifficulty = meanReversion(initDifficulty(3), newDifficulty);
  }
  const interval = g >= 3 ? nextInterval(newStability) : (g === 2 ? Math.max(1, Math.round(nextInterval(newStability) * 0.6)) : 1);
  const nextDue = addDaysStr(interval);
  return { stability: newStability, difficulty: newDifficulty, due: nextDue, reps, interval, retrievability: retrievability(interval, newStability) };
}
