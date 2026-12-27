// ===== 意見反饋：表單驗證 + 送出紀錄（存在 localStorage，不會送到任何伺服器） =====
const LS_FEEDBACK = 'pokeca.feedback';
const form = document.getElementById('contactForm');
const errEl = document.getElementById('formErr');
const recordsEl = document.getElementById('records');
const RATE_TEXT = { 1: '不滿意', 2: '不太滿意', 3: '普通', 4: '滿意', 5: '非常滿意' };

// 日期最晚只能選今天（回報已經發生的問題）
form.date.max = new Date().toISOString().slice(0, 10);

// 留言字數、星等文字
const msgCount = document.getElementById('msgCount');
const rateText = document.getElementById('rateText');
form.msg.addEventListener('input', () => { msgCount.textContent = `${form.msg.value.length} / 300`; });
form.addEventListener('change', e => { if (e.target.name === 'rate') rateText.textContent = RATE_TEXT[e.target.value]; });

const loadFeedback = () => { try { return JSON.parse(localStorage.getItem(LS_FEEDBACK)) || []; } catch (e) { return []; } };
const saveFeedback = list => localStorage.setItem(LS_FEEDBACK, JSON.stringify(list));

function validate() {
  const problems = [];
  form.querySelectorAll('.bad').forEach(el => el.classList.remove('bad'));
  const mark = (el, msg) => { el.classList.add('bad'); problems.push(msg); };
  if (!form.nick.value.trim()) mark(form.nick, '請填暱稱');
  if (!form.email.value.trim()) mark(form.email, '請填 Email');
  else if (!form.email.checkValidity()) mark(form.email, 'Email 格式不對');
  if (!form.type.value) mark(form.type, '請選反饋類型');
  if (form.date.value && form.date.value > form.date.max) mark(form.date, '日期不能晚於今天');
  if (form.msg.value.trim().length < 5) mark(form.msg, '反饋內容至少 5 個字');
  if (!form.agree.checked) mark(form.agree.closest('label'), '請勾選同意');
  return problems;
}

form.addEventListener('submit', e => {
  e.preventDefault();
  const problems = validate();
  errEl.textContent = problems.join('、');
  if (problems.length) { playSound('err'); form.querySelector('.bad')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  const entry = {
    id: Date.now(), nick: form.nick.value.trim(), email: form.email.value.trim(), type: form.type.value,
    date: form.date.value, pages: [...form.querySelectorAll('[name=page]:checked')].map(x => x.value),
    rate: +form.rate.value, msg: form.msg.value.trim(), sent: new Date().toISOString(),
  };
  saveFeedback([entry, ...loadFeedback()]);
  form.reset(); msgCount.textContent = '0 / 300'; rateText.textContent = RATE_TEXT[3];
  renderRecords();
  playSound('ok');
  dlg.innerHTML = `<h3>謝謝你的反饋！</h3><p style="color:#c4c4d0;line-height:1.8;margin-top:10px">${esc(entry.nick)}，我們收到你的「${esc(entry.type)}」了。<br>可以在下方「我送出的反饋」查看。</p><button onclick="dlg.close()">好</button>`;
  dlg.showModal();
});
form.addEventListener('reset', () => { errEl.textContent = ''; form.querySelectorAll('.bad').forEach(el => el.classList.remove('bad')); setTimeout(() => { rateText.textContent = RATE_TEXT[form.rate.value || 3]; msgCount.textContent = '0 / 300'; }); });
form.addEventListener('input', e => e.target.classList.remove('bad'));

function renderRecords() {
  const list = loadFeedback();
  recordsEl.innerHTML = list.length ? list.map(r => `<article class="rec">
      <header><b>${esc(r.type)}</b><span>${'★'.repeat(r.rate)}${'☆'.repeat(5 - r.rate)}</span><button class="rdel" data-del="${r.id}" type="button" aria-label="刪除這筆">×</button></header>
      <p>${esc(r.nick)} · ${new Date(r.sent).toLocaleDateString('zh-TW')}${r.date ? ' · 發生於 ' + r.date.replaceAll('-', '/') : ''}</p>
      ${r.pages.length ? `<p class="tags">${r.pages.map(a => `<span>${esc(a)}</span>`).join('')}</p>` : ''}
      <p class="rmsg">${esc(r.msg)}</p>
    </article>`).join('') : '<div class="empty">還沒有送出過反饋</div>';
}
recordsEl.addEventListener('click', e => {
  const b = e.target.closest('[data-del]'); if (!b) return;
  if (!confirm('要刪除這筆反饋紀錄嗎？')) return;
  saveFeedback(loadFeedback().filter(r => String(r.id) !== b.dataset.del)); renderRecords();
});
renderRecords();
