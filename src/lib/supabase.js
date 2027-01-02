import { createClient } from "@supabase/supabase-js";

// Supabase client — only initialised when env vars are present
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = url && key ? createClient(url, key) : null;

/** Upsert a completed order to Supabase. Returns true on success, false on failure.
 *  Sets updated_at so incremental sync (fetchSalesSince) can pick up the change. */
export async function syncOrder(order) {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from("sales").upsert({
      id:          order.id,
      date:        order.date,
      items:       order.items,
      total:       order.total,
      discount:    order.discount  ?? 0,
      payment:     order.payment,
      received:    order.received  ?? null,
      note:        order.note      ?? null,
      cashier:     order.cashier   ?? null,
      shift_id:    order.shiftId   ?? null,
      voided:      order.voided    ?? false,
      void_reason: order.voidReason?? null,
      parked_name: order.parkedName?? null,
      bank:        order.bank       ?? null,
      fee_pct:     order.feePct     ?? null,
      delivery_fee:  order.deliveryFee  ?? null,
      delivery_paid: order.deliveryPaid ?? null,
      deleted:     order.deleted    ?? false,
      updated_at:  new Date().toISOString(),
    });
    return !error;
  } catch (e) {
    console.warn("[Supabase] syncOrder failed:", e.message);
    return false;
  }
}

/** Upsert a shift record to Supabase. Returns true on success, false on failure. */
export async function syncShift(shift) {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from("shifts").upsert({
      id:            shift.id,
      opened_at:     shift.openedAt,
      closed_at:     shift.closedAt    ?? null,
      cashier:       shift.cashier     ?? null,
      opening_cash:  shift.openingCash ?? 0,
      closing_cash:  shift.closingCash ?? null,
      expected_cash: shift.expectedCash?? null,
      variance:      shift.variance    ?? null,
      notes:         shift.notes       ?? null,
      updated_at:    new Date().toISOString(),
    });
    return !error;
  } catch (e) {
    console.warn("[Supabase] syncShift failed:", e.message);
    return false;
  }
}

// Incremental fetch: only rows whose updated_at is newer than `since`. This is the
// key egress fix — steady-state polls transfer almost nothing instead of the whole
// table every time. A fresh device passes since=epoch, so it still gets everything
// once. Paginated (PostgREST caps a response at 1000 rows). Returns
// { rows, cursor } (cursor = newest updated_at seen, to use as `since` next time),
// or null on error (so the app never reconciles against a failed/empty fetch).
async function fetchChangedRows(table, since) {
  if (!supabase) return null;
  const PAGE = 1000;
  const runOn = async (col) => {
    let all = [], cursor = since;
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .gt(col, since)
        .order(col, { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) return { error };
      (data || []).forEach(r => { const v = r[col]; if (v && v > cursor) cursor = v; });
      all = all.concat(data || []);
      if (!data || data.length < PAGE) break;
      if (from > 500000) break;
    }
    return { rows: all, cursor };
  };
  // Prefer updated_at (catches voids/edits). If that column doesn't exist yet
  // (migration pending), fall back to the creation-date column so NEW rows still
  // sync incrementally and cheaply; voids/edits catch up once updated_at exists.
  let res = await runOn("updated_at");
  if (res.error) res = await runOn(table === "shifts" ? "opened_at" : (table === "expenses" || table === "staff" || table === "attendance" || table === "recipes" || table === "production") ? "created_at" : "date");
  if (res.error) return null;
  return { rows: res.rows, cursor: res.cursor };
}

/** Just the ids of every row in a table. This is what the periodic full
 *  reconcile actually needs — it only has to spot rows that are missing on one
 *  side or the other. Pulling ids costs a few kB where pulling whole rows costs
 *  hundreds, and the reconcile runs every few minutes on every device, so this is
 *  the difference between ~9GB and ~0.2GB of egress a month.
 *  Returns an array of ids, or null on error (caller then skips reconciling). */
export async function fetchRowIds(table) {
  if (!supabase) return null;
  const PAGE = 1000;
  try {
    let all = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase.from(table).select("id").range(from, from + PAGE - 1);
      if (error) return null;
      all = all.concat((data || []).map(r => r.id));
      if (!data || data.length < PAGE) break;
      if (from > 500000) break;
    }
    return all;
  } catch { return null; }
}

