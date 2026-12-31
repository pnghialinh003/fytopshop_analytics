/**
 * Chi tiết quyết toán của một đơn TikTok.
 */
const { callTikTokApi } = require('./api');

/**
 * Lấy bảng Phân tích quyết toán chi tiết theo từng đơn trực tiếp từ TikTok Finance API (202501)
 */
async function getOrderSettlementDetail(orderId) {
  const data = await callTikTokApi('GET', `/finance/202501/orders/${encodeURIComponent(orderId)}/statement_transactions`);
  if (!data) {
    return { settled: false, order_id: String(orderId) };
  }

  const skuTxs = Array.isArray(data.sku_transactions) ? data.sku_transactions : [];
  const revenueAmount = Math.round(Number(data.revenue_amount) || 0);
  const feeAndTaxAmount = Math.round(Number(data.fee_and_tax_amount) || 0);
  const shippingCostAmount = Math.round(Number(data.shipping_cost_amount) || 0);
  const settlementAmount = Math.round(Number(data.settlement_amount) || 0);
  const firstTx = skuTxs[0] || {};
  const statementId = String(firstTx.statement_id || data.statement_id || '').trim();
  const statementTimeSec = Number(firstTx.statement_time || data.statement_time || 0);

  const settled = Boolean(
    statementId ||
    settlementAmount !== 0 ||
    feeAndTaxAmount !== 0 ||
    revenueAmount !== 0
  );

  let subtotalAfterSellerDiscount = 0;
  const feeBuckets = new Map();

  const FEE_LABEL_MAP = {
    transaction_fee_amount: { group: 'transaction_fee', label: 'Phí giao dịch' },
    payment_fee_amount: { group: 'transaction_fee', label: 'Phí giao dịch' },
    platform_commission_amount: { group: 'platform_commission', label: 'Phí hoa hồng của TikTok Shop' },
    referral_fee_amount: { group: 'platform_commission', label: 'Phí hoa hồng của TikTok Shop' },
    affiliate_commission_amount: { group: 'affiliate_commission', label: 'Hoa hồng liên kết' },
    affiliate_partner_commission_amount: { group: 'affiliate_commission', label: 'Hoa hồng liên kết' },
    affiliate_ads_commission_amount: { group: 'affiliate_commission', label: 'Hoa hồng liên kết' },
    affiliate_commission_before_pit: { group: 'affiliate_commission', label: 'Hoa hồng liên kết' },
    voucher_xtra_service_fee_amount: { group: 'voucher_xtra', label: 'Phí dịch vụ Voucher Xtra' },
    sfp_service_fee_amount: { group: 'sfp_service_fee', label: 'Phí dịch vụ Freeship Xtra' },
    flash_sales_service_fee_amount: { group: 'flash_sale_fee', label: 'Phí dịch vụ Flash Sale' },
    bonus_cashback_service_fee_amount: { group: 'bonus_cashback', label: 'Phí dịch vụ Hoàn xu' },
    order_processing_fee_amount: { group: 'order_processing', label: 'Phí xử lý đơn hàng' },
    handling_fee_amount: { group: 'order_processing', label: 'Phí xử lý đơn hàng' },
    vn_fix_infrastructure_fee: { group: 'order_processing', label: 'Phí xử lý đơn hàng' },
    vn_fix_infrastructure_fee_amount: { group: 'order_processing', label: 'Phí xử lý đơn hàng' },
    mall_service_fee_amount: { group: 'mall_service_fee', label: 'Phí dịch vụ Mall' },
    dynamic_commission_amount: { group: 'dynamic_commission', label: 'Phí hoa hồng tăng thêm' },
    cofunded_promotion_service_fee_amount: { group: 'cofunded_promo', label: 'Phí dịch vụ đồng tài trợ' },
    live_specials_fee_amount: { group: 'live_specials', label: 'Phí dịch vụ LIVE' },
    epr_pob_service_fee_amount: { group: 'epr_pob', label: 'Phí dịch vụ vận hành' }
  };

  const addBucket = (group, label, amt) => {
    if (!amt) return;
    if (!feeBuckets.has(group)) feeBuckets.set(group, { key: group, label, amount: 0 });
    feeBuckets.get(group).amount += amt;
  };

  for (const st of skuTxs) {
    const rev = st?.revenue_breakdown || {};
    const subBefore = Number(rev.subtotal_before_discount_amount) || 0;
    const sellerDisc = Number(rev.seller_discount_amount) || 0;
    if (subBefore !== 0) {
      subtotalAfterSellerDiscount += Math.round(subBefore + sellerDisc);
    }

    const feeObj = st?.fee_tax_breakdown?.fee || {};
    for (const [k, v] of Object.entries(feeObj)) {
      const num = Math.round(Number(v) || 0);
      if (num === 0) continue;
      if (FEE_LABEL_MAP[k]) {
        addBucket(FEE_LABEL_MAP[k].group, FEE_LABEL_MAP[k].label, num);
      } else {
        const pretty = k.replace(/_amount$/i, '').replace(/_/g, ' ');
        addBucket(k, pretty.charAt(0).toUpperCase() + pretty.slice(1), num);
      }
    }

    const taxObj = st?.fee_tax_breakdown?.tax || {};
    for (const [k, v] of Object.entries(taxObj)) {
      const num = Math.round(Number(v) || 0);
      if (num === 0) continue;
      addBucket('tax_' + k, k.includes('vat') ? 'Thuế GTGT' : (k.includes('pit') ? 'Thuế TNCN' : 'Thuế sàn khấu trừ'), num);
    }
  }

  // Always include shipping cost row (matching Seller Center)
  const orderedFees = [];
  const preferredOrder = [
    'transaction_fee',
    'platform_commission',
    'shipping_cost',
    'affiliate_commission',
    'voucher_xtra',
    'sfp_service_fee',
    'order_processing'
  ];

  // Put shipping cost bucket explicitly (even if 0)
  feeBuckets.set('shipping_cost', {
    key: 'shipping_cost',
    label: 'Phí vận chuyển của người bán',
    amount: shippingCostAmount
  });

  for (const g of preferredOrder) {
    if (feeBuckets.has(g)) {
      orderedFees.push(feeBuckets.get(g));
      feeBuckets.delete(g);
    }
  }
  for (const item of feeBuckets.values()) {
    orderedFees.push(item);
  }

  const totalFees = feeAndTaxAmount + shippingCostAmount;
  const sumDetailed = orderedFees.reduce((s, f) => s + f.amount, 0);
  if (totalFees !== 0 && Math.abs(totalFees - sumDetailed) >= 1) {
    orderedFees.push({
      key: 'other_fee',
      label: 'Phí / điều chỉnh khác',
      amount: totalFees - sumDetailed
    });
  }

  const fmtVnDate = (sec) => {
    if (!sec) return '';
    const d = new Date((sec + 7 * 3600) * 1000);
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = d.getUTCFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

  return {
    settled,
    order_id: String(data.order_id || orderId),
    statement_id: statementId,
    statement_date: fmtVnDate(statementTimeSec),
    order_create_date: fmtVnDate(Number(data.order_create_time) || 0),
    currency: data.currency || 'VND',
    revenue_amount: revenueAmount,
    subtotal_after_seller_discount: subtotalAfterSellerDiscount || revenueAmount,
    fee_and_tax_amount: feeAndTaxAmount,
    shipping_cost_amount: shippingCostAmount,
    total_fees: totalFees,
    settlement_amount: settlementAmount,
    fee_items: orderedFees
  };
}

module.exports = {
  getOrderSettlementDetail
};
