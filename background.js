// Giới hạn tuyệt đối: chỉ đúng route kiểm tra trên fami.hust.edu.vn
const ALLOWED_URL = /^https:\/\/fami\.hust\.edu\.vn\/sohoa\/phong-hoc\/kiem-tra\/\d+(?:\/|[?#].*)?$/;

// Chạy trong MAIN world vì __reactFiber$* là expando do React (page world) gắn vào DOM node,
// không nhìn thấy được từ ISOLATED world của content script.
//
// Luồng: bấm nút "trang sau" (.next-button) lặp lại cho tới khi:
//   - hết trang PDF hiện tại -> app tự chuyển sang PDF kế tiếp trong cùng chủ đề
//   - hết PDF cuối -> app đặt C=true (đã tới cuối) và hiện cảnh báo "đọc quá nhanh"
// Rồi đặt hook #5 (số phút đọc còn lại) về 0 -> hiện panel "Thời gian đọc đã hết".
async function autoCompleteReading() {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const getFiber = () => {
    const el = document.getElementById('pdf-container');
    if (!el) return null;
    const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
    if (!key) return null;
    let f = el[key];
    while (f && typeof f.type !== 'function') f = f.return;
    return f || null;
  };

  const getHooks = (fiber) => {
    const arr = [];
    let h = fiber.memoizedState;
    let i = 0;
    while (h && i < 8) {
      arr.push(h);
      h = h.next;
      i++;
    }
    return arr;
  };

  let lastDoc = null;
  let docs = 0;
  let clicks = 0;

  for (let step = 0; step < 3000; step++) {
    const fiber = getFiber();
    if (!fiber) return { ok: false, why: 'Không tìm thấy component PDF' };

    const hooks = getHooks(fiber);
    if (hooks.length < 7) return { ok: false, why: 'Không đủ hook của PDF viewer' };

    // Thứ tự hook của component PDF viewer (nDr):
    // 0 totalPages, 1 page, 2 width, 3 height, 4 modal, 5 readTime, 6 reachedEnd(C), 7 scale
    const page = Number(hooks[1].memoizedState);
    const readTime = hooks[5].memoizedState;
    const done = hooks[6].memoizedState === true;
    const docId = String(fiber.key);
    if (docId !== lastDoc) {
      lastDoc = docId;
      docs++;
    }

    if (done) {
      if (
        typeof readTime !== 'number' ||
        !hooks[5].queue ||
        typeof hooks[5].queue.dispatch !== 'function'
      ) {
        return { ok: false, why: 'Cấu trúc hook đã đổi, bỏ qua', clicks, docs };
      }
      if (readTime > 0) hooks[5].queue.dispatch(0); // về 0 -> panel chọn bài thi
      await sleep(250);
      const f2 = getFiber();
      const h2 = f2 ? getHooks(f2) : [];
      const m2 = h2[5] && h2[5].memoizedState;
      const panel = document.body.innerText.includes('Thời gian đọc đã hết');
      if (m2 !== 0) return { ok: false, why: 'Dispatch không có tác dụng', clicks, docs };
      return { ok: true, before: readTime, clicks, docs, panel };
    }

    const btn = document.querySelector('.next-button');
    if (!btn) return { ok: false, why: 'Không thấy nút chuyển trang', clicks, docs };
    if (btn.disabled) {
      await sleep(150);
      continue;
    }

    btn.click();
    clicks++;

    // Chờ state đổi (sang trang mới, sang PDF mới, hoặc tới cuối) rồi mới bấm tiếp
    const deadline = Date.now() + 4000;
    let changed = false;
    while (Date.now() < deadline) {
      await sleep(40);
      const f3 = getFiber();
      if (!f3) continue;
      const h3 = getHooks(f3);
      const p3 = Number(h3[1] && h3[1].memoizedState);
      const d3 = h3[6] && h3[6].memoizedState === true;
      if (d3 || String(f3.key) !== docId || p3 !== page) {
        changed = true;
        break;
      }
    }
    if (!changed) return { ok: false, why: `Kẹt ở trang ${page}`, clicks, docs };
  }

  return { ok: false, why: 'Quá số bước cho phép', clicks, docs };
}

async function setBadge(tabId, text, color, title) {
  await chrome.action.setBadgeText({ tabId, text });
  await chrome.action.setBadgeBackgroundColor({ tabId, color });
  await chrome.action.setTitle({ tabId, title });
}

chrome.action.onClicked.addListener(async (tab) => {
  let url = tab.url || '';
  if (!url) {
    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    url = active?.url || '';
  }

  if (!ALLOWED_URL.test(url)) {
    await setBadge(tab.id, '×', '#9aa0a6', 'Chỉ dùng trên trang kiểm tra của fami.hust.edu.vn');
    return;
  }

  await setBadge(tab.id, '…', '#1a73e8', 'Đang tự động lật tài liệu...');
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: 'MAIN',
      func: autoCompleteReading,
    });
    const r = results?.[0]?.result;
    if (r?.ok) {
      await setBadge(
        tab.id,
        'OK',
        '#137333',
        `Xong: ${r.docs} tài liệu, ${r.clicks} trang`
      );
    } else {
      await setBadge(tab.id, '!', '#c5221f', `Lỗi: ${r?.why || 'không rõ'}`);
    }
  } catch (e) {
    await setBadge(tab.id, '!', '#c5221f', `Lỗi: ${e.message}`);
  }
});
