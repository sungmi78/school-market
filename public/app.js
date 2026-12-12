import { CONFIG } from './config.js';

const DEMO = !CONFIG.FIREBASE?.apiKey;
const $app = document.getElementById('app');
document.getElementById('school-name').textContent = CONFIG.SCHOOL_NAME;
document.title = `${CONFIG.SCHOOL_NAME} 교직원 장터`;
if (DEMO) document.getElementById('demo-banner').hidden = false;

// ============================================================
// 데이터 계층: Firebase(Firestore + 익명 로그인) 또는 데모(localStorage)
// 모든 함수는 같은 모양의 데이터를 돌려줍니다.
//   item  : { id, title, description, category, price, seller_name, status, offer_count, created_at, photos[] }
//   offer : { id, buyer_name, price, message, status, seller_reply, counter_price, created_at }
// ============================================================
let api, initError = null;
try { api = DEMO ? demoApi() : await firebaseApi(); }
catch (e) { initError = e; console.error('Firebase 연결 실패', e); }

// 연결 실패 이유를 화면에 알아듣기 쉽게 보여줌
function setupHelp(e) {
  const code = e?.code || '';
  const msg = String(e?.message || e);
  if (code === 'auth/admin-restricted-operation' || code === 'auth/operation-not-allowed')
    return ['익명 로그인이 꺼져 있어요', 'Firebase 콘솔 → 빌드 → Authentication → 로그인 방법 → <b>익명</b>을 "사용 설정"으로 켜고 저장한 뒤, 이 페이지를 새로고침해 주세요.'];
  if (code === 'auth/configuration-not-found')
    return ['Authentication이 아직 시작되지 않았어요', 'Firebase 콘솔 → 빌드 → <b>Authentication</b> → "시작하기"를 누르고, 로그인 방법에서 <b>익명</b>을 켜 주세요.'];
  if (code.startsWith('auth/api-key') || code === 'auth/invalid-api-key')
    return ['Firebase 설정값이 맞지 않아요', '<code>public/config.js</code>의 apiKey 등을 Firebase 콘솔의 값과 비교해 주세요.'];
  if (code === 'permission-denied' || msg.includes('권한이 없어요'))
    return ['데이터베이스 보안 규칙이 아직 적용되지 않았어요', 'Firebase 콘솔 → Firestore Database → <b>규칙</b> 탭에 <code>firestore.rules</code> 내용을 붙여넣고 "게시"를 눌러 주세요.'];
  if (msg.includes('Failed to fetch') || msg.includes('dynamically imported module') || code === 'auth/network-request-failed')
    return ['Firebase에 연결하지 못했어요', '인터넷 연결을 확인해 주세요. 학교 네트워크에서 Google 서비스가 막혀 있을 수도 있어요.'];
  return ['사이트를 시작하지 못했어요', '아래 오류 내용을 캡처해서 알려 주세요.'];
}
function showSetupError(e) {
  const [title, how] = setupHelp(e);
  $app.innerHTML = `<div class="panel form-narrow" style="text-align:center">
    <div style="font-size:44px">🔧</div><h1 style="margin-top:6px">${title}</h1>
    <p style="color:var(--muted)">${how}</p>
    <p style="font-size:12px;color:var(--muted);word-break:break-all;margin-top:18px">${esc(e?.code ? e.code + ' — ' : '')}${esc(e?.message || e)}</p>
    <button class="btn" onclick="location.reload()">새로고침</button></div>`;
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Blob → 크기 제한 안의 JPEG dataURL (Firestore 문서 1MB 제한 때문에)
async function toDataURL(blob, max, quality, limit) {
  let bmp;
  try { bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
  catch { throw new Error('이 사진 형식은 읽을 수 없어요. JPG나 PNG로 올려 주세요.'); }
  for (let m = max, q = quality; ; m = Math.round(m * 0.85), q = Math.max(0.5, q - 0.05)) {
    const scale = Math.min(1, m / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', q);
    if (url.length < limit || m < 300) return url;
  }
}
const PHOTO = [1280, 0.8, 900_000];
const THUMB = [400, 0.7, 120_000];

async function firebaseApi() {
  const base = 'https://www.gstatic.com/firebasejs/13.2.0';
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`${base}/firebase-app.js`), import(`${base}/firebase-auth.js`), import(`${base}/firebase-firestore.js`),
  ]);
  const app = initializeApp(CONFIG.FIREBASE);
  const auth = A.getAuth(app);
  await auth.authStateReady();
  if (!auth.currentUser) await A.signInAnonymously(auth);
  const uid = () => auth.currentUser.uid;
  const db = F.getFirestore(app);
  const { doc, collection, getDoc, getDocs, query, orderBy, limit, writeBatch, serverTimestamp, increment, setDoc, deleteDoc, updateDoc } = F;
  const iso = ts => (ts?.toDate ? ts.toDate() : new Date()).toISOString();
  const ownerRef = id => doc(db, 'owners', `${id}_${uid()}`);
  const wrap = fn => async (...a) => {
    try { return await fn(...a); }
    catch (e) {
      if (e.code === 'permission-denied') throw new Error('권한이 없어요 (비밀번호를 확인하거나 새로고침해 주세요)');
      throw e;
    }
  };
  const toItem = s => {
    const d = s.data();
    return {
      id: s.id, title: d.title, description: d.description, category: d.category, price: d.price,
      seller_name: d.sellerName, status: d.status, offer_count: d.offerCount || 0,
      created_at: iso(d.createdAt), photos: d.thumb ? [d.thumb] : [],
    };
  };
  const isOwner = async id => (await getDoc(ownerRef(id))).exists();

  return {
    listItems: wrap(async () => {
      const snap = await getDocs(query(collection(db, 'items'), orderBy('createdAt', 'desc'), limit(300)));
      return snap.docs.map(toItem);
    }),
    getItem: wrap(async id => {
      const s = await getDoc(doc(db, 'items', id));
      if (!s.exists()) return null;
      const item = toItem(s);
      const [ph, of] = await Promise.all([
        getDocs(query(collection(db, 'items', id, 'photos'), orderBy('order'))),
        getDocs(query(collection(db, 'items', id, 'offers'), orderBy('createdAt'))),
      ]);
      if (ph.size) item.photos = ph.docs.map(p => p.data().data);
      item.offers = of.docs.map(o => {
        const d = o.data();
        return { id: o.id, buyer_name: d.buyerName, price: d.price, message: d.message, status: d.status,
          seller_reply: d.sellerReply, counter_price: d.counterPrice, created_at: iso(d.createdAt) };
      });
      return item;
    }),
    createItem: wrap(async (d, onProgress) => {
      const ref = doc(collection(db, 'items'));
      const id = ref.id;
      const pinHash = await sha256(`${id}:${d.pin}`);
      const photos = [];
      for (let i = 0; i < d.photos.length; i++) { onProgress?.(i + 1, d.photos.length); photos.push(await toDataURL(d.photos[i], ...PHOTO)); }
      const thumb = d.photos[0] ? await toDataURL(d.photos[0], ...THUMB) : '';
      const batch = writeBatch(db);
      batch.set(ref, {
        title: d.title, description: d.description, category: d.category, price: d.price, sellerName: d.seller_name,
        thumb, photoCount: photos.length, status: '판매중', offerCount: 0, createdAt: serverTimestamp(), sellerUid: uid(),
      });
      batch.set(doc(db, 'secrets', id), { pinHash });
      batch.set(ownerRef(id), { itemId: id, uid: uid(), pinHash });
      photos.forEach((data, i) => batch.set(doc(db, 'items', id, 'photos', String(i)), { data, order: i }));
      await batch.commit();
      return id;
    }),
    addOffer: wrap(async d => {
      const batch = writeBatch(db);
      batch.set(doc(collection(db, 'items', d.item_id, 'offers')), {
        buyerName: d.buyer_name, price: d.price, message: d.message, status: '대기', sellerReply: '',
        counterPrice: null, createdAt: serverTimestamp(), buyerUid: uid(),
      });
      batch.update(doc(db, 'items', d.item_id), { offerCount: increment(1) });
      await batch.commit();
    }),
    isOwner: wrap(isOwner),
    unlock: wrap(async (id, pin) => {
      if (await isOwner(id)) return true;
      try { await setDoc(ownerRef(id), { itemId: id, uid: uid(), pinHash: await sha256(`${id}:${pin}`) }); return true; }
      catch (e) { if (e.code === 'permission-denied') return false; throw e; }
    }),
    lock: wrap(async id => { await deleteDoc(ownerRef(id)); }),
    updateItem: wrap(async (id, { status, price }) => { await updateDoc(doc(db, 'items', id), { status, price }); }),
    deleteItem: wrap(async id => {
      const [ph, of] = await Promise.all([getDocs(collection(db, 'items', id, 'photos')), getDocs(collection(db, 'items', id, 'offers'))]);
      const batch = writeBatch(db);
      ph.docs.forEach(p => batch.delete(p.ref));
      of.docs.forEach(o => batch.delete(o.ref));
      batch.delete(doc(db, 'secrets', id));
      batch.delete(doc(db, 'items', id));
      batch.delete(ownerRef(id));
      await batch.commit();
    }),
    respondOffer: wrap(async (item, offerId, { status, reply = '', counter_price = null }) => {
      const batch = writeBatch(db);
      batch.update(doc(db, 'items', item.id, 'offers', offerId), {
        status, sellerReply: reply, counterPrice: status === '역제안' ? counter_price : null,
      });
      if (status === '수락' && item.status === '판매중') batch.update(doc(db, 'items', item.id), { status: '예약중' });
      await batch.commit();
    }),
  };
}

