import {
  getChapterBranch,
  isDefinitionQuestion,
  SUBJECT_BRANCHES,
  type ExtractedQuestion,
  type QuestionAnswer,
} from '../types/chemistry';

function safeJsonEmbed(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

export function downloadStandaloneOfflineHtml(
  questions: ExtractedQuestion[],
  answers: Record<string, QuestionAnswer>,
): void {
  if (questions.length === 0) return;

  const enriched = questions.map((q) => ({
    ...q,
    branch: getChapterBranch(q.chapter),
    isDef: isDefinitionQuestion(q),
  }));

  const payload = {
    generatedAt: new Date().toISOString(),
    branches: SUBJECT_BRANCHES,
    questions: enriched,
    answers,
  };

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ChemBank 12 — Offline Chemistry Question Bank</title>
  <style>
    :root { --bg:#f8fafc; --card:#ffffff; --ink:#0f172a; --muted:#475569; --border:#e2e8f0; --accent:#0284c7; --ok:#059669; }
    * { box-sizing: border-box; }
    body { margin:0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background:var(--bg); color:var(--ink); line-height:1.55; }
    header { position:sticky; top:0; z-index:20; background:#fff; border-bottom:1px solid var(--border); padding:12px 16px; display:flex; flex-wrap:wrap; gap:10px; align-items:center; justify-content:space-between; }
    .brand { font-weight:700; font-size:16px; }
    .sub { font-size:12px; color:var(--muted); }
    main { max-width:980px; margin:0 auto; padding:16px; }
    .controls { background:#fff; border:1px solid var(--border); border-radius:12px; padding:12px; display:flex; flex-wrap:wrap; gap:8px; margin-bottom:16px; }
    input, select { padding:8px 10px; border:1px solid var(--border); border-radius:8px; font-size:13px; background:#fff; color:var(--ink); }
    input[type="search"] { flex:1; min-width:190px; }
    .chapter-head { border-bottom:2px solid var(--ink); padding-bottom:6px; margin:24px 0 12px; }
    .chapter-branch { font-size:11px; font-weight:700; color:var(--accent); text-transform:uppercase; letter-spacing:.05em; }
    .chapter-title { font-size:20px; font-weight:700; margin:2px 0 0; }
    .topic-title { background:#f1f5f9; padding:8px 12px; border-radius:8px; font-weight:600; font-size:14px; margin:16px 0 10px; }
    .q-card { background:#fff; border:1px solid var(--border); border-radius:12px; padding:14px; margin-bottom:10px; }
    .q-card.done { border-color:#6ee7b7; background:#ecfdf540; }
    .q-meta { font-size:12px; color:var(--muted); font-family:ui-monospace, monospace; display:flex; flex-wrap:wrap; justify-content:space-between; gap:8px; padding-bottom:8px; border-bottom:1px solid #f1f5f9; margin-bottom:10px; }
    .q-text { white-space:pre-line; font-size:15px; }
    .q-opts { margin:10px 0 0; padding-left:18px; font-size:14px; }
    .q-sub { margin:10px 0 0; padding-left:12px; border-left:2px solid #e2e8f0; font-size:14px; }
    .q-or { margin-top:10px; padding-top:8px; border-top:1px dashed var(--border); font-size:14px; white-space:pre-line; }
    textarea { width:100%; margin-top:10px; padding:8px 10px; border:1px solid var(--border); border-radius:8px; font-family:inherit; font-size:13px; min-height:76px; }
    .btn-row { display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; }
    button { cursor:pointer; padding:6px 12px; border-radius:8px; border:1px solid var(--border); background:#fff; color:var(--ink); font-size:12px; font-weight:600; }
    button.primary { background:var(--accent); color:#fff; border-color:var(--accent); }
    button.ok { background:var(--ok); color:#fff; border-color:var(--ok); }
    .ans-box { margin-top:10px; padding:12px; background:#f0f9ff; border:1px solid #bae6fd; border-radius:8px; font-size:13.5px; white-space:pre-line; }
    .timer { font-family:ui-monospace, monospace; font-size:13px; font-weight:600; }
  </style>
</head>
<body>
  <header>
    <div>
      <div class="brand">ChemBank 12 · Full Offline Edition</div>
      <div class="sub" id="summaryBar">Loading offline questions...</div>
    </div>
    <div style="display:flex;align-items:center;gap:8px;">
      <span class="timer" id="timerDisplay">00:00</span>
      <button type="button" id="timerToggleBtn">Start Timer</button>
      <button type="button" id="timerResetBtn">Reset</button>
    </div>
  </header>
  <main>
    <div class="controls">
      <input type="search" id="searchInput" placeholder="Search questions, chapters, topics..." />
      <select id="branchSelect"><option value="All">All Subject Branches</option></select>
      <select id="chapterSelect"><option value="All">All Chapters</option></select>
      <select id="yearSelect"><option value="All">All Years</option></select>
    </div>
    <div id="contentRoot"></div>
  </main>
  <script id="offline-data" type="application/json">${safeJsonEmbed(payload)}</script>
  <script>
    (function () {
      var raw = document.getElementById('offline-data').textContent || '{}';
      var data = JSON.parse(raw);
      var questions = data.questions || [];
      var answers = data.answers || {};
      var STORAGE_DONE = 'chembank12_offline_done_v1';
      var STORAGE_TYPED = 'chembank12_offline_typed_v1';
      var doneMap = JSON.parse(localStorage.getItem(STORAGE_DONE) || '{}');
      var typedMap = JSON.parse(localStorage.getItem(STORAGE_TYPED) || '{}');

      var branchSel = document.getElementById('branchSelect');
      var chapterSel = document.getElementById('chapterSelect');
      var yearSel = document.getElementById('yearSelect');
      var searchInput = document.getElementById('searchInput');
      var root = document.getElementById('contentRoot');
      var summaryBar = document.getElementById('summaryBar');

      (data.branches || []).forEach(function (b) {
        var opt = document.createElement('option');
        opt.value = b; opt.textContent = b;
        branchSel.appendChild(opt);
      });

      var chaptersSet = Array.from(new Set(questions.map(function (q) { return q.chapter; })));
      chaptersSet.forEach(function (c) {
        var opt = document.createElement('option');
        opt.value = c; opt.textContent = c;
        chapterSel.appendChild(opt);
      });

      var yearsSet = Array.from(new Set(questions.map(function (q) { return q.year; }))).sort(function (a, b) { return b - a; });
      yearsSet.forEach(function (y) {
        var opt = document.createElement('option');
        opt.value = String(y); opt.textContent = String(y);
        yearSel.appendChild(opt);
      });

      var sec = 0, running = false, iv = null;
      var timerEl = document.getElementById('timerDisplay');
      var toggleBtn = document.getElementById('timerToggleBtn');
      function renderTimer() {
        var m = Math.floor(sec / 60), s = sec % 60;
        timerEl.textContent = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
      }
      toggleBtn.onclick = function () {
        running = !running;
        toggleBtn.textContent = running ? 'Pause Timer' : 'Start Timer';
        if (running) { iv = setInterval(function () { sec++; renderTimer(); }, 1000); }
        else if (iv) { clearInterval(iv); iv = null; }
      };
      document.getElementById('timerResetBtn').onclick = function () {
        sec = 0; running = false; toggleBtn.textContent = 'Start Timer';
        if (iv) { clearInterval(iv); iv = null; }
        renderTimer();
      };

      function render() {
        while (root.firstChild) root.removeChild(root.firstChild);
        var bVal = branchSel.value;
        var cVal = chapterSel.value;
        var yVal = yearSel.value;
        var qText = (searchInput.value || '').trim().toLowerCase();

        var filtered = questions.filter(function (q) {
          if (bVal !== 'All' && q.branch !== bVal) return false;
          if (cVal !== 'All' && q.chapter !== cVal) return false;
          if (yVal !== 'All' && String(q.year) !== yVal) return false;
          if (qText) {
            var hay = (q.chapter + ' ' + q.topic + ' ' + q.fullText + ' ' + q.setCode).toLowerCase();
            if (hay.indexOf(qText) === -1) return false;
          }
          return true;
        });

        summaryBar.textContent = filtered.length + ' of ' + questions.length + ' questions · 100% Offline';

        var chMap = new Map();
        filtered.forEach(function (q) {
          if (!chMap.has(q.chapter)) chMap.set(q.chapter, new Map());
          var tMap = chMap.get(q.chapter);
          if (!tMap.has(q.topic)) tMap.set(q.topic, []);
          tMap.get(q.topic).push(q);
        });

        chMap.forEach(function (tMap, chName) {
          var firstQ = tMap.values().next().value[0];
          var head = document.createElement('div');
          head.className = 'chapter-head';
          var br = document.createElement('div');
          br.className = 'chapter-branch';
          br.textContent = firstQ ? firstQ.branch : 'Chemistry';
          var h2 = document.createElement('h2');
          h2.className = 'chapter-title';
          h2.textContent = chName;
          head.appendChild(br); head.appendChild(h2);
          root.appendChild(head);

          tMap.forEach(function (list, topicName) {
            var tDiv = document.createElement('div');
            tDiv.className = 'topic-title';
            tDiv.textContent = topicName + ' (' + list.length + ')';
            root.appendChild(tDiv);

            list.forEach(function (q, idx) {
              var card = document.createElement('div');
              card.className = 'q-card' + (doneMap[q.id] ? ' done' : '');

              var meta = document.createElement('div');
              meta.className = 'q-meta';
              var left = document.createElement('span');
              left.textContent = 'Q' + (idx + 1) + ' · ' + q.year + ' ' + q.examType + ' · Set ' + q.setCode + ' · Paper Q' + q.questionNumber + ' · ' + q.marks + 'M';
              var doneBtn = document.createElement('button');
              doneBtn.type = 'button';
              doneBtn.className = doneMap[q.id] ? 'ok' : '';
              doneBtn.textContent = doneMap[q.id] ? 'Completed' : 'Mark Done';
              doneBtn.onclick = function () {
                doneMap[q.id] = !doneMap[q.id];
                localStorage.setItem(STORAGE_DONE, JSON.stringify(doneMap));
                render();
              };
              meta.appendChild(left); meta.appendChild(doneBtn);
              card.appendChild(meta);

              var body = document.createElement('div');
              body.className = 'q-text';
              body.textContent = q.fullText;
              card.appendChild(body);

              if (q.options && q.options.length) {
                var ul = document.createElement('ul');
                ul.className = 'q-opts';
                q.options.forEach(function (o) {
                  var li = document.createElement('li');
                  li.textContent = o;
                  ul.appendChild(li);
                });
                card.appendChild(ul);
              }

              if (q.subParts && q.subParts.length) {
                var subWrap = document.createElement('div');
                subWrap.className = 'q-sub';
                q.subParts.forEach(function (sp) {
                  var p = document.createElement('div');
                  p.textContent = sp.label + ' ' + sp.text + (sp.marks ? ' [' + sp.marks + 'M]' : '');
                  subWrap.appendChild(p);
                });
                card.appendChild(subWrap);
              }

              if (q.hasOrChoice && q.orAlternativeText) {
                var orDiv = document.createElement('div');
                orDiv.className = 'q-or';
                orDiv.textContent = 'OR\n' + q.orAlternativeText;
                card.appendChild(orDiv);
              }

              var isObj = q.questionType === 'MCQ' || q.questionType === 'Assertion-Reason';
              if (!isObj && !q.isDef) {
                var ta = document.createElement('textarea');
                ta.placeholder = 'Write your answer offline...';
                ta.value = typedMap[q.id] || '';
                ta.oninput = function () {
                  typedMap[q.id] = ta.value;
                  localStorage.setItem(STORAGE_TYPED, JSON.stringify(typedMap));
                };
                card.appendChild(ta);
              }

              var btnRow = document.createElement('div');
              btnRow.className = 'btn-row';
              var ansBtn = document.createElement('button');
              ansBtn.type = 'button';
              ansBtn.className = 'primary';
              ansBtn.textContent = 'Show Answer';
              var ansBox = document.createElement('div');
              ansBox.className = 'ans-box';
              ansBox.style.display = 'none';

              ansBtn.onclick = function () {
                if (ansBox.style.display === 'block') {
                  ansBox.style.display = 'none';
                  ansBtn.textContent = 'Show Answer';
                  return;
                }
                var a = answers[q.id];
                if (!a) {
                  ansBox.textContent = 'Answer not pre-cached yet for this question before offline export. Click "Cache Answers Offline" in Paper Sync before downloading.';
                } else {
                  var lines = [];
                  if (a.correctOption) lines.push('Correct Option: ' + a.correctOption);
                  if (a.shortAnswer) lines.push(a.shortAnswer);
                  if (a.keyFormulaOrEquation) lines.push('Formula / Reaction: ' + a.keyFormulaOrEquation);
                  if (a.explanationSteps && a.explanationSteps.length) {
                    lines.push('Steps:\n- ' + a.explanationSteps.join('\n- '));
                  }
                  ansBox.textContent = lines.join('\n\n');
                }
                ansBox.style.display = 'block';
                ansBtn.textContent = 'Hide Answer';
              };

              btnRow.appendChild(ansBtn);
              card.appendChild(btnRow);
              card.appendChild(ansBox);
              root.appendChild(card);
            });
          });
        });
      }

      branchSel.onchange = render;
      chapterSel.onchange = render;
      yearSel.onchange = render;
      searchInput.oninput = render;
      render();
    })();
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'ChemBank12_Offline_Complete.html';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
