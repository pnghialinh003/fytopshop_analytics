/**
 * Cửa sổ nhập file quảng cáo và thêm / sửa chi phí.
 */
export const marketingModals = {
  openCsvModal() {
    const Store = window.OmniStore;
    const Imp = window.OmniImporters;

    window.OmniApp.openModal(`
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900">Nhập báo cáo Quảng cáo Shopee &amp; TikTok</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <div class="p-5 space-y-4 text-xs">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Gian hàng</label>
            <select id="ads-csv-shop" class="w-full border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 font-semibold">
              <option value="">Tự nhận diện theo Mã Người bán trong file</option>
              <option value="shopee_api">Shopee Thường</option>
              <option value="shopee_manual">Shopee Mall</option>
              <option value="tiktok_api">TikTok Shop</option>
            </select>
          </div>
          <label class="block border-2 border-dashed border-orange-300 hover:border-orange-500 rounded-xl p-6 text-center cursor-pointer transition bg-orange-50/40">
            <i data-lucide="upload" class="w-6 h-6 text-orange-600 mx-auto mb-2"></i>
            <div class="font-semibold text-slate-800">Chọn file CSV hoặc Excel Quảng cáo Shopee</div>
            <div class="text-[11px] text-slate-500 mt-1">Hỗ trợ CSV Dịch vụ Hiển thị Shopee và Excel Campaign overview data TikTok</div>
            <input type="file" id="ads-csv-file" accept=".csv,.xlsx,.xls" class="hidden" />
          </label>
          <div class="flex justify-end pt-2 border-t border-slate-100">
            <button type="button" data-close-modal class="px-4 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-medium">Đóng</button>
          </div>
        </div>
      </div>
    `);

    document.getElementById('ads-csv-file').addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const shopOverride = document.getElementById('ads-csv-shop').value;
      const isCsv = f.name.toLowerCase().endsWith('.csv');
      const rd = new FileReader();
      rd.onload = (ev) => {
        try {
          const res = Imp.importShopeeAdsFile(ev.target.result, isCsv, shopOverride);
          window.OmniApp.closeModal();
          Store.showToast(`Đã nạp ${res.count} chiến dịch quảng cáo ngày ${res.date.split('-').reverse().join('/')}!`);
          window.OmniApp.syncTimeUI();
          window.OmniApp.renderCurrentPage();
        } catch (err) {
          Store.showToast(err.message || 'Không đọc được file quảng cáo.', 'error');
        }
      };
      if (isCsv) rd.readAsText(f, 'UTF-8');
      else rd.readAsArrayBuffer(f);
    });
  },

  openModal(editIdx) {
    const Store = window.OmniStore;
    const isEdit = editIdx >= 0 && Store.state.data.marketingLogs[editIdx];
    const today = window.OmniStore.toYmd(new Date());
    const defaultShop = Store.state.filters.shop !== 'all' ? Store.state.filters.shop : 'shopee_manual';
    const item = isEdit
      ? Store.state.data.marketingLogs[editIdx]
      : { id: '', date: today, shop_id: defaultShop, channel: 'Shopee Ads', campaign: '', spend: 0, revenue: 0, impressions: 0, clicks: 0, conversions: 0, sold_units: 0, note: '' };

    window.OmniApp.openModal(`
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900">${isEdit ? 'Sửa chi phí Marketing' : 'Thêm chi phí Quảng cáo / KOC'}</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <form id="modal-mkt-form" class="p-5 space-y-3 text-xs">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Ngày *</label>
              <input type="date" id="mk-date" required value="${item.date || today}" class="w-full border border-slate-200 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Gian hàng *</label>
              <select id="mk-shop" class="w-full border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
                <option value="shopee_api" ${item.shop_id === 'shopee_api' ? 'selected' : ''}>Shopee Thường</option>
                <option value="shopee_manual" ${item.shop_id === 'shopee_manual' ? 'selected' : ''}>Shopee Mall</option>
                <option value="tiktok_api" ${item.shop_id === 'tiktok_api' ? 'selected' : ''}>TikTok Shop</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Kênh Marketing *</label>
            <select id="mk-channel" class="w-full border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
              ${this.CHANNELS.map(c => `<option value="${c}" ${item.channel === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Tên chiến dịch hoặc KOC *</label>
            <input type="text" id="mk-camp" required value="${Store.esc(item.campaign || '')}" placeholder="VD: GMV Max Bronchokid / Booking KOC" class="w-full border border-slate-200 rounded-lg px-3 py-2" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Chi phí bỏ ra *</label>
              <input type="number" id="mk-spend" min="0" required value="${Math.round(Number(item.spend) || 0)}" class="w-full border border-slate-200 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Doanh số ghi nhận</label>
              <input type="number" id="mk-rev" min="0" value="${Math.round(Number(item.revenue) || 0)}" class="w-full border border-slate-200 rounded-lg px-3 py-2" />
            </div>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Lượt xem</label>
              <input type="number" id="mk-imp" min="0" value="${Math.round(Number(item.impressions) || 0)}" class="w-full border border-slate-200 rounded-lg px-2.5 py-2" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Lượt click</label>
              <input type="number" id="mk-click" min="0" value="${Math.round(Number(item.clicks) || 0)}" class="w-full border border-slate-200 rounded-lg px-2.5 py-2" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Chuyển đổi</label>
              <input type="number" id="mk-conv" min="0" value="${Math.round(Number(item.conversions) || 0)}" class="w-full border border-slate-200 rounded-lg px-2.5 py-2" />
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-medium">Hủy</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold">Lưu chi phí</button>
          </div>
        </form>
      </div>
    `);

    document.getElementById('modal-mkt-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const conv = Math.max(0, Math.round(Number(document.getElementById('mk-conv').value) || 0));
      const rec = {
        id: isEdit ? item.id : `mkt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date: document.getElementById('mk-date').value,
        shop_id: document.getElementById('mk-shop').value,
        channel: document.getElementById('mk-channel').value,
        campaign: document.getElementById('mk-camp').value.trim(),
        spend: Math.max(0, Math.round(Number(document.getElementById('mk-spend').value) || 0)),
        revenue: Math.max(0, Math.round(Number(document.getElementById('mk-rev').value) || 0)),
        impressions: Math.max(0, Math.round(Number(document.getElementById('mk-imp').value) || 0)),
        clicks: Math.max(0, Math.round(Number(document.getElementById('mk-click').value) || 0)),
        conversions: conv,
        sold_units: item.sold_units || conv,
        bid_type: item.bid_type || '',
        note: item.note || ''
      };
      if (!Array.isArray(Store.state.data.marketingLogs)) Store.state.data.marketingLogs = [];
      if (isEdit) Store.state.data.marketingLogs[editIdx] = rec;
      else Store.state.data.marketingLogs.unshift(rec);
      Store.saveData(Store.state.data);
      window.OmniApp.closeModal();
      Store.showToast(isEdit ? 'Đã cập nhật chi phí Marketing!' : 'Đã thêm chi phí Marketing!');
      window.OmniApp.renderCurrentPage();
    });
  }
};