function demoApi() {
  const KEY = 'school-market-demo';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { items: [], offers: [], pins: {} }; } catch { return { items: [], offers: [], pins: {} }; } };
  const save = db => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { throw new Error('브라우저 저장 공간이 가득 찼어요'); } };
  const now = () => new Date().toISOString();
  const owned = id => sessionStorage.getItem(`sm-owner-${id}`) === '1';
  const must = id => { if (!owned(id)) throw new Error('판매자 확인이 필요해요'); };
  return {
    async listItems() {
      const db = load();
      return db.items.slice().sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map(i => ({ ...i, offer_count: db.offers.filter(o => o.item_id === i.id).length }));
    },
    async getItem(id) {
      const db = load();
      const item = db.items.find(i => i.id === id);
      if (!item) return null;
      return { ...item, offers: db.offers.filter(o => o.item_id === id) };
    },
    async createItem(d, onProgress) {
      const db = load(); const id = crypto.randomUUID();
      const photos = [];
      for (let i = 0; i < d.photos.length; i++) { onProgress?.(i + 1, d.photos.length); photos.push(await toDataURL(d.photos[i], 800, 0.7, 200_000)); }
      const { pin, ...rest } = d;
      db.items.push({ ...rest, photos, id, status: '판매중', created_at: now() });
      db.pins[id] = pin; save(db);
      sessionStorage.setItem(`sm-owner-${id}`, '1');
      return id;
    },
    async addOffer(d) {
      const db = load();
      db.offers.push({ ...d, id: crypto.randomUUID(), status: '대기', seller_reply: '', counter_price: null, created_at: now() });
      save(db);
    },
    async isOwner(id) { return owned(id); },
    async unlock(id, pin) {
      if (load().pins[id] !== pin) return false;
      sessionStorage.setItem(`sm-owner-${id}`, '1'); return true;
    },
    async lock(id) { sessionStorage.removeItem(`sm-owner-${id}`); },
    async updateItem(id, { status, price }) {
      must(id); const db = load();
      Object.assign(db.items.find(i => i.id === id), { status, price }); save(db);
    },
    async deleteItem(id) {
      must(id); const db = load();
      db.items = db.items.filter(i => i.id !== id);
      db.offers = db.offers.filter(o => o.item_id !== id);
      delete db.pins[id]; save(db); this.lock(id);
    },
    async respondOffer(item, offerId, { status, reply = '', counter_price = null }) {
      must(item.id); const db = load(); const o = db.offers.find(x => x.id === offerId);
      Object.assign(o, { status, seller_reply: reply, counter_price: status === '역제안' ? counter_price : null });
      if (status === '수락') { const it = db.items.find(i => i.id === item.id); if (it.status === '판매중') it.status = '예약중'; }
      save(db);
    },
  };
}

