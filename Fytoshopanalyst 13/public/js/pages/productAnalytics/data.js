/**
 * Tính sản lượng & doanh số theo sản phẩm chính, tháng, tuần.
 */
export const productAnalyticsData = {
  shortProductLabel(name) {
    let out = String(name || '').trim();
    out = out.replace(/^(?:thực\s*phẩm\s*bảo\s*v[ệếe]\s*sức\s*kh[ỏo]e|tpbvsk|thực\s*phẩm\s*chức\s*năng|tpcn)\s+/i, '');
    out = out.replace(/\s+(\d+)\s*(ml|g|mg|viên|lọ|hộp)\b/gi, ' $1$2');
    out = out.replace(/\s+/g, ' ').trim();
    return out.length > 22 ? `${out.slice(0, 22)}…` : out;
  },

  extractOrderMasterLines(o, masterMap) {
    const Store = window.OmniStore;
    const out = [];
    const rawLines = (Array.isArray(o.items) && o.items.length > 0)
      ? o.items
      : [{ sku_id: o.sku_id, product: o.product, variant: o.variant || '', qty: o.qty || 1, gmv: Number(o.gmv) || 0 }];

    const totalItemQty = rawLines.reduce((s, it) => s + (Number(it.qty) || 1), 0) || 1;
    const hasExactGmv = rawLines.some((it) => typeof it.gmv === 'number');

    for (const it of rawLines) {
      if (Store.isGiftItem && Store.isGiftItem(it.product, it.variant)) continue;
      const q = Number(it.qty) || 1;
      const g = hasExactGmv ? (Number(it.gmv) || 0) : Math.round((Number(o.gmv) || 0) * (q / totalItemQty));
      const matchedSku = Store.findMatchingSku(o.shop_id, it.sku_id, it.product, it.variant);
      const masterId = matchedSku ? matchedSku.master_id : '';
      if (!masterId || (masterMap && !masterMap[masterId])) {
        out.push({ mapped: false, masterId: '', eqQty: q, gmv: g });
        continue;
      }
      const skuPack = Math.max(1, Math.round(Number(matchedSku.pack_qty) || 1));
      const pack = skuPack > 1 ? skuPack : Store.detectPackQty(it.product, it.variant);
      out.push({ mapped: true, masterId, eqQty: q * pack, gmv: g });
    }
    return out;
  },

  buildMasterStats() {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop;
    const win = Store.getActiveTimeWindow();
    const masters = Store.state.data.masterProducts || [];

    const map = {};
    masters.forEach((m) => {
      const st = Store.getMasterStockStats(m);
      map[m.id] = {
        id: m.id,
        code: m.code,
        name: m.name,
        unit: 'Hộp',
        ordersSet: new Set(),
        qty: 0,
        gmv: 0,
        cancelledQty: 0,
        shopsSet: new Set(),
        stockRemaining: st.remaining
      };
    });

    const ordersInWin = (Store.state.data.orders || []).filter((o) => {
      const d = String(o.time || '').slice(0, 10);
      const inTime = !d || (d >= win.start && d <= win.end);
      const inShop = sf === 'all' || o.shop_id === sf;
      return inTime && inShop;
    });

    let unmappedLines = 0;

    for (const o of ordersInWin) {
      if (o.status === 'Chưa thanh toán') continue;
      const isCancelled = o.status === 'Đã hủy' || o.status === 'Hoàn trả';
      const lines = this.extractOrderMasterLines(o, map);
      for (const ln of lines) {
        if (!ln.mapped) {
          unmappedLines += 1;
          continue;
        }
        const rec = map[ln.masterId];
        rec.shopsSet.add(o.shop_id);
        if (isCancelled) {
          rec.cancelledQty += ln.eqQty;
        } else {
          rec.ordersSet.add(o.order_id);
          rec.qty += ln.eqQty;
          rec.gmv += ln.gmv;
        }
      }
    }

    const list = Object.values(map).map((p) => ({
      ...p,
      orders: p.ordersSet.size,
      shops: Array.from(p.shopsSet)
    }));

    const totalQty = list.reduce((s, p) => s + p.qty, 0);
    const totalGmv = list.reduce((s, p) => s + p.gmv, 0);
    list.forEach((p) => {
      p.gmvShare = totalGmv > 0 ? (p.gmv / totalGmv) * 100 : 0;
    });

    return { list, totalQty, totalGmv, unmappedLines };
  },

  buildMonthlyTrend(masterIdFilter = 'all') {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop || 'all';
    const masters = Store.state.data.masterProducts || [];
    const masterMap = {};
    masters.forEach((m) => { masterMap[m.id] = m; });

    const byMonth = {};
    const orders = Store.state.data.orders || [];

    for (const o of orders) {
      if (sf !== 'all' && o.shop_id !== sf) continue;
      if (o.status === 'Đã hủy' || o.status === 'Hoàn trả' || o.status === 'Chưa thanh toán') continue;
      const ym = String(o.time || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(ym)) continue;

      const lines = this.extractOrderMasterLines(o, masterMap);
      let orderQty = 0;
      let orderGmv = 0;
      let matchedAny = false;

      for (const ln of lines) {
        if (!ln.mapped) continue;
        if (masterIdFilter !== 'all' && ln.masterId !== masterIdFilter) continue;
        orderQty += ln.eqQty;
        orderGmv += ln.gmv;
        matchedAny = true;
      }
      if (!matchedAny) continue;

      if (!byMonth[ym]) byMonth[ym] = { ym, qty: 0, gmv: 0, ordersSet: new Set() };
      byMonth[ym].qty += orderQty;
      byMonth[ym].gmv += orderGmv;
      byMonth[ym].ordersSet.add(o.order_id);
    }

    const sorted = Object.values(byMonth)
      .sort((a, b) => a.ym.localeCompare(b.ym))
      .map((m) => ({
        ym: m.ym,
        label: `T${Number(m.ym.slice(5, 7))}/${m.ym.slice(0, 4)}`,
        qty: m.qty,
        gmv: m.gmv,
        orders: m.ordersSet.size
      }));

    for (let i = 0; i < sorted.length; i++) {
      const prev = i > 0 ? sorted[i - 1].qty : 0;
      sorted[i].qtyChangePct = prev > 0 ? ((sorted[i].qty - prev) / prev) * 100 : null;
    }
    return sorted;
  },

  getAvailableMonths() {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop || 'all';
    const set = new Set();
    (Store.state.data.orders || []).forEach((o) => {
      if (sf !== 'all' && o.shop_id !== sf) return;
      const ym = String(o.time || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) set.add(ym);
    });
    const win = Store.getActiveTimeWindow();
    const activeYm = String(win.end || win.start || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(activeYm)) set.add(activeYm);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  },

  buildWeeklyInMonth(ym) {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop || 'all';
    const [yStr, mStr] = String(ym || '').split('-');
    const year = Number(yStr) || new Date().getFullYear();
    const month = Number(mStr) || (new Date().getMonth() + 1);
    const daysInMonth = new Date(year, month, 0).getDate();

    const buckets = [
      { idx: 1, startDay: 1, endDay: 7, label: 'Tuần 1 (01–07)', gmv: 0, qty: 0, orders: 0 },
      { idx: 2, startDay: 8, endDay: 14, label: 'Tuần 2 (08–14)', gmv: 0, qty: 0, orders: 0 },
      { idx: 3, startDay: 15, endDay: 21, label: 'Tuần 3 (15–21)', gmv: 0, qty: 0, orders: 0 },
      { idx: 4, startDay: 22, endDay: 28, label: 'Tuần 4 (22–28)', gmv: 0, qty: 0, orders: 0 }
    ];
    if (daysInMonth > 28) {
      buckets.push({
        idx: 5,
        startDay: 29,
        endDay: daysInMonth,
        label: `Tuần 5 (29–${daysInMonth})`,
        gmv: 0,
        qty: 0,
        orders: 0
      });
    }

    const masters = Store.state.data.masterProducts || [];
    const masterMap = {};
    masters.forEach((m) => { masterMap[m.id] = m; });

    for (const o of (Store.state.data.orders || [])) {
      if (sf !== 'all' && o.shop_id !== sf) continue;
      if (o.status === 'Đã hủy' || o.status === 'Hoàn trả' || o.status === 'Chưa thanh toán') continue;
      const d = String(o.time || '').slice(0, 10);
      if (!d.startsWith(`${ym}-`)) continue;
      const dayNum = Number(d.slice(8, 10));
      if (!dayNum || dayNum < 1 || dayNum > daysInMonth) continue;

      const bIdx = Math.min(buckets.length - 1, Math.floor((dayNum - 1) / 7));
      const b = buckets[bIdx];
      b.orders += 1;
      b.gmv += Number(o.gmv) || 0;

      const lines = this.extractOrderMasterLines(o, masterMap);
      let orderEqQty = 0;
      for (const ln of lines) {
        if (ln.mapped) orderEqQty += ln.eqQty;
      }
      b.qty += orderEqQty > 0 ? orderEqQty : (Number(o.qty) || 1);
    }

    const totalGmv = buckets.reduce((s, b) => s + b.gmv, 0);
    const totalOrders = buckets.reduce((s, b) => s + b.orders, 0);
    let peak = null;
    buckets.forEach((b) => {
      b.gmvShare = totalGmv > 0 ? (b.gmv / totalGmv) * 100 : 0;
      if (!peak || b.gmv > peak.gmv) peak = b;
    });

    return { buckets, totalGmv, totalOrders, peak: peak && peak.gmv > 0 ? peak : null };
  }
};
