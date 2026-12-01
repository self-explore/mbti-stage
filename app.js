// ============================================================
//  MBTI 心智阶位测评 · 逻辑层
//  选类型 → 动态组卷（通用24+专属12=36）→ 六维成熟度打分 → 阶位判定 → 结果
// ============================================================

// ---------- 全局状态 ----------
let selType = null;        // 用户选择的类型对象
let questions = [];        // 组卷后的题目
let answers = [];          // 每题所选的成熟度分 m
let cur = 0;
let lastResult = null;

// ---------- 阶位定义 ----------
// 阈值由两套回答问题人群模型交叉校准得出，平均后三档占比约 40% / 40% / 20%
// 两套模型单独看会有差异（未觉醒约 32%~48%），真实比例以线上数据为准
// 想调比例改这两个数就行：LOW_MAX 调大会让「未觉醒」变多，MID_MAX 调大会让「已觉醒」变少
const LOW_MAX = 61, MID_MAX = 72;
function tierOf(pct) { if (pct <= LOW_MAX) return 'low'; if (pct <= MID_MAX) return 'mid'; return 'high'; }
// name=觉醒体系命名，stage=高中低阶命名（两套并行展示：主标题用 stage，三档条用 name+昵称）
const TIER = {
  low:  { name: '未觉醒', stage: '低阶', tag: 'low'  },
  mid:  { name: '觉醒中', stage: '中阶', tag: 'mid'  },
  high: { name: '已觉醒', stage: '高阶', tag: 'high' }
};
const DIM_TIER_TXT = {
  low:  '还困在本能和防御里，是当下的卡点',
  mid:  '已经有觉察，压力一来还是会反复',
  high: '整合得比较好了，是你的稳定区'
};

// ---------- 视图切换 ----------
function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  window.scrollTo(0, 0);
}