// ============================================================
// 유틸
// ============================================================
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = n => (Number(n) === 0 ? '나눔 🎁' : `${Number(n).toLocaleString('ko-KR')}원`);
const ago = iso => {
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return '방금 전';
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}일 전`;
  return new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
};
let toastTimer;
function toast(msg, isErr = false) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = `toast show${isErr ? ' err' : ''}`;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = 'toast'), 2600);
}
const fail = e => { console.error(e); toast(e.message || '오류가 발생했어요', true); };

// 이름은 브라우저에 기억해 두고 다음에 자동으로 채움
const myName = { get: () => localStorage.getItem('sm-name') || '', set: v => { try { localStorage.setItem('sm-name', v); } catch {} } };
// 미리보기용으로 사진을 줄여 둠 (저장할 때 한 번 더 크기에 맞춰 줄임)
async function compressImage(file, max = 1280, quality = 0.82) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise(res => c.toBlob(res, 'image/jpeg', quality));
  } catch {
    return file; // 브라우저가 못 읽는 형식이면 원본 그대로
  }
}

// ============================================================
// 라우팅
// ============================================================
const state = { q: '', cat: '전체', onlyOpen: false };

async function route() {
  const hash = location.hash || '#/';
  window.scrollTo(0, 0);
  if (initError) return showSetupError(initError);
  try {
    if (hash === '#/new') return renderNew();
    const m = hash.match(/^#\/item\/([\w-]+)/);
    if (m) return await renderItem(m[1]);
    return await renderList();
  } catch (e) {
    fail(e);
    showSetupError(e);
  }
}
window.addEventListener('hashchange', route);

// ============================================================
// 목록 화면
// ============================================================
let allItems = [];
async function renderList() {
  $app.innerHTML = `<div class="loading">불러오는 중…</div>`;
  allItems = await api.listItems();
  const cats = ['전체', ...CONFIG.CATEGORIES];
  $app.innerHTML = `
    <div class="toolbar">
      <input class="search" id="q" type="search" placeholder="🔍  물건 이름이나 선생님 이름으로 검색" value="${esc(state.q)}" />
      <div class="chips">
        ${cats.map(c => `<button class="chip ${state.cat === c ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
        <label class="toggle"><input type="checkbox" id="only-open" ${state.onlyOpen ? 'checked' : ''}/> 거래 가능한 것만</label>
      </div>
    </div>
    <div id="grid"></div>`;
  document.getElementById('q').addEventListener('input', e => { state.q = e.target.value; drawGrid(); });
  document.getElementById('only-open').addEventListener('change', e => { state.onlyOpen = e.target.checked; drawGrid(); });
  $app.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => {
    state.cat = b.dataset.cat;
    $app.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b));
    drawGrid();
  }));
  drawGrid();
}