/** Incremental sales fetch. `since` is an ISO timestamp. Returns { rows, cursor } or null. */
export async function fetchSalesSince(since) {
  const res = await fetchChangedRows("sales", since);
  if (res == null) return null;
  return {
    cursor: res.cursor,
    rows: res.rows.map(r => ({
      id:         r.id,
      date:       r.date,
      items:      r.items,
      total:      r.total,
      discount:   r.discount ?? 0,
      payment:    r.payment,
      received:   r.received,
      note:       r.note,
      cashier:    r.cashier,
      shiftId:    r.shift_id,
      voided:     r.voided ?? false,
      voidReason: r.void_reason,
      parkedName: r.parked_name,
      bank:       r.bank ?? null,
      feePct:     r.fee_pct == null ? null : Number(r.fee_pct),
      deliveryFee:  r.delivery_fee == null ? null : Number(r.delivery_fee),
      deliveryPaid: r.delivery_paid ?? null,
      deleted:    r.deleted ?? false,
    })),
  };
}

/** Upsert one expense. Returns true on success so a failed push can be retried.
 *  Deletes are soft (deleted: true) — a hard delete would be undone by the union
 *  merge on the next poll, since that merge never drops rows it doesn't see. */
export async function syncExpense(exp) {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from("expenses").upsert({
      id:         exp.id,
      name:       exp.name     ?? null,
      name_lao:   exp.nameLao  ?? null,
      type:       exp.type     ?? null,
      category:   exp.category ?? null,
      amount:     exp.amount   ?? 0,
      month:      exp.month    ?? null,
      exp_date:   exp.date     ?? null,
      supplier:   exp.supplier ?? null,
      shift_id:   exp.shiftId  ?? null,
      paid_from:  exp.paidFrom ?? null,
      deleted:    exp.deleted  ?? false,
      updated_at: new Date().toISOString(),
    });
    return !error;
  } catch (e) {
    console.warn("[Supabase] syncExpense failed:", e.message);
    return false;
  }
}

/** Incremental expenses fetch. `since` is an ISO timestamp. Returns { rows, cursor } or null. */
export async function fetchExpensesSince(since) {
  const res = await fetchChangedRows("expenses", since);
  if (res == null) return null;
  return {
    cursor: res.cursor,
    rows: res.rows.map(r => ({
      id:       r.id,
      name:     r.name,
      nameLao:  r.name_lao,
      type:     r.type,
      category: r.category,
      amount:   Number(r.amount) || 0,
      month:    r.month,
      deleted:  r.deleted ?? false,
      date:     r.exp_date || null,
      supplier: r.supplier || null,
      shiftId:  r.shift_id || null,
      paidFrom: r.paid_from || null,
      createdAt: r.created_at,
    })),
  };
}

/** Upsert one day's production row for one menu item. */
export async function syncProduction(r) {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from("production").upsert({
      id:        r.id,
      date:      r.date,
      item_id:   String(r.itemId),
      item_name: r.itemName ?? null,
      made:      r.made ?? 0,
      left_qty:  r.left ?? 0,
      discarded: r.discarded ?? 0,
      note:      r.note ?? null,
      deleted:   r.deleted ?? false,
      updated_at: new Date().toISOString(),
    });
    return !error;
  } catch (e) {
    console.warn("[Supabase] syncProduction failed:", e.message);
    return false;
  }
}

/** Incremental production fetch. Returns { rows, cursor } or null. */
export async function fetchProductionSince(since) {
  const res = await fetchChangedRows("production", since);
  if (res == null) return null;
  return {
    cursor: res.cursor,
    rows: res.rows.map(r => ({
      id:        r.id,
      date:      r.date,
      itemId:    r.item_id,
      itemName:  r.item_name,
      made:      Number(r.made) || 0,
      left:      Number(r.left_qty) || 0,
      discarded: Number(r.discarded) || 0,
      note:      r.note,
      deleted:   r.deleted ?? false,
    })),
  };
}

/** Upsert one recipe (menu costing). Returns true on success. Deletes are soft. */
export async function syncRecipe(r) {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from("recipes").upsert({
      id:           r.id,
      name:         r.name     ?? null,
      name_lao:     r.nameLao  ?? null,
      menu_item_id: r.menuItemId == null ? null : String(r.menuItemId),
      yield_qty:    r.yieldQty ?? 1,
      waste_pct:    r.wastePct ?? 0,
      ingredients:  r.ingredients ?? [],
      price:        r.price ?? null,
      note:         r.note ?? null,
      deleted:      r.deleted ?? false,
      updated_at:   new Date().toISOString(),
    });
    return !error;
  } catch (e) {
    console.warn("[Supabase] syncRecipe failed:", e.message);
    return false;
  }
}