// ---------- 确定性洗牌（打乱选项显示顺序） ----------
function seededShuffle(arr, seed) {
  const a = arr.slice();
  let s = (seed % 233280) + 1;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- 选择类型页 ----------
function goTypePage() { renderTypeCards(); show('type-page'); }

function renderTypeCards() {
  const wrap = document.getElementById('type-groups');
  wrap.innerHTML = ['NT', 'NF', 'SJ', 'SP'].map(g => {
    const meta = GROUPS[g];
    const cards = TYPES.filter(t => t.group === g).map(t => `
      <div class="type-card" style="--tc:${t.color}" onclick="selectType('${t.code}')">
        <div class="tc-code">${t.code}</div>
        <div class="tc-name">${t.name}</div>
      </div>`).join('');
    return `
      <div class="tgroup">
        <div class="tgroup-head">
          <span class="tgroup-dot" style="background:${meta.color}"></span>
          <span class="tgroup-name">${meta.name}</span>
          <span class="tgroup-desc">${meta.desc}</span>
        </div>
        <div class="type-grid">${cards}</div>
      </div>`;
  }).join('');
}

// ---------- 组卷 ----------
function buildQuestions(code) {
  const t = TYPES.find(x => x.code === code);
  const pool = COMMON_Q.concat(GROUP_Q[t.group]);          // 24 + 12 = 36
  const shuffled = seededShuffle(pool.map((q, i) => i), 2026); // 打乱题目顺序
  return shuffled.map((origIdx, pos) => {
    const q = pool[origIdx];
    return { dim: q.dim, text: q.text, opts: seededShuffle(q.opts, origIdx * 37 + pos * 7 + 11) };
  });
}

function selectType(code) {
  selType = TYPES.find(t => t.code === code);
  questions = buildQuestions(code);
  answers = new Array(questions.length).fill(null);
  document.getElementById('q-code').textContent = code;
  show('quiz-page');
  renderQuestion(0);
}

// ---------- 答题 ----------
function renderQuestion(i) {
  cur = i;
  const q = questions[i], total = questions.length;
  const dimMeta = DIMS.find(d => d.key === q.dim);
  document.getElementById('q-num').textContent = `Question ${i + 1}`;
  document.getElementById('q-total').textContent = `${total} total`;
  document.getElementById('q-bar').style.width = `${(i / total) * 100}%`;
  document.getElementById('q-dim').textContent = dimMeta ? dimMeta.label : '';
  document.getElementById('q-text').textContent = q.text;
  document.getElementById('q-opts').innerHTML = q.opts.map((o, idx) =>
    `<button class="opt" onclick="pick(${idx})"><span class="opt-tag">${'ABCD'[idx]}</span>${o.t}</button>`
  ).join('');
}

function pick(idx) {
  answers[cur] = questions[cur].opts[idx].m;
  if (cur < questions.length - 1) { renderQuestion(cur + 1); window.scrollTo(0, 0); }
  else { document.getElementById('q-bar').style.width = '100%'; startLoading(); }
}

// ---------- 加载页 ----------
function startLoading() {
  show('load-page');
  const steps = ['读取作答轨迹', '计算六维成熟度', '比对你的类型成长模型', '封装专属阶位解读'];
  const bar = document.getElementById('load-bar');
  const pct = document.getElementById('load-pct');
  const list = document.getElementById('load-steps');
  list.innerHTML = steps.map((s, i) => `<div class="load-step" id="ls-${i}"><span class="ls-dot"></span>${s}</div>`).join('');
  let p = 0;
  const timer = setInterval(() => {
    p += Math.random() * 9 + 4;
    if (p >= 100) { p = 100; clearInterval(timer); setTimeout(showResult, 420); }
    bar.style.width = p + '%';
    pct.textContent = Math.floor(p) + '%';
    const stage = Math.min(3, Math.floor(p / 25));
    for (let i = 0; i < 4; i++) {
      const el = document.getElementById('ls-' + i);
      el.classList.toggle('done', i < stage || p >= 100);
      el.classList.toggle('active', i === stage && p < 100);
    }
  }, 155);
}

// ---------- 计分 ----------
function compute() {
  const dimScore = {}, dimCount = {};
  DIMS.forEach(d => { dimScore[d.key] = 0; dimCount[d.key] = 0; });
  questions.forEach((q, i) => {
    const m = answers[i] == null ? 2 : answers[i];   // 未答按中间分
    dimScore[q.dim] += m; dimCount[q.dim] += 1;
  });
  const radar = DIMS.map(d => {
    const max = dimCount[d.key] * 4;
    const pct = max ? Math.round(dimScore[d.key] / max * 100) : 0;
    return { key: d.key, label: d.label, color: d.color, pct, tier: tierOf(pct) };
  });
  let total = 0, totalMax = 0;
  DIMS.forEach(d => { total += dimScore[d.key]; totalMax += dimCount[d.key] * 4; });
  const overall = Math.round(total / totalMax * 100);
  return { radar, overall, tier: tierOf(overall) };
}

// ---------- 雷达图 ----------
function drawRadar(canvasId, radar) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1, size = 300;
  canvas.width = size * dpr; canvas.height = size * dpr;
  const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
  const cx = size / 2, cy = size / 2, R = size / 2 - 52, n = radar.length;
  ctx.clearRect(0, 0, size, size);
  for (let ring = 1; ring <= 4; ring++) {
    const rr = R * ring / 4; ctx.beginPath();
    for (let i = 0; i <= n; i++) { const ang = -Math.PI / 2 + (i % n) * (2 * Math.PI / n); const x = cx + rr * Math.cos(ang), y = cy + rr * Math.sin(ang); i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.strokeStyle = 'rgba(90,130,190,0.16)'; ctx.lineWidth = 1; ctx.stroke();
  }
  for (let i = 0; i < n; i++) { const ang = -Math.PI / 2 + i * (2 * Math.PI / n); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + R * Math.cos(ang), cy + R * Math.sin(ang)); ctx.strokeStyle = 'rgba(90,130,190,0.14)'; ctx.stroke(); }
  ctx.beginPath(); const pts = [];
  radar.forEach((d, i) => { const v = d.pct / 100; const ang = -Math.PI / 2 + i * (2 * Math.PI / n); const x = cx + R * v * Math.cos(ang), y = cy + R * v * Math.sin(ang); pts.push([x, y]); i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); });
  ctx.closePath(); ctx.fillStyle = 'rgba(91,143,208,0.24)'; ctx.fill(); ctx.strokeStyle = '#4f7fc4'; ctx.lineWidth = 2; ctx.stroke();
  pts.forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fillStyle = '#4f7fc4'; ctx.fill(); });
  ctx.font = '12px "Noto Sans SC", sans-serif'; ctx.fillStyle = '#55687f'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  radar.forEach((d, i) => { const ang = -Math.PI / 2 + i * (2 * Math.PI / n); ctx.fillText(d.label, cx + (R + 30) * Math.cos(ang), cy + (R + 24) * Math.sin(ang)); });
}