function drawGrid() {
  const q = state.q.trim().toLowerCase();
  const list = allItems.filter(i =>
    (state.cat === '전체' || i.category === state.cat) &&
    (!state.onlyOpen || i.status !== '판매완료') &&
    (!q || `${i.title} ${i.seller_name} ${i.description}`.toLowerCase().includes(q)));
  const grid = document.getElementById('grid');
  if (!allItems.length) {
    grid.innerHTML = `<div class="empty"><div class="big">📦</div>아직 올라온 물건이 없어요.<br><br><a class="btn btn-primary" href="#/new">첫 물건 올리기</a></div>`;
    return;
  }
  if (!list.length) { grid.innerHTML = `<div class="empty"><div class="big">🔍</div>조건에 맞는 물건이 없어요.</div>`; return; }
  grid.innerHTML = `<div class="grid">${list.map(i => `
    <a class="card ${i.status === '판매완료' ? 'sold' : ''}" href="#/item/${i.id}">
      <div class="thumb">
        ${i.photos?.[0] ? `<img src="${esc(i.photos[0])}" alt="" loading="lazy" />` : `<div class="noimg">📦</div>`}
        ${i.status !== '판매중' ? `<span class="badge badge-${i.status}">${i.status}</span>` : ''}
      </div>
      <div class="card-body">
        <div class="card-title">${esc(i.title)}</div>
        <div class="card-price">${won(i.price)}</div>
        <div class="card-meta"><span>${esc(i.seller_name)} 선생님 · ${ago(i.created_at)}</span>
          ${i.offer_count ? `<span class="heart">♥ ${i.offer_count}</span>` : ''}</div>
      </div>
    </a>`).join('')}</div>`;
}