/** Incremental recipes fetch. Returns { rows, cursor } or null. */
export async function fetchRecipesSince(since) {
  const res = await fetchChangedRows("recipes", since);
  if (res == null) return null;
  return {
    cursor: res.cursor,
    rows: res.rows.map(r => ({
      id:          r.id,
      name:        r.name,
      nameLao:     r.name_lao,
      menuItemId:  r.menu_item_id,
      yieldQty:    Number(r.yield_qty) || 1,
      wastePct:    Number(r.waste_pct) || 0,
      ingredients: Array.isArray(r.ingredients) ? r.ingredients : [],
      price:       r.price == null ? null : Number(r.price),
      note:        r.note,
      deleted:     r.deleted ?? false,
    })),
  };
}

/** Upsert one staff member. Returns true on success. Deletes are soft. */
export async function syncStaff(s) {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from("staff").upsert({
      id:          s.id,
      name:        s.name     ?? null,
      name_lao:    s.nameLao  ?? null,
      position:    s.position ?? null,
      pay_type:    s.payType  ?? "monthly",
      rate:        s.rate     ?? 0,
      daily_hours: s.dailyHours ?? 8,
      active:      s.active   ?? true,
      deleted:     s.deleted  ?? false,
      updated_at:  new Date().toISOString(),
    });
    return !error;
  } catch (e) {
    console.warn("[Supabase] syncStaff failed:", e.message);
    return false;
  }
}

/** Incremental staff fetch. Returns { rows, cursor } or null. */
export async function fetchStaffSince(since) {
  const res = await fetchChangedRows("staff", since);
  if (res == null) return null;
  return {
    cursor: res.cursor,
    rows: res.rows.map(r => ({
      id:         r.id,
      name:       r.name,
      nameLao:    r.name_lao,
      position:   r.position,
      payType:    r.pay_type || "monthly",
      rate:       Number(r.rate) || 0,
      dailyHours: Number(r.daily_hours) || 8,
      active:     r.active ?? true,
      deleted:    r.deleted ?? false,
    })),
  };
}

/** Upsert one attendance entry. Only exceptions are stored — a day with no row
 *  means the person was present. Returns true on success. */
export async function syncAttendance(a) {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from("attendance").upsert({
      id:         a.id,
      staff_id:   a.staffId,
      date:       a.date,
      status:     a.status,
      reason:     a.reason ?? null,
      hours:      a.hours ?? null,
      ot_hours:   a.otHours ?? null,
      ot_amount:  a.otAmount ?? null,
      time_in:    a.timeIn ?? null,
      time_out:   a.timeOut ?? null,
      deleted:    a.deleted ?? false,
      updated_at: new Date().toISOString(),
    });
    return !error;
  } catch (e) {
    console.warn("[Supabase] syncAttendance failed:", e.message);
    return false;
  }
}

/** Incremental attendance fetch. Returns { rows, cursor } or null. */
export async function fetchAttendanceSince(since) {
  const res = await fetchChangedRows("attendance", since);
  if (res == null) return null;
  return {
    cursor: res.cursor,
    rows: res.rows.map(r => ({
      id:      r.id,
      staffId: r.staff_id,
      date:    r.date,
      status:  r.status,
      reason:  r.reason,
      hours:    r.hours == null ? null : Number(r.hours),
      otHours:  r.ot_hours == null ? null : Number(r.ot_hours),
      otAmount: r.ot_amount == null ? null : Number(r.ot_amount),
      timeIn:   r.time_in ?? null,
      timeOut:  r.time_out ?? null,
      deleted: r.deleted ?? false,
    })),
  };
}

/** Incremental shifts fetch. `since` is an ISO timestamp. Returns { rows, cursor } or null. */
export async function fetchShiftsSince(since) {
  const res = await fetchChangedRows("shifts", since);
  if (res == null) return null;
  return {
    cursor: res.cursor,
    rows: res.rows.map(r => ({
      id:            r.id,
      openedAt:      r.opened_at,
      closedAt:      r.closed_at,
      cashier:       r.cashier,
      openingCash:   r.opening_cash ?? 0,
      closingCash:   r.closing_cash,
      expectedCash:  r.expected_cash,
      variance:      r.variance,
      notes:         r.notes,
    })),
  };
}

/** Fetch just the timestamps of every settings row — key + updated_at only, no
 *  values. This is a few dozen bytes, versus megabytes for the full menu (photos
 *  live inside the menu blob). The poll runs this every 30s on every device and
 *  only downloads a value when its timestamp actually moved; re-fetching the whole
 *  menu each poll was a major egress drain and made syncs slow/flaky.
 *  Returns { key: updatedAt } or null on error. */
