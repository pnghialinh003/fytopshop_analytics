/**
 * Tab Chuẩn bị hàng và in phiếu nhặt hàng.
 */
export const ordersPrep = {
  parseOrderTimeMs(str) {
    const s = String(str || '').trim();
    if (!s) return NaN;
    const m = s.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?/);
    if (m) return Date.parse(`${m[1]}T${m[2]}:${m[3] || '00'}+07:00`);
    const dOnly = s.match(/^(\d{4}-\d{2}-\d{2})$/);
    if (dOnly) return Date.parse(`${dOnly[1]}T00:00:00+07:00`);
    return Date.parse(s);
  },

  formatPrepElapsed(ms) {
    if (!Number.isFinite(ms) || ms < 0) return 'Vừa phát sinh';
    const totalMins = Math.floor(ms / 60000);
    if (totalMins < 1) return 'Vừa phát sinh';
    const days = Math.floor(totalMins / 1440);
    const hours = Math.floor((totalMins % 1440) / 60);
    const mins = totalMins % 60;
    if (days > 0) return hours > 0 ? `${days} ngày ${hours} giờ` : `${days} ngày`;
    if (hours > 0) return mins > 0 ? `${hours} giờ ${mins} phút` : `${hours} giờ`;
    return `${mins} phút`;
  },

  renderPrepSummary(container) {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop || 'all';
    const rawMode = Store.state.filters.prepMode;
    const mode = (rawMode === 'pending' || rawMode === 'processed' || rawMode === 'packed_day') ? rawMode : 'processed';
    const nowMs = Date.now();
    const LATE_THRESHOLD_MS = 12 * 3600 * 1000;

    const pad = (n) => String(n).padStart(2, '0');
    const toYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const todayYmd = toYmd(new Date());
    const yestYmd = toYmd(new Date(Date.now() - 86400000));
    const selectedDate = Store.state.filters.prepDate || todayYmd;
    Store.state.filters.prepDate = selectedDate;
    const fmtDmy = (ymd) => String(ymd || '').split('-').reverse().join('/');
    const shiftYmd = (ymd, delta) => {
      const d = new Date(`${ymd}T00:00:00`);
      if (isNaN(d.getTime())) return todayYmd;
      d.setDate(d.getDate() + delta);
      return toYmd(d);
    };

    const allShopOrders = (Store.state.data.orders || []).filter((o) => sf === 'all' || o.shop_id === sf);
    const pendingList = allShopOrders.filter((o) => o.status === 'Chờ xử lý' || o.status === 'Chờ lấy hàng');
    const processedList = allShopOrders.filter((o) => o.status === 'Đã xử lý');
    const packedDayList = allShopOrders
      .filter((o) => {
        const pt = String(o.prepared_time || '').trim();
        return pt.startsWith(selectedDate) && o.status !== 'Đã hủy' && o.status !== 'Hoàn trả';
      })
      .sort((a, b) => String(b.prepared_time || '').localeCompare(String(a.prepared_time || '')));

    const allModeOrders = mode === 'packed_day'
      ? packedDayList
      : (mode === 'processed' ? processedList : pendingList)
          .slice().sort((a, b) => String((mode === 'processed' ? a.prepared_time : '') || a.paid_time || a.time || '').localeCompare(String((mode === 'processed' ? b.prepared_time : '') || b.paid_time || b.time || '')));

    const masterById = new Map((Store.state.data.masterProducts || []).map((m) => [m.id, m]));
    const countOrderUnits = (order) => {
      const lines = (Array.isArray(order.items) && order.items.length > 0)
        ? order.items
        : [{ sku_id: order.sku_id, product: order.product, variant: '', qty: order.qty || 1 }];
      let totalU = 0;
      lines.forEach((it) => {
        if (Store.isGiftItem && Store.isGiftItem(it.product, it.variant)) return;
        const rawQty = Math.max(1, Number(it.qty) || 1);
        const matchedSku = Store.findMatchingSku ? Store.findMatchingSku(order.shop_id, it.sku_id, it.product, it.variant) : null;
        const master = matchedSku && matchedSku.master_id ? masterById.get(matchedSku.master_id) : null;
        if (!master) return;
        const pack = Math.max(1, Math.round(Number(matchedSku.pack_qty) || 1));
        totalU += rawQty * pack;
      });
      return totalU;
    };

    // Chia phiếu nhặt hàng theo khung 2 giờ từ 07:30 đến 17:30 (tự ẩn khung trống)
    const prepBatches = [];
    if (mode === 'processed' && allModeOrders.length > 0) {
      const START_MIN = 7 * 60 + 30;
      const END_MIN = 17 * 60 + 30;
      const STEP_MIN = 120;
      const fmtMin = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
      const uniqueDates = new Set();
      const orderSlotInfo = allModeOrders.map((o) => {
        const raw = String(o.prepared_time || o.paid_time || o.time || '').trim();
        const ymd = raw.slice(0, 10) || todayYmd;
        const hhmm = raw.slice(11, 16);
        const parts = hhmm.split(':').map(Number);
        const mins = (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1]))
          ? (parts[0] * 60 + parts[1])
          : START_MIN;
        uniqueDates.add(ymd);
        let sortMin, slotLabel, slotId;
        if (mins < START_MIN) {
          sortMin = -1;
          slotLabel = 'Trước 07:30';
          slotId = 'before_0730';
        } else if (mins >= END_MIN) {
          sortMin = END_MIN + 1;
          slotLabel = 'Sau 17:30';
          slotId = 'after_1730';
        } else {
          const idx = Math.floor((mins - START_MIN) / STEP_MIN);
          const sMin = START_MIN + idx * STEP_MIN;
          const eMin = Math.min(END_MIN, sMin + STEP_MIN);
          sortMin = sMin;
          slotLabel = `${fmtMin(sMin)} – ${fmtMin(eMin)}`;
          slotId = `${sMin}_${eMin}`;
        }
        return { o, ymd, sortMin, slotLabel, slotId };
      });
      const multiDay = uniqueDates.size > 1;
      const slotMap = new Map();
      orderSlotInfo.forEach(({ o, ymd, sortMin, slotLabel, slotId }) => {
        const key = `${mode}_${ymd}_${slotId}`;
        if (!slotMap.has(key)) {
          const dispLabel = multiDay ? `${fmtDmy(ymd).slice(0, 5)} · ${slotLabel}` : slotLabel;
          slotMap.set(key, {
            key,
            ymd,
            sortMin,
            label: dispLabel,
            orders: [],
            units: 0,
            shopCounts: { shopee_api: 0, shopee_manual: 0, tiktok_api: 0 }
          });
        }
        const g = slotMap.get(key);
        g.orders.push(o);
        g.units += countOrderUnits(o);
        if (g.shopCounts[o.shop_id] !== undefined) g.shopCounts[o.shop_id] += 1;
      });
      Array.from(slotMap.values())
        .filter((g) => g.orders.length > 0)
        .sort((a, b) => a.ymd.localeCompare(b.ymd) || a.sortMin - b.sortMin)
        .forEach((g, idx) => prepBatches.push({ ...g, index: idx + 1 }));
    }

    let selectedSlotKey = Store.state.filters.prepSlotKey;
    if (mode !== 'processed' || prepBatches.length === 0) {
      selectedSlotKey = null;
    } else if (selectedSlotKey === undefined) {
      selectedSlotKey = prepBatches[0].key;
      Store.state.filters.prepSlotKey = selectedSlotKey;
    } else if (selectedSlotKey !== null && !prepBatches.some((b) => b.key === selectedSlotKey)) {
      selectedSlotKey = prepBatches[0].key;
      Store.state.filters.prepSlotKey = selectedSlotKey;
    }
    const activeBatch = selectedSlotKey ? prepBatches.find((b) => b.key === selectedSlotKey) : null;
    const prepOrders = activeBatch ? activeBatch.orders : allModeOrders;

    const byShopOrders = { shopee_api: 0, shopee_manual: 0, tiktok_api: 0 };
    const masterPick = new Map();
    let lateCount = 0;

    const prepOrderMeta = prepOrders.map((o) => {
      const isProcessed = o.status === 'Đã xử lý';
      const prepTimeStr = String(o.prepared_time || '').trim();
      const prepMs = prepTimeStr ? this.parseOrderTimeMs(prepTimeStr) : NaN;
      const elapsedMs = Number.isFinite(prepMs) ? Math.max(0, nowMs - prepMs) : NaN;
      const isLate = mode === 'processed' && isProcessed && Number.isFinite(elapsedMs) && elapsedMs > LATE_THRESHOLD_MS;
      if (isLate) lateCount += 1;
      return { o, isProcessed, prepTimeStr, elapsedMs, isLate };
    });

    if (mode !== 'packed_day') {
      prepOrderMeta.sort((a, b) => {
        if (a.isLate !== b.isLate) return a.isLate ? -1 : 1;
        if (a.isProcessed && b.isProcessed) return String(a.prepTimeStr || '9').localeCompare(String(b.prepTimeStr || '9'));
        return 0;
      });
    }

    prepOrders.forEach((o) => {
      if (byShopOrders[o.shop_id] !== undefined) byShopOrders[o.shop_id] += 1;
      const lines = (Array.isArray(o.items) && o.items.length > 0)
        ? o.items
        : [{ sku_id: o.sku_id, product: o.product, variant: '', qty: o.qty || 1 }];

      lines.forEach((it) => {
        if (Store.isGiftItem && Store.isGiftItem(it.product, it.variant)) return;
        const rawQty = Math.max(1, Number(it.qty) || 1);
        const matchedSku = Store.findMatchingSku ? Store.findMatchingSku(o.shop_id, it.sku_id, it.product, it.variant) : null;
        const master = matchedSku && matchedSku.master_id ? masterById.get(matchedSku.master_id) : null;
        if (!master) return;

        const pack = Math.max(1, Math.round(Number(matchedSku.pack_qty) || 1));
        const units = rawQty * pack;
        if (!masterPick.has(master.id)) {
          masterPick.set(master.id, {
            id: master.id,
            code: master.code || '-',
            name: master.name || 'Sản phẩm chính',
            unit: 'Hộp',
            total: 0,
            byShop: { shopee_api: 0, shopee_manual: 0, tiktok_api: 0 },
            orderIds: new Set()
          });
        }
        const rec = masterPick.get(master.id);
        rec.total += units;
        if (rec.byShop[o.shop_id] !== undefined) rec.byShop[o.shop_id] += units;
        rec.orderIds.add(o.order_id);
      });
    });

    const masterRows = Array.from(masterPick.values()).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
    const pickedUpCnt = mode === 'packed_day' ? prepOrders.filter(o => o.status !== 'Đã xử lý' && o.status !== 'Chờ xử lý' && o.status !== 'Chờ lấy hàng').length : 0;
    const waitingShipCnt = mode === 'packed_day' ? prepOrders.filter(o => o.status === 'Đã xử lý').length : 0;

    const colSpan = mode === 'packed_day' ? 5 : 4;

    const renderOrderRowsHtml = (items) => {
      if (items.length === 0) {
        return `<tr><td colspan="${colSpan}" class="py-8 text-center text-slate-400">${mode === 'packed_day' ? `Không có đơn nào ghi nhận đóng hàng ngày ${fmtDmy(selectedDate)}.` : 'Không có đơn hàng nào.'}</td></tr>`;
      }
      return items.map(({ o, isProcessed, prepTimeStr, elapsedMs, isLate }) => {
        const meta = Store.SHOPS[o.shop_id] || Store.SHOPS.shopee_manual;
        const rawOrderTime = String(o.paid_time || o.time || '').slice(0, 16);
        const orderMs = rawOrderTime ? this.parseOrderTimeMs(rawOrderTime) : NaN;
        const orderElapsedMs = Number.isFinite(orderMs) ? Math.max(0, nowMs - orderMs) : NaN;
        const elapsedText = Number.isFinite(elapsedMs) ? this.formatPrepElapsed(elapsedMs) : '';
        const orderElapsedText = Number.isFinite(orderElapsedMs) ? this.formatPrepElapsed(orderElapsedMs) : '';
        const isWarnSoon = !isLate && Number.isFinite(elapsedMs) && elapsedMs >= 6 * 3600 * 1000;

        let timeCellHtml = '';
        if (mode === 'packed_day') {
          const hhmm = prepTimeStr.slice(11, 16) || '—';
          timeCellHtml = `<span class="font-semibold text-slate-800">${this.escHtml(hhmm)}</span> <span class="text-[11px] text-slate-400">(${fmtDmy(selectedDate).slice(0, 5)})</span>`;
        } else if (isProcessed) {
          timeCellHtml = prepTimeStr
            ? `<div class="flex items-center gap-2">
                 <span class="font-semibold ${isLate ? 'text-rose-700' : isWarnSoon ? 'text-amber-700' : 'text-slate-800'}">${this.escHtml(prepTimeStr.slice(0, 16))}</span>
                 <span class="text-[11px] ${isLate ? 'px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold' : 'text-slate-400'}">${isLate ? `Quá ${this.escHtml(elapsedText)} · Trễ` : `Đã qua ${this.escHtml(elapsedText)}`}</span>
               </div>`
            : `<span class="text-slate-400 text-[11px]">Chưa có mốc giờ</span>`;
        } else {
          timeCellHtml = `<div class="flex items-center gap-2">
               <span class="font-semibold text-slate-800">${this.escHtml(rawOrderTime || '—')}</span>
               ${orderElapsedText ? `<span class="text-[11px] text-slate-400">${this.escHtml(orderElapsedText)} trước</span>` : ''}
             </div>`;
        }

        const rawLines = (Array.isArray(o.items) && o.items.length > 0)
          ? o.items
          : [{ sku_id: o.sku_id, product: o.product, variant: '', qty: o.qty || 1 }];
        const mainLines = rawLines.filter((it) => !(Store.isGiftItem && Store.isGiftItem(it.product, it.variant)));
        const showLines = mainLines.length > 0 ? mainLines : rawLines;
        const itemsHtml = showLines.map((it) => `<span class="inline-block mr-3">${this.escHtml(it.product || '')}${it.variant ? ` <span class="text-slate-400">[${this.escHtml(it.variant)}]</span>` : ''} <strong class="text-slate-900">×${it.qty || 1}</strong></span>`).join('');
        const searchText = `${o.order_id || ''} ${showLines.map(it => `${it.product || ''} ${it.variant || ''}`).join(' ')}`.toLowerCase();

        const statusLabel = o.status === 'Đã xử lý' ? 'Chờ shipper lấy' : o.status;
        const statusCls = o.status === 'Đã xử lý'
          ? 'bg-sky-50 text-sky-700'
          : (o.status === 'Đang giao' || o.status === 'Đã giao' || o.status === 'Hoàn thành')
            ? 'bg-emerald-50 text-emerald-700'
            : (this.STATUS_BADGES[o.status] || 'bg-slate-100 text-slate-700');

        return `
          <tr class="hover:bg-slate-50/80 cursor-pointer ${isLate ? 'bg-rose-50/40' : ''}" data-prep-oid="${this.escHtml(o.order_id)}" data-prep-search="${this.escHtml(searchText)}">
            <td class="py-2 px-4 font-mono font-semibold text-brand-700 whitespace-nowrap">${this.escHtml(o.order_id)}</td>
            <td class="py-2 px-3 whitespace-nowrap">${timeCellHtml}</td>
            <td class="py-2 px-3 whitespace-nowrap"><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.badgeBg} ${meta.badgeText}">${meta.name}</span></td>
            <td class="py-2 px-3 text-slate-700">${itemsHtml}</td>
            ${mode === 'packed_day' ? `<td class="py-2 px-4 text-center whitespace-nowrap"><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusCls}">${this.escHtml(statusLabel)}</span></td>` : ''}
          </tr>
        `;
      }).join('');
    };

    container.innerHTML = `
      <div class="space-y-3.5">
        <div class="flex flex-wrap items-center justify-between gap-2.5">
          <div class="flex flex-wrap items-center gap-2">
            <div class="inline-flex bg-slate-200/70 p-1 rounded-xl text-xs" id="prep-mode-tabs">
              <button type="button" data-pmode="processed" class="px-3 py-1.5 rounded-lg font-semibold transition ${mode === 'processed' ? 'bg-sky-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}">Đã xử lý (${processedList.length})</button>
              <button type="button" data-pmode="pending" class="px-3 py-1.5 rounded-lg font-semibold transition ${mode === 'pending' ? 'bg-amber-500 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}">Chưa xử lý (${pendingList.length})</button>
              <button type="button" data-pmode="packed_day" class="px-3 py-1.5 rounded-lg font-semibold transition ${mode === 'packed_day' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}">Đã đóng trong ngày (${packedDayList.length})</button>
            </div>
            ${mode === 'packed_day' ? `
              <div class="inline-flex items-center bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden text-xs">
                <button type="button" id="prep-prev-day" class="px-2 py-1.5 hover:bg-slate-100 text-slate-600 transition" title="Ngày trước"><i data-lucide="chevron-left" class="w-3.5 h-3.5"></i></button>
                <input type="date" id="prep-date-inp" value="${selectedDate}" max="${todayYmd}" class="px-1.5 py-1 text-xs font-semibold text-slate-800 focus:outline-none bg-transparent" />
                <button type="button" id="prep-next-day" class="px-2 py-1.5 hover:bg-slate-100 text-slate-600 transition disabled:opacity-30" ${selectedDate >= todayYmd ? 'disabled' : ''} title="Ngày sau"><i data-lucide="chevron-right" class="w-3.5 h-3.5"></i></button>
              </div>
              <button type="button" id="btn-prep-export-misa" ${packedDayList.length === 0 ? 'disabled' : ''} class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-semibold shadow-sm transition">
                <i data-lucide="file-spreadsheet" class="w-3.5 h-3.5"></i> Xuất MISA
              </button>
            ` : (lateCount > 0 ? `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 border border-rose-200"><i data-lucide="alert-triangle" class="w-3.5 h-3.5"></i> ${lateCount} đơn quá 12h</span>` : '')}
          </div>
        </div>

        ${mode === 'processed' && prepBatches.length > 0 ? `
          <div id="prep-batch-cards" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            ${prepBatches.map((b) => {
              const isSelected = activeBatch && activeBatch.key === b.key;
              return `
                <div role="button" tabindex="0" data-slot-key="${this.escHtml(b.key)}" class="prep-batch-card text-left p-3 rounded-xl border transition cursor-pointer select-none ${
                  isSelected
                    ? 'border-[#6E3264] bg-[#faf4f9] ring-2 ring-[#6E3264]/15 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                }">
                  <div class="mb-1.5">
                    <span class="text-xs font-extrabold ${isSelected ? 'text-[#6E3264]' : 'text-slate-900'}">Phiếu #${b.index} · ${this.escHtml(b.label)}</span>
                  </div>
                  <div class="flex items-baseline justify-between text-xs tabular-nums">
                    <span class="font-bold text-slate-900">${b.orders.length} đơn</span>
                    <span class="font-bold text-[#6E3264]">${b.units.toLocaleString('vi-VN')} Hộp</span>
                  </div>
                  <div class="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                    <span>SP thường: <strong class="text-slate-800">${b.shopCounts.shopee_api}</strong></span>
                    <span>·</span>
                    <span>Mall: <strong class="text-slate-800">${b.shopCounts.shopee_manual}</strong></span>
                    <span>·</span>
                    <span>TikTok: <strong class="text-slate-800">${b.shopCounts.tiktok_api}</strong></span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : ''}

        ${mode !== 'pending' ? `
        <div class="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div class="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <i data-lucide="package-check" class="w-4 h-4 text-brand-600"></i>
              <h3 class="text-xs sm:text-sm font-bold text-slate-900">${mode === 'packed_day'
                ? `Tổng Hợp Sản Phẩm Đã Đóng Ngày ${fmtDmy(selectedDate)}`
                : (activeBatch ? `Phiếu Nhặt Hàng · Phiếu #${activeBatch.index} (${this.escHtml(activeBatch.label)})` : 'Phiếu Nhặt Hàng Theo Sản Phẩm Chính')}</h3>
            </div>

          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs border-collapse tabular-nums">
              <thead>
                <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                  <th class="py-2 px-4 font-semibold w-28">Mã SP</th>
                  <th class="py-2 px-3 font-semibold">Tên Sản Phẩm Chính</th>
                  <th class="py-2 px-3 font-semibold text-right w-28">Shopee Thường</th>
                  <th class="py-2 px-3 font-semibold text-right w-28">Shopee Mall</th>
                  <th class="py-2 px-3 font-semibold text-right w-28">TikTok Shop</th>
                  <th class="py-2 px-4 font-semibold text-right w-32">${mode === 'packed_day' ? 'Tổng Đã Đóng' : 'Tổng Cần Lấy'}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${masterRows.length === 0 ? `
                  <tr><td colspan="6" class="py-8 text-center text-slate-400">${mode === 'packed_day' ? `Không có Sản phẩm chính nào ghi nhận đóng hàng ngày ${fmtDmy(selectedDate)}.` : 'Không có Sản phẩm chính nào cần chuẩn bị ở trạng thái này.'}</td></tr>
                ` : masterRows.map((r) => `
                  <tr class="hover:bg-slate-50/80">
                    <td class="py-2 px-4 font-mono text-[11px] font-semibold text-slate-600 whitespace-nowrap">${this.escHtml(r.code)}</td>
                    <td class="py-2 px-3 font-medium text-slate-900">${this.escHtml(r.name)}</td>
                    <td class="py-2 px-3 text-right text-slate-600">${r.byShop.shopee_api || '—'}</td>
                    <td class="py-2 px-3 text-right text-slate-600">${r.byShop.shopee_manual || '—'}</td>
                    <td class="py-2 px-3 text-right text-slate-600">${r.byShop.tiktok_api || '—'}</td>
                    <td class="py-2 px-4 text-right whitespace-nowrap">
                      <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${mode === 'packed_day' ? 'bg-emerald-50 text-emerald-700' : 'bg-brand-50 text-brand-700'}">${r.total.toLocaleString('vi-VN')} ${this.escHtml(r.unit)}</span>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
        ` : ''}

        <div class="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div class="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <i data-lucide="clipboard-list" class="w-4 h-4 text-slate-500"></i>
              <h3 class="text-xs sm:text-sm font-bold text-slate-900">${mode === 'packed_day'
                ? `Danh Sách ${prepOrders.length} Đơn Đã Đóng Ngày ${fmtDmy(selectedDate)}`
                : `Danh Sách ${prepOrders.length} Đơn Hàng (${mode === 'processed' ? 'Đã xử lý' : 'Chưa xử lý'})`}</h3>
              ${mode === 'packed_day' ? `<span class="text-[11px] text-slate-500">· <strong class="text-emerald-700">${pickedUpCnt} đã giao ship</strong> / <strong class="text-sky-700">${waitingShipCnt} chờ ship lấy</strong></span>` : ''}
            </div>
            <div class="relative w-full sm:w-64">
              <i data-lucide="search" class="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2"></i>
              <input type="text" id="prep-order-search" placeholder="Tìm mã đơn, sản phẩm..." class="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
          </div>
          <div class="overflow-x-auto max-h-[460px]">
            <table class="w-full text-left text-xs border-collapse tabular-nums">
              <thead>
                <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                  <th class="py-2 px-4 font-semibold">Mã Đơn</th>
                  <th class="py-2 px-3 font-semibold">${mode === 'packed_day' ? 'Giờ Đóng Hàng' : (mode === 'processed' ? 'Thời Gian Chuẩn Bị' : 'Thời Gian Đặt Đơn')}</th>
                  <th class="py-2 px-3 font-semibold">Gian Hàng</th>
                  <th class="py-2 px-3 font-semibold">Sản Phẩm Trong Đơn</th>
                  ${mode === 'packed_day' ? '<th class="py-2 px-4 font-semibold text-center">Tình Trạng Giao</th>' : ''}
                </tr>
              </thead>
              <tbody id="prep-orders-tbody" class="divide-y divide-slate-100">
                ${renderOrderRowsHtml(prepOrderMeta)}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();

    const modeTabs = document.getElementById('prep-mode-tabs');
    if (modeTabs) {
      modeTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-pmode]');
        if (!btn) return;
        Store.state.filters.prepMode = btn.dataset.pmode;
        Store.state.filters.prepSlotKey = undefined;
        window.OmniApp.renderCurrentPage();
      });
    }

    const batchCardsWrap = document.getElementById('prep-batch-cards');
    if (batchCardsWrap) {
      batchCardsWrap.addEventListener('click', (e) => {
        const card = e.target.closest('[data-slot-key]');
        if (!card) return;
        const k = card.dataset.slotKey;
        Store.state.filters.prepSlotKey = (Store.state.filters.prepSlotKey === k) ? null : k;
        window.OmniApp.renderCurrentPage();
      });
    }

    const prevDayBtn = document.getElementById('prep-prev-day');
    if (prevDayBtn) {
      prevDayBtn.addEventListener('click', () => {
        Store.state.filters.prepDate = shiftYmd(selectedDate, -1);
        window.OmniApp.renderCurrentPage();
      });
    }
    const nextDayBtn = document.getElementById('prep-next-day');
    if (nextDayBtn) {
      nextDayBtn.addEventListener('click', () => {
        const nxt = shiftYmd(selectedDate, 1);
        if (nxt <= todayYmd) {
          Store.state.filters.prepDate = nxt;
          window.OmniApp.renderCurrentPage();
        }
      });
    }
    const dateInp = document.getElementById('prep-date-inp');
    if (dateInp) {
      dateInp.addEventListener('change', (e) => {
        if (e.target.value) {
          Store.state.filters.prepDate = e.target.value;
          window.OmniApp.renderCurrentPage();
        }
      });
    }
    const misaExpBtn = document.getElementById('btn-prep-export-misa');
    if (misaExpBtn) {
      misaExpBtn.addEventListener('click', async () => {
        const origHtml = misaExpBtn.innerHTML;
        misaExpBtn.disabled = true;
        misaExpBtn.textContent = 'Đang xuất...';
        try {
          const resp = await fetch('/api/v1/export/misa-packed-day', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ date: selectedDate, shopId: sf })
          });
          if (!resp.ok) {
            const j = await resp.json().catch(() => ({}));
            throw new Error(j.error || `Lỗi xuất MISA (${resp.status})`);
          }
          const blob = await resp.blob();
          const encName = resp.headers.get('X-Export-Filename-Encoded');
          const dmyDash = selectedDate.split('-').reverse().join('-');
          const fname = encName ? decodeURIComponent(encName) : `Mẫu Bán hàng Misa ${dmyDash}.xlsx`;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fname;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          const ordCnt = resp.headers.get('X-Export-Orders') || packedDayList.length;
          Store.showToast(`Đã xuất ${fname} (${ordCnt} đơn)!`);
        } catch (err) {
          Store.showToast(err.message || 'Không thể xuất file MISA.', 'error');
        } finally {
          misaExpBtn.disabled = false;
          misaExpBtn.innerHTML = origHtml;
          if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
        }
      });
    }

    const prepTbody = document.getElementById('prep-orders-tbody');
    if (prepTbody) {
      prepTbody.addEventListener('click', (e) => {
        const tr = e.target.closest('tr[data-prep-oid]');
        if (!tr) return;
        this.openOrderDetailModal(tr.dataset.prepOid);
      });
    }

    const searchInp = document.getElementById('prep-order-search');
    if (searchInp && prepTbody) {
      searchInp.addEventListener('input', () => {
        const q = searchInp.value.trim().toLowerCase();
        prepTbody.querySelectorAll('tr[data-prep-oid]').forEach((tr) => {
          const hay = tr.dataset.prepSearch || '';
          tr.classList.toggle('hidden', !!q && !hay.includes(q));
        });
      });
    }

    const syncBtn = document.getElementById('btn-prep-sync-fast');
    if (syncBtn) {
      syncBtn.addEventListener('click', async () => {
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        const todayStr = fmt(now);
        const yestStr = fmt(new Date(now.getTime() - 86400000));
        const shopsToSync = sf === 'all' ? ['shopee_manual', 'shopee_api', 'tiktok_api'] : [sf];

        syncBtn.disabled = true;
        const origHtml = syncBtn.innerHTML;
        syncBtn.textContent = 'Đang cập nhật...';

        let okCount = 0;
        const errs = [];
        for (const sid of shopsToSync) {
          try {
            const resp = await fetch(`/api/v1/sync/${sid}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ days: 2, startDate: yestStr, endDate: todayStr })
            });
            const data = await resp.json();
            if (!resp.ok) throw new Error(data.error || 'Lỗi đồng bộ');
            okCount += 1;
          } catch (err) {
            errs.push(`${Store.SHOPS[sid]?.name || sid}: ${err.message}`);
          }
        }

        if (Store.initCloudSync) await Store.initCloudSync(() => window.OmniApp.renderCurrentPage());
        if (okCount > 0) {
          Store.showToast(`Đã cập nhật ${okCount}/${shopsToSync.length} shop (Hôm qua → Hôm nay)!`);
        }
        if (errs.length > 0) {
          Store.showToast(`Chưa đồng bộ được: ${errs.join(' · ')}`, 'error');
        }
        syncBtn.disabled = false;
        syncBtn.innerHTML = origHtml;
      });
    }

    const printBtn = document.getElementById('btn-prep-print');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        this.printPrepList({ modeLabel, prepOrders, byShopOrders, masterRows, lateCount });
      });
    }
  },

  printPrepList({ modeLabel, prepOrders, byShopOrders, masterRows, lateCount }) {
    const Store = window.OmniStore;
    const nowStr = new Date().toLocaleString('vi-VN');
    const win = window.open('', '_blank', 'width=860,height=720');
    if (!win) {
      Store.showToast('Trình duyệt đang chặn cửa sổ in. Hãy cho phép popup và thử lại.', 'error');
      return;
    }
    win.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Phiếu nhặt hàng - Fyto Ecom</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; padding: 24px; font-size: 13px; }
        h1 { font-size: 18px; margin: 0 0 4px; }
        .meta { color: #475569; font-size: 12px; margin-bottom: 16px; }
        .stats { display: flex; gap: 16px; margin-bottom: 16px; padding: 10px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
        th, td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; }
        th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
        .num { text-align: right; }
        .bold { font-weight: 700; }
        @media print { body { padding: 0; } }
      </style></head><body>
      <h1>PHIẾU NHẶT HÀNG — FYTO ECOM</h1>
      <div class="meta">Trạng thái: <strong>${this.escHtml(modeLabel)}</strong> · In lúc: ${this.escHtml(nowStr)}${lateCount > 0 ? ` · <strong>Cảnh báo giao trễ: ${lateCount} đơn quá 12h</strong>` : ''}</div>
      <div class="stats">
        <div><strong>Tổng đơn:</strong> ${prepOrders.length}</div>
        <div><strong>Shopee Thường:</strong> ${byShopOrders.shopee_api}</div>
        <div><strong>Shopee Mall:</strong> ${byShopOrders.shopee_manual}</div>
        <div><strong>TikTok Shop:</strong> ${byShopOrders.tiktok_api}</div>
      </div>
      <h3>Sản phẩm chính cần lấy</h3>
      <table><thead><tr><th>Mã SP</th><th>Tên Sản phẩm chính</th><th class="num">Shopee Thường</th><th class="num">Shopee Mall</th><th class="num">TikTok</th><th class="num">Tổng cần lấy</th></tr></thead><tbody>
        ${masterRows.length === 0 ? '<tr><td colspan="6">Không có sản phẩm chính nào.</td></tr>' : masterRows.map((r) => `<tr>
          <td>${this.escHtml(r.code)}</td><td>${this.escHtml(r.name)}</td>
          <td class="num">${r.byShop.shopee_api || ''}</td><td class="num">${r.byShop.shopee_manual || ''}</td><td class="num">${r.byShop.tiktok_api || ''}</td>
          <td class="num bold">${r.total} ${this.escHtml(r.unit)}</td>
        </tr>`).join('')}
      </tbody></table>
      <script>window.onload = function(){ window.print(); };</script>
      </body></html>`);
    win.document.close();
  }
};