// ============================================================
// 등록 화면
// ============================================================
function renderNew() {
  let photos = []; // { blob, url }
  $app.innerHTML = `
    <div class="form-narrow">
      <a class="back" href="#/">← 목록으로</a>
      <form class="panel" id="new-form" novalidate>
        <h1>물건 올리기</h1>
        <div class="field">
          <label>사진 <span class="hint">(최대 ${CONFIG.MAX_PHOTOS}장, 첫 사진이 대표 사진)</span></label>
          <div class="photo-picker" id="photos"></div>
          <input type="file" id="file" accept="image/*" multiple hidden />
        </div>
        <div class="field"><label for="title">제목</label>
          <input id="title" maxlength="80" placeholder="예) 아이패드 9세대 64GB" required /></div>
        <div class="row">
          <div class="field"><label for="category">분류</label>
            <select id="category">${CONFIG.CATEGORIES.map(c => `<option>${esc(c)}</option>`).join('')}</select></div>
          <div class="field"><label for="price">판매 가격</label>
            <div class="price-input"><input id="price" type="number" inputmode="numeric" min="0" step="500" placeholder="0이면 나눔" required /><span>원</span></div></div>
        </div>
        <div class="field"><label for="desc">설명</label>
          <textarea id="desc" maxlength="2000" placeholder="사용 기간, 상태, 거래 장소(예: 2층 교무실) 등을 적어 주세요"></textarea></div>
        <div class="row">
          <div class="field"><label for="seller">내 이름</label>
            <input id="seller" maxlength="30" placeholder="예) 김민지" value="${esc(myName.get())}" required /></div>
          <div class="field"><label for="pin">관리 비밀번호</label>
            <input id="pin" type="password" inputmode="numeric" maxlength="6" placeholder="숫자 4~6자리" required />
            <span class="hint">가격 수정·제안 답변·삭제할 때 필요해요</span></div>
        </div>
        <button class="btn btn-primary btn-block" id="submit">등록하기</button>
      </form>
    </div>`;

  const $photos = document.getElementById('photos');
  const $file = document.getElementById('file');
  const draw = () => {
    $photos.innerHTML = photos.map((p, i) => `<div class="photo-slot"><img src="${p.url}" alt="" /><button type="button" data-i="${i}" aria-label="사진 삭제">✕</button></div>`).join('')
      + (photos.length < CONFIG.MAX_PHOTOS ? `<div class="photo-add" id="add-photo">📷<br>${photos.length}/${CONFIG.MAX_PHOTOS}</div>` : '');
    $photos.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      URL.revokeObjectURL(photos[b.dataset.i].url); photos.splice(b.dataset.i, 1); draw();
    }));
    document.getElementById('add-photo')?.addEventListener('click', () => $file.click());
  };
  $file.addEventListener('change', async () => {
    const files = [...$file.files].slice(0, CONFIG.MAX_PHOTOS - photos.length);
    for (const f of files) { const blob = await compressImage(f); photos.push({ blob, url: URL.createObjectURL(blob) }); }
    $file.value = ''; draw();
  });
  draw();

  document.getElementById('new-form').addEventListener('submit', async e => {
    e.preventDefault();
    const v = id => document.getElementById(id).value.trim();
    const d = { title: v('title'), category: v('category'), price: v('price'), description: v('desc'), seller_name: v('seller'), pin: v('pin') };
    if (!d.title) return toast('제목을 입력해 주세요', true);
    if (d.price === '' || Number(d.price) < 0) return toast('가격을 입력해 주세요 (나눔이면 0)', true);
    if (!d.seller_name) return toast('이름을 입력해 주세요', true);
    if (!/^[0-9]{4,6}$/.test(d.pin)) return toast('관리 비밀번호는 숫자 4~6자리예요', true);
    const btn = document.getElementById('submit');
    btn.disabled = true;
    try {
      btn.textContent = '등록하는 중…';
      const id = await api.createItem(
        { ...d, price: Math.round(Number(d.price)), photos: photos.map(p => p.blob) },
        (i, n) => (btn.textContent = `사진 준비 중… (${i}/${n})`));
      myName.set(d.seller_name);
      toast('등록됐어요!');
      location.hash = `#/item/${id}`;
    } catch (err) {
      fail(err); btn.disabled = false; btn.textContent = '등록하기';
    }
  });
}