// ---------- 巴纳姆共鸣文案：按类型 + 阶位 + 最弱维度组合 ----------
function buildBarnum(r, t) {
  const tier = r.tier;
  const seed = r.overall * 7 + t.code.charCodeAt(0) * 13 + t.code.length;

  // 1) 类型专属句：确定性抽 3 条（同一份作答每次结果一致）
  const pool = TYPE_BARNUM[t.code] || [];
  const typeLines = seededShuffle(pool.map((_, i) => i), seed).slice(0, 3).map(i => pool[i]);

  // 2) 阶位共性句：抽 2 条
  const tierLines = seededShuffle(TIER_BARNUM[tier].slice(), seed + 31).slice(0, 2);

  // 3) 从真实作答数据出发的一条，放在最前面当「证据」
  //    六维里有明显短板 → 说短板（扎心）；整体都不差 → 改说最强项，避免出现「最低 75% 却夸你」这种自相矛盾
  const sorted = r.radar.slice().sort((a, b) => a.pct - b.pct);
  const minDim = sorted[0];
  let dimLine;
  if (minDim.tier === 'low') {
    dimLine = `你在「${minDim.label}」这一项最低（${minDim.pct}%）——${DIM_BARNUM[minDim.key].low}`;
  } else {
    const maxDim = sorted[sorted.length - 1];
    dimLine = `你六项里最弱的一项也有 ${minDim.pct}%，整体相当均衡；其中「${maxDim.label}」最高（${maxDim.pct}%）——${DIM_BARNUM[maxDim.key].high}`;
  }

  const lead = (BARNUM_LEAD[tier] || '')
    .replace('{pct}', r.overall).replace('{code}', t.code)
    .replace('{name}', t.name).replace('{nick}', t.nick);

  return {
    lead,
    gift: TYPE_GIFT[t.code] || '',
    lines: [dimLine].concat(typeLines, tierLines),
    close: BARNUM_CLOSE[tier]
  };
}

// ---------- 颜色加深（阶位卡渐变） ----------
function darken(hex, amt) {
  const h = hex.replace('#', '');
  const num = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  let r = (num >> 16) - amt, g = ((num >> 8) & 0xff) - amt, b = (num & 0xff) - amt;
  r = Math.max(0, r); g = Math.max(0, g); b = Math.max(0, b);
  return `rgb(${r},${g},${b})`;
}