export async function fetchSettingsMeta() {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.from("settings").select("key,updated_at");
    if (error) return null;
    const out = {};
    data.forEach(r => { out[r.key] = r.updated_at; });
    return out;
  } catch { return null; }
}

/** Fetch the full value for specific settings keys only.
 *  Returns { key: { value, updatedAt } } or null on error. */
export async function fetchSettingValues(keys) {
  if (!supabase || !keys.length) return {};
  try {
    const { data, error } = await supabase.from("settings").select("*").in("key", keys);
    if (error) return null;
    const out = {};
    data.forEach(r => { out[r.key] = { value: r.value, updatedAt: r.updated_at }; });
    return out;
  } catch { return null; }
}

/** Upsert one setting (menu/categories/addons/shopInfo) with a timestamp so the
 *  newest edit wins across devices. Returns true on success so the caller can
 *  retry a failed push — a lost upload used to leave every other device stuck on
 *  the old menu with no way to notice or recover. Never throws.
 *
 *  `baseTs` is the cloud timestamp our copy was built from. If the cloud has moved
 *  on since then, this edit was made against a stale copy and would silently wipe
 *  whatever arrived in between — which is exactly how 83 menu items were lost on
 *  2026-09-07: a phone that could not fit the menu in localStorage kept an old
 *  copy, and pushing it overwrote everything. Refuse that write and report it.
 *  Pass baseTs = null only for a deliberate "push mine to all devices". */
export async function syncSetting(key, value, updatedAt, baseTs) {
  if (!supabase) return false;
  try {
    if (baseTs) {
      const { data, error: readErr } = await supabase
        .from("settings").select("updated_at").eq("key", key).maybeSingle();
      // Only block on a definite answer; a failed read must not stop the sale.
      if (!readErr && data && data.updated_at &&
          new Date(data.updated_at).getTime() > new Date(baseTs).getTime()) {
        console.warn(`[Supabase] ${key}: cloud is newer than this device's copy — not overwriting`);
        return "stale";
      }
    }
    const { error } = await supabase.from("settings").upsert({
      key,
      value,
      updated_at: updatedAt || new Date().toISOString(),
    });
    if (error) console.warn("[Supabase] syncSetting failed:", error.message);
    return !error;
  } catch (e) {
    console.warn("[Supabase] syncSetting failed:", e.message);
    return false;
  }
}

/** Check if Supabase is configured and reachable */
export async function checkConnection() {
  if (!supabase) return "no-db";
  try {
    const { error } = await supabase.from("sales").select("id").limit(1);
    return error ? "offline" : "online";
  } catch {
    return "offline";
  }
}

/** Wipe all rows from sales + shifts tables (used by Owner "Reset Test Data") */
export async function wipeAllCloudData() {
  if (!supabase) return { ok: true, note: "no-db" };
  try {
    const s = await supabase.from("sales").delete().neq("id", "__never__");
    const h = await supabase.from("shifts").delete().neq("id", "__never__");
    const e = await supabase.from("expenses").delete().neq("id", "__never__");
    if (s.error || h.error || e.error) {
      return { ok: false, error: (s.error || h.error || e.error).message };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

/** Put one menu photo in Storage and return its public URL.
 *  Photos used to live as base64 inside the menu JSON. 89 of them made that blob
 *  4MB, which overflowed the browser's ~5MB localStorage cap — the device then
 *  could not save the menu at all — and shipped 4MB to every device on every
 *  edit. As a URL the same menu is 34kB and the image is CDN-cached.
 *  Falls back to the data URL when offline, so a photo is never simply lost. */
export async function uploadMenuPhoto(dataUrl, key) {
  if (!supabase || !dataUrl || !dataUrl.startsWith("data:")) return dataUrl;
  try {
    const mime = (dataUrl.match(/^data:([^;]+);base64,/) || [])[1] || "image/jpeg";
    const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
    const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const path = `item-${key}.${ext}`;
    const { error } = await supabase.storage.from("menu-photos")
      .upload(path, bin, { contentType: mime, upsert: true, cacheControl: "31536000" });
    if (error) { console.warn("[Supabase] photo upload failed:", error.message); return dataUrl; }
    const { data } = supabase.storage.from("menu-photos").getPublicUrl(path);
    // Replacing a photo reuses the path, and these are cached for a year, so the
    // URL has to change or every device keeps showing the old picture.
    return `${data.publicUrl}?v=${Date.now()}`;
  } catch (e) {
    console.warn("[Supabase] photo upload failed:", e.message);
    return dataUrl;
  }
}