// ============================================================
// 상세 화면 (찜 · 가격 제안 · 판매자 관리)
// ============================================================
async function renderItem(id) {
  $app.innerHTML = `<div class="loading">불러오는 중…</div>`;
  const item = await api.getItem(id);
  if (!item) { $app.innerHTML = `<div class="empty"><div class="big">🫥</div>삭제되었거나 없는 물건이에요.<br><br><a class="btn" href="#/">목록으로</a></div>`; return; }

  const isSeller = await api.isOwner(id);
  const photos = item.photos || [];
  const closed = item.status === '판매완료';
  const offers = item.offers || [];

  $app.innerHTML = `
    <a class="back" href="#/">← 목록으로</a>
    <div class="detail">
      <div>
        <div class="gallery-main" id="main-photo">
          ${photos[0] ? `<img src="${esc(photos[0])}" alt="" />` : `<div class="noimg">📦</div>`}
        </div>
        ${photos.length > 1 ? `<div class="gallery-thumbs">${photos.map((p, i) => `<button data-i="${i}" class="${i ? '' : 'on'}"><img src="${esc(p)}" alt="" /></button>`).join('')}</div>` : ''}
      </div>
      <div>
        <div class="info-cat">${esc(item.category)} · ${ago(item.created_at)}</div>
        <div class="info-title">${esc(item.title)}</div>
        <div style="display:flex;align-items:center;gap:10px">
          <div class="info-price">${won(item.price)}</div>
          <span class="badge badge-${item.status}">${item.status}</span>
        </div>
        <div class="info-seller"><div class="avatar">${esc(item.seller_name.slice(0, 1))}</div><div><strong>${esc(item.seller_name)}</strong> 선생님</div></div>
        <div class="info-desc">${esc(item.description) || '<span style="color:var(--muted)">설명이 없어요.</span>'}</div>
        <div class="stats"><span class="heart">♥ 찜 ${offers.length}</span></div>
        <div class="seller-box ${isSeller ? 'unlocked' : ''}" id="seller-box"></div>
      </div>
    </div>

    <div class="section">
      <h2>찜 · 가격 제안 ${offers.length ? `<span style="color:var(--muted);font-weight:500">${offers.length}</span>` : ''}</h2>
      ${closed ? '' : `
      <form class="panel" id="offer-form" style="margin-bottom:16px">
        <div class="row">
          <div class="field" style="margin-bottom:12px"><label for="o-name">내 이름</label>
            <input id="o-name" maxlength="30" value="${esc(myName.get())}" placeholder="예) 이준호" /></div>
          <div class="field" style="margin-bottom:12px"><label for="o-price">희망 가격</label>
            <div class="price-input"><input id="o-price" type="number" inputmode="numeric" min="0" step="500" value="${item.price}" /><span>원</span></div></div>
        </div>
        <div class="field"><label for="o-msg">메시지 <span class="hint">(선택)</span></label>
          <input id="o-msg" maxlength="500" placeholder="예) 금요일 점심시간에 3층 교무실로 찾아갈게요" /></div>
        <button class="btn btn-primary btn-block" id="o-submit">♥ 찜하고 제안하기</button>
      </form>`}
      <div class="offer-list" id="offers"></div>
    </div>`;

  // 사진 갤러리
  const main = document.getElementById('main-photo');
  let cur = 0;
  $app.querySelectorAll('.gallery-thumbs button').forEach(b => b.addEventListener('click', () => {
    cur = +b.dataset.i;
    main.querySelector('img').src = photos[cur];
    $app.querySelectorAll('.gallery-thumbs button').forEach(x => x.classList.toggle('on', x === b));
  }));
  if (photos.length) main.addEventListener('click', () => {
    const lb = document.getElementById('lightbox');
    lb.querySelector('img').src = photos[cur]; lb.hidden = false;
    lb.onclick = () => (lb.hidden = true);
  });

  // 제안 목록
  const $offers = document.getElementById('offers');
  if (!offers.length) $offers.innerHTML = `<div class="empty" style="padding:30px">아직 찜한 선생님이 없어요.</div>`;
  else $offers.innerHTML = offers.map(o => offerHTML(o, item, isSeller)).join('');

  // 구매자: 찜 + 제안
  document.getElementById('offer-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const name = document.getElementById('o-name').value.trim();
    const price = document.getElementById('o-price').value;
    const message = document.getElementById('o-msg').value.trim();
    if (!name) return toast('이름을 입력해 주세요', true);
    if (price === '' || Number(price) < 0) return toast('희망 가격을 입력해 주세요', true);
    const btn = document.getElementById('o-submit'); btn.disabled = true;
    try {
      await api.addOffer({ item_id: id, buyer_name: name, price: Math.round(Number(price)), message });
      myName.set(name); toast('찜했어요! 판매자 선생님의 답을 기다려 주세요'); renderItem(id);
    } catch (err) { fail(err); btn.disabled = false; }
  });

  // 역제안을 받은 구매자가 그 가격으로 다시 제안
  $offers.querySelectorAll('[data-accept-counter]').forEach(b => b.addEventListener('click', () => {
    const o = offers.find(x => x.id === b.dataset.acceptCounter);
    document.getElementById('o-name').value = o.buyer_name;
    document.getElementById('o-price').value = o.counter_price;
    document.getElementById('o-msg').value = `역제안 가격 ${won(o.counter_price)} 좋아요!`;
    document.getElementById('offer-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }));

  // 판매자: 제안에 답변
  if (isSeller) {
    $offers.querySelectorAll('.offer').forEach(el => {
      const oid = el.dataset.id;
      const respond = async (status, extra = {}) => {
        try { await api.respondOffer(item, oid, { status, ...extra }); toast(status === '수락' ? '수락했어요 (물건이 예약중으로 바뀌었어요)' : '답변했어요'); renderItem(id); }
        catch (err) { fail(err); }
      };
      el.querySelector('[data-act=accept]')?.addEventListener('click', () => respond('수락', { reply: el.querySelector('.c-msg').value.trim() }));
      el.querySelector('[data-act=decline]')?.addEventListener('click', () => respond('거절', { reply: el.querySelector('.c-msg').value.trim() }));
      el.querySelector('[data-act=counter]')?.addEventListener('click', () => el.querySelector('.counter-form').classList.add('open'));
      el.querySelector('[data-act=send-counter]')?.addEventListener('click', () => {
        const cp = el.querySelector('.c-price').value;
        if (cp === '' || Number(cp) < 0) return toast('역제안 가격을 입력해 주세요', true);
        respond('역제안', { counter_price: Math.round(Number(cp)), reply: el.querySelector('.c-msg').value.trim() });
      });
    });
  }

  renderSellerBox(item, isSeller);
}

function offerHTML(o, item, isSeller) {
  const diff = o.price - item.price;
  const diffTxt = diff === 0 ? '판매가 그대로' : diff < 0 ? `${Math.abs(diff).toLocaleString('ko-KR')}원 깎아서` : `${diff.toLocaleString('ko-KR')}원 더 얹어서`;
  let reply = '';
  if (o.status === '수락') reply = `<div class="reply ok"><strong>✅ 판매자가 수락했어요</strong>${esc(o.seller_reply) || '거래 시간과 장소를 정해 보세요!'}</div>`;
  else if (o.status === '거절') reply = `<div class="reply no"><strong>판매자 답변</strong>${esc(o.seller_reply) || '이번엔 어렵다고 하셨어요.'}</div>`;
  else if (o.status === '역제안') reply = `<div class="reply"><strong>💬 판매자 역제안: ${won(o.counter_price)}</strong>${esc(o.seller_reply)}
      ${!isSeller && item.status !== '판매완료' ? `<div style="margin-top:8px"><button class="btn btn-sm btn-green" data-accept-counter="${o.id}">이 가격으로 다시 제안하기</button></div>` : ''}</div>`;

  const actions = isSeller ? `
    <div class="offer-actions">
      <button class="btn btn-sm btn-green" data-act="accept">수락</button>
      <button class="btn btn-sm" data-act="counter">역제안</button>
      <button class="btn btn-sm btn-danger" data-act="decline">거절</button>
    </div>
    <div class="counter-form ${o.status === '역제안' ? '' : ''}">
      <input class="c-price" type="number" min="0" step="500" placeholder="역제안 가격" value="${o.counter_price ?? Math.round((o.price + item.price) / 2 / 500) * 500}" />
      <button class="btn btn-sm btn-primary" data-act="send-counter">보내기</button>
    </div>
    <input class="c-msg" type="text" maxlength="500" placeholder="답변 메시지 (선택) — 수락·거절·역제안에 함께 전달돼요"
      style="padding:7px 10px;border:1px solid var(--line);border-radius:8px;font-size:14px;margin-top:4px" />` : '';

  return `
    <div class="offer" data-id="${o.id}">
      <div class="offer-head">
        <span class="offer-name">♥ ${esc(o.buyer_name)} 선생님</span>
        <span class="offer-price">${won(o.price)}</span>
        <span class="offer-diff">${diffTxt}</span>
        <span class="badge badge-${o.status}">${o.status}</span>
        <span class="offer-time">${ago(o.created_at)}</span>
      </div>
      ${o.message ? `<div class="offer-msg">${esc(o.message)}</div>` : ''}
      ${reply}
      ${actions}
    </div>`;
}

function renderSellerBox(item, isSeller) {
  const box = document.getElementById('seller-box');
  if (!isSeller) {
    box.innerHTML = `
      <div style="font-size:13.5px;font-weight:600;margin-bottom:8px">🔒 판매자 관리</div>
      <div class="line">
        <input class="pin" id="pin-in" type="password" inputmode="numeric" maxlength="6" placeholder="PIN" />
        <button class="btn btn-sm" id="pin-go">판매자 확인</button>
      </div>
      <div style="font-size:12.5px;color:var(--muted);margin-top:6px">${esc(item.seller_name)} 선생님만 쓸 수 있어요. 등록할 때 정한 비밀번호를 넣으면 제안에 답하고 가격을 바꿀 수 있어요.</div>`;
    const go = async () => {
      const p = document.getElementById('pin-in').value.trim();
      try {
        if (await api.unlock(item.id, p)) { toast('판매자 확인 완료'); renderItem(item.id); }
        else toast('비밀번호가 맞지 않아요', true);
      } catch (e) { fail(e); }
    };
    document.getElementById('pin-go').addEventListener('click', go);
    document.getElementById('pin-in').addEventListener('keydown', e => e.key === 'Enter' && go());
    return;
  }
  box.innerHTML = `
    <div style="font-size:13.5px;font-weight:700;margin-bottom:10px">🔓 판매자 관리 <span style="font-weight:400;color:var(--muted)">— 아래 제안마다 수락·역제안·거절 버튼이 생겼어요</span></div>
    <div class="line">
      <label style="font-size:13px">상태</label>
      <select id="st">${['판매중', '예약중', '판매완료'].map(s => `<option ${s === item.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <label style="font-size:13px;margin-left:6px">가격</label>
      <input id="pr" type="number" min="0" step="500" value="${item.price}" style="width:120px" />
      <button class="btn btn-sm btn-primary" id="save">저장</button>
    </div>
    <div class="line">
      <button class="btn btn-sm btn-ghost" id="lock">🔒 잠그기</button>
      <button class="btn btn-sm btn-danger" id="del">물건 삭제</button>
    </div>
    <div style="font-size:12.5px;color:var(--muted);margin-top:8px">이 브라우저에서는 판매자로 기억돼요. 교무실 공용 PC라면 다 쓴 뒤 '잠그기'를 눌러 주세요.</div>`;
  document.getElementById('save').addEventListener('click', async () => {
    const price = document.getElementById('pr').value;
    if (price === '' || Number(price) < 0) return toast('가격을 확인해 주세요', true);
    try {
      await api.updateItem(item.id, { status: document.getElementById('st').value, price: Math.round(Number(price)) });
      toast('저장했어요'); renderItem(item.id);
    } catch (e) { fail(e); }
  });
  document.getElementById('lock').addEventListener('click', async () => { try { await api.lock(item.id); } catch (e) { fail(e); } renderItem(item.id); });
  document.getElementById('del').addEventListener('click', async () => {
    if (!confirm('정말 삭제할까요? 찜·제안 기록도 함께 사라져요.')) return;
    try { await api.deleteItem(item.id); toast('삭제했어요'); location.hash = '#/'; }
    catch (e) { fail(e); }
  });
}

route();