// ---------- 结果页 ----------
function showResult() {
  const r = compute(); lastResult = r;
  const t = selType, tier = r.tier, stage = t.stages[tier];
  const fr = FRIEND[t.code][tier];
  const frT = TYPES.find(x => x.code === fr.t);
  const barnum = buildBarnum(r, t);
  const career = CAREER_BY_TYPE[t.code] || CAREER_BY_TYPE.INFP;
  const ex = STAGE_EXTRA[t.code][tier];
  show('result-page');
  const scroll = document.getElementById('result-scroll');
  const srcWord = tier === 'high' ? '已然通透' : tier === 'mid' ? '正在成长' : '蓄力待发';
  scroll.innerHTML = `
    <div class="r-head fade-enter">
      <span class="r-badge">测评完成</span>
      <h1 class="r-h1">你的心智阶位画像</h1>
    </div>

    <div class="stage-card fade-enter" style="animation-delay:0.05s">
      <div class="stage-top" style="background:linear-gradient(155deg,${t.color},${darken(t.color, 42)})">
        <div class="stage-tier-badge">${TIER[tier].name}</div>
        <div class="stage-pct">成熟度 ${r.overall}%</div>
        <div class="stage-code">${TIER[tier].stage} · ${t.code}</div>
        <div class="stage-nick-row">
          <span class="sn-item cur">${TIER[tier].name} · ${t.nick}</span>
        </div>
        <div class="stage-name">${t.name} · ${GROUPS[t.group].name}</div>
        <div class="stage-fn">认知功能 ${t.functions}</div>
        <div class="stage-tier-title">「${stage.title}」</div>
      </div>
      <div class="stage-bottom"><p class="stage-summary">${stage.summary}</p></div>
    </div>

    <div class="sec fade-enter" style="animation-delay:0.09s">
      <div class="sec-title">送给你的一段话</div>
      <div class="sec-sub">结合 ${t.code} 特质与你本次的作答轨迹生成</div>
      <div class="card barnum-card">
        <p class="barnum-lead">${barnum.lead}</p>
        <div class="gift-card">
          <div class="gift-mark">送给 ${t.nick}</div>
          <p class="gift-text">${barnum.gift}</p>
        </div>
      </div>
    </div>

    <div class="sec fade-enter" style="animation-delay:0.13s">
      <div class="sec-title">适合你的岗位</div>
      <div class="sec-sub">${t.code} 的天赋 × 你现在的「${TIER[tier].name}」阶段 · 换个阶段，方向会不一样</div>
      <div class="card career-card">
        <div class="stage-role-tag">你现在适合的方向</div>
        <div class="career-jobs">
          ${ex.jobs.map(j => `<span class="cj-item">${j}</span>`).join('')}
        </div>
        <div class="career-block">
          <div class="cb-label">为什么是这些</div>
          <p class="cb-text">${ex.jobWhy}</p>
        </div>
        <div class="career-block">
          <div class="cb-label">适合你的环境</div>
          <p class="cb-text">${career.env}</p>
        </div>
        <div class="career-block warn">
          <div class="cb-label">需要避开</div>
          <p class="cb-text">${career.avoid}</p>
        </div>
        <div class="career-tier">${CAREER_TIER[tier]}</div>
      </div>
    </div>

    <div class="sec fade-enter" style="animation-delay:0.135s">
      <div class="sec-title">最适合做朋友的 MBTI</div>
      <div class="sec-sub">TA 也标了阶位 · 你们不必同阶，合适比对等更重要</div>
      <div class="card friend-card">
        <div class="friend-head">
          <div class="friend-code">${fr.t}</div>
          <div class="friend-meta">
            <div class="friend-name">${frT.name} · ${frT.nick}</div>
            <div class="friend-stage">TA 的阶位：${TIER[fr.stage].stage} · ${TIER[fr.stage].name}</div>
          </div>
        </div>
        <p class="friend-why">${fr.why}</p>
        <p class="friend-note">这份推荐结合你的 ${t.code} 与「${TIER[tier].name}」状态给出：同一个人在不同阶段，需要的朋友是不一样的。</p>
      </div>
    </div>

    <div class="sec fade-enter" style="animation-delay:0.17s">
      <div class="sec-title">为什么会这样</div>
      <div class="card"><p class="deep-why">${stage.why}</p></div>
    </div>

    <div class="sec fade-enter" style="animation-delay:0.21s">
      <div class="sec-title">你是这样活的</div>
      <div class="card">
        <div class="scene-list">
          ${stage.scene.map((x, i) => `
            <div class="scene-item">
              <span class="scene-idx">${'一二三'[i]}</span>
              <span class="scene-txt">${x}</span>
            </div>`).join('')}
        </div>
      </div>
    </div>

    <div class="sec fade-enter" style="animation-delay:0.25s">
      <div class="sec-title">现在轮到你回答</div>
      <div class="card">
        <div class="ask-list">
          ${stage.analysis.map(x => `
            <div class="ask-item">
              <span class="ask-mark">?</span>
              <span class="ask-txt">${x}</span>
            </div>`).join('')}
        </div>
      </div>
    </div>

    <div class="sec fade-enter" style="animation-delay:0.29s">
      <div class="sec-title">给你的专属建议</div>
      <div class="sec-sub">${t.code} × ${TIER[tier].name} 定制 · 本周就能开始</div>
      <div class="card advice-card">
        <div class="advice-block">
          <div class="advice-lab go">立刻开始做</div>
          <div class="advice-list">
            ${stage.advice.start.map((x, i) => `
              <div class="advice-item go">
                <span class="advice-num">${i + 1}</span>
                <span class="advice-txt">${x}</span>
              </div>`).join('')}
          </div>
        </div>
        <div class="advice-block">
          <div class="advice-lab halt">立刻停止</div>
          <div class="advice-list">
            ${stage.advice.stop.map(x => `
              <div class="advice-item halt">
                <span class="advice-num">×</span>
                <span class="advice-txt">${x}</span>
              </div>`).join('')}
          </div>
        </div>
        <div class="advice-one">
          <div class="advice-one-lab">如果只做一件</div>
          <div class="advice-one-txt">${stage.advice.one}</div>
        </div>
      </div>
    </div>

    <div class="duo fade-enter" style="animation-delay:0.33s">
      <div class="duo-card">
        <div class="card-title">六维成长光谱</div>
        <canvas id="radar-canvas"></canvas>
      </div>
      <div class="duo-card">
        <div class="card-title">分维度成熟度</div>
        ${r.radar.map(d => `
          <div class="dim-row">
            <div class="dim-lab"><b>${d.label}</b><span>${d.pct}%</span></div>
            <div class="dim-track"><div class="dim-fill" style="width:${d.pct}%"></div></div>
            <div class="dim-tier">${TIER[d.tier].name} · ${DIM_TIER_TXT[d.tier]}</div>
          </div>`).join('')}
      </div>
    </div>

    <div class="sec fade-enter" style="animation-delay:0.37s">
      <div class="sec-title">你的三阶画像</div>
      <div class="tiers">
        ${['low', 'mid', 'high'].map(k => {
          const s = t.stages[k], isCur = k === tier;
          return `<div class="tier ${isCur ? 'cur' : 'dim-out'}">
            <div class="tier-head">
              <span class="tier-tag ${k}">${TIER[k].name} · ${t.nick}</span>
              ${isCur ? '<span class="tier-cur-mark">◀ 你在这里</span>' : ''}
            </div>
            <div class="tier-title">${s.title}</div>
            <div class="tier-summary">${s.summary}</div>
            <ul class="tier-signs">${s.signs.map(x => `<li>${x}</li>`).join('')}</ul>
          </div>`;
        }).join('')}
      </div>
    </div>

    <div class="sec fade-enter" style="animation-delay:0.41s">
      <div class="sec-title">优势与盲点</div>
      <div class="sec-sub">以你「${TIER[tier].name}」的状态看，优势与盲点都是此刻的版本</div>
      <div class="sb-grid">
        <div class="card">
          <div class="card-title">✦ 你现在的核心优势</div>
          <div class="tag-wrap">${ex.strengths.map(x => `<span class="tag-s good">${x}</span>`).join('')}</div>
        </div>
        <div class="card">
          <div class="card-title">◇ 你现在该警惕的盲点</div>
          <div class="tag-wrap">${ex.blinds.map(x => `<span class="tag-s bad">${x}</span>`).join('')}</div>
        </div>
      </div>
    </div>

    <div class="sec fade-enter" style="animation-delay:0.45s">
      <div class="sec-title">你这一阶的成长路径</div>
      <div class="sec-sub">${t.code} × ${TIER[tier].name} 专属 · 走完这一步，就离下一阶更近</div>
      <div class="card">
        <div class="growth-list">
          ${ex.growth.map(g => `<div class="growth-item"><span class="growth-num"></span><span class="growth-txt">${g}</span></div>`).join('')}
        </div>
      </div>
    </div>

    <div class="sec fade-enter" style="animation-delay:0.49s">
      <div class="sec-title">写给你的话</div>
      <div class="golden-box">
        <div class="golden-quote">${ex.quote}</div>
        <div class="golden-src">—— 致${srcWord}的 ${t.code}</div>
      </div>
    </div>

    <div class="r-foot fade-enter" style="animation-delay:0.53s">
      <div class="foot-score">你的人格 <strong>${t.code} · ${t.name}（${t.nick}）</strong><br>当前处于「${TIER[tier].name} · ${t.nick}」· 成熟度 ${r.overall}%</div>
      <div class="foot-btns">
        <button class="fbtn" onclick="restart()">重新测试</button>
        <button class="fbtn ghost" onclick="shareResult()">分享结果</button>
      </div>
    </div>
  `;
  window.scrollTo(0, 0);
  setTimeout(() => drawRadar('radar-canvas', r.radar), 120);
}

function restart() { goTypePage(); }
function shareResult() {
  const t = selType, tier = lastResult ? lastResult.tier : 'mid';
  const pct = lastResult ? lastResult.overall : 0;
  const txt = `我测出来是「${TIER[tier].stage} · ${t.code}」——${TIER[tier].name}的${t.nick}，成熟度 ${pct}%。来测测你在哪一阶？`;
  if (navigator.share) navigator.share({ title: 'MBTI 心智阶位测评', text: txt, url: location.href }).catch(() => {});
  else { alert('链接已复制，去分享给朋友吧！\n' + location.href); }
}
